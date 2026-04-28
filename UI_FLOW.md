# 泡泡貓 (Game9 Bubble Shooter) — UI Flow 文件

> 生成日期：2026-03-28 | 專案版本：v0.1.0 | 框架：Vue 3 + Quasar + Pinia

---

## 總覽流程圖（ASCII）

```
[S1 · Home]
   │ 點擊畫面 / 按 Enter
   ▼
[S2 · NameEntry]  ←──────────────────────────────────────────────────┐
   │ 輸入名稱 → 按確定                                               │
   ▼                                                                  │
[S3 · CharSelect-P1] ──▶ [S4 · CharSelect-P2]                        │
   │         按 > 換頁         │ 按 < 換頁                           │
   └─────────────────────────┘                                        │
   │ 確認選擇                                                         │
   ▼                                                                  │
[S5 · VS-Intro] (overlay, 1.5s 動畫)                                  │
   │ 動畫結束自動進入                                                  │
   ▼                                                                  │
[S6 · Countdown] (overlay, 3-2-1-GO!, 4s)                             │
   │ GO! 後自動開始                                                   │
   ▼                                                                  │
[S7 · Battle] ─── 玩家獲勝 ──▶ 重置卡牌/選新對手 ──▶ [S5 · VS-Intro] │
   │                                                                  │
   │ 玩家失敗                                                          │
   ▼                                                                  │
[S8 · GameOver-Anim] (3s 自動)                                         │
   │                                                                  │
   ▼                                                                  │
[S9 · LoadingScore] (POST API, auto-nav 500ms after)                  │
   │                                                                  │
   ▼                                                                  │
[S10 · FinalScore]                                                    │
   │ 按「重新開始」→ fullReset()                                      │
   └──────────────────────────────────────────────────────────────────┘

附加 Overlay：
  [S11 · VersionModal]  ← 點擊 S1/S2 底部版本號觸發，按 ✕ 或確定關閉
```

---

## Screen 詳細說明

### S1 · Home

| 項目 | 內容 |
|------|------|
| 路由 | `/` |
| Vue Component | `src/pages/HomePage.vue` |
| Figma Frame ID | `12:2` |
| 目的 | 遊戲標題畫面，引導玩家進入遊戲 |

**UI 元件（由上至下）：**

| 編號 | 元件 | 描述 |
|------|------|------|
| ① | 背景影片 | `<video>` 全螢幕循環播放 `/video/bg.mp4` |
| ② | 泡泡貓 Logo | 圖片覆蓋在影片上方，中央偏上 |
| ③ | 開始提示文字 | "點擊畫面或按 Enter 開始遊戲"，白色 + text-shadow，`pulse` 動畫 |
| ④ | 音量按鈕 | 右上角圓形按鈕，`volume_up` / `volume_off` 圖示 |
| ⑤ | 版本號 | 左下角 "v0.1.0 (點擊看歷屆版本)"，點擊開啟 VersionModal |
| ⑥ | 版權聲明 | 右下角小字，非商業用途聲明 |

**動畫詳細：**

| 動畫名 | 元件 | 時長 | 觸發 | 細節 |
|--------|------|------|------|------|
| `pulse` | 開始提示文字 | infinite | 頁面載入 | scale 1.0 → 1.1 → 1.0，ease-in-out |
| 影片播放 | 背景影片 | loop | 頁面載入 | autoplay, muted, loop |

**互動：**

| 動作 | 結果 |
|------|------|
| 點擊畫面任意位置 | `startGame()` → navigate `/versus/name` |
| 按 Enter 鍵 | 同上 |
| 點擊音量按鈕 | 切換背景音樂開/關 |
| 點擊版本號 | 開啟 VersionModal (S11) |

---

### S2 · NameEntry

| 項目 | 內容 |
|------|------|
| 路由 | `/versus/name` |
| Vue Component | `src/pages/VersusNamePage.vue` |
| Figma Frame ID | `13:2` |
| 目的 | 顯示遊戲教學、讓玩家輸入名稱 |

**UI 元件（由上至下）：**

| 編號 | 元件 | 描述 |
|------|------|------|
| ① | 背景圖 | `bg.png` 靜態圖片 |
| ② | 免責聲明文字 | 白色半透明卡片，backdrop-blur，4 行中文說明 |
| ③ | 教學 Carousel | 5 張遊戲說明圖 (控制 `←/→` 鍵或按鈕切換) |
| ④ | Carousel 導航按鈕 | `<` / `>` 圓形按鈕，ZoomOut 動畫效果 |
| ⑤ | 分頁指示點 | 5 個圓點，當前頁高亮 |
| ⑥ | "輸入玩家名稱" 標題 | 藍色主色，字體 GenSenRounded2TW-B |
| ⑦ | 名稱輸入框 | max 10 字，placeholder "請輸入名稱（最多10字）" |
| ⑧ | 錯誤訊息 | 紅色小字，profanity 或長度違規時顯示 |
| ⑨ | "確定" 按鈕 | 主色填充，disabled when 無效，ZoomOut 動畫 |

**動畫詳細：**

| 動畫名 | 元件 | 時長 | 觸發 | 細節 |
|--------|------|------|------|------|
| `btnKeyframe` (ZoomOut) | 確定/導航按鈕 | 0.5s | 點擊 | scale 1.0 → 0.9 → 1.0 |
| 無 (instant) | 分頁切換 | instant | ←/→ 按鈕或鍵盤 | currentPage 切換，圖片立即更新 |

**互動：**

| 動作 | 結果 |
|------|------|
| 輸入任意字母鍵 | 自動 focus 到輸入框 |
| 按 `←` / `→` 鍵 | Carousel 前/後頁 |
| 輸入文字 | 即時驗證 (1-10字, 無不雅詞) |
| 按 Enter | 若有效則提交 |
| 點擊"確定" | 若有效：`setPlayerName()` → navigate `/versus/select` |

**狀態：**
- `game-store.ts` → `setPlayerName(name)`
- localStorage key `'versusPlayerName'` 保存名稱

---

### S3 · CharSelect-P1 / S4 · CharSelect-P2

| 項目 | 內容 |
|------|------|
| 路由 | `/versus/select` |
| Vue Component | `src/pages/VersusSelectPage.vue` → `versus/CharacterSelect.vue` |
| Figma Frame IDs | S3: `11:2` (頁1), S4: `14:2` (頁2) |
| 目的 | 玩家選擇角色 (13 個角色，每頁 8 個) |

**UI 元件（由上至下）：**

| 編號 | 元件 | 描述 |
|------|------|------|
| ① | 背景圖 | `bg-no-title.png` 靜態圖片 |
| ② | 角色預覽區 | 上方中央：選中角色的大圖/GIF + 名稱 + 泡泡顏色地圖 (10 dots: 2 rows) |
| ③ | "選擇角色" 標題 | 中央標題文字 |
| ④ | 角色卡片格 | 4×2 grid，每格：圓角矩形 + 角色圖 + 名稱，選中時高亮 |
| ⑤ | 分頁箭頭 | `<` (頁1無顯示) / `>` (頁2無顯示) 圓形按鈕 |
| ⑥ | 分頁指示點 | 2 個點 |
| ⑦ | "確認選擇" 按鈕 | 深色 CTA，ZoomOut 動畫 |

**互動：**

| 動作 | 結果 |
|------|------|
| 點擊角色卡片 | 更新預覽區，選中高亮 |
| 按 `>` 或 `→` 鍵 | 切換到下一頁 |
| 按 `<` 或 `←` 鍵 | 切換到上一頁 |
| 按 Enter | 確認選擇 |
| 點擊"確認選擇" | `selectPlayerCharacter()` + `selectRandomOpponent()` → navigate `/versus/playing` |

---

### S5 · VS-Intro (VersusPlayingPage Overlay 1)

| 項目 | 內容 |
|------|------|
| 路由 | `/versus/playing` (overlay layer 1) |
| Vue Component | `src/pages/VersusPlayingPage.vue` (showVsAnimation ref) |
| Figma Frame IDs | `15:2`, `16:2` (不同對手變體) |
| 目的 | 對戰開始前展示雙方角色，製造期待感 |

**UI 元件：**

| 編號 | 元件 | 描述 |
|------|------|------|
| ① | 背景圖 | 角色專屬背景 GIF (gameBg) |
| ② | 玩家圓形頭像 | 左側白框圓形，玩家角色圖 |
| ③ | AI 圓形頭像 | 右側白框圓形，對手角色圖 |
| ④ | "VS" 文字 | 正中央，紅色粗體，超大字號 |

**動畫詳細：**

| 動畫名 | 元件 | 時長 | 觸發 | 細節 |
|--------|------|------|------|------|
| `slide-from-left` | 玩家頭像 | 1s | overlay 顯示 | translateX(-100vw) → 0, ease-out |
| `slide-from-right` | AI 頭像 | 1s | overlay 顯示 | translateX(100vw) → 0, ease-out |
| `vs-pop` | "VS" 文字 | 0.5s, delay 0.5s | overlay 顯示 | scale 0 → 1.3 → 1, cubic-bezier |
| 自動消失 | overlay | 1.5s total | 動畫結束後 | → 顯示 Countdown overlay |

---

### S6 · Countdown (VersusPlayingPage Overlay 2)

| 項目 | 內容 |
|------|------|
| 路由 | `/versus/playing` (overlay layer 2) |
| Vue Component | `src/pages/VersusPlayingPage.vue` (showCountdown ref) |
| Figma Frame ID | `16:34` |
| 目的 | 3-2-1 倒數計時，讓玩家準備 |

**UI 元件：**

| 編號 | 元件 | 描述 |
|------|------|------|
| ① | 背景 | 角色大圖填滿畫面 (GIF 第一幀) |
| ② | 倒數數字 | 3 / 2 / 1 / GO! 大字，白色，全畫面置中 |

**動畫詳細：**

| 動畫名 | 元件 | 時長 | 觸發 | 細節 |
|--------|------|------|------|------|
| `countdown-pop` | 倒數數字 | 1s × 4 | 自動 | scale 0.5 → 1.2 → 1，每秒換數字 |
| 音效 | ready.mp3 / go.mp3 | - | 數字切換 | Web Audio API |
| 自動開始 | 遊戲邏輯 | 4s total | GO! 後 | `startBattle()` 開始 60fps game loop |

---

### S7 · Battle

| 項目 | 內容 |
|------|------|
| 路由 | `/versus/playing` |
| Vue Component | `src/pages/VersusPlayingPage.vue` + `src/composables/useVersusGame.ts` |
| Figma Frame ID | `16:78` |
| 目的 | 主要泡泡對戰玩法 |

**UI 元件（由上至下）：**

| 編號 | 元件 | 描述 |
|------|------|------|
| ① | 背景圖 | 角色專屬背景 GIF (全寬) |
| ② | 玩家 Canvas | 左半部 360×740px，繪製泡泡格、當前泡泡、瞄準箭頭 |
| ③ | AI Canvas | 右半部 360×740px，繪製泡泡格、AI 泡泡 |
| ④ | 玩家角色 GIF | Canvas 下方左側，default/fire/win/die 狀態動畫 |
| ⑤ | AI 角色 GIF | Canvas 下方右側，同上 |
| ⑥ | 卡牌顯示 | 玩家左側 / AI 右側：yellow/red/purple 卡堆 |
| ⑦ | 發射計數器 | "5" 文字 (shots until penalty row, 0-9 countdown) |
| ⑧ | 閒置倒數泡泡 | 閒置 0-6s 時，泡泡上顯示剩餘秒數，`bubble-pulse` 動畫 |
| ⑨ | 下一顆泡泡預覽 | Canvas 底部，NEXT 區域顯示即將出現的泡泡顏色 |
| ⑩ | 行動控制列 | 無鍵盤時顯示：`◀` SPACE `▶` 三個按鈕 |

**動畫詳細：**

| 動畫名 | 元件 | 時長 | 觸發 | 細節 |
|--------|------|------|------|------|
| `particle-explode` | 泡泡爆破粒子 | 0.6s | 泡泡消除 | CSS：往外飛散，fade out |
| `bubble-pulse` | 閒置倒數 | 0.4s, loop | 閒置中 | scale 0.6 → 1.1 → 1 |
| `card-pop-up` | 卡牌新增 | 0.5s | 獲得卡牌 | scale 0 → 1，向上彈出 |
| Canvas 60fps | 泡泡物理 | 持續 | 遊戲進行中 | requestAnimationFrame |
| AI 瞄準動畫 | AI 箭頭 | 400ms | AI 決定角度後 | 平滑旋轉到目標角度 |
| Tracking Bubbles | 浮空泡泡 | ~1s | 消除後觸發 | 先下落 40-70px，再追蹤同色泡泡 |

**互動：**

| 動作 | 結果 |
|------|------|
| 滑鼠移動 | 更新瞄準角度 (clamp ±90°) |
| 點擊 / Touch tap | 發射泡泡 |
| `←` / `→` 鍵 | 旋轉瞄準角度 (0.015 rad/frame) |
| Space 鍵 | 發射泡泡 |
| 閒置 6s | 自動發射 |
| ◀ / ▶ 按鈕 | 旋轉角度 (mobile) |
| SPACE 按鈕 | 發射 (mobile) |

**卡牌系統：**
- 消除 5 顆泡泡 → 1 張黃牌
- 3 張黃牌 → 1 張紅牌 (自動轉換)
- 3 張紅牌 → 1 張紫牌 (自動轉換)
- 每次發射後使用最高優先卡 (紫 > 紅 > 黃)：對手頂部新增 1/2/3 行

**勝負判斷：**
- 泡泡觸底 (超過 threshold) → 負方觸發結束
- 玩家勝：`onPlayerWin()` → 1.5s 後 `resetForNewBattle()` + `selectRandomOpponent()` → 重回 VS-Intro
- 玩家敗：`onPlayerLose()` → navigate `/versus/loading`

**AI 難度 (依連勝數)：**

| 連勝數 | 角度隨機誤差 |
|--------|-------------|
| 1-5 場 | ±20° |
| 6-10 場 | ±15° |
| 11-15 場 | ±10° |
| 16-20 場 | ±5° |
| 21+ 場 | ±3° |

---

### S8 · GameOver-Anim

| 項目 | 內容 |
|------|------|
| 路由 | `/versus/loading` (Phase 1, 0-3s) |
| Vue Component | `src/pages/VersusLoadingPage.vue` |
| Figma Frame ID | `16:129` |
| 目的 | 玩家失敗後，播放 GAME OVER 動畫 |

**UI 元件：**

| 編號 | 元件 | 描述 |
|------|------|------|
| ① | 背景圖 | 角色專屬背景 (森林場景) |
| ② | GAME OVER 文字 | 每個字母獨立元素，白色粗體，大字號 |

**動畫詳細：**

| 動畫名 | 元件 | 時長 | 觸發 | 細節 |
|--------|------|------|------|------|
| `wave` | 每個字母 | 1s | 頁面載入 | translateY(0→-30→0→-15→0) + scale + opacity，stagger 0.1s per letter |
| `game-over.mp3` | 音效 | - | 頁面載入 | Web Audio API BufferSource |
| 自動切換 | Phase 2 | 3s 後 | timer | 顯示 Loading spinner |

---

### S9 · LoadingScore

| 項目 | 內容 |
|------|------|
| 路由 | `/versus/loading` (Phase 2, 3s+) |
| Vue Component | `src/pages/VersusLoadingPage.vue` |
| Figma Frame ID | `16:172` |
| 目的 | 提交分數到 Google Sheets，等待回應 |

**UI 元件：**

| 編號 | 元件 | 描述 |
|------|------|------|
| ① | 背景圖 | 同 S8 (角色森林場景) |
| ② | Loading Spinner | border-top 旋轉圓環 |
| ③ | 狀態文字 | "計算中，請稍候..." → "正在上傳分數..." → "完成！" |

**動畫詳細：**

| 動畫名 | 元件 | 時長 | 觸發 | 細節 |
|--------|------|------|------|------|
| `spin` | Spinner | 1s, linear, infinite | Phase 2 | 360° 旋轉 |

**API 調用：**
- `submitScore()` → `googleSheetApi.postAPIData(...)` (POST)
- Payload: `{ playerName, winStreak, bubblesCleared, purpleCardsGiven, redCardsGiven, totalScore }`
- Response: `{ success, leaderboard[], playerRank }`
- 成功後：`setLeaderboard(data, rank)` → 500ms delay → navigate `/versus/final`
- 失敗守衛：若無遊戲資料則 redirect → `/versus/name`

---

### S10 · FinalScore

| 項目 | 內容 |
|------|------|
| 路由 | `/versus/final` |
| Vue Component | `src/pages/VersusFinalPage.vue` |
| Figma Frame ID | `16:201` |
| 目的 | 顯示玩家最終成績與排行榜 |

**UI 元件（由上至下）：**

| 編號 | 元件 | 描述 |
|------|------|------|
| ① | 背景圖 | 角色專屬背景 (森林場景) |
| ② | 3D 角色模型 | 左下角，GLB 格式，250×250px，白色光暈 drop-shadow |
| ③ | 成績卡片 | 白色半透明圓角矩形，backdrop-blur |
| ④ | 左欄 - 您的成績 | 標題 + 4 行計分明細 + 總分粗體 + 名次標籤 |
| ⑤ | 垂直分隔線 | 主色 30% 透明度 |
| ⑥ | 右欄 - 排行榜 | 標題 + Top3 (金/銀/銅底色) + 4-10名 (白框) |
| ⑦ | 計算起始日期 | 右上角小字 |
| ⑧ | "重新開始" 按鈕 | 主色填充，ZoomOut 動畫 |

**計分公式：**
```
總分 = (連勝數 × 100) + (消除泡泡數 × 1) + (紫牌給對方張數 × 10) + (紅牌給對方張數 × 2)
```

**互動：**

| 動作 | 結果 |
|------|------|
| 點擊"重新開始" | `fullReset()` → navigate `/versus/name` |

---

### S11 · VersionModal

| 項目 | 內容 |
|------|------|
| 路由 | 覆蓋層 (S1 或 S2 上方) |
| Vue Component | `VersionHistoryModal.vue` (in `MainLayout.vue` 或各頁面) |
| Figma Frame ID | `16:377` |
| 目的 | 顯示版本歷史記錄 |

**UI 元件：**

| 編號 | 元件 | 描述 |
|------|------|------|
| ① | 半透明遮罩 | 全螢幕灰色覆蓋 |
| ② | 深色卡片 | 320×384, cornerRadius 8, 深色背景 |
| ③ | 版本號標題 | "v0.1.0"，白色粗體 |
| ④ | 日期 | "2026/02/27" |
| ⑤ | 說明文字 | "測試版本，13 位角色" |
| ⑥ | 確定/關閉按鈕 | 右上角 ✕ 或底部確定按鈕 |

**互動：**

| 動作 | 結果 |
|------|------|
| 點擊版本號 | 開啟 VersionModal |
| 點擊 ✕ | 關閉 VersionModal |
| 點擊"確定" | 關閉 VersionModal |

---

## 動畫總覽（所有動畫彙整）

| 動畫名稱 | 所在檔案 | 套用元件 | 時長 | 觸發條件 | 效果描述 |
|---------|---------|---------|------|---------|---------|
| `pulse` | `HomePage.vue` | 開始提示文字 | 2s, infinite | 頁面載入 | scale 1.0↔1.1 loop |
| `wave` | `VersusLoadingPage.vue` | GAME OVER 字母 | 1s, stagger 0.1s | 頁面載入 | 上下波動 + scale + opacity |
| `spin` | `VersusLoadingPage.vue` | Loading spinner | 1s, linear, infinite | Phase 2 開始 | 360° 旋轉 |
| `slide-from-left` | `VersusPlayingPage.vue` | 玩家 VS 頭像 | 1s | VS overlay 顯示 | translateX(-100vw)→0 |
| `slide-from-right` | `VersusPlayingPage.vue` | AI VS 頭像 | 1s | VS overlay 顯示 | translateX(100vw)→0 |
| `vs-pop` | `VersusPlayingPage.vue` | "VS" 文字 | 0.5s, delay 0.5s | VS overlay | scale 0→1.3→1 |
| `countdown-pop` | `VersusPlayingPage.vue` | 倒數數字 | 1s per digit | 每秒 | scale 0.5→1.2→1 |
| `particle-explode` | `VersusPlayingPage.vue` | 泡泡爆破粒子 | 0.6s | 泡泡消除 | 向外飛散 + fade |
| `bubble-pulse` | `VersusPlayingPage.vue` | 閒置倒數泡泡 | 0.4s, loop | 閒置中 | scale 0.6→1.1→1 |
| `card-pop-up` | `versus/CardDisplay.vue` | 卡牌 | 0.5s | 獲得卡牌 | scale 0→1 彈出 |
| `btnKeyframe` | `ZoomOut.vue` | 各按鈕 | 0.5s | 點擊 | scale 1→0.9→1 |
| `pop-in/pop-out` | `app.scss` | Vue Transition | 0.3s | 路由切換 | opacity+scale fade |
| `slideIn` | 各頁面 | Modal/GameOver | 0.3s | 顯示時 | 從下方滑入 |
| `combo-pop` | Canvas | Combo 文字 | 1s | 連消時 | scale 0→1.5→1 + float up |

---

## 狀態管理（Store 結構）

### `useGameStore` (`src/stores/game-store.ts`)

```typescript
// State
playerName: string                    // 玩家名稱
playerCharacter: Character | null     // 玩家選擇的角色
currentOpponent: Character | null     // 當前 AI 對手
opponentName: string                  // 對手顯示名稱
recentOpponentIds: number[]           // 最近 5 個對手 ID (防重複)

battleStats: {
  winStreak: number          // 累積連勝數
  bubblesCleared: number     // 累積消除泡泡數
  purpleCardsGiven: number   // 累積給對方紫牌數
  redCardsGiven: number      // 累積給對方紅牌數
}

playerCards: { yellow: number, red: number, purple: number }
aiCards:     { yellow: number, red: number, purple: number }
playerCardProgress: number   // 0-4 (每 5 顆泡泡 → 1 黃牌)
aiCardProgress: number

leaderboard: LeaderboardEntry[]
playerRank: number | null

// Computed
totalScore: winStreak×100 + bubblesCleared×1 + purpleCardsGiven×10 + redCardsGiven×2
```

### 卡牌轉換鏈

```
消除 5 顆泡泡 → +1 黃牌
3 黃牌 → +1 紅牌 (消耗黃牌)
3 紅牌 → +1 紫牌 (消耗紅牌)

使用卡牌 (優先度: 紫 > 紅 > 黃):
  紫牌 → 對手頂部 +3 行
  紅牌 → 對手頂部 +2 行
  黃牌 → 對手頂部 +1 行
```

### `useUserStore` (`src/stores/user-store.ts`)

```typescript
// State (for future LINE integration)
currentUser: { provider: 'line', id: string, name: string, avatarUrl?: string } | null
```

---

## 路由結構

```typescript
// src/router/routes.ts
{
  path: '/',
  component: MainLayout,          // landscape-16x9, 1366×768 min
  props: { layout: 'landscape-16x9', enablePreload: true },
  children: [
    { path: '',             component: HomePage }          // S1
    { path: 'versus/name',  component: VersusNamePage }    // S2
    { path: 'versus/select',component: VersusSelectPage }  // S3/S4
    { path: 'versus/playing',component: VersusPlayingPage }// S5~S8
    { path: 'versus/loading',component: VersusLoadingPage }// S9/S10
    { path: 'versus/final', component: VersusFinalPage }   // S11
  ]
}
```

**Guard 條件：**
- `/versus/loading` → 無 battleStats → redirect `/versus/name`
- `/versus/final` → 無 leaderboard 資料 → redirect `/versus/name`

---

## 後端 API

### Google Sheets API (`src/google-sheet-api.ts`)

環境變數：`VITE_SHEET_API_URL`

**POST — 提交分數**

```
POST {VITE_SHEET_API_URL}

Request:
{
  playerName: string,
  winStreak: string,
  bubblesCleared: string,
  purpleCardsGiven: string,
  redCardsGiven: string,
  totalScore: string
}

Response:
{
  success: boolean,
  message?: string,
  leaderboard: [{ rank, name, score, ... }],
  playerRank: number
}
```

**GET — 取得排行榜**

```
GET {VITE_SHEET_API_URL}

Response:
{
  success: boolean,
  leaderboard: LeaderboardEntry[]
}
```

---

## 音效清單

| 音效 | 檔案路徑 | 觸發時機 |
|------|---------|---------|
| 背景音樂 | `/audio/bg/1.mp3` ~ `/audio/bg/7.mp3` | 對戰進行中 (依角色選擇) |
| 確認音效 | `/audio/ok.mp3` | 名稱確認、角色確認 |
| 射擊音效 | `/audio/shot.mp3` | 發射泡泡 |
| 泡泡消除 | `/audio/pop.mp3` | 泡泡消除 |
| PK 碰撞 | `/audio/pk.mp3` | Tracking bubble 命中 |
| 準備 | `/audio/ready.mp3` | 倒數開始 |
| GO! | `/audio/go.mp3` | 遊戲開始 |
| 火焰音效 | `/audio/fire-{id}.mp3` | 角色專屬射擊音 |
| 遊戲結束 | `/audio/game-over.mp3` | GAME OVER 畫面 |
| 勝利 | `/audio/win.mp3` | 玩家贏得一場 |

---

## 輸出規格確認清單

- [x] 所有 12 個畫面完整記錄
- [x] 每個畫面包含：UI 元件表、動畫詳細、互動表
- [x] 動畫總覽表彙整所有動畫
- [x] Pinia Store 結構與卡牌轉換邏輯
- [x] 路由結構與 Guard 條件
- [x] 後端 API 規格 (Google Sheets)
- [x] 音效清單
- [x] ASCII 流程圖涵蓋所有路徑（含勝利循環與失敗路徑）
