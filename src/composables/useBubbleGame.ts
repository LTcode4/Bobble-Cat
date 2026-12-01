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

// ===== Sprite cache =====
// Bubble art uses many gradients, clips and shadow blur — far too expensive to redo for every
// bubble every frame. Each distinct look is rendered once to an offscreen canvas and blitted.
const SPRITE_SCALE = 2; // render at 2x so sprites stay crisp when the canvas is CSS-scaled up
const SPRITE_PAD = 16; // room for shadow / glow around the bubble
const spriteCache = new Map<string, HTMLCanvasElement>();

/**
 * Draw a cached sprite centered at (x, y). `render` draws the art centered at (0, 0)
 * for the given radius and is called only the first time a key is seen.
 */
export function drawCachedSprite(
  ctx: CanvasRenderingContext2D,
  key: string,
  x: number,
  y: number,
  radius: number,
  scale: number,
  opacity: number,
  render: (sctx: CanvasRenderingContext2D) => void,
): void {
  let sprite = spriteCache.get(key);
  if (!sprite) {
    const half = radius + SPRITE_PAD;
    sprite = document.createElement('canvas');
    sprite.width = Math.ceil(half * 2 * SPRITE_SCALE);
    sprite.height = sprite.width;
    const sctx = sprite.getContext('2d');
    if (!sctx) return;
    sctx.scale(SPRITE_SCALE, SPRITE_SCALE);
    sctx.translate(half, half);
    render(sctx);
    spriteCache.set(key, sprite);
  }
  const size = (sprite.width / SPRITE_SCALE) * scale;
  if (opacity !== 1) {
    const prev = ctx.globalAlpha;
    ctx.globalAlpha = prev * opacity;
    ctx.drawImage(sprite, x - size / 2, y - size / 2, size, size);
    ctx.globalAlpha = prev;
  } else {
    ctx.drawImage(sprite, x - size / 2, y - size / 2, size, size);
  }
}

// Drawing functions
export function drawBubble(ctx: CanvasRenderingContext2D, bubble: Bubble): void {
  if (bubble.opacity <= 0 || bubble.scale <= 0) return;
  const key = `b|${bubble.type}|${bubble.color}|${bubble.radius}`;
  drawCachedSprite(
    ctx,
    key,
    bubble.x,
    bubble.y,
    bubble.radius,
    bubble.scale,
    bubble.opacity,
    (sctx) => renderBubbleArt(sctx, { ...bubble, x: 0, y: 0, scale: 1, opacity: 1 }),
  );
}

// Full-quality bubble art (used once per look to build the sprite)
function renderBubbleArt(ctx: CanvasRenderingContext2D, bubble: Bubble): void {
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
  if (tb.opacity <= 0 || tb.scale <= 0) return;
  drawCachedSprite(
    ctx,
    `t|${tb.color}|${tb.radius}`,
    tb.x,
    tb.y,
    tb.radius,
    tb.scale,
    tb.opacity,
    (sctx) => renderTrackingBubbleArt(sctx, { ...tb, x: 0, y: 0, scale: 1, opacity: 1 }),
  );
}

function renderTrackingBubbleArt(ctx: CanvasRenderingContext2D, tb: TrackingBubble): void {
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

// ===== Grid helpers =====
export const TOP_MARGIN = 20;
export const SHOOTER_OFFSET_Y = 90; // 發射點距 canvas 底部
export const SHOOT_SPEED = 24; // px per 60fps frame
const ROW_HEIGHT_FACTOR = 1.7;

const ODD_ROW_OFFSETS: [number, number][] = [
  [0, -1],
  [1, 0],
  [1, 1],
  [0, 1],
  [-1, 1],
  [-1, 0],
];
const EVEN_ROW_OFFSETS: [number, number][] = [
  [0, -1],
  [1, -1],
  [1, 0],
  [0, 1],
  [-1, 0],
  [-1, -1],
];

export function getNeighborOffsets(row: number, row0IsOdd: boolean): [number, number][] {
  return isRowOdd(row, row0IsOdd) ? ODD_ROW_OFFSETS : EVEN_ROW_OFFSETS;
}

export function getMaxCol(row: number, row0IsOdd: boolean, config: GameConfig): number {
  return isRowOdd(row, row0IsOdd) ? config.COLS - 1 : config.COLS;
}

export function gridToPixel(
  row: number,
  col: number,
  row0IsOdd: boolean,
  config: GameConfig,
): { x: number; y: number } {
  const R = config.BUBBLE_RADIUS;
  return {
    x: col * R * 2 + R + getRowOffset(row, row0IsOdd, R),
    y: row * R * ROW_HEIGHT_FACTOR + R + TOP_MARGIN,
  };
}

export function cellKey(row: number, col: number): string {
  return `${row},${col}`;
}

export function buildGridMap(bubbles: Bubble[]): Map<string, Bubble> {
  const grid = new Map<string, Bubble>();
  for (const b of bubbles) grid.set(cellKey(b.row, b.col), b);
  return grid;
}

function neighborsFromGrid(
  row: number,
  col: number,
  grid: Map<string, Bubble>,
  row0IsOdd: boolean,
): Bubble[] {
  const result: Bubble[] = [];
  for (const [dr, dc] of getNeighborOffsets(row, row0IsOdd)) {
    const n = grid.get(cellKey(row + dr, col + dc));
    if (n) result.push(n);
  }
  return result;
}

// Get neighbors of a bubble
export function getNeighbors(bubble: Bubble, bubbles: Bubble[], row0IsOdd: boolean): Bubble[] {
  return neighborsFromGrid(bubble.row, bubble.col, buildGridMap(bubbles), row0IsOdd);
}

// Count same color neighbors for a position
export function countSameColorNeighbors(
  row: number,
  col: number,
  color: string,
  bubbles: Bubble[],
  row0IsOdd: boolean,
): number {
  return neighborsFromGrid(row, col, buildGridMap(bubbles), row0IsOdd).filter(
    (n) => n.color === color,
  ).length;
}

// Check for matches starting from a bubble
export function findMatchGroup(bubble: Bubble, bubbles: Bubble[], row0IsOdd: boolean): Bubble[] {
  // Only normal type bubbles participate in matching
  if (bubble.type !== 'normal') return [];

  const grid = buildGridMap(bubbles);
  grid.set(cellKey(bubble.row, bubble.col), bubble);
  const visited = new Set<string>([cellKey(bubble.row, bubble.col)]);
  const group: Bubble[] = [];
  const queue: Bubble[] = [bubble];

  while (queue.length > 0) {
    const b = queue.pop()!;
    group.push(b);
    for (const n of neighborsFromGrid(b.row, b.col, grid, row0IsOdd)) {
      const key = cellKey(n.row, n.col);
      if (visited.has(key)) continue;
      if (n.type === 'normal' && n.color === bubble.color) {
        visited.add(key);
        queue.push(n);
      }
    }
  }

  return group;
}

// Find connected bubbles (for floating detection)
export function findConnectedBubbles(bubbles: Bubble[], row0IsOdd: boolean): Set<string> {
  const grid = buildGridMap(bubbles);
  const connected = new Set<string>();
  const queue: Bubble[] = [];

  // Brown square obstacles are always connected (never fall)
  for (const b of bubbles) {
    if (b.type === 'brown_square') connected.add(cellKey(b.row, b.col));
  }

  const visit = (b: Bubble): void => {
    const key = cellKey(b.row, b.col);
    if (connected.has(key)) return;
    connected.add(key);
    queue.push(b);
  };

  for (const b of bubbles) {
    if (b.row === 0) visit(b);
  }
  // Bubbles touching brown squares never fall either
  for (const b of bubbles) {
    if (b.type === 'brown_square') {
      for (const n of neighborsFromGrid(b.row, b.col, grid, row0IsOdd)) visit(n);
    }
  }

  while (queue.length > 0) {
    const b = queue.pop()!;
    for (const n of neighborsFromGrid(b.row, b.col, grid, row0IsOdd)) visit(n);
  }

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
    config.canvasHeight - SHOOTER_OFFSET_Y,
    color,
    config.BUBBLE_RADIUS,
  );
  state.currentBubble.isFloating = true;
  state.nextBubbleColor =
    config.BUBBLE_COLORS[Math.floor(Math.random() * config.BUBBLE_COLORS.length)]!;
}

// Collision distance factor (<1 lets shots graze past bubbles, like classic bubble shooters)
const COLLISION_FACTOR = 0.9;

/**
 * Move a shot bubble by deltaTime using sub-steps so it can never tunnel through
 * bubbles or walls, bouncing correctly off side walls. Returns the first collision.
 */
export function stepShotBubble(
  bubble: Bubble,
  bubbles: Bubble[],
  config: GameConfig,
  deltaTime: number,
): CollisionResult & { bounced: boolean } {
  const result = {
    hasCollision: false,
    collidedBubble: null as Bubble | null,
    hitTop: false,
    bounced: false,
  };
  if (!bubble.isFloating) return result;

  const frames = deltaTime / (1000 / 60);
  const dist = Math.hypot(bubble.vx, bubble.vy) * frames;
  const maxStep = config.BUBBLE_RADIUS / 2;
  const steps = Math.max(1, Math.ceil(dist / maxStep));
  const r = bubble.radius;
  const minX = r;
  const maxX = config.canvasWidth - r;

  for (let i = 0; i < steps; i++) {
    bubble.x += (bubble.vx * frames) / steps;
    bubble.y += (bubble.vy * frames) / steps;

    // Wall bounce: mirror position back inside and force velocity away from the wall
    if (bubble.x < minX) {
      bubble.x = minX + (minX - bubble.x);
      bubble.vx = Math.abs(bubble.vx);
      result.bounced = true;
    } else if (bubble.x > maxX) {
      bubble.x = maxX - (bubble.x - maxX);
      bubble.vx = -Math.abs(bubble.vx);
      result.bounced = true;
    }

    if (bubble.y - r <= TOP_MARGIN) {
      bubble.y = TOP_MARGIN + r;
      result.hasCollision = true;
      result.hitTop = true;
      return result;
    }

    for (const other of bubbles) {
      const dx = bubble.x - other.x;
      const dy = bubble.y - other.y;
      const hit = (r + other.radius) * COLLISION_FACTOR;
      if (dx * dx + dy * dy < hit * hit) {
        result.hasCollision = true;
        result.collidedBubble = other;
        return result;
      }
    }
  }

  return result;
}

/**
 * Find the best empty grid cell for a bubble that stopped at (x, y).
 * Only considers cells that are empty, inside the board and attached
 * (row 0 or touching an existing bubble). Never returns an occupied cell.
 */
export function findSnapCell(
  bubbles: Bubble[],
  x: number,
  y: number,
  row0IsOdd: boolean,
  config: GameConfig,
  collided: Bubble | null = null,
): { row: number; col: number } {
  const R = config.BUBBLE_RADIUS;
  const grid = buildGridMap(bubbles);
  const rowGuess = Math.max(0, Math.round((y - TOP_MARGIN - R) / (R * ROW_HEIGHT_FACTOR)));

  const isValid = (row: number, col: number): boolean =>
    row >= 0 && col >= 0 && col < getMaxCol(row, row0IsOdd, config);
  const isEmpty = (row: number, col: number): boolean => !grid.has(cellKey(row, col));
  const isAttached = (row: number, col: number): boolean =>
    row === 0 ||
    getNeighborOffsets(row, row0IsOdd).some(([dr, dc]) => grid.has(cellKey(row + dr, col + dc)));

  const candidates: [number, number][] = [];
  for (let radius = 1; radius <= 3 && candidates.length === 0; radius++) {
    for (let row = rowGuess - radius; row <= rowGuess + radius; row++) {
      if (row < 0) continue;
      const offset = getRowOffset(row, row0IsOdd, R);
      const colGuess = Math.round((x - R - offset) / (R * 2));
      for (let col = colGuess - radius; col <= colGuess + radius; col++) {
        if (isValid(row, col) && isEmpty(row, col) && isAttached(row, col)) {
          candidates.push([row, col]);
        }
      }
    }
  }

  // Prefer cells adjacent to the bubble we actually hit
  if (collided) {
    const adj = getNeighborOffsets(collided.row, row0IsOdd)
      .map(([dr, dc]) => [collided.row + dr, collided.col + dc] as [number, number])
      .filter(([row, col]) => isValid(row, col) && isEmpty(row, col));
    if (adj.length > 0) {
      candidates.length = 0;
      candidates.push(...adj);
    }
  }

  let best: [number, number] | null = null;
  let bestDist = Infinity;
  for (const [row, col] of candidates) {
    const p = gridToPixel(row, col, row0IsOdd, config);
    const d = (p.x - x) ** 2 + (p.y - y) ** 2;
    if (d < bestDist) {
      bestDist = d;
      best = [row, col];
    }
  }

  if (best) return { row: best[0], col: best[1] };

  // Fallback: nearest empty cell anywhere (should be extremely rare)
  const maxRow = Math.max(rowGuess + 2, ...bubbles.map((b) => b.row + 1));
  for (let row = 0; row <= maxRow; row++) {
    for (let col = 0; col < getMaxCol(row, row0IsOdd, config); col++) {
      if (!isEmpty(row, col)) continue;
      const p = gridToPixel(row, col, row0IsOdd, config);
      const d = (p.x - x) ** 2 + (p.y - y) ** 2;
      if (d < bestDist) {
        bestDist = d;
        best = [row, col];
      }
    }
  }
  return best ? { row: best[0], col: best[1] } : { row: rowGuess, col: 0 };
}

// Attach bubble to grid (always into an empty, valid cell)
export function attachBubble(
  state: BoardState,
  config: GameConfig,
  collided: Bubble | null = null,
): { row: number; col: number } | null {
  if (!state.currentBubble) return null;

  const { row, col } = findSnapCell(
    state.bubbles,
    state.currentBubble.x,
    state.currentBubble.y,
    state.row0IsOdd,
    config,
    collided,
  );
  const p = gridToPixel(row, col, state.row0IsOdd, config);

  state.currentBubble.x = p.x;
  state.currentBubble.y = p.y;
  state.currentBubble.row = row;
  state.currentBubble.col = col;
  state.currentBubble.isFloating = false;
  state.currentBubble.vx = 0;
  state.currentBubble.vy = 0;

  state.bubbles.push(state.currentBubble);

  return { row, col };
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
    config.canvasHeight - SHOOTER_OFFSET_Y,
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

  state.currentBubble.vx = Math.cos(angle) * SHOOT_SPEED;
  state.currentBubble.vy = Math.sin(angle) * SHOOT_SPEED;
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

// Simulate a shot with the exact same physics as the real game and return where it lands
export function calculateLandingPosition(
  startX: number,
  startY: number,
  angle: number,
  bubbles: Bubble[],
  config: GameConfig,
  row0IsOdd: boolean,
): {
  row: number;
  col: number;
  x: number;
  y: number;
  bounces: number;
  collidedBubble: Bubble | null;
} | null {
  const probe = createBubble(startX, startY, '#000000', config.BUBBLE_RADIUS);
  probe.isFloating = true;
  probe.vx = Math.cos(angle) * SHOOT_SPEED;
  probe.vy = Math.sin(angle) * SHOOT_SPEED;

  const frame = 1000 / 60;
  let bounces = 0;
  for (let i = 0; i < 300; i++) {
    const res = stepShotBubble(probe, bubbles, config, frame);
    if (res.bounced) bounces++;
    if (res.hasCollision) {
      const { row, col } = findSnapCell(
        bubbles,
        probe.x,
        probe.y,
        row0IsOdd,
        config,
        res.collidedBubble,
      );
      const p = gridToPixel(row, col, row0IsOdd, config);
      return { row, col, x: p.x, y: p.y, bounces, collidedBubble: res.collidedBubble };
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
    config.canvasHeight - SHOOTER_OFFSET_Y,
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
