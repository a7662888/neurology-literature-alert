# 安全架構與個資保護設計（SECURITY.md）

本文件依據 `web-app-build` 六項開工決定撰寫，記錄「神經前沿｜每日文獻雷達」開放訂閱電子報（日報／週報）之安全邊界與實作基準。

## 六個安全決定

1. **要不要收個資？**
   - 最小蒐集原則：僅蒐集電子報寄送所需之 `email`、訂閱頻率偏好（`daily` / `weekly` / `both`）與同意時間戳記（`consented_at`、`consent_version`）。
   - 不蒐集姓名、電話、身分證號、病歷號或任何健康／醫療個資（不涉及個資法 §6 特種個資）。
2. **資料落在哪？**
   - 前端託管於 GitHub Pages（純靜態）；訂戶資料僅寫入並儲存於獨立的 **Cloudflare Workers + D1 私有資料庫**。
   - 本公開 GitHub repository 永遠不儲存任何訂戶名單、Email 或匯出檔。
3. **誰可以寫入？**
   - 訂閱寫入端點（`POST /api/subscribe`）採公開表單模式，但強制：
     - 台灣個資法 §8 告知與同意勾選（`consent === true`，fail-closed）。
     - Double Opt-in（須點擊確認信內 32-byte 隨機 `verify_token` 才會轉為 `active`，未確認前不寄送日報／週報）。
     - Origin / CORS 白名單、honeypot 欄位檢查與 IP 雜湊限流（每小時最多 5 次）。
   - 群發觸發端點（`POST /api/dispatch`）僅限持有 `DISPATCH_SECRET`（Bearer Token，常數時間比對）的 GitHub Actions 呼叫。
4. **版控裡永遠不放什麼？**
   - `.gitignore` 已排除 `.dev.vars`、`.wrangler/`、`*.sqlite`、`subscribers*`、`exports/`。
   - `MAIL_API_KEY`、`DISPATCH_SECRET`、`RATE_LIMIT_SALT` 一律存於 Cloudflare Workers Secrets 與 GitHub Actions Secrets，絕不寫進程式碼。
5. **對使用者怎麼說？**
   - 訂閱介面清楚揭露蒐集者、目的、類別、期間、地區、對象、當事人權利與不提供之影響（個資法 §8）。
   - 全站與確認信文案不誇稱「端對端加密儲存」，僅誠實說明「透過 HTTPS 加密傳輸，並儲存於獨立私有資料庫，可隨時一鍵退訂並刪除資料」。
6. **上線後誰負責？**
   - 維護者：陳培豪（`a7662888@gmail.com`）。
   - 保存與刪除機制：退訂（`GET/POST /api/unsubscribe` 或信件 `List-Unsubscribe` 一鍵退訂）即自 D1 資料庫**立即硬刪除**該筆訂戶紀錄；未完成 Double Opt-in 之 `pending` 紀錄定期清理。
