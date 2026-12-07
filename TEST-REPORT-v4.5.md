# v4.5 測試與交付記錄

日期：2026-12-07（Asia/Taipei）

## 程式與內容檢查

基準為 GitHub main `8d2d93110f54d5def4dc736f07425580ea354085`，不是工作區的舊版 v3.3。已檢查 data.js、engine.js、script.js、style.css、index.html、config.js、leaderboard.js 與原有 Supabase SQL。

新增 save.js 的存檔封裝、格式驗證、Auth REST 登入與更新憑證、雲端讀寫、逾時及版本衝突控制；script.js 統一接上手機與桌面相同入口。保存範圍見 CLOUD-SAVE.md。leaderboard.js 維持原版，通關成績與個人進度分開。

同時修復風險事件首次失敗次數由 undefined 遞增造成 NaN 的問題。既有內容檢查另發現救援管理題未標記風險分類、部分安全回饋過短；已補上分類與具體原因，未更換題目答案、配音或美術。

## 單元與遊戲回歸

以下共 **66 項通過，0 項失敗**：

```text
node --test tests/save.test.cjs tests/engine.test.cjs tests/leaderboard.test.cjs tests/render.test.cjs
57 / 57 passed

node --test --test-name-pattern="school|mountain|sea|未解完|完整三場|選項順序" tests/reasoning.test.cjs
9 / 9 passed
```

涵蓋完整狀態往返、離線時間不計入、技能剩餘時間、六事件第二階段接續、失敗次數、結局去重及50筆上限、損壞資料拒絕、手機與電腦同帳號存讀、另一帳號隔離、舊裝置衝突、斷線停止上傳、重載登入、登出憑證清除、並行存讀防護，以及原有結局、技能、NPC、主線推理、碰撞、繪圖與排行榜測試。

render.test.cjs 的舊假 DOM 已補 dataset 與存檔模組環境，保持原本四場景繪圖與鍵盤／點地移動檢查。

本次沒有重新執行音檔波形與圖片檔案完整性檢查；舊工作區含 OneDrive 未下載的檔案，原素材下載亦未成功。本次沒有變更這些素材。不能把上述66項說成完整美術／音效測試。

## 手機與電腦瀏覽器整合

以 Edge headless 執行 `tests/browser-save-check.cjs`：

- 桌面 1440×1000、手機 390×844。
- 同帳號：手機存檔後，電腦可載入角色、場景、NPC、道具與事件第二階段的勾選。
- 較舊裝置寫入被擋下，新版體力與進度保留。
- 登出換另一學生，畫面進度清空且不取得前一帳號存檔。
- 重新整理後恢復登入，能手動讀回雲端。
- 手機沒有水平溢出，沒有頁面 JavaScript 例外。

**全部通過。** 此測試使用模擬 Auth/Data API 與替代圖片，正式資料庫寫入次數為0；它驗證狀態與操作流程，不代表實機音效、美術顯示或正式 RLS 已驗收。執行此腳本需要安裝 Playwright 及 Edge；單元測試不需要額外套件。

## Supabase 檢查與待辦

遊戲設定指向 `tbndfsjegnrignnigmmm`。連接工具對此正式專案回覆沒有權限；可見的其他專案未修改。沒有建立或啟動新專案，沒有執行正式 SQL，沒有改 Auth、排行榜、付費方案或其他專案。

supabase-cloud-save.sql 是 **待執行 SQL**。已檢查它使用新表、RLS 擁有者條件、SECURITY INVOKER、撤銷 anon/PUBLIC 權限與原子版本檢查。沒有可用的正式資料庫權限，故 SQL 實際執行、真實 JWT 跨帳號存取拒絕、Auth 寄信設定，以及真實雙裝置讀寫仍待管理者依 CLOUD-SAVE.md 驗收。

## 部署

所有網站程式使用 v4.5 的快取版本參數載入新版存檔功能。GitHub 提交與 Pages 部署是否完成，以實際 GitHub 提交及 Actions 結果為準。資料庫尚未啟用時，介面會顯示錯誤與本分頁備援，不會宣稱雲端儲存成功。
