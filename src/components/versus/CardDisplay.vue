<template>
  <div
    class="absolute flex items-end"
    :class="side === 'player' ? 'left-0 flex-row' : 'right-0'"
    :style="{
      bottom: cardBottomPosition,
      zIndex: 20,
      pointerEvents: 'none',
      '--card-scale': String(scale ?? 1),
    }">
    <!-- Purple cards -->
    <div
      v-for="i in cards.purple"
      :key="`purple-${i}`"
      class="card purple"
      :style="{ animationDelay: `${(i - 1) * 0.1}s` }" />
    <!-- Red cards -->
    <div
      v-for="i in cards.red"
      :key="`red-${i}`"
      class="card red"
      :style="{ animationDelay: `${(cards.purple + i - 1) * 0.1}s` }" />
    <!-- Yellow cards -->
    <div
      v-for="i in cards.yellow"
      :key="`yellow-${i}`"
      class="card yellow"
      :style="{ animationDelay: `${(cards.purple + cards.red + i - 1) * 0.1}s` }" />
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import type { CardState } from 'src/types/Character';
import { DEFAULT_CONFIG, RED_LINE_OFFSET } from 'src/composables/useBubbleGame';

defineProps<{
  cards: CardState;
  side: 'player' | 'ai';
  /** 卡牌縮放倍率（手機版依泡泡牆寬度縮小）；預設 1 */
  scale?: number;
}>();

// 計算卡牌位置百分比（對齊紅線）
const cardBottomPosition = computed(() => {
  const percentage = (RED_LINE_OFFSET / DEFAULT_CONFIG.canvasHeight) * 100;
  return `${percentage.toFixed(3)}%`; // 23.514% (174/740)
});
</script>

<style scoped>
.card {
  border-radius: calc(5px * var(--card-scale, 1)) calc(5px * var(--card-scale, 1)) 0 0;
  transform-origin: bottom center;
  opacity: 0;
  animation: card-pop-up 0.5s cubic-bezier(0.34, 1.56, 0.64, 1) forwards;
}

.card.purple {
  width: calc(36px * var(--card-scale, 1));
  height: calc(24px * var(--card-scale, 1));
  background: linear-gradient(180deg, #ba68c8 0%, #9c27b0 100%);
}

.card.red {
  width: calc(30px * var(--card-scale, 1));
  height: calc(20px * var(--card-scale, 1));
  background: linear-gradient(180deg, #ef5350 0%, #f44336 100%);
}

.card.yellow {
  width: calc(24px * var(--card-scale, 1));
  height: calc(16px * var(--card-scale, 1));
  background: linear-gradient(180deg, #fff176 0%, #ffeb3b 100%);
}

@keyframes card-pop-up {
  from {
    transform: scale(0) translateY(100%);
    opacity: 0;
  }
  to {
    transform: scale(1) translateY(0);
    opacity: 1;
  }
}
</style>
