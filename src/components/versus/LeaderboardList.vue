<template>
  <div>
    <div v-if="leaderboard.length > 0" class="space-y-1">
      <div
        v-for="entry in leaderboard"
        :key="entry.rank"
        class="flex flex-nowrap items-center justify-between gap-2 rounded-lg px-3"
        :class="{
          'bg-yellow-200/50': entry.rank === 1,
          'bg-gray-200/50': entry.rank === 2,
          'bg-orange-200/50': entry.rank === 3,
          'border border-[#fff] py-2': entry.rank > 3,
        }">
        <div class="flex min-w-0 flex-nowrap items-center gap-3">
          <span
            class="relative flex shrink-0 items-center justify-center text-sm font-bold"
            :class="{
              'h-12 w-12': entry.rank <= 3,
              'mx-2 h-8 w-8': entry.rank > 3,
            }">
            <img :src="getRankImage(entry.rank)" class="absolute inset-0 h-full w-full" />
            <span class="text-shadow relative z-10 text-white">{{ entry.rank }}</span>
          </span>
          <span
            class="text-primary min-w-0 truncate"
            :class="{
              'font-black': entry.rank <= 3,
              'font-medium': entry.rank > 3,
            }"
            >{{ entry.playerName }}</span
          >
        </div>
        <span
          class="text-primary shrink-0 whitespace-nowrap"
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
</template>

<script setup lang="ts">
import type { LeaderboardEntry } from 'src/stores/game-store';
import no1Img from 'src/assets/images/no1.webp';
import no2Img from 'src/assets/images/no2.webp';
import no3Img from 'src/assets/images/no3.webp';
import noImg from 'src/assets/images/no.webp';

defineProps<{
  leaderboard: LeaderboardEntry[];
}>();

function getRankImage(rank: number): string {
  if (rank === 1) return no1Img;
  if (rank === 2) return no2Img;
  if (rank === 3) return no3Img;
  return noImg;
}
</script>
