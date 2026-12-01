export type BubbleType =
  | 'normal' // 綠、黃、藍、紫
  | 'white' // 特殊：清除碰撞到的顏色
  | 'red' // 特殊：清除整行
  | 'black' // 特殊：清除所有普通泡泡
  | 'transparent' // 障礙：可懸空掉落
  | 'brown_square'; // 障礙：不會掉落

export interface Bubble {
  x: number;
  y: number;
  color: string;
  row: number;
  col: number;
  radius: number;
  vx: number;
  vy: number;
  isFloating: boolean;
  scale: number;
  opacity: number;
  type: BubbleType;
  isSquare?: boolean;
}

export interface TrackingBubble {
  x: number;
  y: number;
  color: string;
  radius: number;
  target: Bubble | null;
  speed: number;
  opacity: number;
  scale: number;
  state: 'falling' | 'tracking';
  fallSpeed: number;
  fallDistance: number;
  maxFallDistance: number;
  startY: number;
}

export interface GameConfig {
  BUBBLE_RADIUS: number;
  ROWS: number;
  COLS: number;
  BUBBLE_COLORS: string[];
  AUTO_FIRE_INTERVAL: number;
  COUNTDOWN_START: number;
  canvasWidth: number;
  canvasHeight: number;
}

export interface BoardState {
  bubbles: Bubble[];
  trackingBubbles: TrackingBubble[];
  currentBubble: Bubble | null;
  nextBubbleColor: string;
  score: number;
  shotCount: number;
  shootAngle: number;
  isAnimating: boolean;
  combo: number;
  row0IsOdd: boolean;
  autoFireTimer: number;
  isShaking: boolean;
  shakeOffset: number;
  isGameOver: boolean;
}

export type AIDifficulty = 'easy' | 'medium' | 'hard' | 'custom';

export interface CollisionResult {
  hasCollision: boolean;
  collidedBubble: Bubble | null;
  hitTop: boolean;
}

export interface AIConfig {
  difficulty: AIDifficulty;
  /** 1-based difficulty tier, for debugging / UI */
  level: number;
  minFireInterval: number;
  maxFireInterval: number;
  /** Standard deviation of aiming error, in degrees (normal distribution) */
  angleErrorDeg: number;
  /** Chance (0-1) of ignoring strategy and taking a random reachable shot */
  mistakeChance: number;
  /** Whether the AI plans bank shots off the side walls */
  allowBounce: boolean;
  /** Whether the AI also considers its next bubble when choosing a shot */
  lookahead: boolean;
  /** Whether the AI deliberately triggers special bubbles on the board */
  useSpecials: boolean;
  /** Picks randomly (weighted) among the top-K candidate shots; 1 = always best */
  topK: number;
  /** 0-1: how strongly the AI prioritises clearing bubbles near the red line */
  dangerAwareness: number;
  /** Aiming animation duration in ms (slower = looks like it's "thinking") */
  aimDuration: number;
}
