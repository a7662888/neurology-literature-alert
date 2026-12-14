import test from "node:test";
import assert from "node:assert/strict";
import { createHandler } from "../src/index.js";
import { sendMail } from "../src/mail.js";

function createMockDb() {
  const subscribers = new Map(); // id -> row
  const rateLimits = new Map();  // `${ip_hash}:${bucket}` -> count
  const dispatchLogs = new Map();
  let nextId = 1;

  return {
    subscribers,
    rateLimits,
    dispatchLogs,
    prepare(sql) {
      let params = [];
      return {
        bind(...args) {
          params = args;
          return this;
        },
        async first() {
          if (sql.includes("FROM rate_limits")) {
            const count = rateLimits.get(`${params[0]}:${params[1]}`);
            return count !== undefined ? { count } : null;
          }
          if (sql.includes("FROM subscribers WHERE email = ?")) {
            for (const row of subscribers.values()) {
              if (row.email === params[0]) return { ...row };
            }
            return null;
          }
          if (sql.includes("FROM subscribers WHERE verify_token = ?")) {
            for (const row of subscribers.values()) {
              if (row.verify_token === params[0]) return { ...row };
            }
            return null;
          }
          if (sql.includes("FROM subscribers WHERE manage_token = ?")) {
            for (const row of subscribers.values()) {
              if (row.manage_token === params[0] && row.status === "active") return { ...row };
            }
            return null;
          }
          if (sql.includes("COUNT(*) AS count FROM subscribers")) {
            return { count: [...subscribers.values()].filter(row =>
              row.status === "pending" && [params[0], "both"].includes(row.cadence)).length };
          }
          if (sql.includes("FROM dispatch_logs WHERE issue_key = ?")) {
            return dispatchLogs.get(params[0]) || null;
          }
          return null;
        },
        async all() {
          if (sql.includes("FROM subscribers WHERE status = 'active'")) {
            const mode = params[0];
            const results = [];
            for (const row of subscribers.values()) {
              if (row.status === "active" && (row.cadence === mode || row.cadence === "both")) {
                results.push({ email: row.email, manage_token: row.manage_token });
              }
            }
            return { results };
          }
          return { results: [] };
        },
        async run() {
          if (sql.startsWith("INSERT INTO rate_limits")) {
            const key = `${params[0]}:${params[1]}`;
            rateLimits.set(key, (rateLimits.get(key) || 0) + 1);
            return { meta: { changes: 1 } };
          }
          if (sql.startsWith("INSERT INTO subscribers")) {
            const id = nextId++;
            subscribers.set(id, {
              id,
              email: params[0],
              cadence: params[1],
              status: "pending",
              consent_version: params[2],
              consented_at: params[3],
              verify_token: params[4],
              verify_expires_at: params[5],
              manage_token: params[6],
              created_at: params[7],
              confirmed_at: null,
              updated_at: params[8],
            });
            return { meta: { changes: 1 } };
          }
          if (sql.includes("SET status = 'active'")) {
            const row = subscribers.get(params[2]);
            if (!row) return { meta: { changes: 0 } };
            row.status = "active";
            row.verify_token = null;
            row.verify_expires_at = null;
            row.confirmed_at = row.confirmed_at || params[0];
            row.updated_at = params[1];
            return { meta: { changes: 1 } };
          }
          if (sql.includes("SET cadence = ?, updated_at = ? WHERE manage_token = ?")) {
            for (const row of subscribers.values()) {
              if (row.manage_token === params[2] && row.status === "active") {
                row.cadence = params[0];
                row.updated_at = params[1];
                return { meta: { changes: 1 } };
              }
            }
            return { meta: { changes: 0 } };
          }
          if (sql.startsWith("DELETE FROM subscribers WHERE manage_token = ?")) {
            let changes = 0;
            for (const [id, row] of subscribers.entries()) {
              if (row.manage_token === params[0]) {
                subscribers.delete(id);
                changes += 1;
              }
            }
            return { meta: { changes } };
          }
          if (sql.startsWith("INSERT INTO dispatch_logs")) {
            const [issue_key, mode, created_at] = params;
            const prev = dispatchLogs.get(issue_key);
            if (prev && (prev.sent_count !== 0 || prev.failed_count !== 0 || prev.mode !== mode)) {
              return { meta: { changes: 0 } };
            }
            dispatchLogs.set(issue_key, { issue_key, mode, sent_count: -1, failed_count: 0, created_at });
            return { meta: { changes: 1 } };
          }
          if (sql.startsWith("UPDATE dispatch_logs SET sent_count")) {
            const [sent_count, failed_count, key] = params;
            const row = dispatchLogs.get(key);
            if (!row || row.sent_count !== -1) return { meta: { changes: 0 } };
            Object.assign(row, { sent_count, failed_count });
            return { meta: { changes: 1 } };
          }
          return { meta: { changes: 0 } };
        },
      };
    },
  };
}

function makeEnv(db) {
  return {
    DB: db,
    ALLOWED_ORIGIN: "https://a7662888.github.io",
    SITE_URL: "https://a7662888.github.io/neurology-literature-alert/",
    DISPATCH_SECRET: "super-secret-dispatch-token",
    RATE_LIMIT_SALT: "test-salt",
  };
}

test("fail-closed when consent is not true", async () => {
  const db = createMockDb();
  const sent = [];
  const handler = createHandler({
    sendMail: async (_env, msg) => sent.push(msg),
    now: () => new Date("2026-12-06T01:00:00Z"),
  });

  const req = new Request("https://worker.example/api/subscribe", {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: "https://a7662888.github.io" },
    body: JSON.stringify({ email: "doc@example.com", cadence: "both", consent: false }),
  });
  const res = await handler.fetch(req, makeEnv(db));
  assert.equal(res.status, 400);
  assert.equal(db.subscribers.size, 0);
  assert.equal(sent.length, 0);
});

test("honeypot traps bots without writing DB or sending mail", async () => {
  const db = createMockDb();
  const sent = [];
  const handler = createHandler({
    sendMail: async (_env, msg) => sent.push(msg),
    now: () => new Date("2026-12-06T01:00:00Z"),
  });

  const req = new Request("https://worker.example/api/subscribe", {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: "https://a7662888.github.io" },
    body: JSON.stringify({ email: "bot@example.com", cadence: "daily", consent: true, _hp: "http://spam" }),
  });
  const res = await handler.fetch(req, makeEnv(db));
  assert.equal(res.status, 200);
  assert.equal(db.subscribers.size, 0);
  assert.equal(sent.length, 0);
});

test("double opt-in, preference update, idempotent dispatch, and hard delete unsubscribe", async () => {
  const db = createMockDb();
  const sent = [];
  const handler = createHandler({
    sendMail: async (_env, msg) => sent.push(msg),
    now: () => new Date("2026-12-06T01:00:00Z"),
  });
  const env = makeEnv(db);

  // 1. Subscribe
  const subRes = await handler.fetch(
    new Request("https://worker.example/api/subscribe", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Origin: "https://a7662888.github.io",
        "CF-Connecting-IP": "1.2.3.4",
      },
      body: JSON.stringify({ email: "Reader@Example.com", cadence: "weekly", consent: true }),
    }),
    env
  );
  assert.equal(subRes.status, 200);
  assert.equal(sent.length, 1);
  const subRow = Array.from(db.subscribers.values())[0];
  assert.equal(subRow.status, "pending");
  assert.equal(subRow.email, "reader@example.com");

  // 2. Confirm
  const confirmRes = await handler.fetch(
    new Request(`https://worker.example/api/confirm?token=${subRow.verify_token}`),
    env
  );
  assert.equal(confirmRes.status, 200);
  assert.equal(subRow.status, "active");
  assert.equal(subRow.verify_token, null);

  // 3. Switch preference to daily
  const prefRes = await handler.fetch(
    new Request("https://worker.example/api/preferences", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token: subRow.manage_token, cadence: "daily" }),
    }),
    env
  );
  assert.equal(prefRes.status, 200);
  assert.equal(subRow.cadence, "daily");

  // 4. Unauthorized dispatch rejected
  const unauthRes = await handler.fetch(
    new Request("https://worker.example/api/dispatch", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: "Bearer wrong" },
      body: JSON.stringify({ issueKey: "daily-2026-12-06", mode: "daily", subject: "Test", html: "<p>Hi</p>" }),
    }),
    env
  );
  assert.equal(unauthRes.status, 401);

  // 5. Authorized dispatch sends once and blocks duplicate issueKey
  const disp1 = await handler.fetch(
    new Request("https://worker.example/api/dispatch", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${env.DISPATCH_SECRET}` },
      body: JSON.stringify({ issueKey: "daily-2026-12-06", mode: "daily", subject: "Daily", html: "<body><p>Hi</p></body>", text: "Hi" }),
    }),
    env
  );
  const disp1Json = await disp1.json();
  assert.equal(disp1.status, 200);
  assert.equal(disp1Json.sentCount, 1);
  assert.ok(sent[1].headers["List-Unsubscribe"]);

  const disp2 = await handler.fetch(
    new Request("https://worker.example/api/dispatch", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${env.DISPATCH_SECRET}` },
      body: JSON.stringify({ issueKey: "daily-2026-12-06", mode: "daily", subject: "Daily", html: "<body><p>Hi</p></body>", text: "Hi" }),
    }),
    env
  );
  const disp2Json = await disp2.json();
  assert.equal(disp2Json.skipped, true);
  assert.equal(sent.length, 2);

  // 6. One-click unsubscribe deletes record completely
  const unsubRes = await handler.fetch(
    new Request(`https://worker.example/api/unsubscribe?token=${subRow.manage_token}&oneclick=1`, {
      method: "POST",
    }),
    env
  );
  assert.equal(unsubRes.status, 200);
  assert.equal(db.subscribers.size, 0);
});

test("rate limits repeated subscribe requests from same IP", async () => {
  const db = createMockDb();
  const handler = createHandler({
    sendMail: async () => {},
    now: () => new Date("2026-12-06T01:00:00Z"),
  });
  const env = makeEnv(db);

  for (let i = 0; i < 5; i += 1) {
    const r = await handler.fetch(
      new Request("https://worker.example/api/subscribe", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Origin: "https://a7662888.github.io",
          "CF-Connecting-IP": "9.9.9.9",
        },
        body: JSON.stringify({ email: `u${i}@example.com`, cadence: "both", consent: true }),
      }),
      env
    );
    assert.equal(r.status, 200);
  }

  const blocked = await handler.fetch(
    new Request("https://worker.example/api/subscribe", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Origin: "https://a7662888.github.io",
        "CF-Connecting-IP": "9.9.9.9",
      },
      body: JSON.stringify({ email: "u6@example.com", cadence: "both", consent: true }),
    }),
    env
  );
  assert.equal(blocked.status, 429);
});

test("returns CORS-enabled 503/502 JSON when sendMail fails", async () => {
  const db = createMockDb();
  const handler = createHandler({
    sendMail: async () => {
      throw new Error("Resend error 403: You can only send testing emails to your own email address");
    },
    now: () => new Date("2026-12-06T01:00:00Z"),
  });
  const env = makeEnv(db);

  const res = await handler.fetch(
    new Request("https://worker.example/api/subscribe", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Origin: "https://a7662888.github.io",
        "CF-Connecting-IP": "5.5.5.5",
      },
      body: JSON.stringify({ email: "other@example.com", cadence: "both", consent: true }),
    }),
    env
  );
  assert.equal(res.status, 503);
  assert.equal(res.headers.get("Access-Control-Allow-Origin"), "https://a7662888.github.io");
  const data = await res.json();
  assert.match(data.error, /沙盒/);
});

test("gas_relay sends POST with secret/fromName and returns quota on ok:true", async () => {
  let capturedUrl = "";
  let capturedOpts = null;
  const mockFetch = async (url, opts) => {
    capturedUrl = url;
    capturedOpts = opts;
    return new Response(JSON.stringify({ ok: true, remainingDailyQuota: 99 }), {
      status: 200,
      headers: { "content-type": "application/json" },
    });
  };

  const result = await sendMail(
    {
      MAIL_PROVIDER: "gas_relay",
      MAIL_RELAY_URL: "https://script.google.com/macros/s/test-deploy/exec",
      MAIL_API_KEY: "secret-abc",
      MAIL_FROM: "神經前沿每日文獻雷達 <a7662888@gmail.com>",
    },
    {
      to: "reader@example.com",
      subject: "測試主旨",
      html: "<p>Hello</p>",
      text: "Hello",
    },
    mockFetch
  );

  assert.equal(capturedUrl, "https://script.google.com/macros/s/test-deploy/exec");
  assert.equal(capturedOpts.method, "POST");
  assert.equal(capturedOpts.redirect, "follow");
  const body = JSON.parse(capturedOpts.body);
  assert.equal(body.secret, "secret-abc");
  assert.equal(body.to, "reader@example.com");
  assert.equal(body.fromName, "神經前沿每日文獻雷達");
  assert.equal(result.ok, true);
  assert.equal(result.remainingDailyQuota, 99);
});

test("gas_relay throws on ok:false or non-JSON HTML error response", async () => {
  await assert.rejects(
    () =>
      sendMail(
        {
          MAIL_PROVIDER: "gas_relay",
          MAIL_RELAY_URL: "https://script.google.com/macros/s/test-deploy/exec",
          MAIL_API_KEY: "secret-abc",
        },
        { to: "reader@example.com", subject: "Subj", html: "<p>Hi</p>" },
        async () =>
          new Response(JSON.stringify({ ok: false, error: "Daily Gmail quota exhausted" }), {
            status: 200,
          })
      ),
    /Daily Gmail quota exhausted/
  );

  await assert.rejects(
    () =>
      sendMail(
        {
          MAIL_PROVIDER: "gas_relay",
          MAIL_RELAY_URL: "https://script.google.com/macros/s/test-deploy/exec",
          MAIL_API_KEY: "secret-abc",
        },
        { to: "reader@example.com", subject: "Subj", html: "<p>Hi</p>" },
        async () => new Response("<!doctype html><html>Sign in</html>", { status: 200 })
      ),
    /GAS relay non-JSON error 200/
  );
});

test("owner-notify enforces bearer auth and sends strictly to OWNER_EMAIL", async () => {
  const db = createMockDb();
  const sent = [];
  const handler = createHandler({
    sendMail: async (_env, msg) => sent.push(msg),
    now: () => new Date("2026-12-06T01:00:00Z"),
  });
  const env = {
    ...makeEnv(db),
    OWNER_NOTIFY_SECRET: "owner-secret-xyz",
    OWNER_EMAIL: "owner@example.com",
  };

  const unauth = await handler.fetch(
    new Request("https://worker.example/api/owner-notify", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: "Bearer wrong" },
      body: JSON.stringify({ subject: "Hi", html: "<p>Hi</p>" }),
    }),
    env
  );
  assert.equal(unauth.status, 401);

  const ok = await handler.fetch(
    new Request("https://worker.example/api/owner-notify", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: "Bearer owner-secret-xyz" },
      body: JSON.stringify({
        to: "attacker@evil.com",
        subject: "週五選題預告",
        html: "<p>Preview</p>",
        text: "Preview",
      }),
    }),
    env
  );
  assert.equal(ok.status, 200);
  const json = await ok.json();
  assert.equal(json.to, "owner@example.com");
  assert.equal(sent.length, 1);
  assert.equal(sent[0].to, "owner@example.com");
});

function dispatchIssue(handler, env, mode = "daily", issueKey = "daily-2026-12-07") {
  return handler.fetch(
    new Request("https://worker.example/api/dispatch", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: "Bearer " + env.DISPATCH_SECRET },
      body: JSON.stringify({ issueKey, mode, subject: "Test", html: "<p>Hi</p>" }),
    }), env,
  ).then(res => res.json());
}

test("no eligible recipients leaves the issue open; pending is not sent", async () => {
  const db = createMockDb();
  const env = makeEnv(db);
  const sent = [];
  const handler = createHandler({ sendMail: async (_env, msg) => sent.push(msg.to) });
  db.subscribers.set(1, { email: "pending@example.com", manage_token: "one", status: "pending", cadence: "both" });
  db.subscribers.set(2, { email: "weekly@example.com", manage_token: "two", status: "active", cadence: "weekly" });
  const empty = await dispatchIssue(handler, env);
  assert.equal(empty.reason, "no_eligible_recipients");
  assert.equal(empty.pendingForMode, 1);
  assert.equal(empty.sentCount, 0);
  assert.equal(db.dispatchLogs.size, 0);
  assert.deepEqual(sent, []);
  db.subscribers.get(1).status = "active";
  assert.equal((await dispatchIssue(handler, env)).sentCount, 1);
  assert.deepEqual(sent, ["pending@example.com"]);
  assert.equal((await dispatchIssue(handler, env)).reason, "already_dispatched");
});

test("legacy zero/zero is reclaimable, but a failed or unresolved issue is held", async () => {
  const db = createMockDb();
  const env = makeEnv(db);
  const sent = [];
  const handler = createHandler({ sendMail: async (_env, msg) => sent.push(msg.to) });
  db.subscribers.set(1, { email: "daily@example.com", manage_token: "one", status: "active", cadence: "daily" });
  for (const [key, sent_count, failed_count] of [["legacy", 0, 0], ["failed", 0, 1], ["claimed", -1, 0]]) {
    db.dispatchLogs.set(key, { issue_key: key, mode: "daily", sent_count, failed_count });
  }
  assert.equal((await dispatchIssue(handler, env, "daily", "legacy")).sentCount, 1);
  assert.equal((await dispatchIssue(handler, env, "daily", "failed")).reason, "previous_attempt_has_failures");
  assert.equal((await dispatchIssue(handler, env, "daily", "claimed")).reason, "dispatch_claimed");
  assert.equal(sent.length, 1);
});

test("overlapping dispatch requests call the provider only once", async () => {
  const db = createMockDb();
  const env = makeEnv(db);
  let called = 0;
  let start, release;
  const started = new Promise(resolve => { start = resolve; });
  const gate = new Promise(resolve => { release = resolve; });
  const handler = createHandler({ sendMail: async () => { called++; start(); await gate; } });
  db.subscribers.set(1, { email: "daily@example.com", manage_token: "one", status: "active", cadence: "daily" });
  const first = dispatchIssue(handler, env);
  await started;
  assert.equal((await dispatchIssue(handler, env)).reason, "dispatch_claimed");
  release();
  assert.equal((await first).outcome, "sent");
  assert.equal(called, 1);
});

test("partial delivery is explicitly reported and never automatically repeated", async () => {
  const db = createMockDb();
  const env = makeEnv(db);
  let called = 0;
  const handler = createHandler({ sendMail: async () => { if (++called === 2) throw new Error("provider"); } });
  db.subscribers.set(1, { email: "first@example.com", manage_token: "one", status: "active", cadence: "both" });
  db.subscribers.set(2, { email: "second@example.com", manage_token: "two", status: "active", cadence: "weekly" });
  const result = await dispatchIssue(handler, env, "weekly", "weekly-test");
  assert.deepEqual([result.outcome, result.sentCount, result.failedCount], ["partial", 1, 1]);
  assert.equal((await dispatchIssue(handler, env, "weekly", "weekly-test")).reason, "previous_attempt_has_failures");
  assert.equal(called, 2);
});

test("scheduled cron dispatches the mapped GitHub workflow", async () => {
  const calls = [];
  const fakeFetch = async (url, init) => {
    calls.push({ url, init });
    return new Response(null, { status: 204 });
  };
  const handler = createHandler({ fetch: fakeFetch });
  const env = { GITHUB_DISPATCH_TOKEN: "tok" };
  const result = await handler.scheduled({ cron: "55 22 * * *" }, env, { waitUntil() {} });
  assert.equal(result.ok, true);
  assert.equal(calls.length, 1);
  assert.match(calls[0].url, /actions\/workflows\/publish-alert\.yml\/dispatches$/);
  assert.equal(calls[0].init.headers.Authorization, "Bearer tok");
  assert.deepEqual(JSON.parse(calls[0].init.body), { ref: "main" });

  await handler.scheduled({ cron: "55 0 * * SUN" }, env, {});
  assert.match(calls[1].url, /weekly-newsletter\.yml\/dispatches$/);
});

test("scheduled cron without token does not call GitHub", async () => {
  let called = false;
  const handler = createHandler({ fetch: async () => { called = true; return new Response(null, { status: 204 }); } });
  const result = await handler.scheduled({ cron: "55 22 * * *" }, {}, {});
  assert.equal(result.ok, false);
  assert.equal(result.reason, "missing_token");
  assert.equal(called, false);
});

test("scheduled cron surfaces GitHub errors", async () => {
  const handler = createHandler({ fetch: async () => new Response("Bad credentials", { status: 401 }) });
  await assert.rejects(
    handler.scheduled({ cron: "37 4 * * *" }, { GITHUB_DISPATCH_TOKEN: "x" }, {}),
    /HTTP 401/
  );
});

test("every configured Cloudflare cron is mapped to a workflow", async () => {
  const { readFile } = await import("node:fs/promises");
  const { CRON_WORKFLOWS } = await import("../src/index.js");
  const toml = await readFile(new URL("../wrangler.toml", import.meta.url), "utf-8");
  const crons = JSON.parse(toml.match(/crons\s*=\s*(\[[^\]]*\])/)[1]);
  assert.deepEqual([...crons].sort(), Object.keys(CRON_WORKFLOWS).sort());
});
