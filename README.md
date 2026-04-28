# 泡泡貓 — Bobble Cat

> 對戰式泡泡射擊遊戲。玩家對抗具難度遞增的 AI,清除泡泡、累積卡牌將懲罰行送給對手,直到對方滿格 Game Over。包含角色選擇、AI 難度曲線、卡牌升級機制,並接 Google Sheets 排行榜。
>
> 非商業用途,向《Puzzle Bobble》與《貓戰士》致敬,所有版權歸原著作權人所有。

---

## 技術棧

| 類別 | 技術 | 版本 |
|---|---|---|
| 前端框架 | Vue | 3.5.x(Composition API) |
| UI 框架 | Quasar | 2.17.x |
| 語言 | TypeScript | 5.7.x |
| 建構工具 | Vite | 由 `@quasar/app-vite` 管理 |
| 狀態管理 | Pinia | 3.x |
| 樣式 | Tailwind CSS | 3.4.x + SCSS |
| HTTP | Axios | 1.7.x |
| 3D | Three.js | 0.182.x(角色 3D 模型檢視) |
| 觀測 | Sentry / GTM | `@sentry/vue` 10.x / `@gtm-support/vue-gtm` 3.x |
| 部署 | AWS S3 / Cloudflare Pages | Makefile 自動化 |

執行環境:Node.js `24`。

---

## 目錄結構

```
.
├── src/
│   ├── boot/             Quasar boot files (axios / gtm / sentry / vconsole / liff)
│   ├── components/       共用元件 (BgMusicConsent / ResourceLoader / VersionHistoryModal …)
│   ├── composables/      組合式 API
│   │   ├── useBubbleGame.ts     核心泡泡遊戲機制
│   │   ├── useVersusGame.ts     對戰模式控制器
│   │   ├── useResourceLoader.ts 資源預載
│   │   ├── useBgMusic.ts
│   │   └── useSoundEnabled.ts
│   ├── data/
│   │   ├── characters.ts        角色定義與泡泡分布表
│   │   ├── googleAppsScript.ts  Google Sheets API 設定
│   │   └── profanityWords.ts    名稱過濾字典
│   ├── layouts/
│   │   └── MainLayout.vue       統一 Layout(支援多種裝置比例)
│   ├── pages/                   各畫面(Home / Name / Select / Playing / Loading / Final)
│   ├── router/
│   ├── stores/                  Pinia stores (game-store / user-store)
│   ├── services/
│   │   └── infraSdk.ts          Twodot 基礎建設 SDK
│   ├── types/                   TypeScript 型別
│   ├── utils/
│   │   ├── bubbleAI.ts          AI 射擊邏輯與難度
│   │   ├── preloader.ts         資源預載器
│   │   └── soundEffects.ts
│   └── google-sheet-api.ts      Google Sheets 排行榜 API
│
├── public/                      靜態資源(影片、音效、圖片)
├── variables/                   多環境 dotenv
│   ├── .env.example
│   └── parser.ts
├── scripts/                     單次工具腳本 (probe-video / fix-video-loop)
├── quasar.config.ts             Quasar 設定
├── tsconfig.json
├── tailwind.config.js
├── postcss.config.js
├── eslint.config.js
├── Makefile                     部署腳本
├── wrangler.toml                Cloudflare Pages 設定
└── README.md
```

---

## 系統概觀

```
                  ┌─────────────────────┐
                  │  Quasar SPA (Vite)  │
                  │  ─────────────────  │
                  │  16:9 landscape     │
                  │  kiosk layout       │
                  └──────────┬──────────┘
                             │
        ┌────────────────────┼─────────────────────┐
        ▼                    ▼                     ▼
 ┌─────────────┐    ┌────────────────┐    ┌───────────────────┐
 │ useBubble   │    │ useVersusGame  │    │ Pinia game-store  │
 │  Game       │    │  controller    │    │  battles / cards  │
 └─────────────┘    └────────┬───────┘    │  leaderboard      │
                             │            └─────────┬─────────┘
        ┌────────────────────┼──────────────────────┘
        ▼                    ▼                      ▼
 ┌─────────────┐    ┌────────────────┐    ┌───────────────────┐
 │ bubbleAI.ts │    │ Player canvas  │    │ Google Apps Script│
 │ (24+ levels)│    │ + AI canvas    │    │ leaderboard API   │
 └─────────────┘    └────────────────┘    └───────────────────┘
```

兩個 Canvas 同時更新(玩家 / AI),共用 `useBubbleGame` 的物理與碰撞邏輯。`useVersusGame` 統籌 game loop、卡牌結算、與 routing。

---

## 遊戲機制

### 泡泡類型

| 類型 | 顏色 | 效果 |
|---|---|---|
| Normal | 綠 / 黃 / 藍 / 紫 | 連 3 顆同色消除 |
| White | 白 | 消除所有同色泡泡 |
| Red | 紅 | 消除整列 |
| Black | 黑 | 消除所有 normal 泡泡 |
| Transparent | 半透明 | 障礙物,無法消除 |
| Brown | 棕方塊 | 障礙物,無法消除 |

特殊泡泡(white / red / black)各 0.5% 出現機率。

### 卡牌系統

```
清除 5 顆泡泡 → 1 張黃卡
3 黃卡       → 1 張紅卡(自動轉換)
3 紅卡       → 1 張紫卡(自動轉換)
```

每次射擊後依優先順序(紫 > 紅 > 黃)自動使用,把懲罰行加到對手:黃卡 +1 列、紅卡 +2 列、紫卡 +3 列。

### 計分公式

```
Total = (連勝 × 100) + (清泡泡數 × 1) + (紫卡 × 10) + (紅卡 × 2)
```

### AI 難度曲線

| 場次 | 角度誤差 |
|---|---|
| 1–5 | ±20° |
| 6–10 | ±15° |
| 11–15 | ±10° |
| 16–20 | ±5° |
| 21+ | ±3° |

AI 評估 25 個取樣角度,依泡泡類型最佳化:Normal 找連消、White 鎖最大色塊、Red 鎖最多列、Black 全清。每 2.5–4 秒射擊一次,過程帶平滑瞄準動畫。

---

## 快速開始

### 前置需求

- Node.js 24
- npm 9+

### 啟動

```bash
# 安裝依賴
npm install

# 複製環境變數模板
cp variables/.env.example variables/.env.development

# 開發環境(HTTPS)
npm run dev

# 其他環境
npm run dev:staging
npm run dev:production
```

### 程式碼品質

```bash
npm run lint        # ESLint
npm run type-check  # vue-tsc --noEmit
npm run check       # 兩者一起跑
npm run format      # Prettier 格式化
```

### 部署

由 Makefile 統一管理(內建版本互動式輸入、`version.json` 產生、AWS S3 sync):

```bash
make help               # 列出可用指令
make deploy-prd         # 部署到 Production (AWS S3)
make deploy-pages-prd   # 部署到 Cloudflare Pages
```

---

## 環境變數

| 變數 | 說明 |
|---|---|
| `QUASAR_ENVIRONMENT` | `development` / `staging` / `production` |
| `QUASAR_GTM_ID` | Google Tag Manager ID |
| `QUASAR_SENTRY_DSN` | Sentry DSN |
| `QUASAR_LIFF_ID` | LINE LIFF ID(預設停用) |
| `INTERACTION_INFRA_API` | Twodot 基礎建設 API 端點 |
| `INFRA_API_KEY` | 對應 API Key |
| `BACKEND_API` | 一般後端 API URL |
| `VITE_SHEET_API_URL` | Google Apps Script 排行榜端點 |

實際值放在 `variables/.env.<environment>`,**不入版控**。

---

## Layout 系統

`MainLayout.vue` 透過 props 切換不同顯示比例:

| Layout | Aspect Ratio | 用途 |
|---|---|---|
| `landscape-16x9`(目前) | 16:9 | 寬螢幕 / Kiosk |
| `mobile` | 9:16 | 手機直式 |
| `vertical-ipad` | 3:4 | iPad 直式 |
| `kiosk` | 9:16 | 直立式 Kiosk |
| `free` | – | 全螢幕,無比例限制 |

---

## 版本與發版

採 **Git Flow + Conventional Commits + SemVer**。

| 分支 | 用途 |
|---|---|
| `main` | 對應 production,只接受 release / hotfix 合併 |
| `develop` | 整合分支,日常開發起點 |
| `feature/*` | 新功能開發 |
| `release/*` | 發版前固化,bump 版本號 |
| `hotfix/*` | 上線後緊急修補 |

Tag 格式:`vX.Y.Z`(annotated tag,指向 main 上的 release merge commit)。

### Release 流程

```bash
git checkout develop
git checkout -b release/X.Y.Z
# bump package.json + package-lock.json
git commit -am "chore(release): bump version to X.Y.Z"

git checkout main && git merge --no-ff release/X.Y.Z
git tag -a vX.Y.Z -m "Release vX.Y.Z"

git checkout develop && git merge --no-ff release/X.Y.Z
git branch -d release/X.Y.Z

git push origin main develop --tags
```

---

## Commit 規範

採 [Conventional Commits](https://www.conventionalcommits.org/),例如:

```
feat: add purple-card chain combo
fix(ai): correct angle randomness on battle 21+
chore(release): bump version to 0.2.0
docs(readme): document scoring formula
refactor(store): extract leaderboard fetch into action
```

---

## 偵錯

- Dev / Staging:URL 加 `?debug=true` 啟用 VConsole 行動端 debugger
- Sentry 在 staging / production 自動捕捉錯誤
- 設定使用者上下文:`setSentryUserInfo({ id, name, provider })`

---

## License

Private — 內部專案,未經授權不得散佈。

## Maintainer

**Ken** — `ken141718@gmail.com`
