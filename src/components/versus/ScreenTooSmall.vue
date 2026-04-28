<template>
  <div
    class="flex h-full w-full items-center justify-center bg-gradient-to-b from-[#2a2a3e] to-[#16161d]">
    <div class="rounded-[20px] bg-black/80 px-[60px] py-10 text-center shadow-2xl">
      <h2 class="mb-2 text-[28px] font-black text-red-400">
        <q-img class="mr-2 w-[50px]" src="/favicon.png" />您的裝置不支援此遊戲
      </h2>
      <p class="mb-2.5 text-sm text-white">
        為了更好的體驗遊戲，不支援手機、部分平板，建議使用電腦裝置
      </p>
      <p class="text-sm text-white/50">最低螢幕尺寸需求：{{ minWidth }} x {{ minHeight }}</p>
    </div>
  </div>
</template>

<script setup lang="ts">
withDefaults(
  defineProps<{
    minWidth?: number;
    minHeight?: number;
  }>(),
  {
    minWidth: 900,
    minHeight: 675,
  },
);
</script>
