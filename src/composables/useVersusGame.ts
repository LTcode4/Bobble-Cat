import { ref, type Ref } from 'vue';
import arrowImageSrc from 'src/assets/images/emitter/arrow.png';
import emitter1Src from 'src/assets/images/emitter/1.png';
import emitter2Src from 'src/assets/images/emitter/2.png';
import emitter3Src from 'src/assets/images/emitter/3.png';
import emitter4Src from 'src/assets/images/emitter/4.png';
import emitter5Src from 'src/assets/images/emitter/5.png';
import { useRouter } from 'vue-router';
import type { BoardState, GameConfig, AIConfig } from 'src/types/Game';
import type { Character, CardState } from 'src/types/Character';
import {
  DEFAULT_CONFIG,
  createBoardState,
  drawBubble,
  drawTrackingBubble,
  updateBubble,
  attachBubble,
  checkCollision,
  shootBubble,
  checkGameOver,
  findMatchGroup,
  findConnectedBubbles,
  createTrackingBubble,
  isRowOdd,
  getRowOffset,
  getNeighbors,
  handleWhiteBubbleEffect,
  handleRedBubbleEffect,
  handleBlackBubbleEffect,
  initBoardBubblesFromCharacter,
  createNewBubbleFromCharacter,
  addTopRowFromCharacter,
  lightenColor,
  darkenColor,
  colorWithAlpha,
} from 'src/composables/useBubbleGame';
import {
  getNextFireDelay,
  getAIShootingAngle,
  getAIConfigByOpponentNumber,
} from 'src/utils/bubbleAI';
import { useGameStore } from 'src/stores/game-store';

export interface UseVersusGameOptions {
  onNextBattleReady?: () => void; // 當新對手準備好時呼叫
  onReplayBackgroundGif?: (isPlayer: boolean) => void; // 當需要播放背景 GIF 動畫時呼叫
  onPlayCharacterAnimation?: (
    isPlayer: boolean,
    animState: 'fire' | 'win' | 'die',
    duration?: number,
  ) => void; // 當需要播放角色動畫時呼叫
  onPlayShotSound?: () => void; // 當需要播放發射音效時呼叫
  onPlayPopSound?: () => void; // 當泡泡消失時呼叫
  onGameEnd?: () => void; // 當遊戲結束時呼叫
  onPlayerWin?: () => void; // 當玩家勝利時呼叫
  onPlayerLose?: () => void; // 當玩家失敗時呼叫
}

export interface UseVersusGameReturn {
  // Refs
  playerCanvasRef: Ref<HTMLCanvasElement | null>;
  aiCanvasRef: Ref<HTMLCanvasElement | null>;
  gameContainerRef: Ref<HTMLElement | null>;
  gameScale: Ref<number>;
  playerNextColor: Ref<string>;
  aiNextColor: Ref<string>;
  playerShotCount: Ref<number>;
  aiShotCount: Ref<number>;
  playerCards: Ref<CardState>;
  aiCards: Ref<CardState>;
  playerIdleCountdown: Ref<number>; // 0 = 隱藏, 1–6 = 距離自動發射剩餘秒數
  // Methods
  startBattle: () => void;
  cleanup: () => void;
  calculateScale: () => void;
  pressPlayerKey: (key: 'ArrowLeft' | 'ArrowRight') => void;
  releasePlayerKey: (key: 'ArrowLeft' | 'ArrowRight') => void;
  shootPlayer: () => void;
}

const arrowImage = new Image();
arrowImage.src = arrowImageSrc;

const emitterImages: HTMLImageElement[] = [1, 2, 3, 4, 5].map((i) => {
  const img = new Image();
  img.src = [emitter1Src, emitter2Src, emitter3Src, emitter4Src, emitter5Src][i - 1]!;
  return img;
});

function getEmitterImageIndex(characterId: number): number {
  if (characterId <= 4) return 0;
  if (characterId <= 6) return 1;
  if (characterId <= 8) return 2;
  if (characterId <= 12) return 3;
  return 4; // character 13
}

interface FallingBubble {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  opacity: number;
}

export function useVersusGame(options?: UseVersusGameOptions): UseVersusGameReturn {
  const router = useRouter();
  const gameStore = useGameStore();

  // Get callback function from options
  const replayBackgroundGif = options?.onReplayBackgroundGif;
  console.log('✅ useVersusGame - replayBackgroundGif callback:', !!replayBackgroundGif);

  // Game config
  const config: GameConfig = { ...DEFAULT_CONFIG };
  let aiConfig: AIConfig;

  // Canvas references
  const playerCanvasRef = ref<HTMLCanvasElement | null>(null);
  const aiCanvasRef = ref<HTMLCanvasElement | null>(null);
  const gameContainerRef = ref<HTMLElement | null>(null);
  let playerCtx: CanvasRenderingContext2D;
  let aiCtx: CanvasRenderingContext2D;

  // Characters
  let playerCharacter: Character | null = null;
  let aiCharacter: Character | null = null;

  // Board states
  let playerState: BoardState;
  let aiState: BoardState;
  let aiNextFireTime = 0;
  let lastFrameTime = 0;
  let animationId: number;

  // Game over falling animation state
  let gameOverDetected = false;
  let playerFallingBubbles: FallingBubble[] = [];
  let aiFallingBubbles: FallingBubble[] = [];

  // AI aiming animation state
  let aiTargetAngle: number | null = null;
  let aiStartAngle = -Math.PI / 2;
  let aiAimingStartTime = 0;
  const AI_AIM_DURATION = 400; // 瞄準動畫時間 (ms)

  // Keyboard control state
  const keysPressed = new Set<string>();
  const ANGLE_SPEED = 0.015; // 角度旋轉速度

  // Game scale
  const gameScale = ref(1);

  // Reactive states for UI
  const playerNextColor = ref(config.BUBBLE_COLORS[0]!);
  const aiNextColor = ref(config.BUBBLE_COLORS[0]!);
  const playerShotCount = ref(0);
  const aiShotCount = ref(0);
  const playerIdleCountdown = ref(0);
  const playerCards = ref<CardState>({ yellow: 0, red: 0, purple: 0 });
  const aiCards = ref<CardState>({ yellow: 0, red: 0, purple: 0 });

  // Pending card effect flags — triggered after tracking bubbles finish
  let playerCardEffectPending = false;
  let aiCardEffectPending = false;

  // Accumulated cleared bubble count per shot (for bg.gif trigger threshold)
  let playerShotClearedCount = 0;
  let aiShotClearedCount = 0;

  function calculateScale(): void {
    // 遊戲區域基準尺寸
    const baseWidth = 760; // 兩個 canvas (360*2) + 間隔 (40)
    const baseHeight = 620; // canvas 高度 (520) + header (38) + padding

    // 計算基於高度的縮放比例 (90vh)
    const viewportHeight = window.innerHeight;
    const targetHeight = viewportHeight * 0.9; // 90vh
    const scaleByHeight = targetHeight / baseHeight;

    // 計算基於寬度的縮放比例 (每個 canvas 40vw)
    const viewportWidth = window.innerWidth;
    const targetCanvasWidth = viewportWidth * 0.4; // 40vw per canvas
    const scaleByWidth = (targetCanvasWidth * 2 + 40) / baseWidth; // 兩個 canvas + 間隔

    // 選擇較小的縮放比例，確保不會超出螢幕
    gameScale.value = Math.min(scaleByHeight, scaleByWidth, 1);
  }

  // Create particles effect - 使用 canvas 的 parent 作為粒子容器
  function createParticles(x: number, y: number, color: string, isPlayer: boolean): void {
    const canvas = isPlayer ? playerCanvasRef.value : aiCanvasRef.value;
    const container = canvas?.parentElement;
    if (!container) return;

    // 對顏色做亮化以匹配泡泡視覺效果（跳過 rgba 格式）
    const particleColor = color.startsWith('rgba') ? color : lightenColor(color, 30);

    for (let i = 0; i < 8; i++) {
      const particle = document.createElement('div');
      particle.className = 'particle';
      particle.style.left = x + 'px';
      particle.style.top = y + 'px';
      particle.style.width = '10px';
      particle.style.height = '10px';
      particle.style.background = particleColor;
      particle.style.setProperty('--dx', (Math.random() - 0.5) * 100 + 'px');
      particle.style.setProperty('--dy', (Math.random() - 0.5) * 100 + 'px');
      container.appendChild(particle);
      setTimeout(() => particle.remove(), 600);
    }
  }

  // Check matches and remove floating bubbles
  function processMatches(
    state: BoardState,
    bubble: { x: number; y: number; color: string },
    isPlayer: boolean,
  ): number {
    const matchGroup = findMatchGroup(
      bubble as BoardState['bubbles'][0],
      state.bubbles,
      state.row0IsOdd,
    );
    let clearedCount = 0;

    if (matchGroup.length >= 3) {
      // 播放泡泡消失音效
      options?.onPlayPopSound?.();

      for (const b of matchGroup) {
        const index = state.bubbles.indexOf(b);
        if (index > -1) {
          createParticles(b.x, b.y, b.color, isPlayer);
          state.bubbles.splice(index, 1);
          clearedCount++;
        }
      }

      clearedCount += removeFloatingBubbles(state, isPlayer, true);
    }

    return clearedCount;
  }

  // Remove floating bubbles
  function removeFloatingBubbles(
    state: BoardState,
    isPlayer: boolean,
    triggerTracking: boolean,
  ): number {
    const connected = findConnectedBubbles(state.bubbles, state.row0IsOdd);
    const floating = state.bubbles.filter((b) => !connected.has(`${b.row},${b.col}`));
    let clearedCount = 0;

    if (triggerTracking && floating.length > 0) {
      const assignedTargets = new Set<(typeof state.bubbles)[0]>();

      for (const floatingBubble of floating) {
        if (floatingBubble.type !== 'normal') continue;

        const availableTargets = state.bubbles.filter(
          (b) =>
            b.color === floatingBubble.color &&
            b.type === 'normal' &&
            connected.has(`${b.row},${b.col}`) &&
            !assignedTargets.has(b),
        );

        if (availableTargets.length > 0) {
          const selectedTarget =
            availableTargets[Math.floor(Math.random() * availableTargets.length)]!;
          assignedTargets.add(selectedTarget);

          const trackingBubble = createTrackingBubble(
            floatingBubble.x,
            floatingBubble.y,
            floatingBubble.color,
            config.BUBBLE_RADIUS,
            selectedTarget,
          );
          state.trackingBubbles.push(trackingBubble);
        }
      }
    }

    for (const bubble of floating) {
      createParticles(bubble.x, bubble.y, bubble.color, isPlayer);
      const index = state.bubbles.indexOf(bubble);
      if (index > -1) {
        state.bubbles.splice(index, 1);
        clearedCount++;
      }
    }

    return clearedCount;
  }

  // Update tracking bubbles
  function updateTrackingBubbles(state: BoardState, isPlayer: boolean, deltaTime: number): void {
    const dt = deltaTime / (1000 / 60);
    state.trackingBubbles = state.trackingBubbles.filter((tb) => {
      if (tb.state === 'falling') {
        tb.y += tb.fallSpeed * dt;
        tb.fallDistance = tb.y - tb.startY;

        if (tb.fallDistance >= tb.maxFallDistance) {
          tb.state = 'tracking';
          if (!tb.target || !state.bubbles.includes(tb.target)) {
            const sameColorBubbles = state.bubbles.filter((b) => b.color === tb.color);
            tb.target =
              sameColorBubbles.length > 0
                ? (sameColorBubbles[Math.floor(Math.random() * sameColorBubbles.length)] ?? null)
                : null;
          }
          if (!tb.target) {
            createParticles(tb.x, tb.y, tb.color, isPlayer);
            return false;
          }
        }
        return true;
      }

      if (!tb.target || !state.bubbles.includes(tb.target)) {
        const sameColorBubbles = state.bubbles.filter((b) => b.color === tb.color);
        tb.target =
          sameColorBubbles.length > 0
            ? (sameColorBubbles[Math.floor(Math.random() * sameColorBubbles.length)] ?? null)
            : null;
        if (!tb.target) {
          createParticles(tb.x, tb.y, tb.color, isPlayer);
          return false;
        }
      }

      const dx = tb.target.x - tb.x;
      const dy = tb.target.y - tb.y;
      const distance = Math.sqrt(dx * dx + dy * dy);

      if (distance < tb.radius + tb.target.radius) {
        onTrackingBubbleCollision(tb, state, isPlayer);
        return false;
      }

      tb.x += (dx / distance) * tb.speed * dt;
      tb.y += (dy / distance) * tb.speed * dt;
      return true;
    });
  }

  // Handle tracking bubble collision
  function onTrackingBubbleCollision(
    tb: (typeof playerState.trackingBubbles)[0],
    state: BoardState,
    isPlayer: boolean,
  ): void {
    if (!tb.target) return;

    const targetRow = tb.target.row;
    const targetCol = tb.target.col;

    const offsets: [number, number][] = isRowOdd(targetRow, state.row0IsOdd)
      ? [
          [0, -1],
          [1, 0],
          [1, 1],
          [0, 1],
          [-1, 1],
          [-1, 0],
        ]
      : [
          [0, -1],
          [1, -1],
          [1, 0],
          [0, 1],
          [-1, 0],
          [-1, -1],
        ];

    let attachRow = -1;
    let attachCol = -1;

    for (const [dr, dc] of offsets) {
      const newRow = targetRow + dr;
      const newCol = targetCol + dc;
      const maxCol = isRowOdd(newRow, state.row0IsOdd) ? config.COLS - 1 : config.COLS;
      if (newRow < 0 || newCol < 0 || newCol >= maxCol) continue;

      const occupied = state.bubbles.find((b) => b.row === newRow && b.col === newCol);
      if (!occupied) {
        attachRow = newRow;
        attachCol = newCol;
        break;
      }
    }

    if (attachRow === -1) {
      const clearedCount = processMatches(state, tb.target, isPlayer);
      if (clearedCount > 0) {
        gameStore.addClearedBubbles(clearedCount, !isPlayer);
        syncCards();
        if (isPlayer) {
          playerShotClearedCount += clearedCount;
          playerCardEffectPending = true;
        } else {
          aiShotClearedCount += clearedCount;
          aiCardEffectPending = true;
        }
      }
      console.log(`   🔵 Tracking bubble 碰撞清除 ${clearedCount} 個泡泡 (計入對方卡牌進度)`);
      return;
    }

    const offset = getRowOffset(attachRow, state.row0IsOdd, config.BUBBLE_RADIUS);
    const gridX = attachCol * config.BUBBLE_RADIUS * 2 + config.BUBBLE_RADIUS + offset;
    const gridY = attachRow * config.BUBBLE_RADIUS * 1.7 + config.BUBBLE_RADIUS + 20;

    const tempBubble = {
      x: gridX,
      y: gridY,
      color: tb.color,
      radius: config.BUBBLE_RADIUS,
      vx: 0,
      vy: 0,
      row: attachRow,
      col: attachCol,
      isFloating: false,
      scale: 1,
      opacity: 1,
      type: 'normal' as const,
    };
    const tempBubbles = [...state.bubbles, tempBubble];
    const matchGroup = findMatchGroup(tempBubble, tempBubbles, state.row0IsOdd);

    if (matchGroup.length >= 3) {
      state.bubbles.push(tempBubble);
      const clearedCount = processMatches(state, tempBubble, isPlayer);
      if (clearedCount > 0) {
        gameStore.addClearedBubbles(clearedCount, !isPlayer);
        syncCards();
        if (isPlayer) {
          playerShotClearedCount += clearedCount;
          playerCardEffectPending = true;
        } else {
          aiShotClearedCount += clearedCount;
          aiCardEffectPending = true;
        }
      }
      console.log(`   🔵 Tracking bubble 附著並清除 ${clearedCount} 個泡泡 (計入對方卡牌進度)`);
    } else {
      createParticles(tb.x, tb.y, tb.color, isPlayer);
    }
  }

  // Sync cards from store to refs
  function syncCards(): void {
    playerCards.value = { ...gameStore.playerCards };
    aiCards.value = { ...gameStore.aiCards };
  }

  // Apply card effect (add rows to own board if has cards)
  function applyCardEffect(isPlayer: boolean): void {
    const cardResult = gameStore.useCard(isPlayer);
    if (!cardResult) return;

    console.log(`   ✅ 使用卡牌: ${cardResult.cardType}卡 (自己新增 ${cardResult.rows} 行)`);

    const targetState = isPlayer ? playerState : aiState;
    const targetCharacter = isPlayer ? playerCharacter : aiCharacter;

    if (!targetCharacter) return;

    for (let i = 0; i < cardResult.rows; i++) {
      addTopRowFromCharacter(targetState, config, targetCharacter);
    }

    if (checkGameOver(targetState, config.canvasHeight)) {
      targetState.isGameOver = true;
    }

    syncCards();
  }

  // Handle player bubble attachment
  function handleBubbleAttach(
    state: BoardState,
    nextColorRef: { value: string },
    isPlayer: boolean,
    character: Character,
  ): boolean {
    const result = attachBubble(state, config);
    if (!result || !state.currentBubble) return false;

    const attachedBubble = state.bubbles[state.bubbles.length - 1]!;
    let clearedCount = processMatches(state, attachedBubble, isPlayer);

    // Check if the attached bubble landed adjacent to a special (white/red/black) bubble
    // and trigger that special bubble's effect
    const specialNeighbors = getNeighbors(attachedBubble, state.bubbles, state.row0IsOdd);
    for (const neighbor of specialNeighbors) {
      if (neighbor.type === 'white') {
        // Clear all normal bubbles of the attached bubble's color, then remove the white neighbor
        const targetColor = attachedBubble.color;
        const toRemove = state.bubbles.filter(
          (b) => b.color === targetColor && b.type === 'normal',
        );
        let specialCleared = 0;
        for (const bubble of toRemove) {
          const index = state.bubbles.indexOf(bubble);
          if (index > -1) {
            createParticles(bubble.x, bubble.y, bubble.color, isPlayer);
            state.bubbles.splice(index, 1);
            specialCleared++;
          }
        }
        const whiteIndex = state.bubbles.indexOf(neighbor);
        if (whiteIndex > -1) {
          createParticles(neighbor.x, neighbor.y, neighbor.color, isPlayer);
          state.bubbles.splice(whiteIndex, 1);
        }
        specialCleared += removeFloatingBubbles(state, isPlayer, true);
        clearedCount += specialCleared;
        break;
      } else if (neighbor.type === 'red') {
        // Clear the entire row the red bubble occupies (red bubble is included in the row)
        const toRemove = handleRedBubbleEffect(state, neighbor.row);
        let specialCleared = 0;
        for (const bubble of toRemove) {
          const index = state.bubbles.indexOf(bubble);
          if (index > -1) {
            createParticles(bubble.x, bubble.y, bubble.color, isPlayer);
            state.bubbles.splice(index, 1);
            specialCleared++;
          }
        }
        specialCleared += removeFloatingBubbles(state, isPlayer, true);
        clearedCount += specialCleared;
        break;
      } else if (neighbor.type === 'black') {
        // Clear all normal bubbles, then remove the black neighbor
        const toRemove = handleBlackBubbleEffect(state);
        let specialCleared = 0;
        for (const bubble of toRemove) {
          const index = state.bubbles.indexOf(bubble);
          if (index > -1) {
            createParticles(bubble.x, bubble.y, bubble.color, isPlayer);
            state.bubbles.splice(index, 1);
            specialCleared++;
          }
        }
        const blackIndex = state.bubbles.indexOf(neighbor);
        if (blackIndex > -1) {
          createParticles(neighbor.x, neighbor.y, neighbor.color, isPlayer);
          state.bubbles.splice(blackIndex, 1);
        }
        specialCleared += removeFloatingBubbles(state, isPlayer, true);
        clearedCount += specialCleared;
        break;
      }
    }

    const timestamp = Date.now();
    const playerName = isPlayer ? 'Player' : 'AI';

    // 記錄射擊前對方卡牌狀態（清除給對方）
    const opponentName = isPlayer ? 'AI' : 'Player';
    const cardsBefore = !isPlayer ? { ...gameStore.playerCards } : { ...gameStore.aiCards };
    const progressBefore = !isPlayer ? gameStore.playerCardProgress : gameStore.aiCardProgress;

    console.log(
      `\n🎯 [${timestamp}] ====== ${playerName} 射擊完成 ======`,
      `\n   清除泡泡數量: ${clearedCount}`,
      `\n   對方(${opponentName})射擊前卡牌進度: ${progressBefore}/5`,
      `\n   對方(${opponentName})射擊前卡牌: 黃=${cardsBefore.yellow} 紅=${cardsBefore.red} 紫=${cardsBefore.purple}`,
    );

    if (clearedCount > 0) {
      gameStore.addClearedBubbles(clearedCount, !isPlayer);
      syncCards();

      // 記錄射擊後對方卡牌狀態
      const cardsAfter = !isPlayer ? { ...gameStore.playerCards } : { ...gameStore.aiCards };
      const progressAfter = !isPlayer ? gameStore.playerCardProgress : gameStore.aiCardProgress;

      console.log(
        `   對方(${opponentName})射擊後卡牌進度: ${progressAfter}/5`,
        `\n   對方(${opponentName})射擊後卡牌: 黃=${cardsAfter.yellow} 紅=${cardsAfter.red} 紫=${cardsAfter.purple}`,
        `\n   對方獲得新卡牌: ${cardsAfter.yellow - cardsBefore.yellow > 0 ? '✅ 黃卡+' + (cardsAfter.yellow - cardsBefore.yellow) : ''}${cardsAfter.red - cardsBefore.red > 0 ? '✅ 紅卡+' + (cardsAfter.red - cardsBefore.red) : ''}${cardsAfter.purple - cardsBefore.purple > 0 ? '✅ 紫卡+' + (cardsAfter.purple - cardsBefore.purple) : ''}`,
      );
    }

    if (checkGameOver(state, config.canvasHeight)) {
      state.isGameOver = true;
      return true;
    }

    // Set pending flag after every shot — card effect fires after tracking bubbles finish
    // (cards trigger on every shot regardless of whether bubbles were cleared)
    console.log(`   設定卡牌 pending (清除 ${clearedCount} 個泡泡)`);
    if (isPlayer) {
      playerShotClearedCount = clearedCount; // initialize for this shot (tracking bubbles will accumulate)
      playerCardEffectPending = true;
    } else {
      aiShotClearedCount = clearedCount;
      aiCardEffectPending = true;
    }

    state.currentBubble = null;
    state.isAnimating = false;
    createNewBubbleFromCharacter(state, config, character);
    nextColorRef.value = state.nextBubbleColor;

    return false;
  }

  // Update game state for a board
  function updateBoard(
    state: BoardState,
    nextColorRef: { value: string },
    isPlayer: boolean,
    character: Character,
    deltaTime: number,
  ): void {
    if (state.isGameOver) return;

    if (state.currentBubble && state.isAnimating) {
      updateBubble(state.currentBubble, config.canvasWidth, deltaTime);

      const collision = checkCollision(state);
      if (collision.hasCollision) {
        const currentType = state.currentBubble.type;

        if (currentType === 'white' && collision.collidedBubble?.type === 'normal') {
          const toRemove = handleWhiteBubbleEffect(state, collision.collidedBubble);
          let clearedCount = 0;
          for (const bubble of toRemove) {
            const index = state.bubbles.indexOf(bubble);
            if (index > -1) {
              createParticles(bubble.x, bubble.y, bubble.color, isPlayer);
              state.bubbles.splice(index, 1);
              clearedCount++;
            }
          }
          clearedCount += removeFloatingBubbles(state, isPlayer, true);
          if (clearedCount > 0) {
            gameStore.addClearedBubbles(clearedCount, !isPlayer);
            syncCards();
          }
          // Set pending flag — card effect fires after tracking bubbles finish
          if (clearedCount > 0) {
            if (isPlayer) {
              playerShotClearedCount = clearedCount;
              playerCardEffectPending = true;
            } else {
              aiShotClearedCount = clearedCount;
              aiCardEffectPending = true;
            }
          }
          state.currentBubble = null;
          state.isAnimating = false;
          createNewBubbleFromCharacter(state, config, character);
          nextColorRef.value = state.nextBubbleColor;
        } else if (currentType === 'red' && collision.collidedBubble) {
          const landingRow = Math.floor(
            (state.currentBubble.y - 20) / (config.BUBBLE_RADIUS * 1.7),
          );
          const toRemove = handleRedBubbleEffect(state, landingRow);
          let clearedCount = 0;
          for (const bubble of toRemove) {
            const index = state.bubbles.indexOf(bubble);
            if (index > -1) {
              createParticles(bubble.x, bubble.y, bubble.color, isPlayer);
              state.bubbles.splice(index, 1);
              clearedCount++;
            }
          }
          clearedCount += removeFloatingBubbles(state, isPlayer, true);
          if (clearedCount > 0) {
            gameStore.addClearedBubbles(clearedCount, !isPlayer);
            syncCards();
          }
          // Set pending flag — card effect fires after tracking bubbles finish
          if (clearedCount > 0) {
            if (isPlayer) {
              playerShotClearedCount = clearedCount;
              playerCardEffectPending = true;
            } else {
              aiShotClearedCount = clearedCount;
              aiCardEffectPending = true;
            }
          }
          state.currentBubble = null;
          state.isAnimating = false;
          createNewBubbleFromCharacter(state, config, character);
          nextColorRef.value = state.nextBubbleColor;
        } else if (currentType === 'black' && collision.collidedBubble) {
          const toRemove = handleBlackBubbleEffect(state);
          let clearedCount = 0;
          for (const bubble of toRemove) {
            const index = state.bubbles.indexOf(bubble);
            if (index > -1) {
              createParticles(bubble.x, bubble.y, bubble.color, isPlayer);
              state.bubbles.splice(index, 1);
              clearedCount++;
            }
          }
          clearedCount += removeFloatingBubbles(state, isPlayer, true);
          if (clearedCount > 0) {
            gameStore.addClearedBubbles(clearedCount, !isPlayer);
            syncCards();
          }
          // Set pending flag — card effect fires after tracking bubbles finish
          if (clearedCount > 0) {
            if (isPlayer) {
              playerShotClearedCount = clearedCount;
              playerCardEffectPending = true;
            } else {
              aiShotClearedCount = clearedCount;
              aiCardEffectPending = true;
            }
          }
          state.currentBubble = null;
          state.isAnimating = false;
          createNewBubbleFromCharacter(state, config, character);
          nextColorRef.value = state.nextBubbleColor;
        } else if (collision.collidedBubble?.type === 'white' && currentType === 'normal') {
          const targetColor = state.currentBubble.color;
          const toRemove = state.bubbles.filter(
            (b) => b.color === targetColor && b.type === 'normal',
          );
          let clearedCount = 0;
          for (const bubble of toRemove) {
            const index = state.bubbles.indexOf(bubble);
            if (index > -1) {
              createParticles(bubble.x, bubble.y, bubble.color, isPlayer);
              state.bubbles.splice(index, 1);
              clearedCount++;
            }
          }
          const whiteIndex = state.bubbles.indexOf(collision.collidedBubble);
          if (whiteIndex > -1) {
            createParticles(
              collision.collidedBubble.x,
              collision.collidedBubble.y,
              collision.collidedBubble.color,
              isPlayer,
            );
            state.bubbles.splice(whiteIndex, 1);
          }
          clearedCount += removeFloatingBubbles(state, isPlayer, true);
          if (clearedCount > 0) {
            gameStore.addClearedBubbles(clearedCount, !isPlayer);
            syncCards();
          }
          // Set pending flag — card effect fires after tracking bubbles finish
          if (clearedCount > 0) {
            if (isPlayer) {
              playerShotClearedCount = clearedCount;
              playerCardEffectPending = true;
            } else {
              aiShotClearedCount = clearedCount;
              aiCardEffectPending = true;
            }
          }
          state.currentBubble = null;
          state.isAnimating = false;
          createNewBubbleFromCharacter(state, config, character);
          nextColorRef.value = state.nextBubbleColor;
        } else if (collision.collidedBubble?.type === 'red') {
          const toRemove = handleRedBubbleEffect(state, collision.collidedBubble.row);
          let clearedCount = 0;
          for (const bubble of toRemove) {
            const index = state.bubbles.indexOf(bubble);
            if (index > -1) {
              createParticles(bubble.x, bubble.y, bubble.color, isPlayer);
              state.bubbles.splice(index, 1);
              clearedCount++;
            }
          }
          clearedCount += removeFloatingBubbles(state, isPlayer, true);
          if (clearedCount > 0) {
            gameStore.addClearedBubbles(clearedCount, !isPlayer);
            syncCards();
          }
          // Set pending flag — card effect fires after tracking bubbles finish
          if (clearedCount > 0) {
            if (isPlayer) {
              playerShotClearedCount = clearedCount;
              playerCardEffectPending = true;
            } else {
              aiShotClearedCount = clearedCount;
              aiCardEffectPending = true;
            }
          }
          state.currentBubble = null;
          state.isAnimating = false;
          createNewBubbleFromCharacter(state, config, character);
          nextColorRef.value = state.nextBubbleColor;
        } else if (collision.collidedBubble?.type === 'black') {
          const toRemove = handleBlackBubbleEffect(state);
          let clearedCount = 0;
          for (const bubble of toRemove) {
            const index = state.bubbles.indexOf(bubble);
            if (index > -1) {
              createParticles(bubble.x, bubble.y, bubble.color, isPlayer);
              state.bubbles.splice(index, 1);
              clearedCount++;
            }
          }
          const blackIndex = state.bubbles.indexOf(collision.collidedBubble);
          if (blackIndex > -1) {
            createParticles(
              collision.collidedBubble.x,
              collision.collidedBubble.y,
              collision.collidedBubble.color,
              isPlayer,
            );
            state.bubbles.splice(blackIndex, 1);
          }
          clearedCount += removeFloatingBubbles(state, isPlayer, true);
          if (clearedCount > 0) {
            gameStore.addClearedBubbles(clearedCount, !isPlayer);
            syncCards();
          }
          // Set pending flag — card effect fires after tracking bubbles finish
          if (clearedCount > 0) {
            if (isPlayer) {
              playerShotClearedCount = clearedCount;
              playerCardEffectPending = true;
            } else {
              aiShotClearedCount = clearedCount;
              aiCardEffectPending = true;
            }
          }
          state.currentBubble = null;
          state.isAnimating = false;
          createNewBubbleFromCharacter(state, config, character);
          nextColorRef.value = state.nextBubbleColor;
        } else if (currentType === 'white') {
          // White bubble hits top wall or non-normal bubble — find most common normal color and clear it
          const colorCounts = new Map<string, number>();
          for (const b of state.bubbles) {
            if (b.type === 'normal') {
              colorCounts.set(b.color, (colorCounts.get(b.color) ?? 0) + 1);
            }
          }
          let targetColor: string | null = null;
          let maxCount = 0;
          for (const [color, count] of colorCounts) {
            if (count > maxCount) {
              maxCount = count;
              targetColor = color;
            }
          }
          let clearedCount = 0;
          if (targetColor) {
            const toRemove = state.bubbles.filter(
              (b) => b.color === targetColor && b.type === 'normal',
            );
            for (const bubble of toRemove) {
              const index = state.bubbles.indexOf(bubble);
              if (index > -1) {
                createParticles(bubble.x, bubble.y, bubble.color, isPlayer);
                state.bubbles.splice(index, 1);
                clearedCount++;
              }
            }
          }
          clearedCount += removeFloatingBubbles(state, isPlayer, true);
          if (clearedCount > 0) {
            gameStore.addClearedBubbles(clearedCount, !isPlayer);
            syncCards();
            if (isPlayer) {
              playerShotClearedCount = clearedCount;
              playerCardEffectPending = true;
            } else {
              aiShotClearedCount = clearedCount;
              aiCardEffectPending = true;
            }
          }
          state.currentBubble = null;
          state.isAnimating = false;
          createNewBubbleFromCharacter(state, config, character);
          nextColorRef.value = state.nextBubbleColor;
        } else if (currentType === 'red') {
          // Red bubble hits top wall (collidedBubble is null) — clear the landing row
          const landingRow = Math.floor(
            (state.currentBubble.y - 20) / (config.BUBBLE_RADIUS * 1.7),
          );
          const toRemove = handleRedBubbleEffect(state, landingRow);
          let clearedCount = 0;
          for (const bubble of toRemove) {
            const index = state.bubbles.indexOf(bubble);
            if (index > -1) {
              createParticles(bubble.x, bubble.y, bubble.color, isPlayer);
              state.bubbles.splice(index, 1);
              clearedCount++;
            }
          }
          clearedCount += removeFloatingBubbles(state, isPlayer, true);
          if (clearedCount > 0) {
            gameStore.addClearedBubbles(clearedCount, !isPlayer);
            syncCards();
            if (isPlayer) {
              playerShotClearedCount = clearedCount;
              playerCardEffectPending = true;
            } else {
              aiShotClearedCount = clearedCount;
              aiCardEffectPending = true;
            }
          }
          state.currentBubble = null;
          state.isAnimating = false;
          createNewBubbleFromCharacter(state, config, character);
          nextColorRef.value = state.nextBubbleColor;
        } else if (currentType === 'black') {
          // Black bubble hits top wall (collidedBubble is null) — clear all normal bubbles
          const toRemove = handleBlackBubbleEffect(state);
          let clearedCount = 0;
          for (const bubble of toRemove) {
            const index = state.bubbles.indexOf(bubble);
            if (index > -1) {
              createParticles(bubble.x, bubble.y, bubble.color, isPlayer);
              state.bubbles.splice(index, 1);
              clearedCount++;
            }
          }
          clearedCount += removeFloatingBubbles(state, isPlayer, true);
          if (clearedCount > 0) {
            gameStore.addClearedBubbles(clearedCount, !isPlayer);
            syncCards();
            if (isPlayer) {
              playerShotClearedCount = clearedCount;
              playerCardEffectPending = true;
            } else {
              aiShotClearedCount = clearedCount;
              aiCardEffectPending = true;
            }
          }
          state.currentBubble = null;
          state.isAnimating = false;
          createNewBubbleFromCharacter(state, config, character);
          nextColorRef.value = state.nextBubbleColor;
        } else {
          handleBubbleAttach(state, nextColorRef, isPlayer, character);
        }
      }
    }

    updateTrackingBubbles(state, isPlayer, deltaTime);
  }

  // Draw a board
  function drawBoard(
    ctx: CanvasRenderingContext2D,
    state: BoardState,
    currentTime: number,
    character: Character | null,
  ): void {
    ctx.clearRect(0, 0, config.canvasWidth, config.canvasHeight);

    // Background GIF is now handled by <img> tag in VersusPlayingPage.vue
    // No need to draw background on canvas

    ctx.strokeStyle = 'rgba(255, 100, 100, 0.3)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, config.canvasHeight - 174); // 往上移約 10% (74px)
    ctx.lineTo(config.canvasWidth, config.canvasHeight - 174);
    ctx.stroke();

    ctx.save();
    if (state.isShaking) {
      state.shakeOffset = Math.sin(currentTime * 0.05) * 5;
      ctx.translate(state.shakeOffset, 0);
    }

    for (const bubble of state.bubbles) {
      drawBubble(ctx, bubble);
    }

    for (const tb of state.trackingBubbles) {
      drawTrackingBubble(ctx, tb);
    }

    ctx.restore();

    // 發射器固定位置（畫布底部中央）
    const shooterX = config.canvasWidth / 2;
    const shooterY = config.canvasHeight - 90;

    // 繪製發射器背景圖片（永遠顯示，不隨發射狀態閃爍）
    if (character) {
      const emitterImg = emitterImages[getEmitterImageIndex(character.id)];
      if (emitterImg && emitterImg.complete && emitterImg.naturalWidth > 0) {
        const bgH = emitterImg.naturalHeight * 0.32;
        const bgW = emitterImg.naturalWidth * 0.32;
        ctx.drawImage(emitterImg, shooterX - bgW / 2 + bgW * 0.15, shooterY - bgH / 2, bgW, bgH);
      }
    }

    // 繪製發射器箭頭圖片（永遠顯示，不隨發射狀態閃爍）
    if (arrowImage.complete && arrowImage.naturalWidth > 0) {
      ctx.save();
      ctx.translate(shooterX, shooterY);
      ctx.rotate(state.shootAngle);
      ctx.rotate((95 * Math.PI) / 180); // 順時針校正95度
      const imgH = 135; // 放大3倍 × 1.5倍
      const imgW = Math.round((arrowImage.naturalWidth / arrowImage.naturalHeight) * imgH);
      ctx.drawImage(arrowImage, -imgW / 2, -imgH / 2, imgW, imgH); // 中心對齊
      ctx.restore();
    }

    // 只在不發射時顯示預覽泡泡
    if (!state.isAnimating) {
      // 繪製「下一個泡泡」預覽（在發射器右側，使用立體效果）
      const previewRadius = 15; // 預覽泡泡半徑
      const previewX = shooterX + 87; // 發射器右側
      const previewY = shooterY + 27; // 下移

      ctx.save();

      // 1. 外陰影 - 增加立體感
      ctx.shadowColor = 'rgba(0, 0, 0, 0.35)';
      ctx.shadowBlur = 6;
      ctx.shadowOffsetX = 0;
      ctx.shadowOffsetY = 3;

      // 2. 基底漸層 - 對角線漸層，帶透明度
      const baseGradient = ctx.createLinearGradient(
        previewX - previewRadius,
        previewY - previewRadius,
        previewX + previewRadius,
        previewY + previewRadius,
      );
      baseGradient.addColorStop(0, colorWithAlpha(lightenColor(state.nextBubbleColor, 30), 0.9));
      baseGradient.addColorStop(0.5, colorWithAlpha(state.nextBubbleColor, 0.85));
      baseGradient.addColorStop(1, colorWithAlpha(darkenColor(state.nextBubbleColor, 20), 0.9));

      ctx.fillStyle = baseGradient;
      ctx.beginPath();
      ctx.arc(previewX, previewY, previewRadius, 0, Math.PI * 2);
      ctx.fill();

      // Reset shadow
      ctx.shadowColor = 'transparent';
      ctx.shadowBlur = 0;
      ctx.shadowOffsetX = 0;
      ctx.shadowOffsetY = 0;

      // 3. 內部霧面光暈 - 中心放射漸層
      const innerGlow = ctx.createRadialGradient(
        previewX,
        previewY - previewRadius * 0.2,
        0,
        previewX,
        previewY,
        previewRadius * 1.2,
      );
      innerGlow.addColorStop(0, 'rgba(255, 255, 255, 0.25)');
      innerGlow.addColorStop(0.5, 'rgba(255, 255, 255, 0.08)');
      innerGlow.addColorStop(1, 'transparent');

      ctx.fillStyle = innerGlow;
      ctx.beginPath();
      ctx.arc(previewX, previewY, previewRadius, 0, Math.PI * 2);
      ctx.fill();

      // 4. 頂部折射高光 - 模擬玻璃反光
      ctx.save();
      ctx.beginPath();
      ctx.arc(previewX, previewY, previewRadius, 0, Math.PI * 2);
      ctx.clip();

      const topHighlight = ctx.createLinearGradient(
        previewX,
        previewY - previewRadius,
        previewX,
        previewY - previewRadius * 0.3,
      );
      topHighlight.addColorStop(0, 'rgba(255, 255, 255, 0.5)');
      topHighlight.addColorStop(0.5, 'rgba(255, 255, 255, 0.2)');
      topHighlight.addColorStop(1, 'transparent');

      ctx.fillStyle = topHighlight;
      const size = previewRadius * 2;
      ctx.fillRect(previewX - previewRadius, previewY - previewRadius, size, previewRadius * 0.7);
      ctx.restore();

      // 5. 左側邊緣高光 - 側邊光線
      ctx.save();
      ctx.beginPath();
      ctx.arc(previewX, previewY, previewRadius, 0, Math.PI * 2);
      ctx.clip();

      const leftHighlight = ctx.createLinearGradient(
        previewX - previewRadius,
        previewY,
        previewX - previewRadius * 0.5,
        previewY,
      );
      leftHighlight.addColorStop(0, 'rgba(255, 255, 255, 0.3)');
      leftHighlight.addColorStop(1, 'transparent');

      ctx.fillStyle = leftHighlight;
      ctx.fillRect(previewX - previewRadius, previewY - previewRadius, previewRadius * 0.5, size);
      ctx.restore();

      // 6. 右下角陰影 - 深度陰影
      ctx.save();
      ctx.beginPath();
      ctx.arc(previewX, previewY, previewRadius, 0, Math.PI * 2);
      ctx.clip();

      const bottomShadow = ctx.createLinearGradient(
        previewX + previewRadius * 0.3,
        previewY + previewRadius * 0.3,
        previewX + previewRadius,
        previewY + previewRadius,
      );
      bottomShadow.addColorStop(0, 'transparent');
      bottomShadow.addColorStop(1, 'rgba(0, 0, 0, 0.15)');

      ctx.fillStyle = bottomShadow;
      ctx.fillRect(
        previewX + previewRadius * 0.3,
        previewY + previewRadius * 0.3,
        previewRadius * 0.7,
        previewRadius * 0.7,
      );
      ctx.restore();

      ctx.restore();
    }

    // 繪製發射中的泡泡（在箭頭上層，isAnimating 時亦需繪製）
    if (state.currentBubble) {
      drawBubble(ctx, state.currentBubble);
    }
  }

  // Handle shot count and add top row
  function handleShotCount(
    state: BoardState,
    shotCountRef: { value: number },
    character: Character,
  ): void {
    state.shotCount++;
    shotCountRef.value = state.shotCount;

    if (state.shotCount >= 10) {
      setTimeout(() => {
        if (!state.isGameOver) {
          addTopRowFromCharacter(state, config, character);
          state.shotCount = 0;
          shotCountRef.value = 0;
          state.isShaking = false;

          if (checkGameOver(state, config.canvasHeight)) {
            state.isGameOver = true;
          }
        }
      }, 500);
    } else if (state.shotCount >= 9) {
      state.isShaking = true;
    }
  }

  /**
   * 發射泡泡並播放音效
   */
  function shootWithSound(state: BoardState, angle: number): void {
    shootBubble(state, angle);
    options?.onPlayShotSound?.();
  }

  // AI logic
  function updateAI(currentTime: number): void {
    if (!aiCharacter || aiState.isGameOver || aiState.isAnimating) return;
    if (!aiState.currentBubble) return;

    // 正在瞄準中 - 執行角度動畫
    if (aiTargetAngle !== null) {
      const elapsed = currentTime - aiAimingStartTime;
      const progress = Math.min(elapsed / AI_AIM_DURATION, 1);

      // easeOutQuad 緩動
      const eased = 1 - (1 - progress) * (1 - progress);

      // 線性插值角度
      aiState.shootAngle = aiStartAngle + (aiTargetAngle - aiStartAngle) * eased;

      // 瞄準完成，發射
      if (progress >= 1) {
        shootWithSound(aiState, aiTargetAngle);
        handleShotCount(aiState, aiShotCount, aiCharacter);
        aiNextFireTime = currentTime + getNextFireDelay(aiConfig);
        aiTargetAngle = null;
      }
      return;
    }

    // 到達發射時間，開始瞄準動畫
    if (currentTime >= aiNextFireTime) {
      aiStartAngle = aiState.shootAngle;
      aiTargetAngle = getAIShootingAngle(aiState, config, aiConfig);
      aiAimingStartTime = currentTime;
    }
  }

  // Main game loop
  function gameLoop(currentTime: number): void {
    if (!lastFrameTime) lastFrameTime = currentTime;
    const deltaTime = currentTime - lastFrameTime;
    lastFrameTime = currentTime;

    if (!playerCharacter || !aiCharacter) return;

    if (!gameOverDetected) {
      // Update keyboard angle (長按左右鍵控制)
      updateKeyboardAngle();

      // Update player auto-fire timer (paused while tracking bubbles are in flight)
      if (
        !playerState.isAnimating &&
        playerState.currentBubble &&
        !playerState.isGameOver &&
        playerState.trackingBubbles.length === 0
      ) {
        playerState.autoFireTimer += deltaTime;
        if (playerState.autoFireTimer >= config.AUTO_FIRE_INTERVAL) {
          shootWithSound(playerState, playerState.shootAngle);
          handleShotCount(playerState, playerShotCount, playerCharacter);
        }
      }

      // 更新閑置倒數（剩餘秒數 ≤ 6 時顯示）
      {
        const remaining = config.AUTO_FIRE_INTERVAL - playerState.autoFireTimer;
        const secs =
          !playerState.isGameOver && remaining > 0 && remaining <= 6000
            ? Math.ceil(remaining / 1000)
            : 0;
        if (secs !== playerIdleCountdown.value) playerIdleCountdown.value = secs;
      }

      updateAI(currentTime);

      // Apply pending card effects once tracking bubbles have fully finished
      if (playerCardEffectPending && playerState.trackingBubbles.length === 0) {
        playerCardEffectPending = false;
        const count = playerShotClearedCount;
        playerShotClearedCount = 0;
        // bg.gif + fire.gif trigger when >= 5 bubbles cleared
        if (count >= 5) {
          if (replayBackgroundGif) {
            console.log(`   🎬 Player GIF 動畫！(消除 ${count} 顆 >= 5)`);
            replayBackgroundGif(true);
          }
          if (options?.onPlayCharacterAnimation) {
            options.onPlayCharacterAnimation(true, 'fire', 2500);
          }
        }
        applyCardEffect(true);
      }
      if (aiCardEffectPending && aiState.trackingBubbles.length === 0) {
        aiCardEffectPending = false;
        const count = aiShotClearedCount;
        aiShotClearedCount = 0;
        // bg.gif + fire.gif trigger when >= 5 bubbles cleared
        if (count >= 5) {
          if (replayBackgroundGif) {
            console.log(`   🎬 AI GIF 動畫！(消除 ${count} 顆 >= 5)`);
            replayBackgroundGif(false);
          }
          if (options?.onPlayCharacterAnimation) {
            options.onPlayCharacterAnimation(false, 'fire', 2500);
          }
        }
        applyCardEffect(false);
      }

      updateBoard(playerState, playerNextColor, true, playerCharacter, deltaTime);
      updateBoard(aiState, aiNextColor, false, aiCharacter, deltaTime);

      // 偵測到遊戲結束，觸發掉落動畫（只執行一次）
      if (playerState.isGameOver || aiState.isGameOver) {
        gameOverDetected = true;

        if (playerState.isGameOver) {
          playerFallingBubbles = triggerFallingAnimation(playerState);
          playerState.bubbles = [];
          playerState.trackingBubbles = [];
        }
        if (aiState.isGameOver) {
          aiFallingBubbles = triggerFallingAnimation(aiState);
          aiState.bubbles = [];
          aiState.trackingBubbles = [];
        }

        const winner =
          playerState.isGameOver && aiState.isGameOver
            ? 'draw'
            : playerState.isGameOver
              ? 'ai'
              : 'player';

        if (winner === 'player') {
          // 播放遊戲結束音效 + 勝利音效
          options?.onGameEnd?.();
          options?.onPlayerWin?.();
          // 觸發玩家 win 和 AI die 動畫
          if (options?.onPlayCharacterAnimation) {
            options.onPlayCharacterAnimation(true, 'win', 3000);
            options.onPlayCharacterAnimation(false, 'die', 3000);
          }
          gameStore.recordWin();
          // 等待 die 動畫播完才開始下一場（3秒）
          setTimeout(() => {
            startNextBattle();
          }, 3000);
        } else if (winner === 'ai') {
          // 播放遊戲結束音效 + 失敗音效
          options?.onGameEnd?.();
          options?.onPlayerLose?.();
          // 觸發 AI win 和玩家 die 動畫
          if (options?.onPlayCharacterAnimation) {
            options.onPlayCharacterAnimation(false, 'win', 3000);
            options.onPlayCharacterAnimation(true, 'die', 3000);
          }
          // 等待 die 動畫播完才導航（3秒）
          setTimeout(() => {
            void router.push('/versus/loading');
          }, 3000);
        } else {
          // 平局 - 只播放遊戲結束音效
          options?.onGameEnd?.();
          if (options?.onPlayCharacterAnimation) {
            options.onPlayCharacterAnimation(true, 'die', 3000);
            options.onPlayCharacterAnimation(false, 'die', 3000);
          }
          setTimeout(() => {
            void router.push('/versus/loading');
          }, 3000);
        }
      }
    }

    drawBoard(playerCtx, playerState, currentTime, playerCharacter);
    drawBoard(aiCtx, aiState, currentTime, aiCharacter);

    // 繪製掉落泡泡動畫（覆蓋在棋盤上層）
    if (playerFallingBubbles.length > 0) {
      updateAndDrawFallingBubbles(playerCtx, playerFallingBubbles, deltaTime);
    }
    if (aiFallingBubbles.length > 0) {
      updateAndDrawFallingBubbles(aiCtx, aiFallingBubbles, deltaTime);
    }

    animationId = requestAnimationFrame(gameLoop);
  }

  // Keyboard event handlers
  function handleKeyDown(e: KeyboardEvent): void {
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight' || e.key === ' ') {
      e.preventDefault();
      keysPressed.add(e.key);

      // 空白鍵發射
      if (e.key === ' ' && !e.repeat) {
        if (
          playerCharacter &&
          playerState.currentBubble &&
          !playerState.isAnimating &&
          !playerState.isGameOver &&
          playerState.trackingBubbles.length === 0
        ) {
          shootWithSound(playerState, playerState.shootAngle);
          handleShotCount(playerState, playerShotCount, playerCharacter);
        }
      }
    }
  }

  function handleKeyUp(e: KeyboardEvent): void {
    keysPressed.delete(e.key);
  }

  // Update angle based on keyboard input (called in game loop)
  function updateKeyboardAngle(): void {
    if (!playerState.currentBubble || playerState.isAnimating || playerState.isGameOver) return;

    if (keysPressed.has('ArrowLeft')) {
      playerState.shootAngle -= ANGLE_SPEED;
      if (playerState.shootAngle < -Math.PI + 0.2) {
        playerState.shootAngle = -Math.PI + 0.2;
      }
    }
    if (keysPressed.has('ArrowRight')) {
      playerState.shootAngle += ANGLE_SPEED;
      if (playerState.shootAngle > -0.2) {
        playerState.shootAngle = -0.2;
      }
    }
  }

  // Initialize game
  // 觸發輸方泡泡掉落動畫
  function triggerFallingAnimation(state: BoardState): FallingBubble[] {
    return state.bubbles.map((bubble) => ({
      x: bubble.x,
      y: bubble.y,
      vx: (Math.random() - 0.5) * 2,
      vy: Math.random() * 2 - 0.5,
      radius: bubble.radius,
      opacity: 0.75,
    }));
  }

  // 更新並繪製掉落中的泡泡
  function updateAndDrawFallingBubbles(
    ctx: CanvasRenderingContext2D,
    fallingBubbles: FallingBubble[],
    deltaTime: number,
  ): void {
    const dt = deltaTime / 16;
    for (const b of fallingBubbles) {
      b.vy += 0.15 * dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.opacity -= 0.008 * dt;
    }
    for (const b of fallingBubbles) {
      if (b.opacity <= 0) continue;
      ctx.save();
      ctx.globalAlpha = Math.max(0, b.opacity);
      ctx.fillStyle = '#888888';
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  function initGame(): void {
    if (!playerCharacter || !aiCharacter) return;

    playerState = createBoardState(config);
    initBoardBubblesFromCharacter(playerState, config, playerCharacter, 1);
    createNewBubbleFromCharacter(playerState, config, playerCharacter);
    playerShotCount.value = 0;
    playerNextColor.value = playerState.nextBubbleColor;

    aiState = createBoardState(config);
    initBoardBubblesFromCharacter(aiState, config, aiCharacter, 1);
    createNewBubbleFromCharacter(aiState, config, aiCharacter);
    aiShotCount.value = 0;
    aiNextColor.value = aiState.nextBubbleColor;

    aiNextFireTime = performance.now() + getNextFireDelay(aiConfig);

    lastFrameTime = 0;
    gameOverDetected = false;
    playerFallingBubbles = [];
    aiFallingBubbles = [];
    playerIdleCountdown.value = 0;
    playerCardEffectPending = false;
    aiCardEffectPending = false;
    playerShotClearedCount = 0;
    aiShotClearedCount = 0;
    syncCards();
  }

  // Start battle with characters from store
  function startBattle(): void {
    // Get characters from store
    playerCharacter = gameStore.playerCharacter;
    aiCharacter = gameStore.currentOpponent;

    if (!playerCharacter || !aiCharacter) {
      void router.replace('/versus/select');
      return;
    }

    // Set AI difficulty based on opponent number
    const opponentNumber = gameStore.battleStats.winStreak + 1;
    aiConfig = getAIConfigByOpponentNumber(opponentNumber);

    setTimeout(() => {
      const playerCanvas = playerCanvasRef.value;
      const aiCanvas = aiCanvasRef.value;
      if (!playerCanvas || !aiCanvas) return;

      const pCtx = playerCanvas.getContext('2d');
      const aCtx = aiCanvas.getContext('2d');
      if (!pCtx || !aCtx) return;

      playerCtx = pCtx;
      aiCtx = aCtx;

      playerCanvas.width = config.canvasWidth;
      playerCanvas.height = config.canvasHeight;
      aiCanvas.width = config.canvasWidth;
      aiCanvas.height = config.canvasHeight;

      // Background GIFs are now handled by <img> tags in VersusPlayingPage.vue
      // No need to load background images here

      // 鍵盤控制
      window.addEventListener('keydown', handleKeyDown);
      window.addEventListener('keyup', handleKeyUp);

      initGame();
      animationId = requestAnimationFrame(gameLoop);
    }, 50);
  }

  // Start next battle after win
  function startNextBattle(): void {
    cancelAnimationFrame(animationId);

    // 清空兩邊棋盤，避免 VS 動畫期間仍顯示舊泡泡牆
    playerState.bubbles = [];
    playerState.trackingBubbles = [];
    playerState.currentBubble = null;
    aiState.bubbles = [];
    aiState.trackingBubbles = [];
    aiState.currentBubble = null;
    playerFallingBubbles = [];
    aiFallingBubbles = [];
    if (playerCtx) playerCtx.clearRect(0, 0, config.canvasWidth, config.canvasHeight);
    if (aiCtx) aiCtx.clearRect(0, 0, config.canvasWidth, config.canvasHeight);

    gameStore.resetForNewBattle();
    syncCards();

    // Select new opponent
    const opponent = gameStore.selectRandomOpponent();
    aiCharacter = opponent;
    gameStore.setOpponentName(opponent.name);

    // Update AI difficulty based on new opponent number
    const opponentNumber = gameStore.battleStats.winStreak + 1;
    aiConfig = getAIConfigByOpponentNumber(opponentNumber);

    // Background GIFs are now handled by <img> tags in VersusPlayingPage.vue
    // The page component will reactively update the background when currentOpponent changes

    // 如果有回調，讓頁面處理動畫；否則直接開始
    if (options?.onNextBattleReady) {
      options.onNextBattleReady();
    } else {
      initGame();
      lastFrameTime = 0;
      animationId = requestAnimationFrame(gameLoop);
    }
  }

  // Cleanup
  function cleanup(): void {
    cancelAnimationFrame(animationId);

    // Background GIFs are now handled by <img> tags in VersusPlayingPage.vue
    // No need to clear background image cache

    const playerCanvas = playerCanvasRef.value;
    if (playerCanvas) {
      // no canvas event listeners to remove
    }
    // 移除鍵盤事件監聽器
    window.removeEventListener('keydown', handleKeyDown);
    window.removeEventListener('keyup', handleKeyUp);
    keysPressed.clear();
  }

  // 供 UI 按鈕呼叫：模擬方向鍵按下/放開
  function pressPlayerKey(key: 'ArrowLeft' | 'ArrowRight'): void {
    keysPressed.add(key);
  }

  function releasePlayerKey(key: 'ArrowLeft' | 'ArrowRight'): void {
    keysPressed.delete(key);
  }

  // 供 UI 按鈕呼叫：發射泡泡
  function shootPlayer(): void {
    if (
      !playerCharacter ||
      !playerState.currentBubble ||
      playerState.isAnimating ||
      playerState.isGameOver ||
      playerState.trackingBubbles.length > 0
    )
      return;
    shootWithSound(playerState, playerState.shootAngle);
    handleShotCount(playerState, playerShotCount, playerCharacter);
  }

  return {
    playerCanvasRef,
    aiCanvasRef,
    gameContainerRef,
    gameScale,
    playerNextColor,
    aiNextColor,
    playerShotCount,
    aiShotCount,
    playerCards,
    aiCards,
    playerIdleCountdown,
    startBattle,
    cleanup,
    calculateScale,
    pressPlayerKey,
    releasePlayerKey,
    shootPlayer,
  };
}
