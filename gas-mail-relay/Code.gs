/**
 * Neurology Frontier Mail Relay (Google Apps Script)
 * 僅供 Cloudflare Worker 憑 RELAY_SECRET 呼叫 MailApp.sendEmail。
 * 零個資落地 Google（不建試算表、不儲存收件人名單）。
 */

var EMAIL_RE = /^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]{2,}$/;

function jsonOut_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function constantTimeEqual_(a, b) {
  var sa = String(a || "");
  var sb = String(b || "");
  if (!sa || !sb || sa.length !== sb.length) {
    return false;
  }
  var diff = 0;
  for (var i = 0; i < sa.length; i += 1) {
    diff |= sa.charCodeAt(i) ^ sb.charCodeAt(i);
  }
  return diff === 0;
}

function doGet() {
  return jsonOut_({ ok: false, error: "Method not allowed" });
}

function doPost(e) {
  try {
    var raw = e && e.postData && e.postData.contents;
    if (!raw) {
      return jsonOut_({ ok: false, error: "Empty request body" });
    }

    var body;
    try {
      body = JSON.parse(raw);
    } catch (_err) {
      return jsonOut_({ ok: false, error: "Invalid JSON" });
    }

    var expected = PropertiesService.getScriptProperties().getProperty("RELAY_SECRET") || "";
    if (!expected) {
      return jsonOut_({ ok: false, error: "RELAY_SECRET not configured" });
    }
    if (!constantTimeEqual_(body.secret, expected)) {
      return jsonOut_({ ok: false, error: "Unauthorized" });
    }

    var to = String(body.to || "").trim();
    if (!to || to.length > 254 || !EMAIL_RE.test(to)) {
      return jsonOut_({ ok: false, error: "Invalid recipient email" });
    }

    var subject = String(body.subject || "").replace(/[\r\n]+/g, " ").trim();
    if (!subject || subject.length > 200) {
      return jsonOut_({ ok: false, error: "Invalid subject" });
    }

    var html = String(body.html || "");
    var text = String(body.text || "");
    if ((!html && !text) || html.length > 250000 || text.length > 250000) {
      return jsonOut_({ ok: false, error: "Invalid message body" });
    }

    var fromName = String(body.fromName || "神經前沿每日文獻雷達")
      .replace(/[\r\n]+/g, " ")
      .trim()
      .slice(0, 80) || "神經前沿每日文獻雷達";

    var remaining = MailApp.getRemainingDailyQuota();
    if (remaining <= 0) {
      return jsonOut_({ ok: false, error: "Daily Gmail quota exhausted" });
    }

    var options = {
      to: to,
      subject: subject,
      body: text || "請以支援 HTML 的郵件程式檢視此信件。",
      name: fromName
    };
    if (html) {
      options.htmlBody = html;
    }

    MailApp.sendEmail(options);

    return jsonOut_({
      ok: true,
      remainingDailyQuota: MailApp.getRemainingDailyQuota()
    });
  } catch (err) {
    return jsonOut_({
      ok: false,
      error: String((err && err.message) || err || "Unknown error").slice(0, 200)
    });
  }
}

/**
 * 首次設定後於編輯器手動執行一次，以完成 script.send_mail 授權並檢查密鑰。
 */
function authorizeRelay() {
  var quota = MailApp.getRemainingDailyQuota();
  var hasSecret = Boolean(PropertiesService.getScriptProperties().getProperty("RELAY_SECRET"));
  Logger.log("OK: script.send_mail authorized. Remaining daily quota: " + quota + " | RELAY_SECRET set: " + hasSecret);
  return {
    authorized: true,
    remainingDailyQuota: quota,
    hasSecret: hasSecret
  };
}
