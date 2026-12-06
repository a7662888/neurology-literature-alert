# 網頁應用資安審查報告（SECURITY_REVIEW.md）

依據 `web-app-security-review` 四階段規範，針對「神經前沿｜每日文獻雷達」電子報訂閱功能與 Cloudflare Workers 後端進行審查。

## 1. 入口四問
1. **蒐集什麼？** 僅 `email`、訂閱頻率（`daily` / `weekly` / `both`）與同意時間戳記。
2. **資料落在哪？** 獨立 **Cloudflare Workers + D1** 私有資料庫；公開 GitHub repo 永不存放訂戶資料。
3. **是否為特種個資？** 否（不收姓名、病歷號、身分證號或健康醫療資料，不涉個資法 §6 或 IRB）。
4. **是否用於真人？** 是，S1/S2 未解前不得開放收真人資料。

## 2. 四階段審查結果

| 階段 | 檢查項目 | 結果 | 證據與說明 |
|---|---|---|---|
| **A. 靜態原始碼** | 明碼密鑰 | ✅ 通過 | `index.html`、`app.js`、`newsletter-worker/src/*.js` 無任何金鑰或 token |
| | 開放寫入端點 | ✅ 通過 | `POST /api/subscribe` 具 CORS Origin 白名單、honeypot、IP 雜湊限流與 Double Opt-in；`POST /api/dispatch` 需 `Bearer DISPATCH_SECRET` 常數時間驗證 |
| | XSS 防護 | ✅ 通過 | `app.js` 使用 `textContent` 更新狀態；`mail.js` 與 `index.js` 對所有 HTML 輸出進行 `escapeHtml` |
| | Fail-closed | ✅ 通過 | 實測未勾選同意（0 次請求）、未設端點（0 次請求）、已設端點且同意（1 次請求含 `consent:true`） |
| **B. 傳輸與標頭** | HTTPS | ✅ 通過 | GitHub Pages 與 Cloudflare Workers 均強制 HTTPS（`Strict-Transport-Security: max-age=31556952`） |
| | 安全標頭 | ⚠️ 殘餘風險 | Worker HTML 端點已帶 `CSP`、`X-Content-Type-Options`、`X-Frame-Options`、`Referrer-Policy`；GitHub Pages 靜態頁受平台限制無法自訂 HTTP 回應標頭（`scan_webapp.py` 實測） |
| **C. 儲存與公開面** | 公開 repo 檢查 | ✅ 通過 | `scan_webapp.py` 標記 `data/*.json` 為公開資料檔——經核實該檔為公開 PubMed 文獻摘要 `alerts.json`，不含任何訂戶 PII；`.gitignore` 已排除 `.dev.vars`、`*.sqlite`、`subscribers*` |
| **D. 台灣個資法 §8** | 告知與刪除 | ✅ 通過 | 訂閱表單內建 §8 告知與預設未勾選之同意框；退訂端點 `/api/unsubscribe` 執行 D1 硬刪除 |

## 3. Release Decision

- **前端靜態頁與後端程式碼**：**PASS WITH EVIDENCE**
  - Worker 單元測試（`node --test` **7/7 通過**，含 `gas_relay` 成功與非 JSON／額度上限錯誤處理）、Playwright 4 情境實測與 4 機型實拍皆已通過。
  - Cloudflare Workers + D1 已部署至 `https://neurology-newsletter-api.mmhneuro4139.workers.dev`：實測 `GET /api/health` 回 HTTP 200（`{"ok":true,"service":"neurology-newsletter-api"}`），`POST /api/subscribe` 未同意（`consent: false`）回 HTTP 400（伺服器端 fail-closed 驗證通過）。
  - **外部讀者寄信通道（已於 2026-12-06 開通）**：已自 Resend 沙盒切換為 **Google Apps Script Mail Relay（`MAIL_PROVIDER = "gas_relay"`）**，使用 `MailApp.sendEmail` 原生透過 Google 寄信，僅請求最小權限 `https://www.googleapis.com/auth/script.send_mail`、零個資落地 Google；64 字元 `RELAY_SECRET` 存於 Apps Script Properties 與 Worker Secret `MAIL_API_KEY`，私有 Web App 網址存於 Worker Secret `MAIL_RELAY_URL`，`gas-mail-relay/.clasp.json` 已列入 `.gitignore`。
  - 實測 `POST /api/subscribe`（測試信箱 `a7662888+exttest@gmail.com`，含 `Origin: https://a7662888.github.io`）回傳 **HTTP 200** 與 `Access-Control-Allow-Origin: https://a7662888.github.io` 並成功觸發確認信寄送；測試資料列與限流計數已自遠端 D1 清除。
  - `MAIL_API_KEY`、`MAIL_RELAY_URL`、`DISPATCH_SECRET`、`RATE_LIMIT_SALT` 均已存入 Cloudflare Worker Secrets，未落任何明碼檔或 git 歷史。
  - **額度說明**：目前使用個人 Gmail 免費每日上限 **100 封**；日後訂戶成長並完成自有網域（Domain）DNS 驗證後，僅需將 `MAIL_PROVIDER` 切回 `"resend"`（3,000 封／月）即可無痛升級。
