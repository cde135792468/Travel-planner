# V2.2 獨立雲端驗收

## 部署範圍

- 開發分支 `feature/v2.2-cloud-sync` 的 Vercel Preview 保留 IndexedDB 模擬會員。
- 真實測試分支 `feature/v22-staging` 使用獨立專案 `fueewsqdteevgxkdqrpd`。只在 Vercel Preview 測試。此分支的建置產物不得合併回開發或正式分支。
- [真實預覽](https://travel-planner-git-feature-v22-staging-cde135792468.vercel.app/) 可能要求 Vercel 團隊登入。先在同一瀏覽器完成預覽授權，再測驗證信。

## 資料庫

1. 在測試專案核對遷移紀錄。既有專案已套用 `20261217134951_v22_staging_workspace_and_owner_policies`，勿重跑。只有全新的空白測試專案需要以受信任的資料表擁有者執行 [review/staging.sql](review/staging.sql)。此腳本包含測試專用的空白 trips 表，不可用於正式專案。
2. 確認 workspace_sync 和 trips 已啟用 RLS。authenticated 只能直接讀自己的工作區，單趟備份僅允許本人新增及讀取。anon 無權存取兩表。
3. 工作區寫入只走 workspace_compare_swap。此 SECURITY DEFINER 函式固定空 search_path，先核對 auth.uid() 與 p_owner，再使用版本條件原子更新。不可移除身分檢查、開放匿名執行或恢復直接寫入。安全掃描會提示已登入角色能執行此函式，須逐次審核權限。
4. 使用兩個測試帳號，確認直接 POST、PATCH 和跨會員 RPC 回傳 403，讀取他人資料回傳空集合。兩個工作階段以同一版本寫入時只允許一方成功，舊版本回傳 null。僅使用虛構旅程。

## 前端與 Auth

1. 從開發分支執行下列命令，輸出目錄必須尚未存在。公開金鑰取自同一測試專案的 API Keys，僅使用 sb_publishable_ 開頭的值。不要提供密碼、管理權杖、service_role 或 SMTP 金鑰。

```sh
export STAGING_PROJECT_REF=fueewsqdteevgxkdqrpd
export STAGING_PUBLISHABLE_KEY='<測試專案的公開金鑰>'
python tests/build_staging.py ../v22-staging-output
```

2. 在測試分支同步開發版原始碼與測試，將輸出的 index.html、map.js 和 api/places.js 放在對應路徑，正常推送至測試分支。Vercel 使用根目錄靜態檔和 api 函式。核對頁面顯示「真實雲端測試環境」，網路請求只使用測試專案。環境變數在建置時使用，部署後修改變數必須重建。
3. 在測試專案的 Authentication → URL Configuration，將 Site URL 設為下方完整網址，並將同一網址加入 Redirect URLs。保留結尾斜線，不使用萬用字元。

   `https://travel-planner-git-feature-v22-staging-cde135792468.vercel.app/`

4. 確認 Email 登入與 Confirm email 已啟用。內建郵件服務有收件人和頻率限制。使用獲授權的團隊信箱，不變更 SMTP 或方案。以新寄出的驗證信和重設信確認回到測試站，重設後用新密碼重新登入。若回到 localhost，檢查上一步與實際分支別名。不要分享含權杖的連結。
5. 執行 .github/workflows/v22-check.yml 中的完整測試。SDK 測試攔截 HTTP，不能取代真實寄信與跨裝置驗收。手機驗收時登出後立即檢查登入與忘記密碼按鈕，登出完成後再點忘記密碼，確認只出現一次成功提示。

## 密碼重設驗收

- 在同一個 Safari 一般瀏覽工作階段先授權固定分支網址。使用最新版本頁面寄信，勿在不同瀏覽器、App 內建瀏覽器或另一個部署網址開啟。PKCE 驗證需要原瀏覽器保存的驗證資料。註冊驗證也請使用同一瀏覽器。
- 點最新信件一次。若郵件程式先開預覽，請先檢查該分頁。已建立的重設工作階段在同瀏覽器重新整理時可繼續，完成後須以新密碼重新登入驗證。60 秒為前端冷卻時間，服務端另有寄信額度限制。
- 若需避免掃描或轉址，經管理員核准後，只在測試專案 Authentication 的 Reset Password 郵件範本中以「請回到旅途輸入重設驗證碼 {{ .Token }}」取代原本的連結，移除所有 ConfirmationURL。先保留原範本以便復原。此變更會影響整個測試專案的重設信，無須更改 SMTP。收到新信後在原頁輸入電子郵件與驗證碼，不再點擊連結。
- 自訂 token_hash 只在明確按下確認後驗證，建議放在 fragment 並先完成預覽授權。不要把驗證網址、驗證碼、HAR 或憑證截圖貼到回報中。
