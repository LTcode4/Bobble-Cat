<template>
  <div
    class="relative flex h-full w-full cursor-pointer flex-col items-center justify-center overflow-hidden"
    @click="startGame">
    <!-- Video Background Layer -->
    <video
      autoplay
      muted
      loop
      playsinline
      class="absolute left-0 top-0 h-full w-full object-cover object-center"
      :style="{ zIndex: -1 }"
      src="/video/bg.mp4">
      Your browser does not support the video tag.
    </video>

    <!-- Text Overlay Layer -->
    <div
      class="text-shadow absolute left-1/2 top-1/2 z-[1] -translate-x-1/2 -translate-y-1/2 text-nowrap text-2xl font-bold text-[#fff]">
      {{ isMobileDevice ? '點擊畫面開始遊戲' : '點擊畫面或按 Enter 開始遊戲' }}
    </div>
  </div>
</template>

<script setup lang="ts">
import { onMounted, onUnmounted } from 'vue';
import { useRouter } from 'vue-router';
import { isMobileDevice } from 'src/composables/useDeviceLayout';

const router = useRouter();

const startGame = () => {
  void router.push('/versus/name');
};

const handleKeydown = (event: KeyboardEvent) => {
  if (event.key === 'Enter') {
    startGame();
  }
};

onMounted(() => {
  window.addEventListener('keydown', handleKeydown);
});

onUnmounted(() => {
  window.removeEventListener('keydown', handleKeydown);
});
</script>

<style scoped>
@keyframes pulse {
  0%,
  100% {
    transform: translate(-50%, -50%) scale(1);
  }
  50% {
    transform: translate(-50%, -50%) scale(1.1);
  }
}
</style>
