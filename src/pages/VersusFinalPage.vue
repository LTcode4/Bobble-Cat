<template>
  <div
    class="relative flex h-full w-full flex-col items-center justify-center overflow-hidden bg-cover bg-center bg-no-repeat"
    :style="{ backgroundImage: `url(${backgroundImage})` }">
    <div
      class="relative flex w-[90%] max-w-[900px] flex-col rounded-lg border-[3px] border-white bg-[#ffffff80] p-3 backdrop-blur-[20px]">
      <!-- 3D Model - 左下角 -->
      <div
        v-if="gameStore.playerCharacter"
        class="pointer-events-none absolute z-[5] h-[250px] w-[250px]"
        :style="{ left: '-15%', bottom: '-5%' }">
        <Model3DViewer
          :character-id="gameStore.playerCharacter.id"
          class="h-full w-full drop-shadow-[0_0_10px_rgba(255,255,255,0.5)]" />
      </div>

      <!-- Header with date -->
      <div class="text-primary mb-4 text-end text-sm">2026/02/27 開始計算</div>

      <div class="flex gap-6">
        <!-- Left: Player Stats -->
        <div class="flex-1">
          <h3 class="text-primary mb-4 text-xl font-bold">您的成績</h3>

          <div class="space-y-2">
            <div class="flex items-center justify-between">
              <span class="text-primary">連勝數:</span>
              <span class="text-primary">
                {{ battleStats.winStreak }}勝 × 100 =
                <span class="font-bold">{{ battleStats.winStreak * 100 }}</span>
              </span>
            </div>
            <div class="flex items-center justify-between">
              <span class="text-primary">消除泡泡數:</span>
              <span class="text-primary">
                {{ battleStats.bubblesCleared }}顆 × 1 =
                <span class="font-bold">{{ battleStats.bubblesCleared }}</span>
              </span>
            </div>
            <div class="flex items-center justify-between">
              <span class="text-primary">給對方紫牌數:</span>
              <span class="text-primary">
                {{ battleStats.purpleCardsGiven }}張 × 10 =
                <span class="font-bold">{{ battleStats.purpleCardsGiven * 10 }}</span>
              </span>
            </div>
            <div class="flex items-center justify-between">
              <span class="text-primary">給對方紅牌數:</span>
              <span class="text-primary">
                {{ battleStats.redCardsGiven }}張 × 2 =
                <span class="font-bold">{{ battleStats.redCardsGiven * 2 }}</span>
              </span>
            </div>

            <div class="bg-primary my-3 h-px w-full opacity-30" />

            <div class="flex items-center justify-between">
              <span class="text-primary text-lg font-bold">總分</span>
              <span class="text-primary text-2xl font-black">{{ totalScore }}</span>
            </div>
          </div>

          <!-- Player Rank -->
          <div class="bg-secondary/20 mt-4 rounded-lg p-4 text-center">
            <span class="text-primary text-lg">
              您的名次:
              <span v-if="playerRank != null" class="text-4xl font-black">
                第 {{ playerRank }} 名
              </span>
              <span v-else class="font-bold">未列入</span>
            </span>
          </div>

          <!-- Restart Button -->
          <div class="mt-6 flex justify-center">
            <ZoomOut>
              <button
                class="bg-secondary rounded-lg px-8 py-3 text-lg font-bold text-white"
                @click="restartGame">
                重新開始
              </button>
            </ZoomOut>
          </div>
        </div>

        <!-- Divider -->
        <div class="bg-primary w-px opacity-30" />

        <!-- Right: Leaderboard -->
        <div class="flex-1">
          <h3 class="text-primary mb-4 text-xl font-bold">
            排行榜<span class="text-sm">(不定時重新計算)</span>
          </h3>

          <div v-if="leaderboard.length > 0" class="space-y-1">
            <div
              v-for="entry in leaderboard"
              :key="entry.rank"
              class="flex items-center justify-between rounded-lg px-3"
              :class="{
                'bg-yellow-200/50': entry.rank === 1,
                'bg-gray-200/50': entry.rank === 2,
                'bg-orange-200/50': entry.rank === 3,
                'border border-[#fff] py-2': entry.rank > 3,
              }">
              <div class="flex items-center gap-3">
                <span
                  class="relative flex items-center justify-center text-sm font-bold"
                  :class="{
                    'h-12 w-12': entry.rank <= 3,
                    'mx-2 h-8 w-8': entry.rank > 3,
                  }">
                  <img :src="getRankImage(entry.rank)" class="absolute inset-0 h-full w-full" />
                  <span class="text-shadow relative z-10 text-white">{{ entry.rank }}</span>
                </span>
                <span
                  class="text-primary"
                  :class="{
                    'font-black': entry.rank <= 3,
                    'font-medium': entry.rank > 3,
                  }"
                  >{{ entry.playerName }}</span
                >
              </div>
              <span
                class="text-primary"
                :class="{
                  'font-black': entry.rank <= 3,
                  'font-medium': entry.rank > 3,
                }"
                >{{ entry.totalScore }} 分</span
              >
            </div>
          </div>

          <div v-else class="text-primary py-8 text-center opacity-60">尚無排行榜資料</div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, defineAsyncComponent } from 'vue';
import { useRouter } from 'vue-router';
import { useGameStore } from 'src/stores/game-store';
import ZoomOut from 'src/components/ZoomOut.vue';
// three.js is large: load the 3D viewer separately
const Model3DViewer = defineAsyncComponent(() => import('src/components/versus/Model3DViewer.vue'));
import no1Img from 'src/assets/images/no1.webp';
import no2Img from 'src/assets/images/no2.webp';
import no3Img from 'src/assets/images/no3.webp';
import noImg from 'src/assets/images/no.webp';

function getRankImage(rank: number): string {
  if (rank === 1) return no1Img;
  if (rank === 2) return no2Img;
  if (rank === 3) return no3Img;
  return noImg;
}

const router = useRouter();
const gameStore = useGameStore();

const battleStats = computed(() => gameStore.battleStats);
const totalScore = computed(() => gameStore.totalScore);
const leaderboard = computed(() => gameStore.leaderboard);
const playerRank = computed(() => {
  const rank = gameStore.playerRank;
  console.log('🏆 Player Rank:', rank, 'Type:', typeof rank, 'Is null:', rank === null);
  return rank;
});

// 動態載入玩家角色背景圖片
const backgroundImage = computed(() => {
  if (!gameStore.playerCharacter) {
    return 'https://picsum.photos/1920/1080'; // 預設背景
  }
  const characterId = gameStore.playerCharacter.id;
  try {
    // 優先使用靜態背景 bg-still.webp，如果不存在則使用動態 bg.webp
    const extension = characterId === 10 ? 'gif' : 'jpg';
    return new URL(`../assets/images/${characterId}/bg.${extension}`, import.meta.url).href;
  } catch {
    console.warn(`⚠️ 無法載入角色 ${characterId} 的背景圖片`);
    return 'https://picsum.photos/1920/1080'; // 載入失敗時使用預設背景
  }
});

function restartGame(): void {
  gameStore.fullReset();
  void router.push('/versus/name');
}
</script>
