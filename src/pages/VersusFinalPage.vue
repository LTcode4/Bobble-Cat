<template>
  <div
    class="relative flex h-full w-full flex-col items-center justify-center overflow-hidden bg-cover bg-center bg-no-repeat"
    :style="{ backgroundImage: `url(${backgroundImage})` }">
    <div
      class="relative flex flex-col flex-nowrap rounded-lg border-[3px] border-white bg-[#ffffff80] backdrop-blur-[20px]"
      :class="
        isMobileDevice
          ? 'cat-scroll my-4 max-h-[calc(100%-2rem)] w-[92%] px-4 pb-5 pt-3'
          : 'w-[90%] max-w-[900px] p-3'
      ">
      <!-- 3D Model：電腦在左下角，手機放在成績上方 -->
      <div
        v-if="gameStore.playerCharacter"
        class="pointer-events-none z-[5]"
        :class="
          isMobileDevice
            ? 'relative mx-auto -mb-2 h-[150px] w-[150px]'
            : 'absolute h-[250px] w-[250px]'
        "
        :style="isMobileDevice ? undefined : { left: '-15%', bottom: '-5%' }">
        <Model3DViewer
          :character-id="gameStore.playerCharacter.id"
          class="h-full w-full drop-shadow-[0_0_10px_rgba(255,255,255,0.5)]" />
      </div>

      <!-- Header with date -->
      <div class="text-primary mb-4 text-end text-sm">2026/02/27 開始計算</div>

      <div class="flex flex-nowrap" :class="isMobileDevice ? 'flex-col' : 'gap-6'">
        <!-- Left: Player Stats -->
        <div class="flex-1">
          <h3 class="text-primary mb-4 text-xl font-bold">您的成績</h3>

          <div class="space-y-2">
            <div class="flex flex-nowrap items-center justify-between gap-2">
              <span class="text-primary shrink-0 whitespace-nowrap">連勝數:</span>
              <span class="text-primary min-w-0 text-right">
                {{ battleStats.winStreak }}勝 × 100 =
                <span class="font-bold">{{ battleStats.winStreak * 100 }}</span>
              </span>
            </div>
            <div class="flex flex-nowrap items-center justify-between gap-2">
              <span class="text-primary shrink-0 whitespace-nowrap">消除泡泡數:</span>
              <span class="text-primary min-w-0 text-right">
                {{ battleStats.bubblesCleared }}顆 × 1 =
                <span class="font-bold">{{ battleStats.bubblesCleared }}</span>
              </span>
            </div>
            <div class="flex flex-nowrap items-center justify-between gap-2">
              <span class="text-primary shrink-0 whitespace-nowrap">給對方紫牌數:</span>
              <span class="text-primary min-w-0 text-right">
                {{ battleStats.purpleCardsGiven }}張 × 10 =
                <span class="font-bold">{{ battleStats.purpleCardsGiven * 10 }}</span>
              </span>
            </div>
            <div class="flex flex-nowrap items-center justify-between gap-2">
              <span class="text-primary shrink-0 whitespace-nowrap">給對方紅牌數:</span>
              <span class="text-primary min-w-0 text-right">
                {{ battleStats.redCardsGiven }}張 × 2 =
                <span class="font-bold">{{ battleStats.redCardsGiven * 2 }}</span>
              </span>
            </div>

            <div class="bg-primary my-3 h-px w-full opacity-30" />

            <div class="flex flex-nowrap items-center justify-between gap-2">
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

          <!-- Restart Button（手機另有「查看排行榜」，排行榜以跳窗顯示） -->
          <div class="mt-6 flex justify-center gap-3">
            <ZoomOut v-if="isMobileDevice">
              <button
                class="text-primary rounded-lg border-2 border-white bg-white/70 px-5 py-3 text-lg font-bold"
                @click="showLeaderboard = true">
                查看排行榜
              </button>
            </ZoomOut>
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
        <div v-if="!isMobileDevice" class="bg-primary w-px opacity-30" />

        <!-- Right: Leaderboard（電腦版） -->
        <div v-if="!isMobileDevice" class="flex-1">
          <h3 class="text-primary mb-4 text-xl font-bold">
            排行榜<span class="text-sm">(不定時重新計算)</span>
          </h3>

          <LeaderboardList :leaderboard="leaderboard" />
        </div>
      </div>
    </div>

    <!-- 手機：排行榜跳窗 -->
    <Transition name="pop">
      <div
        v-if="showLeaderboard"
        class="fixed inset-0 z-[300] flex items-center justify-center bg-black/50 p-4"
        @click.self="showLeaderboard = false">
        <div
          class="relative flex max-h-[80dvh] w-full max-w-[420px] flex-col flex-nowrap rounded-lg border-[3px] border-white bg-[#ffffffd9] backdrop-blur-[20px]">
          <button
            class="absolute -right-3 -top-3 flex h-9 w-9 items-center justify-center rounded-full bg-white text-[#32307c] shadow-md"
            aria-label="關閉"
            @click="showLeaderboard = false">
            <q-icon :name="matClose" size="22px" />
          </button>
          <h3 class="text-primary px-4 pb-2 pt-4 text-center text-xl font-bold">
            排行榜<span class="text-sm">(不定時重新計算)</span>
          </h3>
          <div class="cat-scroll mx-2 mb-3 min-h-0 px-2">
            <LeaderboardList :leaderboard="leaderboard" />
          </div>
        </div>
      </div>
    </Transition>
  </div>
</template>

<script setup lang="ts">
import { computed, defineAsyncComponent, ref } from 'vue';
import { matClose } from '@quasar/extras/material-icons';
import LeaderboardList from 'src/components/versus/LeaderboardList.vue';
import { isMobileDevice } from 'src/composables/useDeviceLayout';
import { useRouter } from 'vue-router';
import { useGameStore } from 'src/stores/game-store';
import ZoomOut from 'src/components/ZoomOut.vue';
// three.js is large: load the 3D viewer separately
const Model3DViewer = defineAsyncComponent(() => import('src/components/versus/Model3DViewer.vue'));
const router = useRouter();
const showLeaderboard = ref(false);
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
    return new URL('../assets/images/bg.webp', import.meta.url).href; // 預設背景
  }
  // 使用角色資料裡已打包好的背景網址（靜態 bg-still.webp；角色 10 使用動態 bg.webp），
  // 不自行拼檔名，避免改檔名或格式後圖片不見
  const character = gameStore.playerCharacter;
  const url = character.id === 10 ? character.bgGif : character.gameBg;
  return url || new URL('../assets/images/bg.webp', import.meta.url).href; // 找不到時使用預設背景
});

function restartGame(): void {
  gameStore.fullReset();
  void router.push('/versus/name');
}
</script>
