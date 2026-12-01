# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

A bubble shooter versus game built on Twodot's Quasar template. Players compete against AI opponents in a series of battles, aiming to clear bubbles and force their opponent to game over. Features character selection, progressive AI difficulty, card mechanics, and Google Sheets leaderboard integration.

## Technology Stack

| Technology   | Version                       | Purpose                              |
| ------------ | ----------------------------- | ------------------------------------ |
| Vue          | 3.5.x                         | Frontend framework (Composition API) |
| Quasar       | 2.17.x                        | UI framework and CLI                 |
| TypeScript   | 5.7.x                         | Type safety                          |
| Vite         | (managed by @quasar/app-vite) | Build tool                           |
| Pinia        | 3.x                           | State management                     |
| Tailwind CSS | 3.4.x                         | Utility CSS                          |
| Axios        | 1.7.x                         | HTTP client                          |

Node version: 24

## Quick Commands

```bash
# Development
npm run dev              # Development environment (HTTPS)
npm run dev:staging      # Staging environment
npm run dev:production   # Production environment

# Build
npm run build:staging    # Build for staging
npm run build:production # Build for production

# Code Quality
npm run lint             # ESLint check
npm run type-check       # TypeScript type check
npm run check            # Run lint + type-check
npm run format           # Prettier format

# Deployment (Makefile)
make deploy-stg          # Deploy to Staging S3
make deploy-prd          # Deploy to Production S3
```

## Game Architecture

### Core Game Flow

1. **Home** → **Name Entry** → **Character Selection** → **Battle** → **Loading/Final Score**
2. After each win, automatically starts next battle with new random opponent
3. After loss, submits score to Google Sheets and shows leaderboard

### Key Directories

```
src/
├── composables/
│   ├── useBubbleGame.ts      # Core bubble game mechanics
│   ├── useVersusGame.ts      # Versus mode game logic
│   └── useResourceLoader.ts  # Asset preloading
├── stores/
│   ├── game-store.ts         # Game state (battles, scores, leaderboard)
│   └── user-store.ts         # User state
├── utils/
│   ├── bubbleAI.ts           # AI shooting logic and difficulty
│   └── preloader.ts          # Resource preloader
├── data/
│   ├── characters.ts         # Character definitions and bubble maps
│   ├── profanityWords.ts     # Name filter
│   └── googleAppsScript.ts   # Google Sheets API config
├── types/
│   ├── Character.ts          # Character and card types
│   ├── Game.ts               # Game config and board state
│   └── ResourceLoader.ts     # Resource loader types
└── pages/
    ├── HomePage.vue
    ├── VersusNamePage.vue
    ├── VersusSelectPage.vue
    ├── VersusPlayingPage.vue
    ├── VersusLoadingPage.vue
    └── VersusFinalPage.vue
```

## Game Mechanics

### Bubble Types

| Type            | Color                    | Effect                                  |
| --------------- | ------------------------ | --------------------------------------- |
| Normal          | Green/Yellow/Blue/Purple | Match 3+ to clear                       |
| White (Special) | White                    | Clears all bubbles of the color it hits |
| Red (Special)   | Red                      | Clears entire row                       |
| Black (Special) | Black                    | Clears all normal bubbles               |
| Transparent     | Semi-transparent         | Obstacle, cannot be cleared             |
| Brown Square    | Brown                    | Obstacle, cannot be cleared             |

Special bubbles have 0.5% probability each when spawning new bubbles.

### Card System

- Clear 5 bubbles → 1 yellow card
- 3 yellow cards → 1 red card (auto-convert)
- 3 red cards → 1 purple card (auto-convert)

Cards are automatically used after each shot (priority: purple > red > yellow):

- Yellow card: Adds 1 row to opponent
- Red card: Adds 2 rows to opponent
- Purple card: Adds 3 rows to opponent

### Scoring Formula

```
Total Score = (Win Streak × 100) + (Bubbles Cleared × 1) + (Purple Cards × 10) + (Red Cards × 2)
```

### Character System

Each character (13 total) has a unique `map` array defining bubble spawn probabilities. The map contains indices 0-8:

- 0: Green
- 1: Yellow
- 2: Blue
- 3: Purple
- 4: White (special)
- 5: Red (special)
- 6: Transparent (obstacle)
- 7: Brown square (obstacle)
- 8: Black (special)

When spawning bubbles, the game uses `getRandomBubbleFromMapWithProbability()` which:

- Gives all special bubbles (4,5,8) a fixed 0.5% chance each
- Distributes remaining probability proportionally among normal/obstacle bubbles based on character map

### AI System

**Difficulty tiers** (`AI_LEVELS` in `src/utils/bubbleAI.ts`, by opponent number = win streak + 1).
Each tier changes several knobs at once so the step up is clearly felt:

| Opponent | Aim error (σ) | Fire interval | Mistake chance | Bank shots | Lookahead | Uses specials | Top-K |
| -------- | ------------- | ------------- | -------------- | ---------- | --------- | ------------- | ----- |
| 1–2      | 10°           | 6–9s          | 40%            | no         | no        | no            | 5     |
| 3–5      | 5°            | 5–7s          | 15%            | no         | no        | yes           | 3     |
| 6–9      | 3.5°          | 4–5.5s        | 10%            | yes        | no        | yes           | 3     |
| 10–14    | 2°            | 3–4.5s        | 5%             | yes        | no        | yes           | 2     |
| 15–19    | 1°            | 2.5–3.5s      | 2%             | yes        | yes       | yes           | 1     |
| 20+      | 0.5°          | 2–3s          | 0%             | yes        | yes       | yes           | 1     |

**AI Behavior:**

- Simulates 60 angles with the exact same physics as real shots (`calculateLandingPosition`
  uses `stepShotBubble` + `findSnapCell`), so predictions match where bubbles really land
- Scores each landing (matches, floating drops, special-bubble triggers, danger near the red line)
- Picks weighted-randomly among the top-K distinct landing cells; sometimes takes a random shot
- Higher tiers also evaluate the follow-up shot with the next bubble (lookahead)
- Dev only: `?aiLevel=N` forces opponent number N for testing

### Physics notes

- Shots move in sub-steps (≤ R/2 px) so they can't tunnel through bubbles on slow frames;
  frame delta is capped at 50ms
- `findSnapCell` always returns an empty, in-bounds, attached cell — bubbles can never overlap

## State Management (Pinia)

### `useGameStore` (game-store.ts)

Primary game state store:

**State:**

- `playerName`: Player's name
- `playerCharacter`: Selected character
- `currentOpponent`: Current AI opponent
- `opponentName`: Opponent's display name
- `recentOpponentIds`: Last 5 opponent IDs (prevents repetition)
- `battleStats`: { winStreak, bubblesCleared, purpleCardsGiven, redCardsGiven }
- `playerCards`/`aiCards`: Current card counts
- `playerCardProgress`/`aiCardProgress`: Progress to next yellow card (0-4)
- `leaderboard`: Top 10 scores
- `playerRank`: Player's rank (null if not in top 10)

**Key Actions:**

- `selectPlayerCharacter(character)`: Set player's character
- `selectRandomOpponent()`: Pick random opponent (avoids recent 5)
- `addClearedBubbles(count, isPlayer)`: Add cleared bubbles and auto-convert to cards
- `useCard(isPlayer)`: Use highest priority card, returns { rows, cardType }
- `recordWin()`: Increment win streak
- `resetForNewBattle()`: Reset cards/progress but keep win streak
- `fullReset()`: Complete game reset
- `submitScore()`: POST to Google Sheets, update leaderboard
- `fetchLeaderboard()`: GET from Google Sheets

## Composables

### `useBubbleGame.ts`

Core bubble game mechanics used by both player and AI boards:

**Key Functions:**

- `createBoardState(config)`: Initialize game board
- `initBoardBubblesFromCharacter()`: Create starting bubbles from character map
- `createNewBubbleFromCharacter()`: Spawn next bubble based on character
- `addTopRowFromCharacter()`: Add penalty row (when cards are used)
- `shootBubble(state, angle)`: Fire bubble at angle
- `updateBubble()`: Update bubble physics (wall bounce, movement)
- `checkCollision()`: Detect bubble-to-bubble or bubble-to-wall collision
- `attachBubble()`: Snap bubble to grid position
- `findMatchGroup()`: Find 3+ matching bubbles
- `findConnectedBubbles()`: Find all bubbles connected to top row
- `checkGameOver()`: Check if bubbles reached bottom threshold
- `handleWhiteBubbleEffect()`: Remove all bubbles of target color
- `handleRedBubbleEffect()`: Remove entire row
- `handleBlackBubbleEffect()`: Remove all normal bubbles
- `createTrackingBubble()`: Create bubble that flies between boards

**Special Feature - Tracking Bubbles:**
When bubbles are cleared and others become floating, floating bubbles of the same color as remaining bubbles become "tracking bubbles" that fly to their matching colors instead of disappearing immediately.

### `useVersusGame.ts`

Versus mode game controller:

**Returns:**

- `playerCanvasRef`/`aiCanvasRef`: Canvas element refs
- `gameScale`: Dynamic scale for responsive sizing
- `playerNextColor`/`aiNextColor`: Next bubble colors
- `playerShotCount`/`aiShotCount`: Shots until penalty row (0-9)
- `playerCards`/`aiCards`: Current card counts (synced from store)
- `startBattle()`: Initialize battle with current characters
- `cleanup()`: Remove event listeners and stop animation loop
- `calculateScale()`: Recalculate canvas scale

**Game Loop:**

- Updates keyboard angle control (arrow keys + Enter)
- Updates player auto-fire timer (5s)
- Updates AI logic (aim animation + fire)
- Updates both boards (bubble physics, collisions, card effects)
- Checks win/loss conditions
- On player win: auto-starts next battle after 1.5s
- On player loss: navigates to loading page for score submission

**Controls:**

- Mouse: Move to aim, click to shoot
- Touch: Tap to aim and shoot
- Keyboard: Left/Right arrows to aim, Enter to shoot

## Google Sheets Integration

### API (`src/google-sheet-api.ts`)

Simple wrapper around Axios for Google Sheets API:

```typescript
// Submit score and get updated leaderboard
googleSheetApi.postAPIData({
  playerName: string,
  winStreak: string,
  bubblesCleared: string,
  purpleCardsGiven: string,
  redCardsGiven: string,
  totalScore: string,
});
// Returns: { success, message?, leaderboard, playerRank }

// Fetch current leaderboard
googleSheetApi.getAPIData();
// Returns: { success, leaderboard }
```

Environment variable: `VITE_SHEET_API_URL`

## Layout System

Uses unified `MainLayout.vue` with configurable layout types via props:

| Layout                     | Aspect Ratio | Use Case                    |
| -------------------------- | ------------ | --------------------------- |
| `landscape-16x9` (current) | 16:9         | Widescreen display / kiosk  |
| `mobile`                   | 9:16         | Mobile portrait             |
| `vertical-ipad`            | 3:4          | iPad portrait               |
| `kiosk`                    | 9:16         | Vertical kiosk              |
| `free`                     | -            | Full screen, no constraints |

Set in `src/router/routes.ts`:

```typescript
{
  path: '/',
  component: () => import('layouts/MainLayout.vue'),
  props: {
    layout: 'landscape-16x9',
    enablePreload: true,
    publicImagePaths: ['/public/images'],
    assetImagePaths: ['/src/assets/images'],
    videoPaths: ['/public/video'],
    soundPaths: ['/public/audio'],
    minWidth: 900,
    minHeight: 675,
  },
  children: [...]
}
```

## Resource Preloading

`MainLayout.vue` includes `ResourceLoader.vue` which preloads all assets before showing game. Controlled by props:

- `enablePreload`: Enable/disable preloading
- `assetImagePaths`: Paths to images in `src/assets` (processed by Vite)
- `publicImagePaths`: Paths to images in `public` (static)
- `videoPaths`: Video file paths
- `soundPaths`: Audio file paths
- `fonts`: Font family names (must have `@font-face` defined in CSS)

For quick iteration or non-game pages, set `enablePreload: false`.

## Environment Variables

Located in `variables/` directory:

| Variable                | Description                        |
| ----------------------- | ---------------------------------- |
| `QUASAR_ENVIRONMENT`    | development/staging/production     |
| `QUASAR_GTM_ID`         | Google Tag Manager ID              |
| `QUASAR_SENTRY_DSN`     | Sentry error tracking DSN          |
| `QUASAR_LIFF_ID`        | LINE LIFF ID (disabled by default) |
| `INTERACTION_INFRA_API` | Twodot infrastructure API          |
| `INFRA_API_KEY`         | API key for infrastructure         |
| `BACKEND_API`           | Backend API URL                    |
| `VITE_SHEET_API_URL`    | Google Sheets API endpoint         |

Local overrides: Create `.env.local.{environment}` (gitignored).

## Boot Files

Registered in `quasar.config.ts` boot array:

- `axios.ts`: HTTP client with base configuration
- `gtm.ts`: Google Tag Manager initialization
- `sentry.ts`: Error tracking with user context
- `vconsole.ts`: Mobile debugging (enabled with `?debug=true`)
- `liff.ts`: LINE LIFF integration (disabled, enable in quasar.config.ts if needed)

## Development Standards

### Vue Component Structure

```vue
<template>
  <!-- Always first -->
</template>

<script setup lang="ts">
// Composition API with TypeScript
// Order: imports → props/emits → composables/stores → state → computed → methods → lifecycle
</script>

<style lang="scss" scoped>
/* Always last */
</style>
```

### TypeScript Guidelines

- Strict mode enabled
- Explicit types for function parameters and return values
- Type definitions in `src/types/`
- Avoid `any` type

### CSS Approach

1. Prefer Tailwind utility classes
2. Use SCSS for complex styles
3. Global styles in `src/css/app.scss`
4. Quasar color variables in `src/css/quasar.variables.scss`

### Code Style

- Single quotes `'`
- 100 character line width
- 2 space indentation
- Arrow function parameters always wrapped: `(x) => x`
- Use Prettier for auto-formatting

## Debugging

- Development/staging: Add `?debug=true` to URL to enable VConsole mobile debugger
- Sentry captures errors in staging/production
- Set user context: `setSentryUserInfo({ id, name, provider })`

## Deployment

Deployment uses AWS S3 + Makefile:

1. `make deploy-stg` or `make deploy-prd`
2. Prompts for version number (or uses package.json version)
3. Runs `npm run check` (lint + type-check)
4. Builds for target environment
5. Creates `robots.txt` (if not exists)
6. Creates `version.json` with git commit info
7. Syncs to S3 bucket with `--delete` flag

AWS profile required: `twodot`

## Common Development Tasks

### Add New Character

1. Add to `CHARACTERS` array in `src/data/characters.ts`
2. Define `map` array (10 numbers, indices 0-8)
3. Provide `image`, `gif`, and `gameBg` URLs
4. Character will automatically appear in selection

### Modify AI Difficulty

Edit `getAIConfigByOpponentNumber()` in `src/utils/bubbleAI.ts`:

- Adjust `angleRandomness` by battle number range
- Lower values = harder AI (less randomness)

### Adjust Scoring Formula

Edit `totalScore` computed in `src/stores/game-store.ts`:

```typescript
const totalScore = computed(() => {
  return (
    battleStats.value.winStreak * 100 +
    battleStats.value.bubblesCleared * 1 +
    battleStats.value.purpleCardsGiven * 10 +
    battleStats.value.redCardsGiven * 2
  );
});
```

### Add New Special Bubble Type

1. Add color/type to `BUBBLE_COLOR_MAP` in `src/data/characters.ts`
2. Add handling logic in `useVersusGame.ts` `updateBoard()` collision checks
3. Create handler function like `handleWhiteBubbleEffect()` in `useBubbleGame.ts`
4. Update AI evaluation if needed in `src/utils/bubbleAI.ts`

### Modify Card Conversion Rates

Edit `addClearedBubbles()` in `src/stores/game-store.ts`:

- Change `while (playerCardProgress.value >= 5)` to adjust bubbles-to-yellow rate
- Change `if (playerCards.value.yellow >= 3)` to adjust yellow-to-red rate
- Change `if (playerCards.value.red >= 3)` to adjust red-to-purple rate

## Twodot Infrastructure SDK

Available via `src/services/infraSdk.ts`:

```typescript
// Upload image (returns URL if createUrl: true)
await infraSdk.uploadImage(base64, user, { createUrl: true, removeBackground: false });

// AI image transformation
await infraSdk.img2img(file, 'config-name', shareImage);

// Analytics
infraSdk.sendPlayStat('category');
infraSdk.sendShareStat();
```

## Related Documentation

- [Quasar Framework](https://quasar.dev/)
- [Vue 3 Documentation](https://vuejs.org/)
- [Pinia Documentation](https://pinia.vuejs.org/)
- [Tailwind CSS](https://tailwindcss.com/)
