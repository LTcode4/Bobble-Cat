<template>
  <div class="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-[8px]">
    <div
      class="flex min-w-[320px] flex-col items-center rounded-2xl border border-white/10 bg-gradient-to-br from-[#2a2a3e] to-[#1a1a2e] p-8 shadow-[0_20px_60px_rgba(0,0,0,0.5)]">
      <h2 class="mb-6 text-2xl font-bold text-white [text-shadow:0_2px_4px_rgba(0,0,0,0.5)]">
        遊戲結束
      </h2>

      <div class="mb-6 w-full">
        <div class="flex items-center justify-between py-2 text-white/80">
          <span class="flex-1 text-sm">連勝數</span>
          <span class="mx-4 text-sm text-white/50">{{ stats.winStreak }} × 100</span>
          <span class="min-w-[60px] text-right font-bold">{{ stats.winStreak * 100 }}</span>
        </div>
        <div class="flex items-center justify-between py-2 text-white/80">
          <span class="flex-1 text-sm">消除泡泡數</span>
          <span class="mx-4 text-sm text-white/50">{{ stats.bubblesCleared }} × 1</span>
          <span class="min-w-[60px] text-right font-bold">{{ stats.bubblesCleared }}</span>
        </div>
        <div class="flex items-center justify-between py-2 text-white/80">
          <span class="flex-1 text-sm">給對方紫牌數</span>
          <span class="mx-4 text-sm text-white/50">{{ stats.purpleCardsGiven }} × 10</span>
          <span class="min-w-[60px] text-right font-bold">{{ stats.purpleCardsGiven * 10 }}</span>
        </div>
        <div class="flex items-center justify-between py-2 text-white/80">
          <span class="flex-1 text-sm">給對方紅牌數</span>
          <span class="mx-4 text-sm text-white/50">{{ stats.redCardsGiven }} × 2</span>
          <span class="min-w-[60px] text-right font-bold">{{ stats.redCardsGiven * 2 }}</span>
        </div>
        <div
          class="my-2 h-px w-full bg-[linear-gradient(to_right,transparent,rgba(255,255,255,0.3),transparent)]" />
        <div class="flex items-center justify-between py-2 text-lg text-white">
          <span class="flex-1 text-sm">總分</span>
          <span class="min-w-[60px] text-right text-xl font-bold text-yellow-400">
            {{ totalScore }}
          </span>
        </div>
      </div>

      <button
        class="mt-2 rounded-lg bg-gradient-to-br from-[#4fc3f7] to-[#29b6f6] px-8 py-3 text-lg font-bold text-white shadow-[0_4px_15px_rgba(79,195,247,0.4)] transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_6px_20px_rgba(79,195,247,0.5)] active:translate-y-0"
        @click="$emit('restart')">
        重新開始
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import type { BattleStats } from 'src/types/Character';

const props = defineProps<{
  stats: BattleStats;
}>();

defineEmits<{
  restart: [];
}>();

const totalScore = computed(() => {
  return (
    props.stats.winStreak * 100 +
    props.stats.bubblesCleared * 1 +
    props.stats.purpleCardsGiven * 10 +
    props.stats.redCardsGiven * 2
  );
});
</script>
