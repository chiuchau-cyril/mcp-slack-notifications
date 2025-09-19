# Claude Code Slack 任務完成通知規則

## 核心原則
當任務真正完成時，自動發送 Slack 通知，讓用戶及時了解執行結果。

## 觸發條件

### ✅ 應該觸發通知的情況
- 長時間任務完成（超過 2 分鐘的操作）
- 編譯/建構過程完成
- 測試執行完成  
- 代碼部署完成
- 文件處理/轉換完成
- 發生錯誤或異常
- 背景進程完成

### ⚠️ 需要立即通知的情況（用戶操作需求）
- 命令等待用戶確認（出現 "proceed", "continue", "confirm" 等）
- 等待 y/N 或其他用戶輸入
- 等待密碼或認證
- 任何需要用戶回來操作的情況

### ❌ 不應觸發通知的情況
- 命令仍在正常執行中（沒有等待輸入）
- 簡單的查詢命令（ls, cat, pwd 等）
- 短時間內就能完成的操作

## 完成判斷標準

### 真正完成的標誌
- 命令返回明確的 exit code
- 顯示完成關鍵字：`completed`, `finished`, `done`, `success`, `failed`
- 新的命令提示符出現
- 背景任務狀態變為 `completed` 或 `failed`
- 編譯顯示 `Compiled successfully` 或類似訊息

### 等待狀態的標誌（立即觸發通知）
- 出現問句：`Do you want to...?`, `Continue?`, `Proceed?`
- 提示輸入：`Enter password:`, `Username:`, `Please confirm:`
- 選擇提示：`(y/N)`, `[Y/n]`, `Select option:`

## 通知類型和工具選擇

### 🎉 成功通知 - `slack_task_completion_notification`
```javascript
{
  "status": "success",
  "taskType": "任務類型 (Build, Deploy, Test 等)",
  "duration": "執行時間",
  "summary": "結果摘要",
  "url": "相關連結 (可選)",
  "channel": "#development"
}
```

### ❌ 錯誤通知 - `slack_task_completion_notification`
```javascript
{
  "status": "error", 
  "taskType": "任務類型",
  "duration": "執行時間",
  "summary": "錯誤說明",
  "channel": "#alerts"
}
```

### ⚠️ 需要操作通知 - `send_slack_notification`
```javascript
{
  "title": "⚠️ 需要你的確認",
  "message": "等待的操作類型\\n請回來繼續操作",
  "channel": "#claude-notifications",
  "color": "warning",
  "priority": "urgent"
}
```

### 📢 警告通知 - `slack_task_completion_notification`
```javascript
{
  "status": "warning",
  "taskType": "任務類型", 
  "summary": "警告內容",
  "channel": "#development"
}
```

## Slack 頻道策略

### 頻道分配
- **#development**: 開發相關的成功/警告通知
- **#alerts**: 錯誤和緊急情況
- **#claude-notifications**: 用戶操作需求
- **#builds**: 編譯和部署結果
- **#tests**: 測試執行結果

### 動態頻道選擇
```javascript
// 根據任務類型選擇頻道
const channelMap = {
  "Build": "#builds",
  "Test": "#tests", 
  "Deploy": "#alerts",
  "Error": "#alerts",
  "User Input": "#claude-notifications"
};
```

## 具體場景範例

### 開發任務
- `npm install` 完成 → `slack_task_completion_notification` + #development
- `npm run build` 完成 → `slack_task_completion_notification` + #builds
- `git push` 完成 → `slack_task_completion_notification` + #development
- 測試套件執行完成 → `slack_task_completion_notification` + #tests

### 文件操作
- 大型文件處理完成 → `slack_task_completion_notification` + #development
- 批量轉換完成 → `slack_task_completion_notification` + #development
- 備份/同步完成 → `slack_task_completion_notification` + #development

### 系統任務
- 服務啟動完成 → `slack_task_completion_notification` + #development
- 資料庫遷移完成 → `slack_task_completion_notification` + #alerts
- 部署流程完成 → `slack_task_completion_notification` + #alerts

### 用戶輸入需求
- 等待確認 → `send_slack_notification` + urgent priority + #claude-notifications
- 密碼提示 → `send_slack_notification` + urgent priority + #claude-notifications

## 通知內容結構

### 必要元素
- 📝 任務類型（build, test, deploy 等）
- ⏱️ 執行時間（如果超過 1 分鐘）
- ✅/❌ 執行結果（成功/失敗）
- 🎯 適當的 Slack 頻道

### 可選元素
- 📊 結果摘要（簡要說明完成的工作）
- 🔗 相關 URL（如 localhost 連結）
- 📈 統計數據（處理的文件數量等）
- 🔧 後續建議（如果有錯誤的修復建議）

## 實施細節

### 時機判斷
1. 觀察命令輸出，尋找完成標誌
2. 確認沒有等待用戶輸入的提示
3. 驗證進程狀態為結束
4. 檢查是否有新的命令提示符

### Slack 配置
- 使用環境變量 `SLACK_WEBHOOK_URL` 設置 webhook
- 可通過 `configure_slack_webhook` 工具動態配置
- 預設頻道可通過 `SLACK_DEFAULT_CHANNEL` 設置

### 錯誤處理
- 如果 Slack webhook 執行失敗，靜默處理，不影響主要任務
- 通知發送失敗時，在控制台輸出簡單提示
- 提供降級機制：Slack 失敗時可考慮本地通知

### 性能考量
- 只在真正需要時發送通知
- 避免通知轟炸（短時間內多個通知）
- 通知內容保持簡潔明瞭
- 使用適當的 Slack 訊息格式以提高可讀性

## 優先級映射

### 任務狀態 → Slack 顏色
- `success` → `good` (綠色)
- `error` → `danger` (紅色)  
- `warning` → `warning` (橙色)
- `info` → `info` (藍色)

### 用戶操作需求 → 緊急程度
- 等待確認 → `urgent` priority + `warning` color
- 密碼輸入 → `urgent` priority + `danger` color
- 選擇選項 → `high` priority + `warning` color

---

## 使用說明

將此規則應用於 Claude Code 後：
1. 我會自動監測任務完成狀態
2. 在適當時機發送 Slack 通知到指定頻道
3. 通知內容包含任務結果、執行時間和相關連結
4. 使用不同顏色和優先級區分不同狀態
5. 支援用戶輸入需求的即時通知

這樣你就可以在 Slack 中及時收到 Claude Code 的任務完成通知，無論你在做什麼都不會錯過重要更新！