<template>
  <div
    class="relative flex h-full w-full flex-col items-center justify-center overflow-hidden bg-cover bg-center bg-no-repeat"
    :style="{ backgroundImage: `url(${backgroundImage})` }">
    <!-- Game Over Animation -->
    <div v-if="showGameOver" class="flex items-center justify-center">
      <div class="game-over-text">
        <span
          v-for="(letter, index) in gameOverLetters"
          :key="index"
          :style="{ animationDelay: `${index * 0.1}s` }">
          {{ letter }}
        </span>
      </div>
    </div>

    <!-- Loading Content -->
    <div v-if="showLoading" class="flex w-full flex-col items-center">
      <div class="mb-4 flex items-center gap-3">
        <div class="loading-spinner" />
        <span class="text-xl font-bold text-white">計算中，請稍候...</span>
      </div>

      <p v-if="statusMessage" class="text-sm text-white">
        {{ statusMessage }}
      </p>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted } from 'vue';
import { useRouter } from 'vue-router';
import { useGameStore } from 'src/stores/game-store';
import { isSoundEnabled } from 'src/composables/useSoundEnabled';

const STORAGE_KEY = 'versusPlayerName';

const router = useRouter();
const gameStore = useGameStore();

const statusMessage = ref('');
const showGameOver = ref(true);
const showLoading = ref(false);

// Game Over 文字陣列
const gameOverLetters = 'GAME OVER'.split('');

// 動態載入玩家角色背景圖片（靜態 bg.png）
const backgroundImage = computed(() => {
  if (!gameStore.playerCharacter) {
    return new URL('../assets/images/bg.webp', import.meta.url).href; // 預設背景
  }
  const characterId = gameStore.playerCharacter.id;
  try {
    // 使用靜態背景 bg-still.webp（角色 10 使用動態 bg.webp）
    const extension = characterId === 10 ? 'gif' : 'jpg';
    return new URL(`../assets/images/${characterId}/bg.${extension}`, import.meta.url).href;
  } catch {
    console.warn(`⚠️ 無法載入角色 ${characterId} 的背景圖片`);
    return new URL('../assets/images/bg.webp', import.meta.url).href; // 載入失敗時使用預設背景
  }
});

// Web Audio API
let audioContext: AudioContext | null = null;
let gameOverSoundBuffer: AudioBuffer | null = null;

/**
 * 初始化 Web Audio API
 */
function initAudioContext(): void {
  if (!audioContext) {
    const AudioContextClass =
      window.AudioContext ||
      (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;

    if (!AudioContextClass) {
      console.warn('⚠️ 瀏覽器不支援 Web Audio API');
      return;
    }

    audioContext = new AudioContextClass();
  }
}

/**
 * 載入並解碼音頻文件
 */
async function loadAudioBuffer(url: string): Promise<AudioBuffer | null> {
  try {
    const response = await fetch(url);
    const arrayBuffer = await response.arrayBuffer();

    if (!audioContext) {
      initAudioContext();
    }

    const audioBuffer = await audioContext!.decodeAudioData(arrayBuffer);
    console.log(`🎵 音頻加載成功: ${url}`);
    return audioBuffer;
  } catch (error) {
    console.warn('⚠️ 音頻加載失敗:', error);
    return null;
  }
}

/**
 * 播放 Game Over 音效
 */
function playGameOverSound(): void {
  if (!isSoundEnabled.value) return;
  if (!gameOverSoundBuffer || !audioContext) {
    console.warn('⚠️ Game Over 音效未加載或 AudioContext 未初始化');
    return;
  }

  const source = audioContext.createBufferSource();
  source.buffer = gameOverSoundBuffer;
  source.connect(audioContext.destination);
  source.start(0);

  console.log('💀 播放 Game Over 音效');
}

async function processScore(): Promise<void> {
  try {
    // Get player name from store or localStorage
    if (!gameStore.playerName) {
      const playerName = localStorage.getItem(STORAGE_KEY) || '匿名玩家';
      gameStore.setPlayerName(playerName);
    }

    statusMessage.value = '正在上傳分數...';

    // Submit score to Google Sheet (store handles all data and updates)
    const result = await gameStore.submitScore();

    console.log('📊 API Response:', result);
    console.log('📊 Player Rank from API:', result.playerRank);
    console.log('📊 Leaderboard:', result.leaderboard);

    if (!result.success) {
      console.warn('⚠️ API failed, setting empty leaderboard');
      // API failed, set empty leaderboard
      gameStore.setLeaderboard([], null);
    } else {
      console.log('✅ Score submitted successfully, player rank:', result.playerRank);
    }

    statusMessage.value = '完成！';
    // Navigation handled by onMounted after scorePromise resolves
  } catch (error) {
    console.error('Failed to submit score:', error);
    // Continue to final page even if submission fails
    gameStore.setLeaderboard([], null);
    statusMessage.value = '完成！';
    // Navigation handled by onMounted after scorePromise resolves
  }
}

onMounted(() => {
  // Redirect if no game data
  if (gameStore.battleStats.winStreak === 0 && gameStore.battleStats.bubblesCleared === 0) {
    void router.replace('/versus/name');
    return;
  }

  // 初始化音頻並預加載 Game Over 音效
  initAudioContext();
  void (async () => {
    gameOverSoundBuffer = await loadAudioBuffer('/audio/game-over.mp3');
    if (gameOverSoundBuffer) {
      // 播放 Game Over 音效
      playGameOverSound();
    }
  })();

  // 立即開始提交分數，與 Game Over 動畫同步進行
  const scorePromise = processScore();

  // 3秒後切換到加載畫面，等待分數提交完成後再導航
  setTimeout(() => {
    showGameOver.value = false;
    showLoading.value = true;
    void scorePromise.then(() => {
      setTimeout(() => {
        void router.replace('/versus/final');
      }, 500);
    });
  }, 3000);
});

onUnmounted(() => {
  // 清理 Audio Context
  if (audioContext) {
    audioContext.close().catch(() => {
      // 忽略關閉錯誤
    });
    audioContext = null;
  }
});
</script>

<style scoped>
.game-over-text {
  display: flex;
  gap: 0.5rem;
  font-size: 6rem;
  font-weight: 900;
  color: #fff;
  text-shadow:
    0 0 10px rgba(255, 255, 255, 0.8),
    0 0 20px rgba(255, 255, 255, 0.6),
    0 0 30px rgba(255, 255, 255, 0.4);
}

.game-over-text span {
  display: inline-block;
  animation: wave 1s ease-in-out infinite;
  opacity: 0;
  animation-fill-mode: forwards;
}

@keyframes wave {
  0% {
    transform: translateY(0) scale(1);
    opacity: 0;
  }
  20% {
    transform: translateY(-30px) scale(1.2);
    opacity: 1;
  }
  40% {
    transform: translateY(0) scale(1);
  }
  60% {
    transform: translateY(-15px) scale(1.1);
  }
  80% {
    transform: translateY(0) scale(1);
  }
  100% {
    transform: translateY(0) scale(1);
    opacity: 1;
  }
}

.loading-spinner {
  width: 24px;
  height: 24px;
  border: 3px solid #fff;
  border-top-color: var(--q-primary);
  border-radius: 50%;
  animation: spin 1s linear infinite;
}

@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}
</style>
