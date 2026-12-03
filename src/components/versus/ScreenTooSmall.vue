<template>
  <div
    class="flex h-full w-full items-center justify-center bg-gradient-to-b from-[#2a2a3e] to-[#16161d] p-4">
    <div
      class="max-w-[520px] rounded-[20px] bg-black/80 px-[clamp(24px,8vw,60px)] py-10 text-center shadow-2xl">
      <h2
        class="mb-2 flex items-center justify-center text-[clamp(20px,6vw,28px)] font-black text-red-400">
        <q-img class="mr-2 w-[50px] shrink-0" src="/favicon.png" />{{ title }}
      </h2>
      <p class="mb-2.5 text-sm text-white">{{ message }}</p>
      <p v-if="showMinSize" class="text-sm text-white/50">
        最低螢幕尺寸需求：{{ minWidth }} x {{ minHeight }}
      </p>
    </div>
  </div>
</template>

<script setup lang="ts">
withDefaults(
  defineProps<{
    minWidth?: number;
    minHeight?: number;
    title?: string;
    message?: string;
    showMinSize?: boolean;
  }>(),
  {
    minWidth: 900,
    minHeight: 675,
    title: '您的裝置不支援此遊戲',
    message: '為了更好的體驗遊戲，不支援手機、部分平板，建議使用電腦裝置',
    showMinSize: true,
  },
);
</script>
