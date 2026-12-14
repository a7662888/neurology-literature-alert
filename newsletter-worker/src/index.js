import {
  buildConfirmEmail,
  cadenceLabel,
  escapeHtml,
  sendMail,
  wrapNewsletterFooter,
} from "./mail.js";

const VALID_CADENCES = new Set(["daily", "weekly", "both"]);
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const CONSENT_VERSION = "2026-12-tw-pdpa-v1";
const RATE_LIMIT_MAX = 5;

function securityHeaders(extra = {}) {
  return {
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "no-referrer",
    "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'self'",
    ...extra,
  };
}

function corsHeaders(request, env) {
  const allowed = env.ALLOWED_ORIGIN || "https://a7662888.github.io";
  const origin = request.headers.get("Origin") || "";
  const allowOrigin = origin === allowed ? origin : allowed;
  return {
    "Access-Control-Allow-Origin": allowOrigin,
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
    Vary: "Origin",
  };
}

function jsonResponse(data, status, request, env) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      ...securityHeaders(),
      ...corsHeaders(request, env),
    },
  });
}

function htmlPage(title, bodyHtml, status = 200) {
  const doc = `<!doctype html>
<html lang="zh-Hant">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeHtml(title)}</title>
  <style>
    body { margin: 0; padding: 32px 16px; background: #f3f0e8; color: #10201d; font-family: -apple-system, BlinkMacSystemFont, "Noto Sans TC", sans-serif; line-height: 1.7; }
    .card { max-width: 560px; margin: 24px auto; padding: 32px; background: #fffef9; border: 1px solid #d7d5cc; box-shadow: 0 18px 42px rgba(16,32,29,.08); }
    .eyebrow { margin: 0 0 8px; color: #e46f51; font-size: 12px; font-weight: 700; letter-spacing: .12em; }
    h1 { margin: 0 0 16px; color: #073d38; font-size: 26px; }
    .btn { display: inline-block; padding: 11px 20px; background: #0b5d53; color: #fff; text-decoration: none; font-weight: 700; border: 0; cursor: pointer; font-size: 15px; }
    .btn.danger { background: #b91c1c; }
    .btn.ghost { background: transparent; color: #0b5d53; border: 1px solid #0b5d53; }
    label.opt { display: block; padding: 10px 12px; margin: 8px 0; border: 1px solid #d7d5cc; cursor: pointer; }
    .actions { display: flex; flex-wrap: wrap; gap: 12px; margin-top: 20px; }
  </style>
</head>
<body>
  <main class="card">
    <p class="eyebrow">NEUROLOGY FRONTIER</p>
    ${bodyHtml}
  </main>
</body>
</html>`;
  return new Response(doc, {
    status,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      ...securityHeaders(),
    },
  });
}

function randomToken(bytes = 32) {
  const arr = new Uint8Array(bytes);
  crypto.getRandomValues(arr);
  return Array.from(arr, (b) => b.toString(16).padStart(2, "0")).join("");
}

async function sha256Hex(text) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, "0")).join("");
}

function constantTimeEqual(a, b) {
  const enc = new TextEncoder();
  const ab = enc.encode(String(a ?? ""));
  const bb = enc.encode(String(b ?? ""));
  if (ab.length !== bb.length) return false;
  let diff = 0;
  for (let i = 0; i < ab.length; i += 1) {
    diff |= ab[i] ^ bb[i];
  }
  return diff === 0;
}

async function checkRateLimit(request, env, now) {
  const ip = request.headers.get("CF-Connecting-IP") || "0.0.0.0";
  const salt = env.RATE_LIMIT_SALT || "neurology-frontier-default-salt";
  const ipHash = await sha256Hex(`${salt}:${ip}`);
  const bucket = now.toISOString().slice(0, 13); // UTC hour bucket

  const row = await env.DB.prepare(
    "SELECT count FROM rate_limits WHERE ip_hash = ? AND bucket = ?"
  ).bind(ipHash, bucket).first();

  if (row && row.count >= RATE_LIMIT_MAX) {
    return false;
  }

  await env.DB.prepare(
    "INSERT INTO rate_limits (ip_hash, bucket, count) VALUES (?, ?, 1) ON CONFLICT(ip_hash, bucket) DO UPDATE SET count = count + 1"
  ).bind(ipHash, bucket).run();

  return true;
}

function validateOrigin(request, env) {
  const allowed = env.ALLOWED_ORIGIN || "https://a7662888.github.io";
  const origin = request.headers.get("Origin");
  if (!origin) return true; // non-browser or same-origin server calls
  return origin === allowed;
}

async function handleSubscribe(request, env, deps) {
  if (!validateOrigin(request, env)) {
    return jsonResponse({ error: "Forbidden origin" }, 403, request, env);
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return jsonResponse({ error: "Invalid JSON" }, 400, request, env);
  }

  // Honeypot trap: silently accept bot submissions without writing to DB
  if (body._hp && String(body._hp).trim() !== "") {
    return jsonResponse({ ok: true, message: "若信箱有效，我們已寄出確認信。" }, 200, request, env);
  }

  if (body.consent !== true) {
    return jsonResponse({ error: "請先閱讀並勾選同意個人資料蒐集告知事項。" }, 400, request, env);
  }

  const email = String(body.email || "").trim().toLowerCase();
  if (!email || email.length > 254 || !EMAIL_RE.test(email)) {
    return jsonResponse({ error: "請輸入有效的 Email 格式。" }, 400, request, env);
  }

  const cadence = String(body.cadence || "both").trim();
  if (!VALID_CADENCES.has(cadence)) {
    return jsonResponse({ error: "無效的訂閱頻率選項。" }, 400, request, env);
  }

  const now = deps.now();
  const allowedByRate = await checkRateLimit(request, env, now);
  if (!allowedByRate) {
    return jsonResponse({ error: "操作過於頻繁，請一小時後再試。" }, 429, request, env);
  }

  const nowIso = now.toISOString();
  const expiresIso = new Date(now.getTime() + 24 * 60 * 60 * 1000).toISOString();
  const verifyToken = randomToken(32);
  const manageToken = randomToken(32);

  const existing = await env.DB.prepare(
    "SELECT id, status, manage_token FROM subscribers WHERE email = ?"
  ).bind(email).first();

  if (existing && existing.status === "active") {
    // Update cadence preference after verification or re-send confirmation?
    // To prevent email enumeration and unauthorized preference changes, send a confirmation link.
    await env.DB.prepare(
      "UPDATE subscribers SET verify_token = ?, verify_expires_at = ?, cadence = ?, updated_at = ? WHERE id = ?"
    ).bind(verifyToken, expiresIso, cadence, nowIso, existing.id).run();
  } else if (existing) {
    await env.DB.prepare(
      "UPDATE subscribers SET cadence = ?, consent_version = ?, consented_at = ?, verify_token = ?, verify_expires_at = ?, updated_at = ? WHERE id = ?"
    ).bind(cadence, CONSENT_VERSION, nowIso, verifyToken, expiresIso, nowIso, existing.id).run();
  } else {
    await env.DB.prepare(
      "INSERT INTO subscribers (email, cadence, status, consent_version, consented_at, verify_token, verify_expires_at, manage_token, created_at, updated_at) VALUES (?, ?, 'pending', ?, ?, ?, ?, ?, ?, ?)"
    ).bind(email, cadence, CONSENT_VERSION, nowIso, verifyToken, expiresIso, manageToken, nowIso, nowIso).run();
  }

  const baseUrl = new URL(request.url).origin;
  const siteUrl = env.SITE_URL || "https://a7662888.github.io/neurology-literature-alert/";
  const confirmUrl = `${baseUrl}/api/confirm?token=${encodeURIComponent(verifyToken)}`;
  const mailContent = buildConfirmEmail({ siteUrl, confirmUrl, cadence });

  try {
    await deps.sendMail(env, { to: email, ...mailContent });
  } catch (err) {
    const msg = String(err?.message || err || "");
    console.error("sendMail failed in subscribe:", msg.slice(0, 240));
    if (msg.includes("Daily Gmail quota exhausted")) {
      return jsonResponse({
        error: "今日電子報免費寄信額度已達上限，請明天再試。",
      }, 503, request, env);
    }
    if (msg.includes("only send testing emails") || msg.includes("verify a domain")) {
      return jsonResponse({
        error: "目前寄信服務處於 Resend 沙盒測試模式（尚未驗證自有網域），僅能寄送確認信至帳號本人信箱。",
      }, 503, request, env);
    }
    return jsonResponse({
      error: "確認信寄送失敗，請稍後再試。",
    }, 502, request, env);
  }

  return jsonResponse({
    ok: true,
    message: "確認信已寄出，請於 24 小時內至信箱點擊連結完成訂閱。",
  }, 200, request, env);
}

async function handleConfirm(request, env, deps) {
  const url = new URL(request.url);
  const token = (url.searchParams.get("token") || "").trim();
  const siteUrl = env.SITE_URL || "https://a7662888.github.io/neurology-literature-alert/";

  if (!token) {
    return htmlPage("無效的驗證連結", `<h1>連結無效</h1><p>缺少驗證代碼。</p><a class="btn" href="${escapeHtml(siteUrl)}">返回神經前沿</a>`, 400);
  }

  const row = await env.DB.prepare(
    "SELECT id, cadence, verify_expires_at, manage_token FROM subscribers WHERE verify_token = ?"
  ).bind(token).first();

  if (!row) {
    return htmlPage("驗證連結已失效", `<h1>驗證連結無效或已使用</h1><p>請返回網站重新申請訂閱。</p><a class="btn" href="${escapeHtml(siteUrl)}">返回神經前沿</a>`, 404);
  }

  const now = deps.now();
  if (row.verify_expires_at && new Date(row.verify_expires_at) < now) {
    return htmlPage("驗證連結已過期", `<h1>驗證連結已過期</h1><p>請返回網站重新輸入信箱取得新的確認信。</p><a class="btn" href="${escapeHtml(siteUrl)}">返回神經前沿</a>`, 410);
  }

  const nowIso = now.toISOString();
  await env.DB.prepare(
    "UPDATE subscribers SET status = 'active', verify_token = NULL, verify_expires_at = NULL, confirmed_at = COALESCE(confirmed_at, ?), updated_at = ? WHERE id = ?"
  ).bind(nowIso, nowIso, row.id).run();

  const manageUrl = `${url.origin}/api/preferences?token=${encodeURIComponent(row.manage_token)}`;
  return htmlPage(
    "訂閱成功｜神經前沿電子報",
    `<h1>訂閱已啟用</h1>
     <p>感謝您訂閱「神經前沿｜每日文獻雷達」，目前訂閱頻率為：<strong>${escapeHtml(cadenceLabel(row.cadence))}</strong>。</p>
     <div class="actions">
       <a class="btn" href="${escapeHtml(siteUrl)}">前往閱讀最新文獻</a>
       <a class="btn ghost" href="${escapeHtml(manageUrl)}">調整日報／週報偏好</a>
     </div>`
  );
}

async function handlePreferencesGet(request, env) {
  const url = new URL(request.url);
  const token = (url.searchParams.get("token") || "").trim();
  const siteUrl = env.SITE_URL || "https://a7662888.github.io/neurology-literature-alert/";

  if (!token) {
    return htmlPage("無效連結", `<h1>無效的管理連結</h1><a class="btn" href="${escapeHtml(siteUrl)}">返回神經前沿</a>`, 400);
  }

  const row = await env.DB.prepare(
    "SELECT id, cadence FROM subscribers WHERE manage_token = ? AND status = 'active'"
  ).bind(token).first();

  if (!row) {
    return htmlPage("找不到訂閱紀錄", `<h1>找不到有效的訂閱紀錄</h1><p>您可能已完成退訂並刪除資料。</p><a class="btn" href="${escapeHtml(siteUrl)}">返回神經前沿</a>`, 404);
  }

  const checked = (v) => (row.cadence === v ? "checked" : "");
  return htmlPage(
    "調整訂閱偏好｜神經前沿電子報",
    `<h1>調整電子報頻率</h1>
     <form method="POST" action="/api/preferences">
       <input type="hidden" name="token" value="${escapeHtml(token)}" />
       <label class="opt"><input type="radio" name="cadence" value="both" ${checked("both")} /> 每日日報 ＋ 每週週報（推薦）</label>
       <label class="opt"><input type="radio" name="cadence" value="daily" ${checked("daily")} /> 僅收每日文獻日報</label>
       <label class="opt"><input type="radio" name="cadence" value="weekly" ${checked("weekly")} /> 僅收每週深度週報</label>
       <div class="actions">
         <button class="btn" type="submit">儲存設定</button>
         <a class="btn danger" href="/api/unsubscribe?token=${escapeHtml(encodeURIComponent(token))}">退訂並刪除資料</a>
       </div>
     </form>`
  );
}

async function handlePreferencesPost(request, env, deps) {
  const contentType = request.headers.get("Content-Type") || "";
  let token = "";
  let cadence = "";
  if (contentType.includes("application/json")) {
    const body = await request.json();
    token = String(body.token || "").trim();
    cadence = String(body.cadence || "").trim();
  } else {
    const form = await request.formData();
    token = String(form.get("token") || "").trim();
    cadence = String(form.get("cadence") || "").trim();
  }

  const siteUrl = env.SITE_URL || "https://a7662888.github.io/neurology-literature-alert/";
  if (!token || !VALID_CADENCES.has(cadence)) {
    return htmlPage("無效請求", `<h1>設定無效</h1><a class="btn" href="${escapeHtml(siteUrl)}">返回神經前沿</a>`, 400);
  }

  const nowIso = deps.now().toISOString();
  const result = await env.DB.prepare(
    "UPDATE subscribers SET cadence = ?, updated_at = ? WHERE manage_token = ? AND status = 'active'"
  ).bind(cadence, nowIso, token).run();

  if (!result.meta?.changes) {
    return htmlPage("找不到訂閱紀錄", `<h1>找不到有效的訂閱紀錄</h1><a class="btn" href="${escapeHtml(siteUrl)}">返回神經前沿</a>`, 404);
  }

  return htmlPage(
    "設定已更新｜神經前沿電子報",
    `<h1>訂閱偏好已更新</h1>
     <p>您的電子報頻率已調整為：<strong>${escapeHtml(cadenceLabel(cadence))}</strong>。</p>
     <div class="actions"><a class="btn" href="${escapeHtml(siteUrl)}">返回神經前沿</a></div>`
  );
}

async function handleUnsubscribe(request, env) {
  const url = new URL(request.url);
  let token = (url.searchParams.get("token") || "").trim();
  if (!token && request.method === "POST") {
    const ct = request.headers.get("Content-Type") || "";
    if (ct.includes("application/json")) {
      const b = await request.json().catch(() => ({}));
      token = String(b.token || "").trim();
    } else if (ct.includes("application/x-www-form-urlencoded")) {
      const f = await request.formData().catch(() => null);
      if (f) token = String(f.get("token") || "").trim();
    }
  }

  const siteUrl = env.SITE_URL || "https://a7662888.github.io/neurology-literature-alert/";
  if (!token) {
    return htmlPage("無效連結", `<h1>無效的退訂連結</h1><a class="btn" href="${escapeHtml(siteUrl)}">返回神經前沿</a>`, 400);
  }

  await env.DB.prepare("DELETE FROM subscribers WHERE manage_token = ?").bind(token).run();

  if (request.method === "POST" && url.searchParams.get("oneclick") === "1") {
    return new Response("Unsubscribed", { status: 200, headers: securityHeaders() });
  }

  return htmlPage(
    "已退訂並刪除資料｜神經前沿電子報",
    `<h1>已完成退訂</h1>
     <p>您的電子郵件與訂閱偏好已從資料庫永久刪除，後續不會再收到任何電子報。</p>
     <div class="actions"><a class="btn" href="${escapeHtml(siteUrl)}">返回神經前沿</a></div>`
  );
}

async function handleDispatch(request, env, deps) {
  const auth = request.headers.get("Authorization") || "";
  const expected = env.DISPATCH_SECRET ? `Bearer ${env.DISPATCH_SECRET}` : "";
  if (!expected || !constantTimeEqual(auth, expected)) {
    return jsonResponse({ error: "Unauthorized" }, 401, request, env);
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return jsonResponse({ error: "Invalid JSON" }, 400, request, env);
  }

  const issueKey = String(body.issueKey || "").trim();
  const mode = String(body.mode || "").trim();
  const subject = String(body.subject || "").trim();
  const html = String(body.html || "");
  const text = String(body.text || "");

  if (!issueKey || (mode !== "daily" && mode !== "weekly") || !subject || !html) {
    return jsonResponse({ error: "Missing required dispatch fields" }, 400, request, env);
  }

  const previous = await env.DB.prepare(
    "SELECT issue_key, sent_count, failed_count FROM dispatch_logs WHERE issue_key = ?"
  ).bind(issueKey).first();

  if (previous && (previous.sent_count !== 0 || previous.failed_count !== 0)) {
    const reason = previous.sent_count < 0 ? "dispatch_claimed" :
      previous.failed_count > 0 ? "previous_attempt_has_failures" : "already_dispatched";
    return jsonResponse({
      ok: true, skipped: true, reason, issueKey,
      sentCount: Math.max(0, previous.sent_count), failedCount: previous.failed_count,
    }, 200, request, env);
  }

  const rows = await env.DB.prepare(
    "SELECT email, manage_token FROM subscribers WHERE status = 'active' AND (cadence = ? OR cadence = 'both')"
  ).bind(mode).all();

  const list = rows.results || [];
  if (list.length === 0) {
    // A no-recipient run sends nothing and must not close the issue.
    const pending = await env.DB.prepare(
      "SELECT COUNT(*) AS count FROM subscribers WHERE status = 'pending' AND (cadence = ? OR cadence = 'both')"
    ).bind(mode).first();
    return jsonResponse({
      ok: true, skipped: true, reason: "no_eligible_recipients", issueKey, mode,
      recipientCount: 0, pendingForMode: pending?.count ?? 0, sentCount: 0, failedCount: 0,
    }, 200, request, env);
  }

  // Claim the issue atomically before contacting the provider. Legacy rows with no
  // send attempts are reclaimable. A claim with an unknown outcome is deliberately
  // not reclaimed: a crash after acceptance could otherwise resend the issue.
  const claim = await env.DB.prepare(
    "INSERT INTO dispatch_logs (issue_key, mode, sent_count, failed_count, created_at) VALUES (?, ?, -1, 0, ?) " +
    "ON CONFLICT(issue_key) DO UPDATE SET sent_count = -1, created_at = excluded.created_at " +
    "WHERE dispatch_logs.sent_count = 0 AND dispatch_logs.failed_count = 0 AND dispatch_logs.mode = excluded.mode"
  ).bind(issueKey, mode, deps.now().toISOString()).run();
  if (!claim.meta?.changes) {
    return jsonResponse({ ok: true, skipped: true, reason: "dispatch_claimed", issueKey }, 200, request, env);
  }

  const origin = new URL(request.url).origin;
  let sentCount = 0;
  let failedCount = 0;

  for (const sub of list) {
    const manageUrl = `${origin}/api/preferences?token=${encodeURIComponent(sub.manage_token)}`;
    const unsubscribeUrl = `${origin}/api/unsubscribe?token=${encodeURIComponent(sub.manage_token)}`;
    const oneClickUrl = `${unsubscribeUrl}&oneclick=1`;
    const wrapped = wrapNewsletterFooter({ html, text, manageUrl, unsubscribeUrl });
    try {
      await deps.sendMail(env, {
        to: sub.email,
        subject,
        html: wrapped.html,
        text: wrapped.text,
        headers: {
          "List-Unsubscribe": `<${oneClickUrl}>, <${unsubscribeUrl}>`,
          "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
        },
      });
      sentCount += 1;
    } catch {
      failedCount += 1;
    }
  }

  const finalized = await env.DB.prepare(
    "UPDATE dispatch_logs SET sent_count = ?, failed_count = ? WHERE issue_key = ? AND sent_count = -1"
  ).bind(sentCount, failedCount, issueKey).run();
  if (!finalized.meta?.changes) throw new Error("Dispatch claim missing when recording outcome");

  return jsonResponse({
    ok: true, issueKey, mode, recipientCount: list.length, sentCount, failedCount,
    outcome: failedCount === 0 ? "sent" : sentCount === 0 ? "failed" : "partial",
  }, 200, request, env);
}

async function handleOwnerNotify(request, env, deps) {
  const auth = request.headers.get("Authorization") || "";
  const expected = env.OWNER_NOTIFY_SECRET ? `Bearer ${env.OWNER_NOTIFY_SECRET}` : "";
  if (!expected || !constantTimeEqual(auth, expected)) {
    return jsonResponse({ error: "Unauthorized" }, 401, request, env);
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return jsonResponse({ error: "Invalid JSON" }, 400, request, env);
  }

  const subject = String(body.subject || "").replace(/[\r\n]+/g, " ").trim();
  const html = String(body.html || "");
  const text = String(body.text || "");
  if (!subject || subject.length > 200 || !html) {
    return jsonResponse({ error: "Missing required subject or html" }, 400, request, env);
  }

  const ownerEmail = (env.OWNER_EMAIL || "a7662888@gmail.com").trim();
  await deps.sendMail(env, {
    to: ownerEmail,
    subject,
    html,
    text: text || subject,
  });

  return jsonResponse({ ok: true, to: ownerEmail }, 200, request, env);
}

// GitHub's own `schedule:` events have been arriving 10+ hours late, so the
// site and newsletters went out in the evening instead of the morning.
// Cloudflare Cron Triggers fire on time; each one asks GitHub to run the
// matching workflow via workflow_dispatch. The workflows are idempotent, so a
// duplicate run (from a late GitHub schedule) is harmless.
export const CRON_WORKFLOWS = {
  "55 22 * * *": "publish-alert.yml", // 06:55 Asia/Taipei daily publish
  "27 0 * * *": "publish-alert.yml", // 08:27 Asia/Taipei retry
  "37 4 * * *": "publish-alert.yml", // 12:37 Asia/Taipei watchdog
  "55 0 * * SUN": "weekly-newsletter.yml", // 08:55 Asia/Taipei Sunday weekly
};

export async function dispatchWorkflowForCron(cron, env, fetchImpl = fetch) {
  const workflow = CRON_WORKFLOWS[cron];
  if (!workflow) {
    console.warn(`No workflow mapped for cron "${cron}"`);
    return { ok: false, reason: "unmapped_cron", cron };
  }
  const token = (env.GITHUB_DISPATCH_TOKEN || "").trim();
  if (!token) {
    console.error("GITHUB_DISPATCH_TOKEN not set; cannot trigger", workflow);
    return { ok: false, reason: "missing_token", workflow };
  }
  const repo = env.GITHUB_REPO || "a7662888/neurology-literature-alert";
  const ref = env.GITHUB_REF || "main";
  const res = await fetchImpl(
    `https://api.github.com/repos/${repo}/actions/workflows/${workflow}/dispatches`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
        "User-Agent": "neurology-newsletter-api-cron",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ ref }),
    }
  );
  if (res.status !== 204 && res.status !== 200) {
    const detail = (await res.text().catch(() => "")).slice(0, 200);
    throw new Error(`workflow_dispatch ${workflow} failed: HTTP ${res.status} ${detail}`);
  }
  return { ok: true, workflow, cron };
}

export function createHandler(overrides = {}) {
  const deps = {
    sendMail: overrides.sendMail || sendMail,
    now: overrides.now || (() => new Date()),
    fetch: overrides.fetch || ((...args) => fetch(...args)),
  };

  return {
    async scheduled(event, env, ctx) {
      const job = dispatchWorkflowForCron(event.cron, env, deps.fetch);
      if (ctx && typeof ctx.waitUntil === "function") ctx.waitUntil(job);
      return job;
    },
    async fetch(request, env) {
      try {
        const url = new URL(request.url);
        if (request.method === "OPTIONS") {
          return new Response(null, { status: 204, headers: corsHeaders(request, env) });
        }
        if (url.pathname === "/api/health" && request.method === "GET") {
          return jsonResponse({ ok: true, service: "neurology-newsletter-api" }, 200, request, env);
        }
        if (url.pathname === "/api/subscribe" && request.method === "POST") {
          return await handleSubscribe(request, env, deps);
        }
        if (url.pathname === "/api/confirm" && request.method === "GET") {
          return await handleConfirm(request, env, deps);
        }
        if (url.pathname === "/api/preferences" && request.method === "GET") {
          return await handlePreferencesGet(request, env);
        }
        if (url.pathname === "/api/preferences" && request.method === "POST") {
          return await handlePreferencesPost(request, env, deps);
        }
        if (url.pathname === "/api/unsubscribe" && (request.method === "GET" || request.method === "POST")) {
          return await handleUnsubscribe(request, env);
        }
        if (url.pathname === "/api/dispatch" && request.method === "POST") {
          return await handleDispatch(request, env, deps);
        }
        if (url.pathname === "/api/owner-notify" && request.method === "POST") {
          return await handleOwnerNotify(request, env, deps);
        }
        return jsonResponse({ error: "Not found" }, 404, request, env);
      } catch (err) {
        console.error("Unhandled worker error:", String(err?.message || err || "").slice(0, 200));
        return jsonResponse({ error: "伺服器暫時發生錯誤，請稍後再試。" }, 500, request, env);
      }
    },
  };
}

export default createHandler();
