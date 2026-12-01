import type {
  Bubble,
  BoardState,
  GameConfig,
  AIConfig,
  AIDifficulty,
  BubbleType,
} from 'src/types/Game';
import {
  calculateLandingPosition,
  findMatchGroup,
  createBubble,
  findConnectedBubbles,
  getNeighbors,
  cellKey,
  gridToPixel,
  SHOOTER_OFFSET_Y,
} from 'src/composables/useBubbleGame';

const MIN_ANGLE = -Math.PI + 0.2;
const MAX_ANGLE = -0.2;
const NUM_SAMPLES = 60;
const LOOKAHEAD_CANDIDATES = 6;
const LOOKAHEAD_SAMPLES = 24;

interface AILevel extends Omit<AIConfig, 'difficulty' | 'level'> {
  /** Highest opponent number this tier applies to */
  upTo: number;
}

/**
 * Difficulty tiers by opponent number (win streak + 1).
 * Each step changes several knobs at once so the jump in skill is clearly felt.
 */
const AI_LEVELS: AILevel[] = [
  {
    upTo: 2,
    angleErrorDeg: 10,
    minFireInterval: 6000,
    maxFireInterval: 9000,
    mistakeChance: 0.4,
    allowBounce: false,
    lookahead: false,
    useSpecials: false,
    topK: 5,
    dangerAwareness: 0,
    aimDuration: 900,
  },
  {
    upTo: 5,
    angleErrorDeg: 5,
    minFireInterval: 5000,
    maxFireInterval: 7000,
    mistakeChance: 0.15,
    allowBounce: false,
    lookahead: false,
    useSpecials: true,
    topK: 3,
    dangerAwareness: 0.3,
    aimDuration: 750,
  },
  {
    upTo: 9,
    angleErrorDeg: 3.5,
    minFireInterval: 4000,
    maxFireInterval: 5500,
    mistakeChance: 0.1,
    allowBounce: true,
    lookahead: false,
    useSpecials: true,
    topK: 3,
    dangerAwareness: 0.6,
    aimDuration: 600,
  },
  {
    upTo: 14,
    angleErrorDeg: 2,
    minFireInterval: 3000,
    maxFireInterval: 4500,
    mistakeChance: 0.05,
    allowBounce: true,
    lookahead: false,
    useSpecials: true,
    topK: 2,
    dangerAwareness: 0.8,
    aimDuration: 500,
  },
  {
    upTo: 19,
    angleErrorDeg: 1,
    minFireInterval: 2500,
    maxFireInterval: 3500,
    mistakeChance: 0.02,
    allowBounce: true,
    lookahead: true,
    useSpecials: true,
    topK: 1,
    dangerAwareness: 1,
    aimDuration: 400,
  },
  {
    upTo: Infinity,
    angleErrorDeg: 0.5,
    minFireInterval: 2000,
    maxFireInterval: 3000,
    mistakeChance: 0,
    allowBounce: true,
    lookahead: true,
    useSpecials: true,
    topK: 1,
    dangerAwareness: 1,
    aimDuration: 350,
  },
];

function levelToConfig(index: number, difficulty: AIDifficulty): AIConfig {
  const { upTo, ...rest } = AI_LEVELS[Math.max(0, Math.min(index, AI_LEVELS.length - 1))]!;
  void upTo;
  return { difficulty, level: index + 1, ...rest };
}

// AI difficulty presets (kept for API compatibility)
export const AI_PRESETS: Record<AIDifficulty, AIConfig> = {
  easy: levelToConfig(0, 'easy'),
  medium: levelToConfig(2, 'medium'),
  hard: levelToConfig(5, 'hard'),
  custom: levelToConfig(2, 'custom'),
};

// Get next fire delay based on AI config
export function getNextFireDelay(config: AIConfig): number {
  return config.minFireInterval + Math.random() * (config.maxFireInterval - config.minFireInterval);
}

// Standard normal random (Box-Muller)
function randomNormal(): number {
  let u = 0;
  while (u === 0) u = Math.random();
  const v = Math.random();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

function clampAngle(angle: number): number {
  return Math.max(MIN_ANGLE, Math.min(MAX_ANGLE, angle));
}

// Evaluate a landing position for a normal bubble
function evaluateNormalPosition(
  row: number,
  col: number,
  color: string,
  bubbles: Bubble[],
  config: GameConfig,
  row0IsOdd: boolean,
  ai: AIConfig,
): number {
  let score = 0;
  const tempBubble = createBubble(0, 0, color, config.BUBBLE_RADIUS, row, col, 'normal');

  // Triggering special bubbles on the board is high value (only for skilled AIs)
  if (ai.useSpecials) {
    for (const neighbor of getNeighbors(tempBubble, bubbles, row0IsOdd)) {
      if (neighbor.type === 'black') {
        score += bubbles.filter((b) => b.type === 'normal').length * 50;
      } else if (neighbor.type === 'red') {
        score += bubbles.filter((b) => b.row === neighbor.row).length * 40;
      } else if (neighbor.type === 'white') {
        score += bubbles.filter((b) => b.color === color && b.type === 'normal').length * 35;
      }
    }
  }

  const tempBubbles = [...bubbles, tempBubble];
  const matchGroup = findMatchGroup(tempBubble, tempBubbles, row0IsOdd);
  const lowestRow = bubbles.reduce((m, b) => Math.max(m, b.row), 0);

  if (matchGroup.length >= 3) {
    score += matchGroup.length * 50;

    const matched = new Set(matchGroup);
    const remaining = tempBubbles.filter((b) => !matched.has(b));
    const connected = findConnectedBubbles(remaining, row0IsOdd);
    const floating = remaining.filter((b) => !connected.has(cellKey(b.row, b.col)));
    score += floating.length * 30;

    // Danger awareness: reward clearing bubbles near the bottom of the stack
    if (ai.dangerAwareness > 0) {
      const nearBottom = [...matchGroup, ...floating].filter((b) => b.row >= lowestRow - 1).length;
      score += nearBottom * 25 * ai.dangerAwareness;
    }
  } else if (matchGroup.length === 2) {
    // Building towards a match
    score += 15;
  }

  // Prefer higher positions; skilled AIs care more about not growing the stack
  score -= row * (2 + 3 * ai.dangerAwareness);

  // Slight preference for center columns
  score -= Math.abs(col - config.COLS / 2);

  return score;
}

// Evaluate position for white bubble (targets color with most bubbles)
function evaluateWhiteBubblePosition(row: number, bubbles: Bubble[]): number {
  const colorCounts: Record<string, number> = {};
  for (const b of bubbles) {
    if (b.type === 'normal') colorCounts[b.color] = (colorCounts[b.color] || 0) + 1;
  }
  const maxCount = Math.max(...Object.values(colorCounts), 0);
  return maxCount * 20 - row * 2;
}

// Evaluate red bubble shot: clears the row of the bubble it hits
function evaluateRedBubblePosition(hit: Bubble | null, bubbles: Bubble[]): number {
  const targetRow = hit ? hit.row : 0;
  return bubbles.filter((b) => b.row === targetRow).length * 25;
}

// Evaluate black bubble shot: clears all normal bubbles wherever it lands
function evaluateBlackBubblePosition(row: number, bubbles: Bubble[]): number {
  return bubbles.filter((b) => b.type === 'normal').length * 15 - row * 2;
}

interface Candidate {
  angle: number;
  score: number;
  row: number;
  col: number;
}

// Simulate every sampled angle and score where the shot would land
function collectCandidates(
  bubbles: Bubble[],
  row0IsOdd: boolean,
  bubbleColor: string,
  bubbleType: BubbleType,
  config: GameConfig,
  ai: AIConfig,
  samples: number,
): Candidate[] {
  const startX = config.canvasWidth / 2;
  const startY = config.canvasHeight - SHOOTER_OFFSET_Y;
  const step = (MAX_ANGLE - MIN_ANGLE) / (samples - 1);
  const all: (Candidate & { bounces: number })[] = [];

  for (let i = 0; i < samples; i++) {
    const angle = MIN_ANGLE + i * step;
    const landing = calculateLandingPosition(startX, startY, angle, bubbles, config, row0IsOdd);
    if (!landing) continue;

    let score: number;
    switch (bubbleType) {
      case 'white':
        score = evaluateWhiteBubblePosition(landing.row, bubbles);
        break;
      case 'red':
        score = evaluateRedBubblePosition(landing.collidedBubble, bubbles);
        break;
      case 'black':
        score = evaluateBlackBubblePosition(landing.row, bubbles);
        break;
      default:
        score = evaluateNormalPosition(
          landing.row,
          landing.col,
          bubbleColor,
          bubbles,
          config,
          row0IsOdd,
          ai,
        );
    }
    all.push({ angle, score, row: landing.row, col: landing.col, bounces: landing.bounces });
  }

  if (ai.allowBounce) return all;
  // Low-skill AIs only plan direct shots (fall back to anything if none exist)
  const direct = all.filter((c) => c.bounces === 0);
  return direct.length > 0 ? direct : all;
}

// Score of the best follow-up shot with the next bubble, after placing the current one
function bestFollowUpScore(
  state: BoardState,
  cand: Candidate,
  color: string,
  nextColor: string,
  config: GameConfig,
  ai: AIConfig,
): number {
  const placed = createBubble(0, 0, color, config.BUBBLE_RADIUS, cand.row, cand.col, 'normal');
  let bubbles = [...state.bubbles, placed];
  const group = findMatchGroup(placed, bubbles, state.row0IsOdd);
  if (group.length >= 3) {
    const g = new Set(group);
    bubbles = bubbles.filter((b) => !g.has(b));
    const connected = findConnectedBubbles(bubbles, state.row0IsOdd);
    bubbles = bubbles.filter((b) => connected.has(cellKey(b.row, b.col)));
  }
  // The follow-up simulation collides against pixel positions, so place it on the grid
  const p = gridToPixel(cand.row, cand.col, state.row0IsOdd, config);
  placed.x = p.x;
  placed.y = p.y;

  const follow = collectCandidates(
    bubbles,
    state.row0IsOdd,
    nextColor,
    'normal',
    config,
    ai,
    LOOKAHEAD_SAMPLES,
  );
  return follow.reduce((m, c) => Math.max(m, c.score), 0);
}

// Pick a candidate: weighted among top-K, with an occasional deliberate mistake
function pickCandidate(candidates: Candidate[], ai: AIConfig): Candidate | null {
  if (candidates.length === 0) return null;

  if (Math.random() < ai.mistakeChance) {
    return candidates[Math.floor(Math.random() * candidates.length)]!;
  }

  const sorted = [...candidates].sort((a, b) => b.score - a.score);
  // Collapse near-identical angles that land on the same cell so top-K means distinct shots
  const distinct: Candidate[] = [];
  const seen = new Set<string>();
  for (const c of sorted) {
    const key = cellKey(c.row, c.col);
    if (seen.has(key)) continue;
    seen.add(key);
    distinct.push(c);
    if (distinct.length >= ai.topK) break;
  }

  const weights = distinct.map((_, i) => 1 / (i + 1));
  const total = weights.reduce((a, b) => a + b, 0);
  let r = Math.random() * total;
  for (let i = 0; i < distinct.length; i++) {
    r -= weights[i]!;
    if (r <= 0) return distinct[i]!;
  }
  return distinct[0]!;
}

// Calculate the shooting angle the AI intends to use (before aiming error)
export function calculateOptimalAngle(
  state: BoardState,
  bubbleColor: string,
  config: GameConfig,
  bubbleType: BubbleType = 'normal',
  ai: AIConfig = AI_PRESETS.hard,
): number {
  const candidates = collectCandidates(
    state.bubbles,
    state.row0IsOdd,
    bubbleColor,
    bubbleType,
    config,
    ai,
    NUM_SAMPLES,
  );

  if (ai.lookahead && bubbleType === 'normal' && state.nextBubbleColor) {
    const top = [...candidates].sort((a, b) => b.score - a.score).slice(0, LOOKAHEAD_CANDIDATES);
    for (const c of top) {
      c.score += 0.5 * bestFollowUpScore(state, c, bubbleColor, state.nextBubbleColor, config, ai);
    }
  }

  return pickCandidate(candidates, ai)?.angle ?? -Math.PI / 2;
}

// Apply aiming error (normal distribution, std = angleErrorDeg)
export function applyAngleRandomness(angle: number, config: AIConfig): number {
  const errorRad = (randomNormal() * config.angleErrorDeg * Math.PI) / 180;
  return clampAngle(angle + errorRad);
}

// Main AI function to get shooting angle
export function getAIShootingAngle(
  state: BoardState,
  config: GameConfig,
  aiConfig: AIConfig,
): number {
  if (!state.currentBubble) return -Math.PI / 2;

  const bubbleType = state.currentBubble.type || 'normal';
  const intended = calculateOptimalAngle(
    state,
    state.currentBubble.color,
    config,
    bubbleType,
    aiConfig,
  );
  return applyAngleRandomness(intended, aiConfig);
}

// Get AI config based on opponent number (battle round)
export function getAIConfigByOpponentNumber(opponentNumber: number): AIConfig {
  const index = AI_LEVELS.findIndex((l) => opponentNumber <= l.upTo);
  return levelToConfig(index === -1 ? AI_LEVELS.length - 1 : index, 'custom');
}
