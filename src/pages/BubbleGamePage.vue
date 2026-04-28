<template>
  <div ref="gameContainerRef" class="game-container">
    <div class="game-info">
      <div class="score">
        分數: <span>{{ score }}</span>
      </div>
      <div class="shot-count" :class="{ warning: shotCount >= 9 }">
        發射: <span>{{ shotCount }}</span
        >/10
      </div>
      <div class="level">
        關卡: <span>{{ level }}</span>
      </div>
    </div>

    <canvas ref="canvasRef" class="game-canvas"></canvas>

    <div v-if="isGameOver" class="game-over">
      <h2>遊戲結束！</h2>
      <div class="final-score">最終分數: {{ score }}</div>
      <button class="restart-btn" @click="restartGame">重新開始</button>
    </div>

    <div v-if="isLevelComplete" class="level-complete">
      <h2>關卡完成！</h2>
      <div class="final-score">當前分數: {{ score }}</div>
      <button class="next-level-btn" @click="nextLevel">下一關</button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted, onUnmounted } from 'vue';
import type { Bubble, TrackingBubble, BubbleType } from 'src/types/Game';

// 遊戲常數
const BUBBLE_RADIUS = 18;
const COLS = 10;
const BUBBLE_COLORS = ['#44ff44', '#ffdd44', '#4488ff', '#aa44ff']; // 綠、黃、藍、紫
const AUTO_FIRE_INTERVAL = 30000;
const COUNTDOWN_START = 3000;

// 特殊泡泡顏色
const SPECIAL_COLORS = {
  white: '#ffffff',
  red: '#ff4444',
  black: '#222222',
  transparent: 'rgba(255, 255, 255, 0.5)',
  brown_square: '#8B4513',
};

// Canvas 參照
const canvasRef = ref<HTMLCanvasElement | null>(null);
const gameContainerRef = ref<HTMLElement | null>(null);
let ctx: CanvasRenderingContext2D;
const canvasWidth = 360;
const canvasHeight = 520;

// 遊戲狀態（響應式）
const score = ref(0);
const level = ref(1);
const shotCount = ref(0);
const nextBubbleColor = ref(BUBBLE_COLORS[0]);
const isGameOver = ref(false);
const isLevelComplete = ref(false);

// 遊戲狀態（非響應式，用於遊戲循環）
let bubbles: Bubble[] = [];
let trackingBubbles: TrackingBubble[] = [];
let currentBubble: Bubble | null = null;
let shootAngle = 0;
let isAnimating = false;
let combo = 0;
let isShaking = false;
let shakeOffset = 0;
let autoFireTimer = 0;
let lastFrameTime = 0;
let row0IsOdd = false;
let animationId: number;

// 輔助函數：顏色處理
function lightenColor(color: string, percent: number): string {
  const num = parseInt(color.replace('#', ''), 16);
  const amt = Math.round(2.55 * percent);
  const R = (num >> 16) + amt;
  const G = ((num >> 8) & 0x00ff) + amt;
  const B = (num & 0x0000ff) + amt;
  return (
    '#' +
    (
      0x1000000 +
      (R < 255 ? (R < 1 ? 0 : R) : 255) * 0x10000 +
      (G < 255 ? (G < 1 ? 0 : G) : 255) * 0x100 +
      (B < 255 ? (B < 1 ? 0 : B) : 255)
    )
      .toString(16)
      .slice(1)
  );
}

function darkenColor(color: string, percent: number): string {
  const num = parseInt(color.replace('#', ''), 16);
  const amt = Math.round(2.55 * percent);
  const R = (num >> 16) - amt;
  const G = ((num >> 8) & 0x00ff) - amt;
  const B = (num & 0x0000ff) - amt;
  return (
    '#' +
    (0x1000000 + (R > 0 ? R : 0) * 0x10000 + (G > 0 ? G : 0) * 0x100 + (B > 0 ? B : 0))
      .toString(16)
      .slice(1)
  );
}

function colorWithAlpha(color: string, alpha: number): string {
  const num = parseInt(color.replace('#', ''), 16);
  const R = (num >> 16) & 0xff;
  const G = (num >> 8) & 0xff;
  const B = num & 0xff;
  return `rgba(${R}, ${G}, ${B}, ${alpha})`;
}

// 判斷某行是否為奇數排模式（需要偏移）
function isRowOdd(row: number): boolean {
  return row0IsOdd ? row % 2 === 0 : row % 2 === 1;
}

// 取得某行的偏移量
function getRowOffset(row: number): number {
  return isRowOdd(row) ? BUBBLE_RADIUS : 0;
}

// 創建泡泡
function createBubble(
  x: number,
  y: number,
  color: string,
  row: number = -1,
  col: number = -1,
  type: BubbleType = 'normal',
): Bubble {
  return {
    x,
    y,
    color,
    radius: BUBBLE_RADIUS,
    vx: 0,
    vy: 0,
    row,
    col,
    isFloating: false,
    scale: 1,
    opacity: 1,
    type,
    isSquare: type === 'brown_square',
  };
}

// 創建追蹤泡泡
function createTrackingBubble(
  x: number,
  y: number,
  color: string,
  assignedTarget: Bubble | null = null,
): TrackingBubble {
  return {
    x,
    y,
    color,
    radius: BUBBLE_RADIUS,
    target: assignedTarget,
    speed: 6,
    opacity: 1,
    scale: 1,
    state: 'falling',
    fallSpeed: 3,
    fallDistance: 0,
    maxFallDistance: 40 + Math.random() * 30,
    startY: y,
  };
}

// 繪製泡泡
function drawBubble(bubble: Bubble): void {
  ctx.save();
  ctx.globalAlpha = bubble.opacity;

  const scaledRadius = bubble.radius * bubble.scale;
  const size = scaledRadius * 2;
  const cornerRadius = scaledRadius * 0.25; // 圓角比例

  // 處理方塊土色障礙物
  if (bubble.type === 'brown_square') {
    const squareSize = scaledRadius * 1.8;
    ctx.fillStyle = SPECIAL_COLORS.brown_square;
    ctx.fillRect(bubble.x - squareSize / 2, bubble.y - squareSize / 2, squareSize, squareSize);
    ctx.strokeStyle = darkenColor(SPECIAL_COLORS.brown_square, 30);
    ctx.lineWidth = 2;
    ctx.strokeRect(bubble.x - squareSize / 2, bubble.y - squareSize / 2, squareSize, squareSize);
    ctx.restore();
    return;
  }

  // 處理半透明白障礙物
  if (bubble.type === 'transparent') {
    ctx.globalAlpha = bubble.opacity * 0.5;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.roundRect(bubble.x - scaledRadius, bubble.y - scaledRadius, size, size, cornerRadius);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.8)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
    return;
  }

  // === 霧面冰塊效果 ===

  // 1. 外陰影 - 增加立體感
  ctx.shadowColor = 'rgba(0, 0, 0, 0.35)';
  ctx.shadowBlur = 6;
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = 3;

  // 2. 基底漸層 - 對角線漸層，帶透明度
  const baseGradient = ctx.createLinearGradient(
    bubble.x - scaledRadius,
    bubble.y - scaledRadius,
    bubble.x + scaledRadius,
    bubble.y + scaledRadius,
  );
  baseGradient.addColorStop(0, colorWithAlpha(lightenColor(bubble.color, 30), 0.9));
  baseGradient.addColorStop(0.5, colorWithAlpha(bubble.color, 0.85));
  baseGradient.addColorStop(1, colorWithAlpha(darkenColor(bubble.color, 20), 0.9));

  ctx.fillStyle = baseGradient;
  ctx.beginPath();
  ctx.roundRect(bubble.x - scaledRadius, bubble.y - scaledRadius, size, size, cornerRadius);
  ctx.fill();

  // Reset shadow
  ctx.shadowColor = 'transparent';
  ctx.shadowBlur = 0;
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = 0;

  // 3. 內部霧面光暈 - 中心放射漸層
  const innerGlow = ctx.createRadialGradient(
    bubble.x,
    bubble.y - scaledRadius * 0.2,
    0,
    bubble.x,
    bubble.y,
    scaledRadius * 1.2,
  );
  innerGlow.addColorStop(0, 'rgba(255, 255, 255, 0.25)');
  innerGlow.addColorStop(0.5, 'rgba(255, 255, 255, 0.08)');
  innerGlow.addColorStop(1, 'transparent');

  ctx.fillStyle = innerGlow;
  ctx.beginPath();
  ctx.roundRect(bubble.x - scaledRadius, bubble.y - scaledRadius, size, size, cornerRadius);
  ctx.fill();

  // 4. 頂部折射高光 - 模擬玻璃反光
  const topHighlight = ctx.createLinearGradient(
    bubble.x,
    bubble.y - scaledRadius,
    bubble.x,
    bubble.y - scaledRadius * 0.3,
  );
  topHighlight.addColorStop(0, 'rgba(255, 255, 255, 0.5)');
  topHighlight.addColorStop(0.5, 'rgba(255, 255, 255, 0.2)');
  topHighlight.addColorStop(1, 'transparent');

  ctx.fillStyle = topHighlight;
  ctx.beginPath();
  ctx.roundRect(
    bubble.x - scaledRadius + 2,
    bubble.y - scaledRadius + 1,
    size - 4,
    scaledRadius * 0.7,
    [cornerRadius, cornerRadius, 0, 0],
  );
  ctx.fill();

  // 5. 左側邊緣高光 - 側邊光線
  const leftHighlight = ctx.createLinearGradient(
    bubble.x - scaledRadius,
    bubble.y,
    bubble.x - scaledRadius * 0.5,
    bubble.y,
  );
  leftHighlight.addColorStop(0, 'rgba(255, 255, 255, 0.3)');
  leftHighlight.addColorStop(1, 'transparent');

  ctx.fillStyle = leftHighlight;
  ctx.beginPath();
  ctx.roundRect(
    bubble.x - scaledRadius + 1,
    bubble.y - scaledRadius + 3,
    scaledRadius * 0.4,
    size - 6,
    [cornerRadius, 0, 0, cornerRadius],
  );
  ctx.fill();

  // 6. 右下角陰影 - 深度陰影
  const bottomShadow = ctx.createLinearGradient(
    bubble.x + scaledRadius * 0.3,
    bubble.y + scaledRadius * 0.3,
    bubble.x + scaledRadius,
    bubble.y + scaledRadius,
  );
  bottomShadow.addColorStop(0, 'transparent');
  bottomShadow.addColorStop(1, 'rgba(0, 0, 0, 0.2)');

  ctx.fillStyle = bottomShadow;
  ctx.beginPath();
  ctx.roundRect(bubble.x - scaledRadius, bubble.y - scaledRadius, size, size, cornerRadius);
  ctx.fill();

  // 7. 角落鏡面高光 - 左上角亮點
  ctx.save();
  ctx.translate(bubble.x - scaledRadius * 0.5, bubble.y - scaledRadius * 0.5);
  const cornerHighlight = ctx.createRadialGradient(0, 0, 0, 0, 0, scaledRadius * 0.35);
  cornerHighlight.addColorStop(0, 'rgba(255, 255, 255, 0.7)');
  cornerHighlight.addColorStop(0.4, 'rgba(255, 255, 255, 0.3)');
  cornerHighlight.addColorStop(1, 'transparent');
  ctx.fillStyle = cornerHighlight;
  ctx.beginPath();
  ctx.arc(0, 0, scaledRadius * 0.35, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // 8. 次要小高光 - 右下角反光
  ctx.save();
  ctx.translate(bubble.x + scaledRadius * 0.35, bubble.y + scaledRadius * 0.4);
  const smallHighlight = ctx.createRadialGradient(0, 0, 0, 0, 0, scaledRadius * 0.18);
  smallHighlight.addColorStop(0, 'rgba(255, 255, 255, 0.4)');
  smallHighlight.addColorStop(1, 'transparent');
  ctx.fillStyle = smallHighlight;
  ctx.beginPath();
  ctx.arc(0, 0, scaledRadius * 0.18, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // 9. 細邊框 - 玻璃邊緣定義
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(bubble.x - scaledRadius, bubble.y - scaledRadius, size, size, cornerRadius);
  ctx.stroke();

  // 繪製特殊泡泡符號
  if (bubble.type === 'white' || bubble.type === 'red' || bubble.type === 'black') {
    ctx.fillStyle = bubble.type === 'black' ? '#ffffff' : '#000000';
    ctx.font = `bold ${scaledRadius * 0.9}px Arial`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    let symbol = '';
    if (bubble.type === 'white') symbol = '★';
    else if (bubble.type === 'red') symbol = '↔';
    else if (bubble.type === 'black') symbol = '✦';
    ctx.fillText(symbol, bubble.x, bubble.y);
  }

  ctx.restore();
}

// 繪製追蹤泡泡
function drawTrackingBubble(tb: TrackingBubble): void {
  ctx.save();
  ctx.globalAlpha = tb.opacity;

  const scaledRadius = tb.radius * tb.scale;
  const size = scaledRadius * 2;
  const cornerRadius = scaledRadius * 0.25;

  // 發光效果 (保持追蹤泡泡的發光特效)
  ctx.shadowColor = tb.color;
  ctx.shadowBlur = 15;

  // === 霧面冰塊效果 (追蹤版本) ===

  // 基底漸層 - 對角線漸層，帶透明度
  const baseGradient = ctx.createLinearGradient(
    tb.x - scaledRadius,
    tb.y - scaledRadius,
    tb.x + scaledRadius,
    tb.y + scaledRadius,
  );
  baseGradient.addColorStop(0, colorWithAlpha(lightenColor(tb.color, 30), 0.9));
  baseGradient.addColorStop(0.5, colorWithAlpha(tb.color, 0.85));
  baseGradient.addColorStop(1, colorWithAlpha(darkenColor(tb.color, 20), 0.9));

  ctx.fillStyle = baseGradient;
  ctx.beginPath();
  ctx.roundRect(tb.x - scaledRadius, tb.y - scaledRadius, size, size, cornerRadius);
  ctx.fill();

  // Reset shadow for highlights
  ctx.shadowColor = 'transparent';
  ctx.shadowBlur = 0;

  // 內部霧面光暈
  const innerGlow = ctx.createRadialGradient(
    tb.x,
    tb.y - scaledRadius * 0.2,
    0,
    tb.x,
    tb.y,
    scaledRadius * 1.2,
  );
  innerGlow.addColorStop(0, 'rgba(255, 255, 255, 0.25)');
  innerGlow.addColorStop(0.5, 'rgba(255, 255, 255, 0.08)');
  innerGlow.addColorStop(1, 'transparent');

  ctx.fillStyle = innerGlow;
  ctx.beginPath();
  ctx.roundRect(tb.x - scaledRadius, tb.y - scaledRadius, size, size, cornerRadius);
  ctx.fill();

  // 頂部折射高光
  const topHighlight = ctx.createLinearGradient(
    tb.x,
    tb.y - scaledRadius,
    tb.x,
    tb.y - scaledRadius * 0.3,
  );
  topHighlight.addColorStop(0, 'rgba(255, 255, 255, 0.5)');
  topHighlight.addColorStop(0.5, 'rgba(255, 255, 255, 0.2)');
  topHighlight.addColorStop(1, 'transparent');

  ctx.fillStyle = topHighlight;
  ctx.beginPath();
  ctx.roundRect(tb.x - scaledRadius + 2, tb.y - scaledRadius + 1, size - 4, scaledRadius * 0.7, [
    cornerRadius,
    cornerRadius,
    0,
    0,
  ]);
  ctx.fill();

  // 角落鏡面高光 - 左上角亮點
  ctx.save();
  ctx.translate(tb.x - scaledRadius * 0.5, tb.y - scaledRadius * 0.5);
  const cornerHighlight = ctx.createRadialGradient(0, 0, 0, 0, 0, scaledRadius * 0.35);
  cornerHighlight.addColorStop(0, 'rgba(255, 255, 255, 0.7)');
  cornerHighlight.addColorStop(0.4, 'rgba(255, 255, 255, 0.3)');
  cornerHighlight.addColorStop(1, 'transparent');
  ctx.fillStyle = cornerHighlight;
  ctx.beginPath();
  ctx.arc(0, 0, scaledRadius * 0.35, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // 次要小高光 - 右下角反光
  ctx.save();
  ctx.translate(tb.x + scaledRadius * 0.35, tb.y + scaledRadius * 0.4);
  const smallHighlight = ctx.createRadialGradient(0, 0, 0, 0, 0, scaledRadius * 0.18);
  smallHighlight.addColorStop(0, 'rgba(255, 255, 255, 0.4)');
  smallHighlight.addColorStop(1, 'transparent');
  ctx.fillStyle = smallHighlight;
  ctx.beginPath();
  ctx.arc(0, 0, scaledRadius * 0.18, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // 細邊框
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(tb.x - scaledRadius, tb.y - scaledRadius, size, size, cornerRadius);
  ctx.stroke();

  ctx.restore();
}

// 更新泡泡位置
function updateBubble(bubble: Bubble): void {
  if (bubble.isFloating) {
    bubble.x += bubble.vx;
    bubble.y += bubble.vy;

    // 牆壁反彈
    if (bubble.x - bubble.radius <= 0 || bubble.x + bubble.radius >= canvasWidth) {
      bubble.vx = -bubble.vx;
    }
  }
}

// 創建粒子效果
function createParticles(x: number, y: number, color: string): void {
  const container = gameContainerRef.value;
  if (!container) return;

  for (let i = 0; i < 8; i++) {
    const particle = document.createElement('div');
    particle.className = 'particle';
    particle.style.left = x + 'px';
    particle.style.top = y + 60 + 'px'; // 加上 game-info 的高度偏移
    particle.style.width = '10px';
    particle.style.height = '10px';
    particle.style.background = color;
    particle.style.setProperty('--dx', (Math.random() - 0.5) * 100 + 'px');
    particle.style.setProperty('--dy', (Math.random() - 0.5) * 100 + 'px');
    container.appendChild(particle);

    setTimeout(() => particle.remove(), 600);
  }
}

// 顯示連擊
function showCombo(x: number, y: number, comboCount: number): void {
  const container = gameContainerRef.value;
  if (!container) return;

  const comboText = document.createElement('div');
  comboText.className = 'combo-text';
  comboText.textContent = `連擊 x${comboCount}!`;
  comboText.style.left = x + 'px';
  comboText.style.top = y + 60 + 'px';
  container.appendChild(comboText);

  setTimeout(() => comboText.remove(), 1000);
}

// 獲取鄰居泡泡
function getNeighbors(bubble: Bubble): Bubble[] {
  const neighbors: Bubble[] = [];
  const offsets: [number, number][] = isRowOdd(bubble.row)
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

  for (const [dr, dc] of offsets) {
    const newRow = bubble.row + dr;
    const newCol = bubble.col + dc;

    const neighbor = bubbles.find((b) => b.row === newRow && b.col === newCol);
    if (neighbor) neighbors.push(neighbor);
  }

  return neighbors;
}

// 移除懸空泡泡
function removeFloatingBubbles(triggerTracking: boolean = false): void {
  const connected = new Set<string>();

  // 方塊土色障礙物永遠不會掉落
  bubbles
    .filter((b) => b.type === 'brown_square')
    .forEach((b) => {
      connected.add(`${b.row},${b.col}`);
    });

  // 標記所有與頂部連接的泡泡
  function markConnected(bubble: Bubble): void {
    const key = `${bubble.row},${bubble.col}`;
    if (connected.has(key)) return;

    connected.add(key);
    const neighbors = getNeighbors(bubble);
    for (const neighbor of neighbors) {
      markConnected(neighbor);
    }
  }

  // 從頂部開始標記
  bubbles.filter((b) => b.row === 0).forEach((b) => markConnected(b));

  // 找出懸空的泡泡
  const floating = bubbles.filter((b) => !connected.has(`${b.row},${b.col}`));

  // 如果觸發追蹤機制，為每個懸空泡泡生成同色追蹤泡泡
  // 只有普通泡泡（綠、黃、藍、紫）才產生追蹤泡泡
  if (triggerTracking && floating.length > 0) {
    const assignedTargets = new Set<Bubble>();

    for (const floatingBubble of floating) {
      // 跳過特殊泡泡
      if (floatingBubble.type !== 'normal') continue;

      const availableTargets = bubbles.filter(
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
          selectedTarget,
        );
        trackingBubbles.push(trackingBubble);
      }
    }
  }

  // 移除所有懸空泡泡
  for (const bubble of floating) {
    createParticles(bubble.x, bubble.y, bubble.color);
    const index = bubbles.indexOf(bubble);
    if (index > -1) {
      bubbles.splice(index, 1);
      score.value += 20;
    }
  }
}

// 檢查匹配（通用版本）
function checkMatchesForBubble(targetBubble: Bubble): void {
  // 只有 normal 類型才參與配對
  if (targetBubble.type !== 'normal') return;

  const visited = new Set<string>();

  function findMatches(bubble: Bubble): Bubble[] {
    const key = `${bubble.row},${bubble.col}`;
    if (visited.has(key)) return [];

    visited.add(key);
    const group = [bubble];

    const neighbors = getNeighbors(bubble);
    for (const neighbor of neighbors) {
      // 只配對同類型 normal 的鄰居
      if (neighbor.color === bubble.color && neighbor.type === 'normal') {
        group.push(...findMatches(neighbor));
      }
    }

    return group;
  }

  const matchGroup = findMatches(targetBubble);

  if (matchGroup.length >= 3) {
    combo++;
    let points = 0;

    for (const bubble of matchGroup) {
      const index = bubbles.indexOf(bubble);
      if (index > -1) {
        createParticles(bubble.x, bubble.y, bubble.color);
        bubbles.splice(index, 1);
        points += 10 * combo;
      }
    }

    score.value += points;

    if (combo > 1) {
      showCombo(targetBubble.x, targetBubble.y, combo);
    }

    removeFloatingBubbles(true);
  } else {
    combo = 0;
  }
}

// 追蹤泡泡尋找目標
function findTargetForTrackingBubble(tb: TrackingBubble): void {
  if (tb.target && bubbles.includes(tb.target)) {
    return;
  }
  const sameColorBubbles = bubbles.filter((b) => b.color === tb.color);
  if (sameColorBubbles.length > 0) {
    tb.target = sameColorBubbles[Math.floor(Math.random() * sameColorBubbles.length)] ?? null;
  } else {
    tb.target = null;
  }
}

// 尋找匹配組（用於模擬檢查）
function findMatchGroupForBubble(targetBubble: Bubble, allBubbles: Bubble[]): Bubble[] {
  if (targetBubble.type !== 'normal') return [];

  const visited = new Set<string>();

  function getNeighborsFrom(bubble: Bubble, bubbleList: Bubble[]): Bubble[] {
    const neighbors: Bubble[] = [];
    const offsets: [number, number][] = isRowOdd(bubble.row)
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

    for (const [dr, dc] of offsets) {
      const newRow = bubble.row + dr;
      const newCol = bubble.col + dc;
      const neighbor = bubbleList.find((b) => b.row === newRow && b.col === newCol);
      if (neighbor) neighbors.push(neighbor);
    }
    return neighbors;
  }

  function findMatches(bubble: Bubble): Bubble[] {
    const key = `${bubble.row},${bubble.col}`;
    if (visited.has(key)) return [];

    visited.add(key);
    const group = [bubble];

    const neighbors = getNeighborsFrom(bubble, allBubbles);
    for (const neighbor of neighbors) {
      if (neighbor.color === bubble.color && neighbor.type === 'normal') {
        group.push(...findMatches(neighbor));
      }
    }

    return group;
  }

  return findMatches(targetBubble);
}

// 追蹤泡泡碰撞處理
function onTrackingBubbleCollision(tb: TrackingBubble): void {
  if (!tb.target) return;

  const targetRow = tb.target.row;
  const targetCol = tb.target.col;

  const offsets: [number, number][] = isRowOdd(targetRow)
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

    const maxCol = isRowOdd(newRow) ? COLS - 1 : COLS;
    if (newRow < 0 || newCol < 0 || newCol >= maxCol) continue;

    const occupied = bubbles.find((b) => b.row === newRow && b.col === newCol);
    if (!occupied) {
      attachRow = newRow;
      attachCol = newCol;
      break;
    }
  }

  if (attachRow === -1) {
    checkMatchesForBubble(tb.target);
    return;
  }

  const offset = getRowOffset(attachRow);
  const gridX = attachCol * BUBBLE_RADIUS * 2 + BUBBLE_RADIUS + offset;
  const gridY = attachRow * BUBBLE_RADIUS * 1.7 + BUBBLE_RADIUS + 20;

  // 附著前先模擬檢查是否能形成 3 個以上同色消除
  const tempBubble = createBubble(gridX, gridY, tb.color, attachRow, attachCol);
  const tempBubbles = [...bubbles, tempBubble];
  const matchGroup = findMatchGroupForBubble(tempBubble, tempBubbles);

  if (matchGroup.length >= 3) {
    // 能消除：附著並觸發消除
    bubbles.push(tempBubble);
    checkMatchesForBubble(tempBubble);
  } else {
    // 無法消除：追蹤泡泡自己消失（不附著）
    createParticles(tb.x, tb.y, tb.color);
  }
}

// 更新追蹤泡泡
function updateTrackingBubble(tb: TrackingBubble): boolean {
  // 掉落階段
  if (tb.state === 'falling') {
    tb.y += tb.fallSpeed;
    tb.fallDistance = tb.y - tb.startY;

    if (tb.fallDistance >= tb.maxFallDistance) {
      tb.state = 'tracking';
      if (!tb.target || !bubbles.includes(tb.target)) {
        findTargetForTrackingBubble(tb);
      }
      if (!tb.target) {
        createParticles(tb.x, tb.y, tb.color);
        return false;
      }
    }
    return true;
  }

  // 追蹤階段
  if (!tb.target || !bubbles.includes(tb.target)) {
    findTargetForTrackingBubble(tb);
    if (!tb.target) {
      createParticles(tb.x, tb.y, tb.color);
      return false;
    }
  }

  const dx = tb.target.x - tb.x;
  const dy = tb.target.y - tb.y;
  const distance = Math.sqrt(dx * dx + dy * dy);

  if (distance < tb.radius + tb.target.radius) {
    onTrackingBubbleCollision(tb);
    return false;
  }

  tb.x += (dx / distance) * tb.speed;
  tb.y += (dy / distance) * tb.speed;
  return true;
}

// 更新所有追蹤泡泡
function updateTrackingBubbles(): void {
  trackingBubbles = trackingBubbles.filter((tb) => updateTrackingBubble(tb));
}

// 在頂部新增一排泡泡
function addTopRow(): void {
  for (const bubble of bubbles) {
    bubble.row += 1;
    bubble.y += BUBBLE_RADIUS * 1.7;
  }

  row0IsOdd = !row0IsOdd;

  const newRow = 0;
  const colCount = row0IsOdd ? COLS - 1 : COLS;
  const offset = row0IsOdd ? BUBBLE_RADIUS : 0;

  for (let col = 0; col < colCount; col++) {
    const x = col * BUBBLE_RADIUS * 2 + BUBBLE_RADIUS + offset;
    const y = newRow * BUBBLE_RADIUS * 1.7 + BUBBLE_RADIUS + 20;
    const colorIndex = Math.floor(Math.random() * BUBBLE_COLORS.length);
    const bubble = createBubble(x, y, BUBBLE_COLORS[colorIndex]!, newRow, col);
    bubbles.push(bubble);
  }

  if (checkGameOverState()) {
    gameOver();
  }
}

// 檢查遊戲是否結束（處理方塊土色特例）
function checkGameOverState(): boolean {
  const bottomLine = canvasHeight - 100;

  // 找出所有超過紅線的泡泡
  const overLineBubbles = bubbles.filter((b) => b.y > bottomLine);

  if (overLineBubbles.length === 0) return false;

  // 檢查是否只有方塊土色
  const nonBrownOverLine = overLineBubbles.filter((b) => b.type !== 'brown_square');

  if (nonBrownOverLine.length === 0) {
    // 只有土色方塊超過紅線：移除這些土色方塊，不算失敗
    for (const bubble of overLineBubbles) {
      createParticles(bubble.x, bubble.y, bubble.color);
      const index = bubbles.indexOf(bubble);
      if (index > -1) {
        bubbles.splice(index, 1);
      }
    }
    return false;
  }

  // 有非土色泡泡超過紅線：遊戲結束
  return true;
}

// 遊戲結束
function gameOver(): void {
  isGameOver.value = true;
}

// 關卡完成
function levelComplete(): void {
  isLevelComplete.value = true;
}

// 創建新泡泡
function createNewBubble(): void {
  const color =
    nextBubbleColor.value || BUBBLE_COLORS[Math.floor(Math.random() * BUBBLE_COLORS.length)]!;
  currentBubble = createBubble(canvasWidth / 2, canvasHeight - 30, color);
  currentBubble.isFloating = true;

  nextBubbleColor.value = BUBBLE_COLORS[Math.floor(Math.random() * BUBBLE_COLORS.length)]!;
}

// 附著泡泡
function attachBubble(): void {
  if (!currentBubble) return;

  const row = Math.floor((currentBubble.y - 20) / (BUBBLE_RADIUS * 1.7));
  const offset = getRowOffset(row);
  const col = Math.round((currentBubble.x - BUBBLE_RADIUS - offset) / (BUBBLE_RADIUS * 2));

  currentBubble.x = col * BUBBLE_RADIUS * 2 + BUBBLE_RADIUS + offset;
  currentBubble.y = row * BUBBLE_RADIUS * 1.7 + BUBBLE_RADIUS + 20;
  currentBubble.row = row;
  currentBubble.col = col;
  currentBubble.isFloating = false;

  bubbles.push(currentBubble);

  checkMatchesForBubble(currentBubble);

  if (checkGameOverState()) {
    gameOver();
    return;
  }

  if (bubbles.length === 0) {
    levelComplete();
    return;
  }

  currentBubble = null;
  isAnimating = false;
  createNewBubbleWithType();
}

// 檢查碰撞
interface CollisionResult {
  hasCollision: boolean;
  collidedBubble: Bubble | null;
  hitTop: boolean;
}

function checkCollisionWithResult(): CollisionResult {
  const result: CollisionResult = {
    hasCollision: false,
    collidedBubble: null,
    hitTop: false,
  };

  if (!currentBubble) return result;

  if (currentBubble.y - currentBubble.radius <= 20) {
    result.hasCollision = true;
    result.hitTop = true;
    return result;
  }

  for (const bubble of bubbles) {
    const dx = currentBubble.x - bubble.x;
    const dy = currentBubble.y - bubble.y;
    const distance = Math.sqrt(dx * dx + dy * dy);

    if (distance < currentBubble.radius + bubble.radius) {
      result.hasCollision = true;
      result.collidedBubble = bubble;
      return result;
    }
  }

  return result;
}

// 特殊泡泡效果處理

// 白色泡泡：清除碰撞到的顏色的所有泡泡
function handleWhiteBubbleEffect(collidedBubble: Bubble): Bubble[] {
  if (collidedBubble.type !== 'normal') return [];
  const targetColor = collidedBubble.color;
  return bubbles.filter((b) => b.color === targetColor && b.type === 'normal');
}

// 紅色泡泡：清除整行
function handleRedBubbleEffect(landingRow: number): Bubble[] {
  return bubbles.filter((b) => b.row === landingRow);
}

// 黑色泡泡：清除所有普通泡泡
function handleBlackBubbleEffect(): Bubble[] {
  return bubbles.filter((b) => b.type === 'normal');
}

// 處理特殊泡泡碰撞
function handleSpecialBubbleCollision(collision: CollisionResult): boolean {
  if (!currentBubble) return false;

  const currentType = currentBubble.type;

  // === 發射泡泡是特殊泡泡 ===
  if (currentType === 'white' && collision.collidedBubble?.type === 'normal') {
    const toRemove = handleWhiteBubbleEffect(collision.collidedBubble);
    for (const bubble of toRemove) {
      const index = bubbles.indexOf(bubble);
      if (index > -1) {
        createParticles(bubble.x, bubble.y, bubble.color);
        bubbles.splice(index, 1);
        score.value += 15;
      }
    }
    removeFloatingBubbles(true);
    currentBubble = null;
    isAnimating = false;
    createNewBubbleWithType();
    return true;
  }

  if (currentType === 'red' && collision.collidedBubble) {
    const landingRow = Math.floor((currentBubble.y - 20) / (BUBBLE_RADIUS * 1.7));
    const toRemove = handleRedBubbleEffect(landingRow);
    for (const bubble of toRemove) {
      const index = bubbles.indexOf(bubble);
      if (index > -1) {
        createParticles(bubble.x, bubble.y, bubble.color);
        bubbles.splice(index, 1);
        score.value += 15;
      }
    }
    removeFloatingBubbles(true);
    currentBubble = null;
    isAnimating = false;
    createNewBubbleWithType();
    return true;
  }

  if (currentType === 'black' && collision.collidedBubble) {
    const toRemove = handleBlackBubbleEffect();
    for (const bubble of toRemove) {
      const index = bubbles.indexOf(bubble);
      if (index > -1) {
        createParticles(bubble.x, bubble.y, bubble.color);
        bubbles.splice(index, 1);
        score.value += 10;
      }
    }
    removeFloatingBubbles(true);
    currentBubble = null;
    isAnimating = false;
    createNewBubbleWithType();
    return true;
  }

  // === 碰撞到板上的特殊泡泡（雙向觸發）===
  if (collision.collidedBubble?.type === 'white' && currentType === 'normal') {
    // 發射普通泡泡碰到白泡泡 → 發射泡泡顏色全消失
    const targetColor = currentBubble.color;
    const toRemove = bubbles.filter((b) => b.color === targetColor && b.type === 'normal');
    for (const bubble of toRemove) {
      const index = bubbles.indexOf(bubble);
      if (index > -1) {
        createParticles(bubble.x, bubble.y, bubble.color);
        bubbles.splice(index, 1);
        score.value += 15;
      }
    }
    // 白泡泡自己也消失
    const whiteIndex = bubbles.indexOf(collision.collidedBubble);
    if (whiteIndex > -1) {
      createParticles(
        collision.collidedBubble.x,
        collision.collidedBubble.y,
        collision.collidedBubble.color,
      );
      bubbles.splice(whiteIndex, 1);
    }
    removeFloatingBubbles(true);
    currentBubble = null;
    isAnimating = false;
    createNewBubbleWithType();
    return true;
  }

  if (collision.collidedBubble?.type === 'red') {
    // 任何泡泡碰到紅泡泡 → 該行全部消失
    const toRemove = handleRedBubbleEffect(collision.collidedBubble.row);
    for (const bubble of toRemove) {
      const index = bubbles.indexOf(bubble);
      if (index > -1) {
        createParticles(bubble.x, bubble.y, bubble.color);
        bubbles.splice(index, 1);
        score.value += 15;
      }
    }
    removeFloatingBubbles(true);
    currentBubble = null;
    isAnimating = false;
    createNewBubbleWithType();
    return true;
  }

  if (collision.collidedBubble?.type === 'black') {
    // 任何泡泡碰到黑泡泡 → 所有普通顏色泡泡消失
    const toRemove = handleBlackBubbleEffect();
    for (const bubble of toRemove) {
      const index = bubbles.indexOf(bubble);
      if (index > -1) {
        createParticles(bubble.x, bubble.y, bubble.color);
        bubbles.splice(index, 1);
        score.value += 10;
      }
    }
    // 黑泡泡自己也消失
    const blackIndex = bubbles.indexOf(collision.collidedBubble);
    if (blackIndex > -1) {
      createParticles(
        collision.collidedBubble.x,
        collision.collidedBubble.y,
        collision.collidedBubble.color,
      );
      bubbles.splice(blackIndex, 1);
    }
    removeFloatingBubbles(true);
    currentBubble = null;
    isAnimating = false;
    createNewBubbleWithType();
    return true;
  }

  return false;
}

// 創建新泡泡（帶特殊泡泡機率）
function createNewBubbleWithType(): void {
  const random = Math.random();
  let type: BubbleType = 'normal';
  let color: string;

  if (random < 0.1) {
    // 10% 機率出現特殊泡泡
    const specialRandom = Math.random();
    if (specialRandom < 0.33) {
      type = 'white';
      color = SPECIAL_COLORS.white;
    } else if (specialRandom < 0.66) {
      type = 'red';
      color = SPECIAL_COLORS.red;
    } else {
      type = 'black';
      color = SPECIAL_COLORS.black;
    }
  } else {
    color =
      nextBubbleColor.value || BUBBLE_COLORS[Math.floor(Math.random() * BUBBLE_COLORS.length)]!;
  }

  currentBubble = createBubble(canvasWidth / 2, canvasHeight - 30, color, -1, -1, type);
  currentBubble.isFloating = true;
  nextBubbleColor.value = BUBBLE_COLORS[Math.floor(Math.random() * BUBBLE_COLORS.length)]!;
}

// 發射泡泡
function shootBubble(angle: number): void {
  if (!currentBubble || isAnimating) return;

  const speed = 12;
  currentBubble.vx = Math.cos(angle) * speed;
  currentBubble.vy = Math.sin(angle) * speed;
  isAnimating = true;

  shotCount.value++;

  if (shotCount.value >= 10) {
    setTimeout(() => {
      addTopRow();
      shotCount.value = 0;
      isShaking = false;
    }, 500);
  } else if (shotCount.value >= 9) {
    isShaking = true;
  }

  autoFireTimer = 0;
}

// 初始化遊戲
function initGame(): void {
  bubbles = [];
  trackingBubbles = [];
  score.value = 0;
  combo = 0;
  isAnimating = false;
  shotCount.value = 0;
  isShaking = false;
  shakeOffset = 0;
  autoFireTimer = 0;
  lastFrameTime = performance.now();
  row0IsOdd = false;
  isGameOver.value = false;
  isLevelComplete.value = false;

  for (let row = 0; row < 5 + level.value; row++) {
    for (let col = 0; col < COLS - (row % 2); col++) {
      const x = col * BUBBLE_RADIUS * 2 + BUBBLE_RADIUS + (row % 2) * BUBBLE_RADIUS;
      const y = row * BUBBLE_RADIUS * 1.7 + BUBBLE_RADIUS + 20;
      const colorIndex = Math.floor(Math.random() * BUBBLE_COLORS.length);
      const bubble = createBubble(x, y, BUBBLE_COLORS[colorIndex]!, row, col);
      bubbles.push(bubble);
    }
  }

  createNewBubble(); // 第一顆泡泡用一般的，之後才有特殊泡泡機率
}

// 繪製瞄準線
function drawAimLine(): void {
  if (!currentBubble || isAnimating) return;

  ctx.save();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.3)';
  ctx.lineWidth = 2;
  ctx.setLineDash([5, 5]);

  ctx.beginPath();
  ctx.moveTo(currentBubble.x, currentBubble.y);
  ctx.lineTo(
    currentBubble.x + Math.cos(shootAngle) * 100,
    currentBubble.y + Math.sin(shootAngle) * 100,
  );
  ctx.stroke();

  ctx.restore();
}

// 繪製倒數計時
function drawCountdown(): void {
  const remaining = AUTO_FIRE_INTERVAL - autoFireTimer;

  if (remaining <= COUNTDOWN_START && remaining > 0 && !isAnimating) {
    const seconds = Math.ceil(remaining / 1000);

    ctx.save();
    ctx.font = 'bold 36px Arial';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'bottom';

    const alpha = 0.5 + Math.sin(performance.now() * 0.01) * 0.5;
    ctx.fillStyle = `rgba(255, 100, 100, ${alpha})`;

    ctx.fillText(seconds.toString(), 15, canvasHeight - 15);

    ctx.font = '12px Arial';
    ctx.fillStyle = `rgba(255, 255, 255, ${alpha})`;
    ctx.fillText('自動發射', 15, canvasHeight - 55);

    ctx.restore();
  }
}

// 繪製下一個泡泡預覽（發射器右下角）
function drawNextBubblePreview(): void {
  if (!currentBubble || !nextBubbleColor.value) return;

  const color = nextBubbleColor.value;
  const previewRadius = BUBBLE_RADIUS * 0.6;
  const previewX = currentBubble.x + BUBBLE_RADIUS + previewRadius + 8;
  const previewY = currentBubble.y + previewRadius + 5;

  ctx.save();

  // 繪製「下一個」文字
  ctx.font = '10px Arial';
  ctx.fillStyle = 'rgba(255, 255, 255, 0.7)';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'bottom';
  ctx.fillText('NEXT', previewX, previewY - previewRadius - 3);

  // 繪製預覽泡泡
  const gradient = ctx.createRadialGradient(
    previewX - 3,
    previewY - 3,
    0,
    previewX,
    previewY,
    previewRadius,
  );
  gradient.addColorStop(0, lightenColor(color, 40));
  gradient.addColorStop(0.7, color);
  gradient.addColorStop(1, darkenColor(color, 20));

  ctx.fillStyle = gradient;
  ctx.beginPath();
  ctx.arc(previewX, previewY, previewRadius, 0, Math.PI * 2);
  ctx.fill();

  // 繪製高光
  ctx.fillStyle = 'rgba(255, 255, 255, 0.3)';
  ctx.beginPath();
  ctx.arc(
    previewX - previewRadius * 0.3,
    previewY - previewRadius * 0.3,
    previewRadius * 0.25,
    0,
    Math.PI * 2,
  );
  ctx.fill();

  ctx.restore();
}

// 遊戲循環
function gameLoop(currentTime: number): void {
  if (!lastFrameTime) lastFrameTime = currentTime;
  const deltaTime = currentTime - lastFrameTime;
  lastFrameTime = currentTime;

  if (!isAnimating && currentBubble) {
    autoFireTimer += deltaTime;

    if (autoFireTimer >= AUTO_FIRE_INTERVAL) {
      shootBubble(shootAngle);
    }
  }

  if (isShaking) {
    shakeOffset = Math.sin(currentTime * 0.05) * 5;
  } else {
    shakeOffset = 0;
  }

  ctx.clearRect(0, 0, canvasWidth, canvasHeight);

  // 繪製邊界線（不震動）
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, canvasHeight - 80);
  ctx.lineTo(canvasWidth, canvasHeight - 80);
  ctx.stroke();

  // 震動效果只套用在牆上的泡泡
  ctx.save();
  ctx.translate(shakeOffset, 0);

  // 繪製所有牆上泡泡（會震動）
  for (const bubble of bubbles) {
    drawBubble(bubble);
  }

  // 更新並繪製追蹤泡泡（會震動）
  updateTrackingBubbles();
  for (const tb of trackingBubbles) {
    drawTrackingBubble(tb);
  }

  ctx.restore();

  // 更新和繪製當前泡泡（不震動）
  if (currentBubble) {
    updateBubble(currentBubble);
    drawBubble(currentBubble);

    if (isAnimating) {
      const collision = checkCollisionWithResult();
      if (collision.hasCollision) {
        // 先檢查是否為特殊泡泡
        if (!handleSpecialBubbleCollision(collision)) {
          // 普通泡泡處理
          attachBubble();
        }
      }
    }
  }

  drawAimLine();

  drawNextBubblePreview();

  drawCountdown();

  if (!isGameOver.value && !isLevelComplete.value) {
    animationId = requestAnimationFrame(gameLoop);
  }
}

// 事件處理
function handleMouseMove(e: MouseEvent): void {
  if (!currentBubble || isAnimating) return;

  const canvas = canvasRef.value;
  if (!canvas) return;

  const rect = canvas.getBoundingClientRect();
  const x = e.clientX - rect.left;
  const y = e.clientY - rect.top;

  const dx = x - currentBubble.x;
  const dy = y - currentBubble.y;

  shootAngle = Math.atan2(dy, dx);

  if (shootAngle > -0.2) shootAngle = -0.2;
  if (shootAngle < -Math.PI + 0.2) shootAngle = -Math.PI + 0.2;
}

function handleClick(): void {
  if (!currentBubble || isAnimating) return;
  shootBubble(shootAngle);
}

function handleTouchStart(e: TouchEvent): void {
  e.preventDefault();
  const touch = e.touches[0];
  const canvas = canvasRef.value;
  if (!touch || !canvas || !currentBubble || isAnimating) return;

  const rect = canvas.getBoundingClientRect();
  const x = touch.clientX - rect.left;
  const y = touch.clientY - rect.top;

  const dx = x - currentBubble.x;
  const dy = y - currentBubble.y;
  shootAngle = Math.atan2(dy, dx);

  if (shootAngle > -0.2) shootAngle = -0.2;
  if (shootAngle < -Math.PI + 0.2) shootAngle = -Math.PI + 0.2;

  shootBubble(shootAngle);
}

// 重新開始遊戲
function restartGame(): void {
  level.value = 1;
  initGame();
  animationId = requestAnimationFrame(gameLoop);
}

// 下一關
function nextLevel(): void {
  level.value++;
  initGame();
  animationId = requestAnimationFrame(gameLoop);
}

onMounted(() => {
  const canvas = canvasRef.value;
  if (!canvas) return;

  const context = canvas.getContext('2d');
  if (!context) return;

  ctx = context;
  canvas.width = canvasWidth;
  canvas.height = canvasHeight;

  canvas.addEventListener('mousemove', handleMouseMove);
  canvas.addEventListener('click', handleClick);
  canvas.addEventListener('touchstart', handleTouchStart, { passive: false });

  initGame();
  animationId = requestAnimationFrame(gameLoop);
});

onUnmounted(() => {
  cancelAnimationFrame(animationId);
  const canvas = canvasRef.value;
  if (canvas) {
    canvas.removeEventListener('mousemove', handleMouseMove);
    canvas.removeEventListener('click', handleClick);
    canvas.removeEventListener('touchstart', handleTouchStart);
  }
});
</script>

<style scoped>
.game-container {
  position: relative;
  width: 100%;
  height: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  background: linear-gradient(to bottom, #2a2a3e 0%, #16161d 100%);
}

.game-info {
  display: flex;
  justify-content: space-between;
  align-items: center;
  width: 360px;
  margin-bottom: 15px;
  padding: 10px;
  background: rgba(255, 255, 255, 0.1);
  border-radius: 10px;
  color: white;
  font-size: 14px;
}

.score {
  font-weight: bold;
  font-size: 18px;
  text-shadow: 2px 2px 4px rgba(0, 0, 0, 0.5);
}

.level {
  font-weight: bold;
  color: #ffd700;
  text-shadow: 2px 2px 4px rgba(0, 0, 0, 0.5);
}

.shot-count {
  font-weight: bold;
  color: #88ccff;
  text-shadow: 2px 2px 4px rgba(0, 0, 0, 0.5);
  transition: color 0.3s;
}

.shot-count.warning {
  color: #ff6666;
  animation: pulse 0.5s infinite;
}

@keyframes pulse {
  0%,
  100% {
    opacity: 1;
  }
  50% {
    opacity: 0.5;
  }
}

.game-canvas {
  width: 360px;
  height: 520px;
  background: radial-gradient(ellipse at center, #1e1e2e 0%, #0a0a0f 100%);
  border-radius: 10px;
  box-shadow: inset 0 0 30px rgba(0, 0, 0, 0.7);
  cursor: crosshair;
}

.game-over,
.level-complete {
  position: absolute;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%);
  background: rgba(0, 0, 0, 0.9);
  color: white;
  padding: 30px;
  border-radius: 15px;
  text-align: center;
  z-index: 1000;
  box-shadow: 0 10px 40px rgba(0, 0, 0, 0.5);
  animation: slideIn 0.3s ease-out;
}

.game-over h2,
.level-complete h2 {
  font-size: 28px;
  margin-bottom: 15px;
  background: linear-gradient(45deg, #ff6b6b, #ffd93d);
  -webkit-background-clip: text;
  -webkit-text-fill-color: transparent;
  background-clip: text;
}

@keyframes slideIn {
  from {
    opacity: 0;
    transform: translate(-50%, -60%);
  }
  to {
    opacity: 1;
    transform: translate(-50%, -50%);
  }
}

.final-score {
  font-size: 20px;
  margin-bottom: 20px;
  color: #ffd700;
}

.restart-btn,
.next-level-btn {
  background: linear-gradient(45deg, #667eea, #764ba2);
  color: white;
  border: none;
  padding: 12px 30px;
  font-size: 16px;
  border-radius: 25px;
  cursor: pointer;
  transition: all 0.3s ease;
  box-shadow: 0 4px 15px rgba(102, 126, 234, 0.4);
}

.restart-btn:hover,
.next-level-btn:hover {
  transform: translateY(-2px);
  box-shadow: 0 6px 20px rgba(102, 126, 234, 0.6);
}

:deep(.particle) {
  position: absolute;
  pointer-events: none;
  border-radius: 50%;
  animation: particle-explode 0.6s ease-out forwards;
}

@keyframes particle-explode {
  to {
    transform: translate(var(--dx), var(--dy)) scale(0);
    opacity: 0;
  }
}

:deep(.combo-text) {
  position: absolute;
  color: #ffd700;
  font-size: 24px;
  font-weight: bold;
  pointer-events: none;
  text-shadow: 2px 2px 4px rgba(0, 0, 0, 0.5);
  animation: combo-pop 1s ease-out forwards;
  z-index: 100;
}

@keyframes combo-pop {
  0% {
    transform: scale(0) translateY(0);
    opacity: 1;
  }
  50% {
    transform: scale(1.5) translateY(-20px);
  }
  100% {
    transform: scale(1) translateY(-40px);
    opacity: 0;
  }
}
</style>
