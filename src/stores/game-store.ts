import { defineStore } from 'pinia';
import { ref, computed } from 'vue';
import type { Character, CardState, BattleStats } from 'src/types/Character';
import { CHARACTERS } from 'src/data/characters';
import googleSheetApi from 'src/google-sheet-api';

export interface LeaderboardEntry {
  rank: number;
  playerName: string;
  totalScore: number;
}

export interface SubmitScoreData {
  playerName: string;
  winStreak: number;
  bubblesCleared: number;
  purpleCardsGiven: number;
  redCardsGiven: number;
  totalScore: number;
}

export interface SubmitScoreResponse {
  success: boolean;
  message?: string | undefined;
  leaderboard: LeaderboardEntry[];
  playerRank: number | null;
}

export const useGameStore = defineStore('game', () => {
  // Player name
  const playerName = ref('');

  // Leaderboard data
  const leaderboard = ref<LeaderboardEntry[]>([]);

  // Player's rank (null if not in top 10)
  const playerRank = ref<number | null>(null);

  // Player's selected character
  const playerCharacter = ref<Character | null>(null);

  // Current opponent
  const currentOpponent = ref<Character | null>(null);

  // Opponent name for display
  const opponentName = ref('');

  // Recent opponent IDs (to avoid repetition within 5 battles)
  const recentOpponentIds = ref<number[]>([]);

  // Battle statistics
  const battleStats = ref<BattleStats>({
    winStreak: 0,
    bubblesCleared: 0,
    purpleCardsGiven: 0,
    redCardsGiven: 0,
  });

  // Current battle card state
  const playerCards = ref<CardState>({ yellow: 0, red: 0, purple: 0 });
  const aiCards = ref<CardState>({ yellow: 0, red: 0, purple: 0 });

  // Card progress (bubbles cleared, needs 5 to get 1 yellow)
  const playerCardProgress = ref(0);
  const aiCardProgress = ref(0);

  // Computed: Calculate total score
  const totalScore = computed(() => {
    return (
      battleStats.value.winStreak * 100 +
      battleStats.value.bubblesCleared * 1 +
      battleStats.value.purpleCardsGiven * 10 +
      battleStats.value.redCardsGiven * 2
    );
  });

  // Select player character
  function selectPlayerCharacter(character: Character): void {
    playerCharacter.value = character;
  }

  // Set opponent name for display
  function setOpponentName(name: string): void {
    opponentName.value = name;
  }

  // Set player name
  function setPlayerName(name: string): void {
    playerName.value = name;
  }

  // Set leaderboard data and player rank
  function setLeaderboard(data: LeaderboardEntry[], rank: number | null): void {
    leaderboard.value = data;
    playerRank.value = rank;
  }

  // Select random opponent (avoiding recent 5)
  function selectRandomOpponent(): Character {
    const availableCharacters = CHARACTERS.filter((c) => !recentOpponentIds.value.includes(c.id));

    // If all characters are in recent list, use any character
    const pool = availableCharacters.length > 0 ? availableCharacters : CHARACTERS;

    const randomIndex = Math.floor(Math.random() * pool.length);
    const opponent = pool[randomIndex]!;

    // Update recent opponents list
    recentOpponentIds.value.push(opponent.id);
    if (recentOpponentIds.value.length > 5) {
      recentOpponentIds.value.shift();
    }

    currentOpponent.value = opponent;
    return opponent;
  }

  // Add cleared bubbles and convert to cards
  function addClearedBubbles(count: number, isPlayer: boolean): void {
    if (isPlayer) {
      playerCardProgress.value += count;
      battleStats.value.bubblesCleared += count;

      // Convert 5 bubbles to 1 yellow card
      while (playerCardProgress.value >= 5) {
        playerCardProgress.value -= 5;
        playerCards.value.yellow++;

        // Convert 3 yellow to 1 red
        if (playerCards.value.yellow >= 3) {
          playerCards.value.yellow -= 3;
          playerCards.value.red++;

          // Convert 3 red to 1 purple
          if (playerCards.value.red >= 3) {
            playerCards.value.red -= 3;
            playerCards.value.purple++;
          }
        }
      }
    } else {
      aiCardProgress.value += count;

      while (aiCardProgress.value >= 5) {
        aiCardProgress.value -= 5;
        aiCards.value.yellow++;

        if (aiCards.value.yellow >= 3) {
          aiCards.value.yellow -= 3;
          aiCards.value.red++;

          if (aiCards.value.red >= 3) {
            aiCards.value.red -= 3;
            aiCards.value.purple++;
          }
        }
      }
    }
  }

  // Use card and return rows to add to opponent
  function useCard(
    isPlayer: boolean,
  ): { rows: number; cardType: 'purple' | 'red' | 'yellow' } | null {
    const cards = isPlayer ? playerCards.value : aiCards.value;

    // Priority: purple > red > yellow
    if (cards.purple > 0) {
      cards.purple--;
      if (!isPlayer) {
        battleStats.value.purpleCardsGiven++;
      }
      return { rows: 3, cardType: 'purple' };
    }
    if (cards.red > 0) {
      cards.red--;
      if (!isPlayer) {
        battleStats.value.redCardsGiven++;
      }
      return { rows: 2, cardType: 'red' };
    }
    if (cards.yellow > 0) {
      cards.yellow--;
      return { rows: 1, cardType: 'yellow' };
    }
    return null;
  }

  // Record win
  function recordWin(): void {
    battleStats.value.winStreak++;
  }

  // Reset for new battle (keep win streak and total stats)
  function resetForNewBattle(): void {
    playerCards.value = { yellow: 0, red: 0, purple: 0 };
    aiCards.value = { yellow: 0, red: 0, purple: 0 };
    playerCardProgress.value = 0;
    aiCardProgress.value = 0;
  }

  // Full reset (game over)
  function fullReset(): void {
    playerName.value = '';
    leaderboard.value = [];
    playerRank.value = null;
    playerCharacter.value = null;
    currentOpponent.value = null;
    opponentName.value = '';
    recentOpponentIds.value = [];
    battleStats.value = {
      winStreak: 0,
      bubblesCleared: 0,
      purpleCardsGiven: 0,
      redCardsGiven: 0,
    };
    playerCards.value = { yellow: 0, red: 0, purple: 0 };
    aiCards.value = { yellow: 0, red: 0, purple: 0 };
    playerCardProgress.value = 0;
    aiCardProgress.value = 0;
  }

  // Submit score to Google Sheet and update leaderboard
  async function submitScore(): Promise<SubmitScoreResponse> {
    console.log('📤 Submitting score:', {
      playerName: playerName.value,
      totalScore: totalScore.value,
    });

    const response = await googleSheetApi.postAPIData({
      playerName: playerName.value,
      playerCharacter: playerCharacter.value?.name ?? '',
      winStreak: String(battleStats.value.winStreak),
      bubblesCleared: String(battleStats.value.bubblesCleared),
      purpleCardsGiven: String(battleStats.value.purpleCardsGiven),
      redCardsGiven: String(battleStats.value.redCardsGiven),
      totalScore: String(totalScore.value),
    });

    console.log('📥 Raw API response:', response.data);

    const data = response.data as SubmitScoreResponse;

    console.log('📊 Parsed data:', {
      success: data.success,
      playerRank: data.playerRank,
      leaderboardLength: data.leaderboard?.length,
    });

    leaderboard.value = data.leaderboard || [];
    playerRank.value = data.playerRank ?? null;

    console.log('✅ Store updated - playerRank:', playerRank.value);

    return {
      success: data.success ?? false,
      message: data.message,
      leaderboard: leaderboard.value,
      playerRank: playerRank.value,
    };
  }

  // Fetch leaderboard from Google Sheet
  async function fetchLeaderboard(): Promise<LeaderboardEntry[]> {
    const response = await googleSheetApi.getAPIData();
    const data = response.data as { success: boolean; leaderboard: LeaderboardEntry[] };
    leaderboard.value = data.leaderboard || [];
    return leaderboard.value;
  }

  return {
    // State
    playerName,
    leaderboard,
    playerRank,
    playerCharacter,
    currentOpponent,
    opponentName,
    recentOpponentIds,
    battleStats,
    playerCards,
    aiCards,
    playerCardProgress,
    aiCardProgress,

    // Computed
    totalScore,

    // Actions
    selectPlayerCharacter,
    setOpponentName,
    setPlayerName,
    setLeaderboard,
    selectRandomOpponent,
    addClearedBubbles,
    useCard,
    recordWin,
    resetForNewBattle,
    fullReset,
    submitScore,
    fetchLeaderboard,
  };
});
