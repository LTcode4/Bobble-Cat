import type {
  Bubble,
  TrackingBubble,
  BoardState,
  GameConfig,
  BubbleType,
  CollisionResult,
} from 'src/types/Game';
import type { Character } from 'src/types/Character';
import { BUBBLE_COLOR_MAP, getRandomBubbleFromMapWithProbability } from 'src/data/characters';

// Default game configuration
export const DEFAULT_CONFIG: GameConfig = {
  BUBBLE_RADIUS: 18,
  ROWS: 5,
  COLS: 10,
  BUBBLE_COLORS: ['#44ff44', '#ffdd44', '#4488ff', '#aa44ff'], // 綠、黃、藍、紫
  AUTO_FIRE_INTERVAL: 20000,
  COUNTDOWN_START: 3000,
  canvasWidth: 360,
  canvasHeight: 740,
};

export const RED_LINE_OFFSET = 174; // 紅線距 Canvas 底部的距離（往上移約 10%）

// Special bubble colors
export const SPECIAL_COLORS = {
  white: '#ffffff',
  red: '#ff4444',
  black: '#222222',
  transparent: 'rgba(255, 255, 255, 0.5)',
  brown_square: '#8B4513',
};

// Color utility functions
export function lightenColor(color: string, percent: number): string {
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

export function darkenColor(color: string, percent: number): string {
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

export function colorWithAlpha(color: string, alpha: number): string {
  const num = parseInt(color.replace('#', ''), 16);
  const R = (num >> 16) & 0xff;
  const G = (num >> 8) & 0xff;
  const B = num & 0xff;
  return `rgba(${R}, ${G}, ${B}, ${alpha})`;
}

// Grid utility functions
export function isRowOdd(row: number, row0IsOdd: boolean): boolean {
  return row0IsOdd ? row % 2 === 0 : row % 2 === 1;
}

export function getRowOffset(row: number, row0IsOdd: boolean, bubbleRadius: number): number {
  return isRowOdd(row, row0IsOdd) ? bubbleRadius : 0;
}

// Factory functions
export function createBubble(
  x: number,
  y: number,
  color: string,
  radius: number,
  row: number = -1,
  col: number = -1,
  type: BubbleType = 'normal',
): Bubble {
  return {
    x,
    y,
    color,
    radius,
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

export function createTrackingBubble(
  x: number,
  y: number,
  color: string,
  radius: number,
  assignedTarget: Bubble | null = null,
): TrackingBubble {
  return {
    x,
    y,
    color,
    radius,
    target: assignedTarget,
    speed: 12,
    opacity: 1,
    scale: 1,
    state: 'falling',
    fallSpeed: 6,
    fallDistance: 0,
    maxFallDistance: 40 + Math.random() * 30,
    startY: y,
  };
}

// Drawing functions
export function drawBubble(ctx: CanvasRenderingContext2D, bubble: Bubble): void {
  ctx.save();
  ctx.globalAlpha = bubble.opacity;

  const scaledRadius = bubble.radius * bubble.scale;
  const size = scaledRadius * 2;

  // Handle brown_square (方塊土色障礙物) - 霧面冰塊風格，與預覽一致
  if (bubble.type === 'brown_square') {
    const squareSize = scaledRadius * 1.8 * 0.8;
    const half = squareSize / 2;
    const x = bubble.x - half;
    const y = bubble.y - half;
    const r = Math.max(2, squareSize * 0.1); // rounded-sm 圓角

    // Helper: draw a roundRect path (compatible fallback)
    const roundRectPath = (): void => {
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.lineTo(x + squareSize - r, y);
      ctx.arcTo(x + squareSize, y, x + squareSize, y + r, r);
      ctx.lineTo(x + squareSize, y + squareSize - r);
      ctx.arcTo(x + squareSize, y + squareSize, x + squareSize - r, y + squareSize, r);
      ctx.lineTo(x + r, y + squareSize);
      ctx.arcTo(x, y + squareSize, x, y + squareSize - r, r);
      ctx.lineTo(x, y + r);
      ctx.arcTo(x, y, x + r, y, r);
      ctx.closePath();
    };

    // 1. 外陰影 + 基底對角漸層
    ctx.shadowColor = 'rgba(0, 0, 0, 0.35)';
    ctx.shadowBlur = 6;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 3;
    const baseGrad = ctx.createLinearGradient(x, y, x + squareSize, y + squareSize);
    baseGrad.addColorStop(0, colorWithAlpha(lightenColor(SPECIAL_COLORS.brown_square, 30), 0.9));
    baseGrad.addColorStop(0.5, colorWithAlpha(SPECIAL_COLORS.brown_square, 0.85));
    baseGrad.addColorStop(1, colorWithAlpha(darkenColor(SPECIAL_COLORS.brown_square, 20), 0.9));
    ctx.fillStyle = baseGrad;
    roundRectPath();
    ctx.fill();

    ctx.shadowColor = 'transparent';
    ctx.shadowBlur = 0;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 0;

    // 2. 頂部內光 (inset 0 4px 8px rgba(255,255,255,0.4))
    ctx.save();
    roundRectPath();
    ctx.clip();
    const topGlow = ctx.createLinearGradient(bubble.x, y, bubble.x, y + squareSize * 0.45);
    topGlow.addColorStop(0, 'rgba(255, 255, 255, 0.4)');
    topGlow.addColorStop(1, 'transparent');
    ctx.fillStyle = topGlow;
    ctx.fillRect(x, y, squareSize, squareSize * 0.45);
    ctx.restore();

    // 3. 底部內陰影 (inset 0 -4px 8px rgba(0,0,0,0.25))
    ctx.save();
    roundRectPath();
    ctx.clip();
    const botShadow = ctx.createLinearGradient(
      bubble.x,
      y + squareSize * 0.6,
      bubble.x,
      y + squareSize,
    );
    botShadow.addColorStop(0, 'transparent');
    botShadow.addColorStop(1, 'rgba(0, 0, 0, 0.25)');
    ctx.fillStyle = botShadow;
    ctx.fillRect(x, y + squareSize * 0.6, squareSize, squareSize * 0.4);
    ctx.restore();

    // 4. 左側內光 (inset 3px 0 6px rgba(255,255,255,0.15))
    ctx.save();
    roundRectPath();
    ctx.clip();
    const leftGlow = ctx.createLinearGradient(x, bubble.y, x + squareSize * 0.35, bubble.y);
    leftGlow.addColorStop(0, 'rgba(255, 255, 255, 0.15)');
    leftGlow.addColorStop(1, 'transparent');
    ctx.fillStyle = leftGlow;
    ctx.fillRect(x, y, squareSize * 0.35, squareSize);
    ctx.restore();

    // 5. 左上角大高光橢圓 (對應 ::before)
    ctx.save();
    roundRectPath();
    ctx.clip();
    const hlX = x + squareSize * 0.125;
    const hlY = y + squareSize * 0.083;
    const hlW = squareSize * 0.417;
    const hlH = squareSize * 0.292;
    const cornerHL = ctx.createRadialGradient(
      hlX + hlW / 2,
      hlY + hlH / 2,
      0,
      hlX + hlW / 2,
      hlY + hlH / 2,
      Math.max(hlW, hlH) / 2,
    );
    cornerHL.addColorStop(0, 'rgba(255, 255, 255, 0.8)');
    cornerHL.addColorStop(0.4, 'rgba(255, 255, 255, 0.35)');
    cornerHL.addColorStop(1, 'transparent');
    ctx.fillStyle = cornerHL;
    ctx.fillRect(hlX, hlY, hlW, hlH);
    ctx.restore();

    // 6. 右下角小高光 (對應 ::after)
    ctx.save();
    roundRectPath();
    ctx.clip();
    const sh2X = x + squareSize * (1 - 0.125 - 0.208);
    const sh2Y = y + squareSize * (1 - 0.167 - 0.167);
    const sh2W = squareSize * 0.208;
    const sh2H = squareSize * 0.167;
    const smallHL = ctx.createRadialGradient(
      sh2X + sh2W / 2,
      sh2Y + sh2H / 2,
      0,
      sh2X + sh2W / 2,
      sh2Y + sh2H / 2,
      Math.max(sh2W, sh2H) / 2,
    );
    smallHL.addColorStop(0, 'rgba(255, 255, 255, 0.45)');
    smallHL.addColorStop(1, 'transparent');
    ctx.fillStyle = smallHL;
    ctx.fillRect(sh2X, sh2Y, sh2W, sh2H);
    ctx.restore();

    // 7. 邊框
    ctx.strokeStyle = darkenColor(SPECIAL_COLORS.brown_square, 30);
    ctx.lineWidth = 1;
    roundRectPath();
    ctx.stroke();

    ctx.restore();
    return;
  }

  // Handle transparent bubble (半透明白障礙物)
  if (bubble.type === 'transparent') {
    ctx.globalAlpha = bubble.opacity * 0.5;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(bubble.x, bubble.y, scaledRadius, 0, Math.PI * 2);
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
  ctx.arc(bubble.x, bubble.y, scaledRadius, 0, Math.PI * 2);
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
  ctx.arc(bubble.x, bubble.y, scaledRadius, 0, Math.PI * 2);
  ctx.fill();

  // 4. 頂部折射高光 - 模擬玻璃反光
  ctx.save();
  ctx.beginPath();
  ctx.arc(bubble.x, bubble.y, scaledRadius, 0, Math.PI * 2);
  ctx.clip();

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
  ctx.fillRect(bubble.x - scaledRadius, bubble.y - scaledRadius, size, scaledRadius * 0.7);
  ctx.restore();

  // 5. 左側邊緣高光 - 側邊光線
  ctx.save();
  ctx.beginPath();
  ctx.arc(bubble.x, bubble.y, scaledRadius, 0, Math.PI * 2);
  ctx.clip();

  const leftHighlight = ctx.createLinearGradient(
    bubble.x - scaledRadius,
    bubble.y,
    bubble.x - scaledRadius * 0.5,
    bubble.y,
  );
  leftHighlight.addColorStop(0, 'rgba(255, 255, 255, 0.3)');
  leftHighlight.addColorStop(1, 'transparent');

  ctx.fillStyle = leftHighlight;
  ctx.fillRect(bubble.x - scaledRadius, bubble.y - scaledRadius, scaledRadius * 0.5, size);
  ctx.restore();

  // 6. 右下角陰影 - 深度陰影
  ctx.save();
  ctx.beginPath();
  ctx.arc(bubble.x, bubble.y, scaledRadius, 0, Math.PI * 2);
  ctx.clip();

  const bottomShadow = ctx.createLinearGradient(
    bubble.x + scaledRadius * 0.3,
    bubble.y + scaledRadius * 0.3,
    bubble.x + scaledRadius,
    bubble.y + scaledRadius,
  );
  bottomShadow.addColorStop(0, 'transparent');
  bottomShadow.addColorStop(1, 'rgba(0, 0, 0, 0.2)');

  ctx.fillStyle = bottomShadow;
  ctx.fillRect(bubble.x - scaledRadius, bubble.y - scaledRadius, size, size);
  ctx.restore();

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
  ctx.arc(bubble.x, bubble.y, scaledRadius, 0, Math.PI * 2);
  ctx.stroke();

  // Draw special bubble symbols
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

export function drawTrackingBubble(ctx: CanvasRenderingContext2D, tb: TrackingBubble): void {
  ctx.save();
  ctx.globalAlpha = tb.opacity;

  const scaledRadius = tb.radius * tb.scale;
  const size = scaledRadius * 2;

  // Tracking bubble glow effect (保持追蹤泡泡的發光特效)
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
  ctx.arc(tb.x, tb.y, scaledRadius, 0, Math.PI * 2);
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
  ctx.arc(tb.x, tb.y, scaledRadius, 0, Math.PI * 2);
  ctx.fill();

  // 頂部折射高光
  ctx.save();
  ctx.beginPath();
  ctx.arc(tb.x, tb.y, scaledRadius, 0, Math.PI * 2);
  ctx.clip();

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
  ctx.fillRect(tb.x - scaledRadius, tb.y - scaledRadius, size, scaledRadius * 0.7);
  ctx.restore();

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
  ctx.arc(tb.x, tb.y, scaledRadius, 0, Math.PI * 2);
  ctx.stroke();

  ctx.restore();
}

// Get neighbors of a bubble
export function getNeighbors(bubble: Bubble, bubbles: Bubble[], row0IsOdd: boolean): Bubble[] {
  const neighbors: Bubble[] = [];
  const offsets: [number, number][] = isRowOdd(bubble.row, row0IsOdd)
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

// Count same color neighbors for a position
export function countSameColorNeighbors(
  row: number,
  col: number,
  color: string,
  bubbles: Bubble[],
  row0IsOdd: boolean,
): number {
  const offsets: [number, number][] = isRowOdd(row, row0IsOdd)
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

  let count = 0;
  for (const [dr, dc] of offsets) {
    const newRow = row + dr;
    const newCol = col + dc;
    const neighbor = bubbles.find((b) => b.row === newRow && b.col === newCol);
    if (neighbor && neighbor.color === color) {
      count++;
    }
  }
  return count;
}

// Check for matches starting from a bubble
export function findMatchGroup(bubble: Bubble, bubbles: Bubble[], row0IsOdd: boolean): Bubble[] {
  // Only normal type bubbles participate in matching
  if (bubble.type !== 'normal') return [];

  const visited = new Set<string>();

  function findMatches(b: Bubble): Bubble[] {
    const key = `${b.row},${b.col}`;
    if (visited.has(key)) return [];

    visited.add(key);
    const group = [b];

    const neighbors = getNeighbors(b, bubbles, row0IsOdd);
    for (const neighbor of neighbors) {
      // Only match same color normal bubbles
      if (neighbor.color === b.color && neighbor.type === 'normal') {
        group.push(...findMatches(neighbor));
      }
    }

    return group;
  }

  return findMatches(bubble);
}

// Find connected bubbles (for floating detection)
export function findConnectedBubbles(bubbles: Bubble[], row0IsOdd: boolean): Set<string> {
  const connected = new Set<string>();

  // Brown square obstacles are always connected (never fall)
  bubbles
    .filter((b) => b.type === 'brown_square')
    .forEach((b) => {
      connected.add(`${b.row},${b.col}`);
    });

  function markConnected(bubble: Bubble): void {
    const key = `${bubble.row},${bubble.col}`;
    if (connected.has(key)) return;

    connected.add(key);
    const neighbors = getNeighbors(bubble, bubbles, row0IsOdd);
    for (const neighbor of neighbors) {
      markConnected(neighbor);
    }
  }

  bubbles.filter((b) => b.row === 0).forEach((b) => markConnected(b));

  // Also mark neighbors of brown squares as connected —
  // brown squares themselves never fall, so bubbles touching them shouldn't either
  bubbles
    .filter((b) => b.type === 'brown_square')
    .forEach((b) => {
      const neighbors = getNeighbors(b, bubbles, row0IsOdd);
      for (const neighbor of neighbors) {
        markConnected(neighbor);
      }
    });

  return connected;
}

// Create initial board state
export function createBoardState(config: GameConfig): BoardState {
  return {
    bubbles: [],
    trackingBubbles: [],
    currentBubble: null,
    nextBubbleColor: config.BUBBLE_COLORS[0]!,
    score: 0,
    shotCount: 0,
    shootAngle: -Math.PI / 2,
    isAnimating: false,
    combo: 0,
    row0IsOdd: false,
    autoFireTimer: 0,
    isShaking: false,
    shakeOffset: 0,
    isGameOver: false,
  };
}

// Initialize bubbles on the board
export function initBoardBubbles(state: BoardState, config: GameConfig, level: number): void {
  state.bubbles = [];
  state.row0IsOdd = false;

  const rows = config.ROWS + level - 1;
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < config.COLS - (row % 2); col++) {
      const x =
        col * config.BUBBLE_RADIUS * 2 + config.BUBBLE_RADIUS + (row % 2) * config.BUBBLE_RADIUS;
      const y = row * config.BUBBLE_RADIUS * 1.7 + config.BUBBLE_RADIUS + 20;
      const colorIndex = Math.floor(Math.random() * config.BUBBLE_COLORS.length);
      const bubble = createBubble(
        x,
        y,
        config.BUBBLE_COLORS[colorIndex]!,
        config.BUBBLE_RADIUS,
        row,
        col,
      );
      state.bubbles.push(bubble);
    }
  }
}

// Create a new current bubble
export function createNewBubble(state: BoardState, config: GameConfig): void {
  const color =
    state.nextBubbleColor ||
    config.BUBBLE_COLORS[Math.floor(Math.random() * config.BUBBLE_COLORS.length)]!;
  state.currentBubble = createBubble(
    config.canvasWidth / 2,
    config.canvasHeight - 90,
    color,
    config.BUBBLE_RADIUS,
  );
  state.currentBubble.isFloating = true;
  state.nextBubbleColor =
    config.BUBBLE_COLORS[Math.floor(Math.random() * config.BUBBLE_COLORS.length)]!;
}

// Update bubble position
export function updateBubble(bubble: Bubble, canvasWidth: number, deltaTime: number): void {
  if (bubble.isFloating) {
    const dt = deltaTime / (1000 / 60);
    bubble.x += bubble.vx * dt;
    bubble.y += bubble.vy * dt;

    if (bubble.x - bubble.radius <= 0 || bubble.x + bubble.radius >= canvasWidth) {
      bubble.vx = -bubble.vx;
    }
  }
}

// Attach bubble to grid
export function attachBubble(
  state: BoardState,
  config: GameConfig,
): { row: number; col: number } | null {
  if (!state.currentBubble) return null;

  const row = Math.floor((state.currentBubble.y - 20) / (config.BUBBLE_RADIUS * 1.7));
  const offset = getRowOffset(row, state.row0IsOdd, config.BUBBLE_RADIUS);
  const col = Math.round(
    (state.currentBubble.x - config.BUBBLE_RADIUS - offset) / (config.BUBBLE_RADIUS * 2),
  );

  state.currentBubble.x = col * config.BUBBLE_RADIUS * 2 + config.BUBBLE_RADIUS + offset;
  state.currentBubble.y = row * config.BUBBLE_RADIUS * 1.7 + config.BUBBLE_RADIUS + 20;
  state.currentBubble.row = row;
  state.currentBubble.col = col;
  state.currentBubble.isFloating = false;

  state.bubbles.push(state.currentBubble);

  return { row, col };
}

// Check collision with other bubbles or top
export function checkCollision(state: BoardState): CollisionResult {
  const result: CollisionResult = {
    hasCollision: false,
    collidedBubble: null,
    hitTop: false,
  };

  if (!state.currentBubble) return result;

  if (state.currentBubble.y - state.currentBubble.radius <= 20) {
    result.hasCollision = true;
    result.hitTop = true;
    return result;
  }

  for (const bubble of state.bubbles) {
    const dx = state.currentBubble.x - bubble.x;
    const dy = state.currentBubble.y - bubble.y;
    const distance = Math.sqrt(dx * dx + dy * dy);

    if (distance < state.currentBubble.radius + bubble.radius) {
      result.hasCollision = true;
      result.collidedBubble = bubble;
      return result;
    }
  }

  return result;
}

// Special bubble effect handlers

// White bubble: clear all bubbles of the same color as the collided bubble
export function handleWhiteBubbleEffect(state: BoardState, collidedBubble: Bubble): Bubble[] {
  if (collidedBubble.type !== 'normal') return [];
  const targetColor = collidedBubble.color;
  const toRemove = state.bubbles.filter((b) => b.color === targetColor && b.type === 'normal');
  return toRemove;
}

// Red bubble: clear all bubbles in the landing row
export function handleRedBubbleEffect(state: BoardState, landingRow: number): Bubble[] {
  const toRemove = state.bubbles.filter((b) => b.row === landingRow);
  return toRemove;
}

// Black bubble: clear all normal type bubbles
export function handleBlackBubbleEffect(state: BoardState): Bubble[] {
  const toRemove = state.bubbles.filter((b) => b.type === 'normal');
  return toRemove;
}

// Create a new bubble with optional special type
export function createNewBubbleWithType(
  state: BoardState,
  config: GameConfig,
  specialBubbleChance: number = 0.05,
): void {
  const random = Math.random();
  let type: BubbleType = 'normal';
  let color: string;

  if (random < specialBubbleChance) {
    // Generate a special bubble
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
      state.nextBubbleColor ||
      config.BUBBLE_COLORS[Math.floor(Math.random() * config.BUBBLE_COLORS.length)]!;
  }

  state.currentBubble = createBubble(
    config.canvasWidth / 2,
    config.canvasHeight - 90,
    color,
    config.BUBBLE_RADIUS,
    -1,
    -1,
    type,
  );
  state.currentBubble.isFloating = true;
  state.nextBubbleColor =
    config.BUBBLE_COLORS[Math.floor(Math.random() * config.BUBBLE_COLORS.length)]!;
}

// Shoot bubble
export function shootBubble(state: BoardState, angle: number): void {
  if (!state.currentBubble || state.isAnimating) return;

  const speed = 24;
  state.currentBubble.vx = Math.cos(angle) * speed;
  state.currentBubble.vy = Math.sin(angle) * speed;
  state.isAnimating = true;
  state.autoFireTimer = 0;
}

// Add top row
export function addTopRow(state: BoardState, config: GameConfig): void {
  for (const bubble of state.bubbles) {
    bubble.row += 1;
    bubble.y += config.BUBBLE_RADIUS * 1.7;
  }

  state.row0IsOdd = !state.row0IsOdd;

  const newRow = 0;
  const colCount = state.row0IsOdd ? config.COLS - 1 : config.COLS;
  const offset = state.row0IsOdd ? config.BUBBLE_RADIUS : 0;

  for (let col = 0; col < colCount; col++) {
    const x = col * config.BUBBLE_RADIUS * 2 + config.BUBBLE_RADIUS + offset;
    const y = newRow * config.BUBBLE_RADIUS * 1.7 + config.BUBBLE_RADIUS + 20;
    const colorIndex = Math.floor(Math.random() * config.BUBBLE_COLORS.length);
    const bubble = createBubble(
      x,
      y,
      config.BUBBLE_COLORS[colorIndex]!,
      config.BUBBLE_RADIUS,
      newRow,
      col,
    );
    state.bubbles.push(bubble);
  }
}

// Check if game over
// Returns true if game should end, false otherwise
// If only brown_square bubbles are over the line, they get removed and game continues
export function checkGameOver(state: BoardState, canvasHeight: number): boolean {
  const bottomLine = canvasHeight - 174; // 紅線往上移 74px (約 10%)

  // 找出所有超過紅線的泡泡
  const overLineBubbles = state.bubbles.filter((b) => b.y > bottomLine);

  if (overLineBubbles.length === 0) return false;

  // 檢查是否只有方塊土色
  const nonBrownOverLine = overLineBubbles.filter((b) => b.type !== 'brown_square');

  if (nonBrownOverLine.length === 0) {
    // 只有土色方塊超過紅線：移除這些土色方塊，不算失敗
    for (const bubble of overLineBubbles) {
      const index = state.bubbles.indexOf(bubble);
      if (index > -1) {
        state.bubbles.splice(index, 1);
      }
    }
    return false;
  }

  // 有非土色泡泡超過紅線：遊戲結束
  return true;
}

// Calculate grid position from angle
export function calculateLandingPosition(
  startX: number,
  startY: number,
  angle: number,
  bubbles: Bubble[],
  config: GameConfig,
  row0IsOdd: boolean,
): { row: number; col: number; x: number; y: number } | null {
  const speed = 24;
  let x = startX;
  let y = startY;
  let vx = Math.cos(angle) * speed;
  const vy = Math.sin(angle) * speed;

  const maxIterations = 500;
  for (let i = 0; i < maxIterations; i++) {
    x += vx;
    y += vy;

    // Wall bounce
    if (x - config.BUBBLE_RADIUS <= 0 || x + config.BUBBLE_RADIUS >= config.canvasWidth) {
      vx = -vx;
    }

    // Top boundary
    if (y - config.BUBBLE_RADIUS <= 20) {
      const row = 0;
      const offset = getRowOffset(row, row0IsOdd, config.BUBBLE_RADIUS);
      const col = Math.round((x - config.BUBBLE_RADIUS - offset) / (config.BUBBLE_RADIUS * 2));
      const maxCol = isRowOdd(row, row0IsOdd) ? config.COLS - 1 : config.COLS;
      const clampedCol = Math.max(0, Math.min(col, maxCol - 1));
      return {
        row,
        col: clampedCol,
        x: clampedCol * config.BUBBLE_RADIUS * 2 + config.BUBBLE_RADIUS + offset,
        y: row * config.BUBBLE_RADIUS * 1.7 + config.BUBBLE_RADIUS + 20,
      };
    }

    // Collision with bubbles
    for (const bubble of bubbles) {
      const dx = x - bubble.x;
      const dy = y - bubble.y;
      const distance = Math.sqrt(dx * dx + dy * dy);

      if (distance < config.BUBBLE_RADIUS * 2) {
        const row = Math.floor((y - 20) / (config.BUBBLE_RADIUS * 1.7));
        const offset = getRowOffset(row, row0IsOdd, config.BUBBLE_RADIUS);
        const col = Math.round((x - config.BUBBLE_RADIUS - offset) / (config.BUBBLE_RADIUS * 2));
        const maxCol = isRowOdd(row, row0IsOdd) ? config.COLS - 1 : config.COLS;
        const clampedCol = Math.max(0, Math.min(col, maxCol - 1));
        return {
          row,
          col: clampedCol,
          x: clampedCol * config.BUBBLE_RADIUS * 2 + config.BUBBLE_RADIUS + offset,
          y: row * config.BUBBLE_RADIUS * 1.7 + config.BUBBLE_RADIUS + 20,
        };
      }
    }
  }

  return null;
}

// Create bubble based on character map (with special bubble probability adjustment)
export function createBubbleFromCharacterMap(
  x: number,
  y: number,
  character: Character,
  radius: number,
  row: number = -1,
  col: number = -1,
): Bubble {
  const mapIndex = getRandomBubbleFromMapWithProbability(character.map);
  const bubbleInfo = BUBBLE_COLOR_MAP[mapIndex] ?? BUBBLE_COLOR_MAP[0]!;

  return createBubble(x, y, bubbleInfo.color, radius, row, col, bubbleInfo.type as BubbleType);
}

// Initialize board bubbles based on character map
export function initBoardBubblesFromCharacter(
  state: BoardState,
  config: GameConfig,
  character: Character,
  level: number,
): void {
  state.bubbles = [];
  state.row0IsOdd = false;

  const rows = config.ROWS + level - 1;
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < config.COLS - (row % 2); col++) {
      const x =
        col * config.BUBBLE_RADIUS * 2 + config.BUBBLE_RADIUS + (row % 2) * config.BUBBLE_RADIUS;
      const y = row * config.BUBBLE_RADIUS * 1.7 + config.BUBBLE_RADIUS + 20;

      const bubble = createBubbleFromCharacterMap(x, y, character, config.BUBBLE_RADIUS, row, col);
      state.bubbles.push(bubble);
    }
  }
}

// Shooting bubble colors (normal types only: green, yellow, blue, purple)
const SHOOTING_COLOR_INDICES = [0, 1, 2, 3];

// Create new bubble for shooting (only normal colors, no special bubbles)
export function createNewBubbleFromCharacter(
  state: BoardState,
  config: GameConfig,
  character: Character,
): void {
  void character; // 保留參數以維持 API 相容性，但不使用

  // 使用之前預告的 nextBubbleColor 作為當前泡泡顏色
  // 如果是第一次呼叫（nextBubbleColor 還沒設定），則隨機選擇
  let currentColor = state.nextBubbleColor;
  let currentType: BubbleType = 'normal';

  if (!currentColor) {
    const colorIndex =
      SHOOTING_COLOR_INDICES[Math.floor(Math.random() * SHOOTING_COLOR_INDICES.length)]!;
    const bubbleInfo = BUBBLE_COLOR_MAP[colorIndex]!;
    currentColor = bubbleInfo.color;
    currentType = bubbleInfo.type as BubbleType;
  }

  state.currentBubble = createBubble(
    config.canvasWidth / 2,
    config.canvasHeight - 90,
    currentColor,
    config.BUBBLE_RADIUS,
    -1,
    -1,
    currentType,
  );
  state.currentBubble.isFloating = true;

  // 產生下一個泡泡的顏色預告
  const nextColorIndex =
    SHOOTING_COLOR_INDICES[Math.floor(Math.random() * SHOOTING_COLOR_INDICES.length)]!;
  const nextBubbleInfo = BUBBLE_COLOR_MAP[nextColorIndex]!;
  state.nextBubbleColor = nextBubbleInfo.color;
}

// Add top row based on character map
export function addTopRowFromCharacter(
  state: BoardState,
  config: GameConfig,
  character: Character,
): void {
  for (const bubble of state.bubbles) {
    bubble.row += 1;
    bubble.y += config.BUBBLE_RADIUS * 1.7;
  }

  state.row0IsOdd = !state.row0IsOdd;

  const newRow = 0;
  const colCount = state.row0IsOdd ? config.COLS - 1 : config.COLS;
  const offset = state.row0IsOdd ? config.BUBBLE_RADIUS : 0;

  for (let col = 0; col < colCount; col++) {
    const x = col * config.BUBBLE_RADIUS * 2 + config.BUBBLE_RADIUS + offset;
    const y = newRow * config.BUBBLE_RADIUS * 1.7 + config.BUBBLE_RADIUS + 20;

    const bubble = createBubbleFromCharacterMap(x, y, character, config.BUBBLE_RADIUS, newRow, col);
    state.bubbles.push(bubble);
  }
}
