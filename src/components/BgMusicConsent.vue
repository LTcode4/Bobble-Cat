<template>
  <div
    class="fixed inset-0 z-[70] flex items-center justify-center bg-black/80 backdrop-blur-[12px]">
    <div
      class="flex min-w-[280px] flex-col items-center rounded-2xl border border-white/10 bg-gradient-to-br from-[#2a2a3e] to-[#1a1a2e] p-8 shadow-[0_20px_60px_rgba(0,0,0,0.5)]">
      <q-icon :name="matMusicNote" size="3rem" class="mb-3 text-[#4fc3f7]" />
      <h3 class="mb-2 text-2xl font-bold text-white [text-shadow:0_2px_4px_rgba(0,0,0,0.5)]">
        背景音樂
      </h3>
      <p class="mb-6 text-sm text-white/70">開啟背景音樂以提升遊戲體驗</p>
      <div class="flex gap-4">
        <button
          class="rounded-lg bg-white/10 px-6 py-3 text-base font-bold text-white/70 transition-all duration-200 hover:bg-white/20"
          @click="$emit('cancel')">
          取消
        </button>
        <button
          class="rounded-lg bg-gradient-to-br from-[#4fc3f7] to-[#29b6f6] px-6 py-3 text-base font-bold text-white shadow-[0_4px_15px_rgba(79,195,247,0.4)] transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_6px_20px_rgba(79,195,247,0.5)] active:translate-y-0"
          @click="$emit('confirm')">
          開啟音樂
        </button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { matMusicNote } from '@quasar/extras/material-icons';
defineEmits<{ confirm: []; cancel: [] }>();
</script>
