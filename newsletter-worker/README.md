# 神經前沿電子報 Cloudflare Workers + D1 部署指南

本 Worker 提供「神經前沿｜每日文獻雷達」的日報與週報訂閱管理（Double Opt-in、個資法 §8 告知同意、頻率偏好調整、一鍵退訂硬刪除）與群發端點，訂戶 Email 僅存於私有 D1 資料庫，不進公開 GitHub repo。

## 部署步驟（請於本機終端機親自執行）

1. **登入 Cloudflare**
   ```powershell
   cd D:\secondbrain\Codex\neurology-literature-alert\newsletter-worker
   wrangler login
   ```
2. **建立 D1 資料庫並初始化 Schema**
   ```powershell
   wrangler d1 create neurology-newsletter-db
   # 將輸出中的 database_id 填入 wrangler.toml 的 database_id
   wrangler d1 execute neurology-newsletter-db --remote --file=./schema.sql
   ```
3. **設定 Secrets（不會寫入檔案）**
   - `MAIL_API_KEY`：Resend（預設）或 Brevo API 金鑰
   - `DISPATCH_SECRET`：自訂長隨機字串（同時填入 GitHub Repo Secrets `NEWSLETTER_DISPATCH_SECRET`）
   - `RATE_LIMIT_SALT`：自訂長隨機字串
   ```powershell
   wrangler secret put MAIL_API_KEY
   wrangler secret put DISPATCH_SECRET
   wrangler secret put RATE_LIMIT_SALT
   ```
   > 若已驗證自有網域寄件人，請同步更新 `wrangler.toml` 的 `MAIL_FROM`。
4. **部署 Worker**
   ```powershell
   wrangler deploy
   ```
   部署完成後會取得 `https://neurology-newsletter-api.mmhneuro4139.workers.dev`。
5. **啟用前端與 GitHub Actions**
   - 在 `index.html` 的 `<section id="subscribe" data-endpoint="...">`（或 `app.js` `NEWSLETTER_API_BASE`）填入上述 Worker URL 並 push `main`。
   - 在 GitHub Repo `Settings → Secrets and variables → Actions` 新增：
     - `NEWSLETTER_DISPATCH_URL` = `https://neurology-newsletter-api.mmhneuro4139.workers.dev`
     - `NEWSLETTER_DISPATCH_SECRET` = 與步驟 3 相同的隨機字串

## 派送結果判讀

- `no_eligible_recipients`：沒有符合當期頻率且已驗證的訂戶；不記為完成。驗證仍採雙重確認，不能代訂戶啟用。
- 歷史的寄出 0、失敗 0 紀錄代表沒有嘗試寄信；只有例行流程再次提出該期且有合資格訂戶時才重新處理，不會掃描或補寄全部舊期。
- `dispatch_claimed`：已有執行權被取得；若長時間未完成，請核對寄信服務紀錄，勿直接重發。資料列 `sent_count=-1` 代表未確認結果，非成功。
- 有失敗的既往派送不自動重發，以免收件人收到重複信。先查寄信服務紀錄，再個別處理。
