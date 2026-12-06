/**
 * 寄信介面抽象層：支援 Resend 與 Brevo Transactional API。
 * 不依賴外部套件，純 Web Standards fetch。
 */

export function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

export function cadenceLabel(cadence) {
  if (cadence === "daily") return "每日文獻日報";
  if (cadence === "weekly") return "每週深度週報";
  return "每日文獻日報 ＋ 每週深度週報";
}

export function buildConfirmEmail({ siteUrl, confirmUrl, cadence }) {
  const safeSite = escapeHtml(siteUrl);
  const safeConfirm = escapeHtml(confirmUrl);
  const label = escapeHtml(cadenceLabel(cadence));

  const subject = "請確認訂閱：神經前沿｜每日文獻雷達電子報";
  const html = `<!doctype html>
<html lang="zh-Hant">
<body style="margin:0;padding:24px;background:#f3f0e8;color:#10201d;font-family:-apple-system,BlinkMacSystemFont,'Noto Sans TC',sans-serif;line-height:1.7;">
  <div style="max-width:600px;margin:0 auto;background:#fffef9;border:1px solid #d7d5cc;padding:32px;">
    <p style="margin:0 0 8px;color:#e46f51;font-size:12px;font-weight:700;letter-spacing:0.12em;">NEUROLOGY FRONTIER</p>
    <h1 style="margin:0 0 16px;font-size:24px;color:#073d38;">確認訂閱「神經前沿電子報」</h1>
    <p style="margin:0 0 12px;">您選擇的訂閱頻率為：<strong>${label}</strong>。</p>
    <p style="margin:0 0 24px;">為確保為您本人申請，請於 24 小時內點擊下方按鈕完成信箱驗證：</p>
    <p style="margin:0 0 24px;">
      <a href="${safeConfirm}" style="display:inline-block;padding:12px 24px;background:#0b5d53;color:#ffffff;text-decoration:none;font-weight:700;">確認訂閱電子報</a>
    </p>
    <p style="margin:0 0 12px;font-size:13px;color:#52605c;">若按鈕無法點擊，請複製以下連結至瀏覽器開啟：<br>${safeConfirm}</p>
    <hr style="border:0;border-top:1px solid #d7d5cc;margin:24px 0;">
    <p style="margin:0;font-size:12px;color:#52605c;">
      若您未曾申請訂閱，請直接忽略本信件，我們不會將您的信箱加入名單。<br>
      網站主頁：<a href="${safeSite}" style="color:#0b5d53;">${safeSite}</a>
    </p>
  </div>
</body>
</html>`;

  const text = [
    "確認訂閱「神經前沿｜每日文獻雷達電子報」",
    `訂閱頻率：${cadenceLabel(cadence)}`,
    "",
    "請於 24 小時內開啟以下連結完成驗證：",
    confirmUrl,
    "",
    "若您未曾申請訂閱，請直接忽略本信件。",
    `網站：${siteUrl}`,
  ].join("\n");

  return { subject, html, text };
}

export function wrapNewsletterFooter({ html, text, manageUrl, unsubscribeUrl }) {
  const safeManage = escapeHtml(manageUrl);
  const safeUnsub = escapeHtml(unsubscribeUrl);
  const footerHtml = `
<div style="max-width:680px;margin:24px auto 0;padding:18px 24px;border-top:1px solid #d7d5cc;font-family:-apple-system,BlinkMacSystemFont,'Noto Sans TC',sans-serif;font-size:12px;color:#52605c;line-height:1.6;">
  <p style="margin:0 0 8px;">您收到此信件是因為您訂閱了「神經前沿｜每日文獻雷達」電子報。本電子報僅供學術與臨床參考，不取代專業醫療判斷。</p>
  <p style="margin:0;">
    <a href="${safeManage}" style="color:#0b5d53;font-weight:700;">調整日報／週報偏好</a>
    &nbsp;｜&nbsp;
    <a href="${safeUnsub}" style="color:#b91c1c;font-weight:700;">一鍵退訂並刪除資料</a>
  </p>
</div>`;

  const outHtml = html.includes("</body>")
    ? html.replace("</body>", `${footerHtml}</body>`)
    : `${html}${footerHtml}`;

  const outText = `${text}\n\n---\n調整訂閱偏好：${manageUrl}\n一鍵退訂並刪除資料：${unsubscribeUrl}\n`;
  return { html: outHtml, text: outText };
}

export async function sendMail(env, payload, fetchImpl = fetch) {
  const provider = (env.MAIL_PROVIDER || "resend").toLowerCase();
  const apiKey = (env.MAIL_API_KEY || "").trim();
  const from = env.MAIL_FROM || "神經前沿文獻雷達 <onboarding@resend.dev>";

  if (!apiKey) {
    throw new Error("MAIL_API_KEY is not configured");
  }

  const headersObj = payload.headers || {};

  if (provider === "gas_relay") {
    const relayUrl = (env.MAIL_RELAY_URL || "").trim();
    if (!relayUrl) {
      throw new Error("MAIL_RELAY_URL is not configured");
    }
    const match = from.match(/^(.*)<([^>]+)>$/);
    const fromName = (match ? match[1].trim() : from.trim()) || "神經前沿每日文獻雷達";

    const res = await fetchImpl(relayUrl, {
      method: "POST",
      redirect: "follow",
      headers: {
        "content-type": "application/json",
      },
      body: JSON.stringify({
        secret: apiKey,
        to: payload.to,
        subject: payload.subject,
        html: payload.html,
        text: payload.text || "",
        fromName,
      }),
    });
    const raw = await res.text();
    let data;
    try {
      data = JSON.parse(raw);
    } catch {
      throw new Error(`GAS relay non-JSON error ${res.status}: ${raw.slice(0, 160)}`);
    }
    if (!res.ok || !data?.ok) {
      throw new Error(`GAS relay error ${res.status}: ${data?.error || raw.slice(0, 160)}`);
    }
    return data;
  }

  if (provider === "brevo") {
    const match = from.match(/^(.*)<([^>]+)>$/);
    const sender = match
      ? { name: match[1].trim(), email: match[2].trim() }
      : { email: from.trim() };

    const brevoBody = {
      sender,
      to: [{ email: payload.to }],
      subject: payload.subject,
      htmlContent: payload.html,
      textContent: payload.text,
    };
    if (Object.keys(headersObj).length > 0) {
      brevoBody.headers = headersObj;
    }

    const res = await fetchImpl("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      headers: {
        "api-key": apiKey,
        "content-type": "application/json",
        "User-Agent": "NeurologyFrontierWorker/1.0",
      },
      body: JSON.stringify(brevoBody),
    });
    if (!res.ok) {
      const msg = await res.text();
      throw new Error(`Brevo error ${res.status}: ${msg}`);
    }
    return await res.json();
  }

  const resendBody = {
    from,
    to: [payload.to],
    subject: payload.subject,
    html: payload.html,
    text: payload.text,
  };
  if (Object.keys(headersObj).length > 0) {
    resendBody.headers = headersObj;
  }

  const res = await fetchImpl("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "content-type": "application/json",
      "User-Agent": "NeurologyFrontierWorker/1.0",
    },
    body: JSON.stringify(resendBody),
  });
  if (!res.ok) {
    const msg = await res.text();
    throw new Error(`Resend error ${res.status}: ${msg}`);
  }
  return await res.json();
}
