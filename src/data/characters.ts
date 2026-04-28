import type { Character } from 'src/types/Character';

// Import all character card images using Vite's glob import
const cardImages = import.meta.glob<{ default: string }>('../assets/images/*/card.png', {
  eager: true,
});

// Helper function to get card image by character ID
function getCardImage(id: number): string {
  const path = `../assets/images/${id}/card.png`;
  return cardImages[path]?.default || '';
}

// Import all character background images using Vite's glob import
const bgImages = import.meta.glob<{ default: string }>('../assets/images/*/bg.jpg', {
  eager: true,
});

// Helper function to get background image by character ID
function getBackgroundImage(id: number): string {
  const path = `../assets/images/${id}/bg.jpg`;
  return bgImages[path]?.default || ''; // Returns empty string if not found (fallback)
}

// Import all character background GIF images using Vite's glob import
// Using 'as: url' to import GIF files as URLs (Vite handles asset processing)
const bgGifImages = import.meta.glob<string>('../assets/images/*/bg.gif', {
  eager: true,
  as: 'url',
});

// Debug: Log all loaded GIF paths
console.log('🔍 Loaded bgGif paths:', Object.keys(bgGifImages));
console.log('🔍 Sample bgGif values:', Object.entries(bgGifImages).slice(0, 3));

// Helper function to get background GIF image by character ID
function getBackgroundGifImage(id: number): string {
  const path = `../assets/images/${id}/bg.gif`;
  // When using 'as: url', the value is the URL string directly (no .default)
  const result = bgGifImages[path] || ''; // Returns empty string if not found
  console.log(`🔍 getBackgroundGifImage(${id}):`, { path, found: !!bgGifImages[path], result });
  return result;
}

// Import all bg-bottom images using Vite's glob import
const bgBottomImages = import.meta.glob<{ default: string }>('../assets/images/bg-bottom/*.png', {
  eager: true,
});

// Helper function to get bottom background image by character ID
function getBottomBackgroundImage(id: number): string {
  // Map character IDs to bg-bottom image numbers:
  // Characters 1-4 → 1.png
  // Characters 5-6 → 2.png
  // Characters 7-8 → 3.png
  // Characters 9-12 → 4.png
  // Character 13 → 5.png
  let imageNumber: number;
  if (id >= 1 && id <= 4) {
    imageNumber = 1;
  } else if (id >= 5 && id <= 6) {
    imageNumber = 2;
  } else if (id >= 7 && id <= 8) {
    imageNumber = 3;
  } else if (id >= 9 && id <= 12) {
    imageNumber = 4;
  } else if (id === 13) {
    imageNumber = 5;
  } else {
    imageNumber = 1; // Default fallback
  }

  const path = `../assets/images/bg-bottom/${imageNumber}.png`;
  return bgBottomImages[path]?.default || '';
}

// Import character state GIF images using Vite's glob import
const defaultGifImages = import.meta.glob<string>('../assets/images/*/default.gif', {
  eager: true,
  as: 'url',
});

const fireGifImages = import.meta.glob<string>('../assets/images/*/fire.gif', {
  eager: true,
  as: 'url',
});

const winGifImages = import.meta.glob<string>('../assets/images/*/win.gif', {
  eager: true,
  as: 'url',
});

const dieGifImages = import.meta.glob<string>('../assets/images/*/die.gif', {
  eager: true,
  as: 'url',
});

// Helper functions to get character state GIF by ID
export function getDefaultGif(id: number): string {
  const path = `../assets/images/${id}/default.gif`;
  return defaultGifImages[path] || '';
}

export function getFireGif(id: number): string {
  const path = `../assets/images/${id}/fire.gif`;
  return fireGifImages[path] || '';
}

export function getWinGif(id: number): string {
  const path = `../assets/images/${id}/win.gif`;
  return winGifImages[path] || '';
}

export function getDieGif(id: number): string {
  const path = `../assets/images/${id}/die.gif`;
  return dieGifImages[path] || '';
}

// Bubble color mapping:
// 0: green (#44ff44)
// 1: yellow (#ffdd44)
// 2: blue (#4488ff)
// 3: purple (#aa44ff)
// 4: white (special)
// 5: red (special)
// 6: transparent (obstacle)
// 7: brown_square (obstacle)
// 8: black (special)

export const BUBBLE_COLOR_MAP: Record<number, { color: string; type: string }> = {
  0: { color: '#44ff44', type: 'normal' }, // green
  1: { color: '#ffdd44', type: 'normal' }, // yellow
  2: { color: '#4488ff', type: 'normal' }, // blue
  3: { color: '#aa44ff', type: 'normal' }, // purple
  4: { color: '#ffffff', type: 'white' }, // white special
  5: { color: '#ff4444', type: 'red' }, // red special
  6: { color: 'rgba(255, 255, 255, 0.5)', type: 'transparent' }, // transparent obstacle
  7: { color: '#8B4513', type: 'brown_square' }, // brown square obstacle
  8: { color: '#222222', type: 'black' }, // black special
};

export const CHARACTERS: Character[] = [
  {
    id: 1,
    name: '火星',
    facing: 'right',
    map: [1, 1, 1, 4, 4, 0, 0, 2, 3, 5],
    image: getCardImage(1),
    gameBg: getBackgroundImage(1),
    bgGif: getBackgroundGifImage(1),
    bgBottom: getBottomBackgroundImage(1),
  },
  {
    id: 2,
    name: '灰紋',
    facing: 'left',
    map: [1, 1, 1, 2, 2, 6, 6, 7, 0, 4],
    image: getCardImage(2),
    gameBg: getBackgroundImage(2),
    bgGif: getBackgroundGifImage(2),
    bgBottom: getBottomBackgroundImage(2),
  },
  {
    id: 3,
    name: '藍星',
    facing: 'right',
    map: [1, 1, 1, 2, 2, 3, 0, 7, 4, 4],
    image: getCardImage(3),
    gameBg: getBackgroundImage(3),
    bgGif: getBackgroundGifImage(3),
    bgBottom: getBottomBackgroundImage(3),
  },
  {
    id: 4,
    name: '黃牙',
    facing: 'right',
    map: [1, 1, 1, 1, 3, 3, 3, 7, 4, 4],
    image: getCardImage(4),
    gameBg: getBackgroundImage(4),
    bgGif: getBackgroundGifImage(4),
    bgBottom: getBottomBackgroundImage(4),
  },
  {
    id: 5,
    name: '高星',
    facing: 'right',
    map: [0, 0, 0, 1, 1, 2, 3, 4, 4, 6],
    image: getCardImage(5),
    gameBg: getBackgroundImage(5),
    bgGif: getBackgroundGifImage(5),
    bgBottom: getBottomBackgroundImage(5),
  },
  {
    id: 6,
    name: '一星',
    facing: 'right',
    map: [0, 0, 0, 1, 1, 2, 3, 4, 6, 7],
    image: getCardImage(6),
    gameBg: getBackgroundImage(6),
    bgGif: getBackgroundGifImage(6),
    bgBottom: getBottomBackgroundImage(6),
  },
  {
    id: 7,
    name: '豹星',
    facing: 'right',
    map: [2, 2, 2, 2, 0, 1, 3, 3, 7, 4],
    image: getCardImage(7),
    gameBg: getBackgroundImage(7),
    bgGif: getBackgroundGifImage(7),
    bgBottom: getBottomBackgroundImage(7),
  },
  {
    id: 8,
    name: '霧星',
    facing: 'left',
    map: [2, 2, 2, 2, 1, 1, 1, 0, 3, 4],
    image: getCardImage(8),
    gameBg: getBackgroundImage(8),
    bgGif: getBackgroundGifImage(8),
    bgBottom: getBottomBackgroundImage(8),
  },
  {
    id: 9,
    name: '虎星(虎爪)',
    facing: 'left',
    map: [3, 3, 3, 1, 0, 2, 8, 8, 7, 7],
    image: getCardImage(9),
    gameBg: getBackgroundImage(9),
    bgGif: getBackgroundGifImage(9),
    bgBottom: getBottomBackgroundImage(9),
  },
  {
    id: 10,
    name: '碎星',
    facing: 'left',
    map: [3, 3, 6, 0, 1, 2, 7, 7, 8, 8],
    image: getCardImage(10),
    gameBg: getBackgroundImage(10),
    bgGif: getBackgroundGifImage(10),
    bgBottom: getBottomBackgroundImage(10),
  },
  {
    id: 11,
    name: '黑星',
    facing: 'right',
    map: [3, 3, 3, 3, 0, 1, 2, 4, 7, 6],
    image: getCardImage(11),
    gameBg: getBackgroundImage(11),
    bgGif: getBackgroundGifImage(11),
    bgBottom: getBottomBackgroundImage(11),
  },
  {
    id: 12,
    name: '暗紋',
    facing: 'right',
    map: [3, 3, 3, 3, 1, 1, 1, 7, 7, 8],
    image: getCardImage(12),
    gameBg: getBackgroundImage(12),
    bgGif: getBackgroundGifImage(12),
    bgBottom: getBottomBackgroundImage(12),
  },
  {
    id: 13,
    name: '鞭子',
    facing: 'left',
    map: [5, 5, 5, 5, 2, 3, 7, 7, 7, 7],
    image: getCardImage(13),
    gameBg: getBackgroundImage(13),
    bgGif: getBackgroundGifImage(13),
    bgBottom: getBottomBackgroundImage(13),
  },
];

// Get a random bubble color index based on character's map
export function getRandomBubbleFromMap(map: number[]): number {
  const index = Math.floor(Math.random() * map.length);
  return map[index]!;
}

// Get bubble color and type from map index
export function getBubbleFromMapIndex(mapIndex: number): { color: string; type: string } {
  return BUBBLE_COLOR_MAP[mapIndex] ?? BUBBLE_COLOR_MAP[0]!;
}

// Special bubble types with individual probabilities per occurrence in map
// 4:白、6:半透明 — 每在 map 出現一次即加 2%
// 5:紅、7:方形土色、8:黑 — 每在 map 出現一次即加 1%
const SPECIAL_BUBBLE_PROBABILITY: Record<number, number> = {
  4: 0.02, // white: 2%
  5: 0.01, // red: 1%
  6: 0.02, // transparent: 2%
  7: 0.01, // brown_square: 1%
  8: 0.01, // black: 1%
};
const SPECIAL_BUBBLE_TYPES = Object.keys(SPECIAL_BUBBLE_PROBABILITY).map(Number);

export function getRandomBubbleFromMapWithProbability(map: number[]): number {
  // Count occurrences of each type
  const countMap = new Map<number, number>();
  for (const type of map) {
    countMap.set(type, (countMap.get(type) || 0) + 1);
  }

  // Calculate special bubble probabilities: per-type rate × count in map
  let specialTotalProb = 0;
  const specialProbs: { type: number; prob: number }[] = [];
  for (const type of SPECIAL_BUBBLE_TYPES) {
    const count = countMap.get(type) ?? 0;
    if (count > 0) {
      const prob = count * SPECIAL_BUBBLE_PROBABILITY[type]!;
      specialTotalProb += prob;
      specialProbs.push({ type, prob });
    }
  }

  // Calculate non-special bubble total count
  let normalTotal = 0;
  const normalCounts: { type: number; count: number }[] = [];
  for (const [type, count] of countMap) {
    if (!SPECIAL_BUBBLE_TYPES.includes(type)) {
      normalTotal += count;
      normalCounts.push({ type, count });
    }
  }

  // Remaining probability for non-special bubbles
  const normalTotalProb = 1 - specialTotalProb;

  // Random selection
  const random = Math.random();
  let cumulative = 0;

  // Check special bubbles first
  for (const { type, prob } of specialProbs) {
    cumulative += prob;
    if (random < cumulative) {
      return type;
    }
  }

  // Then check non-special bubbles
  for (const { type, count } of normalCounts) {
    const prob = (count / normalTotal) * normalTotalProb;
    cumulative += prob;
    if (random < cumulative) {
      return type;
    }
  }

  // Fallback
  return normalCounts[0]?.type ?? 0;
}
