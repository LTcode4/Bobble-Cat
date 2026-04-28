export interface Character {
  id: number;
  name: string;
  facing: 'right' | 'left';
  map: number[]; // 10 elements for bubble generation ratio
  image: string; // character static image URL
  gameBg: string; // game background image URL
  bgGif: string; // canvas background gif URL
  bgBottom: string; // background image below red line
}

export interface CardState {
  yellow: number;
  red: number;
  purple: number;
}

export interface BattleStats {
  winStreak: number;
  bubblesCleared: number;
  purpleCardsGiven: number;
  redCardsGiven: number;
}
