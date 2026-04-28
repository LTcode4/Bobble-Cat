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
  countSameColorNeighbors,
  findMatchGroup,
  createBubble,
  findConnectedBubbles,
  getNeighbors,
} from 'src/composables/useBubbleGame';

// AI difficulty presets
export const AI_PRESETS: Record<AIDifficulty, AIConfig> = {
  easy: {
    difficulty: 'easy',
    minFireInterval: 4000,
    maxFireInterval: 5000,
    angleRandomness: 0.5,
  },
  medium: {
    difficulty: 'medium',
    minFireInterval: 2500,
    maxFireInterval: 4000,
    angleRandomness: 0.2,
  },
  hard: {
    difficulty: 'hard',
    minFireInterval: 2000,
    maxFireInterval: 3000,
    angleRandomness: 0.05,
  },
  custom: {
    difficulty: 'custom',
    minFireInterval: 2500,
    maxFireInterval: 4000,
    angleRandomness: 0.2,
  },
};

// Get next fire delay based on AI config
export function getNextFireDelay(config: AIConfig): number {
  return config.minFireInterval + Math.random() * (config.maxFireInterval - config.minFireInterval);
}

// Evaluate a position's score potential for normal bubbles
function evaluateNormalPosition(
  row: number,
  col: number,
  color: string,
  bubbles: Bubble[],
  config: GameConfig,
  row0IsOdd: boolean,
): number {
  let score = 0;

  // Check for adjacent special bubbles on the board — triggering them is high value
  const tempBubble = createBubble(0, 0, color, config.BUBBLE_RADIUS, row, col, 'normal');
  const specialNeighbors = getNeighbors(tempBubble, bubbles, row0IsOdd);
  for (const neighbor of specialNeighbors) {
    if (neighbor.type === 'black') {
      // Black clears all normal bubbles — highest value
      const normalCount = bubbles.filter((b) => b.type === 'normal').length;
      score += normalCount * 50;
    } else if (neighbor.type === 'red') {
      // Red clears entire row — value based on row density
      const rowCount = bubbles.filter((b) => b.row === neighbor.row).length;
      score += rowCount * 40;
    } else if (neighbor.type === 'white') {
      // White clears all bubbles of the shot bubble's color
      const sameColorCount = bubbles.filter((b) => b.color === color && b.type === 'normal').length;
      score += sameColorCount * 35;
    }
  }

  // Count same color neighbors (only normal type)
  const normalBubbles = bubbles.filter((b) => b.type === 'normal');
  const sameColorCount = countSameColorNeighbors(row, col, color, normalBubbles, row0IsOdd);

  // If 2+ same color neighbors, this could form a match (3+)
  if (sameColorCount >= 2) {
    // Simulate adding bubble and check match
    const tempBubbles = [...bubbles, tempBubble];
    const matchGroup = findMatchGroup(tempBubble, tempBubbles, row0IsOdd);

    if (matchGroup.length >= 3) {
      // Big bonus for matches
      score += matchGroup.length * 50;

      // Bonus for potential floating bubbles
      const connected = findConnectedBubbles(
        tempBubbles.filter((b) => !matchGroup.includes(b)),
        row0IsOdd,
      );
      const floatingCount = tempBubbles.filter(
        (b) => !matchGroup.includes(b) && !connected.has(`${b.row},${b.col}`),
      ).length;
      score += floatingCount * 30;
    }
  } else if (sameColorCount === 1) {
    // Some bonus for 1 same color neighbor (building towards match)
    score += 15;
  }

  // Prefer higher positions (lower row numbers)
  score -= row * 2;

  // Prefer center columns
  const centerCol = config.COLS / 2;
  const distFromCenter = Math.abs(col - centerCol);
  score -= distFromCenter;

  // Penalize positions too close to bottom
  if (row > 10) {
    score -= (row - 10) * 10;
  }

  return score;
}

// Evaluate position for white bubble (targets color with most bubbles)
function evaluateWhiteBubblePosition(row: number, bubbles: Bubble[]): number {
  let score = 0;

  // Find which color has the most normal bubbles
  const colorCounts: Record<string, number> = {};
  for (const b of bubbles) {
    if (b.type === 'normal') {
      colorCounts[b.color] = (colorCounts[b.color] || 0) + 1;
    }
  }

  // Find the target bubble at this position's neighbors
  // We want to hit a bubble of the most common color
  const maxCount = Math.max(...Object.values(colorCounts), 0);
  if (maxCount > 0) {
    score += maxCount * 20;
  }

  // Prefer higher positions
  score -= row * 2;

  return score;
}

// Evaluate position for red bubble (targets row with most bubbles)
function evaluateRedBubblePosition(row: number, bubbles: Bubble[]): number {
  const rowBubbles = bubbles.filter((b) => b.row === row);
  return rowBubbles.length * 25;
}

// Evaluate position for black bubble (just needs to hit any normal bubble)
function evaluateBlackBubblePosition(row: number, bubbles: Bubble[]): number {
  const normalCount = bubbles.filter((b) => b.type === 'normal').length;
  // Black bubble clears all normal bubbles, so the more the better
  return normalCount * 15 - row * 2;
}

// Unified evaluation function that handles all bubble types
function evaluatePosition(
  row: number,
  col: number,
  color: string,
  bubbles: Bubble[],
  config: GameConfig,
  row0IsOdd: boolean,
  bubbleType: BubbleType = 'normal',
): number {
  switch (bubbleType) {
    case 'white':
      return evaluateWhiteBubblePosition(row, bubbles);
    case 'red':
      return evaluateRedBubblePosition(row, bubbles);
    case 'black':
      return evaluateBlackBubblePosition(row, bubbles);
    default:
      return evaluateNormalPosition(row, col, color, bubbles, config, row0IsOdd);
  }
}

// Calculate the optimal shooting angle
export function calculateOptimalAngle(
  state: BoardState,
  bubbleColor: string,
  config: GameConfig,
  bubbleType: BubbleType = 'normal',
): number {
  const startX = config.canvasWidth / 2;
  const startY = config.canvasHeight - 30;

  // Sample angles from -PI+0.2 to -0.2 (shooting upward range)
  const minAngle = -Math.PI + 0.2;
  const maxAngle = -0.2;
  const numSamples = 100;
  const angleStep = (maxAngle - minAngle) / (numSamples - 1);

  let bestAngle = -Math.PI / 2; // Default to straight up
  let bestScore = -Infinity;

  for (let i = 0; i < numSamples; i++) {
    const angle = minAngle + i * angleStep;

    const landing = calculateLandingPosition(
      startX,
      startY,
      angle,
      state.bubbles,
      config,
      state.row0IsOdd,
    );

    if (landing) {
      // Check if position is valid (not occupied)
      const isOccupied = state.bubbles.some((b) => b.row === landing.row && b.col === landing.col);

      if (!isOccupied) {
        const score = evaluatePosition(
          landing.row,
          landing.col,
          bubbleColor,
          state.bubbles,
          config,
          state.row0IsOdd,
          bubbleType,
        );

        if (score > bestScore) {
          bestScore = score;
          bestAngle = angle;
        }
      }
    }
  }

  return bestAngle;
}

// Apply randomness based on difficulty
export function applyAngleRandomness(angle: number, config: AIConfig): number {
  const randomOffset = (Math.random() - 0.5) * config.angleRandomness * Math.PI;
  let newAngle = angle + randomOffset;

  // Clamp to valid range
  if (newAngle > -0.2) newAngle = -0.2;
  if (newAngle < -Math.PI + 0.2) newAngle = -Math.PI + 0.2;

  return newAngle;
}

// Main AI function to get shooting angle
export function getAIShootingAngle(
  state: BoardState,
  config: GameConfig,
  aiConfig: AIConfig,
): number {
  if (!state.currentBubble) return -Math.PI / 2;

  const bubbleType = state.currentBubble.type || 'normal';
  const optimalAngle = calculateOptimalAngle(state, state.currentBubble.color, config, bubbleType);
  return applyAngleRandomness(optimalAngle, aiConfig);
}

// Get AI config based on opponent number (battle round)
export function getAIConfigByOpponentNumber(opponentNumber: number): AIConfig {
  let angleRandomness: number;
  let minFireInterval: number;
  let maxFireInterval: number;

  if (opponentNumber <= 3) {
    angleRandomness = 0.22; // ±20°
    minFireInterval = 4600;
    maxFireInterval = 9600;
  } else if (opponentNumber <= 5) {
    angleRandomness = 0.11; // ±10°
    minFireInterval = 4000;
    maxFireInterval = 8000;
  } else if (opponentNumber <= 10) {
    angleRandomness = 0.055; // ±5°
    minFireInterval = 3500;
    maxFireInterval = 7000;
  } else if (opponentNumber <= 15) {
    angleRandomness = 0.033; // ±3°
    minFireInterval = 3000;
    maxFireInterval = 5500;
  } else if (opponentNumber <= 20) {
    angleRandomness = 0; // ±0°
    minFireInterval = 2500;
    maxFireInterval = 4500;
  } else {
    angleRandomness = 0; // ±0°
    minFireInterval = 2000;
    maxFireInterval = 3500;
  }

  return {
    difficulty: 'custom',
    minFireInterval,
    maxFireInterval,
    angleRandomness,
  };
}
