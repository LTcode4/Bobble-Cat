<template>
  <div
    class="relative flex h-full w-full flex-col items-center bg-cover bg-center bg-no-repeat"
    :class="
      isMobileDevice
        ? 'cat-scroll py-3 [justify-content:safe_center]'
        : 'justify-center overflow-hidden'
    "
    :style="{ backgroundImage: `url(${bgImg})` }">
    <div
      class="flex max-w-[800px] flex-col items-center rounded-lg border-[3px] border-white bg-[#ffffff80] backdrop-blur-[20px]"
      :class="isMobileDevice ? 'w-[92%] px-4 py-5' : 'w-[80%] p-8'">
      <p class="mb-3 text-justify" :class="isMobileDevice ? 'text-[11px] leading-snug' : 'text-sm'">
        本遊戲為非商業性質創作，向經典作品《Puzzle Bobble》、Warriors
        貓戰士》小說致敬，參考玩法設計深受其啟發。所有版權均歸原著作權人所有，本作品與各版權持有者無任何官方關聯或授權。
        本遊戲完全免費，純粹出於對原作的熱愛而創作，不作任何商業用途。
      </p>
      <h2 class="text-primary font-bold" :class="isMobileDevice ? 'mb-2 text-xl' : 'mb-3 text-2xl'">
        遊戲說明
      </h2>

      <!-- Carousel -->
      <div class="relative w-full" :class="isMobileDevice ? 'mb-4' : 'mb-6'">
        <div
          class="mx-auto flex flex-nowrap items-center justify-center space-x-[3%]"
          :class="isMobileDevice ? 'w-full' : 'w-[50%]'"
          @touchstart.passive="onSwipeStart"
          @touchend.passive="onSwipeEnd">
          <ZoomOut>
            <button
              class="nav-button flex items-center justify-center rounded-full bg-[#ffffff80]"
              :class="isMobileDevice ? 'h-9 w-9' : 'h-12 w-12'"
              @click="prevSlide">
              <q-icon
                :name="matChevronLeft"
                :size="isMobileDevice ? '28px' : '35px'"
                class="text-primary" />
            </button>
          </ZoomOut>
          <div class="flex-1">
            <img :src="currentImage" class="w-full rounded-lg object-cover" />
          </div>
          <ZoomOut>
            <button
              class="nav-button flex items-center justify-center rounded-full bg-[#ffffff80]"
              :class="isMobileDevice ? 'h-9 w-9' : 'h-12 w-12'"
              @click="nextSlide">
              <q-icon
                :name="matChevronRight"
                :size="isMobileDevice ? '28px' : '35px'"
                class="text-primary" />
            </button>
          </ZoomOut>
        </div>
        <div class="mt-3 flex justify-center gap-2">
          <span
            v-for="i in images.length"
            :key="i"
            class="h-2 w-2 rounded-full transition-all duration-200"
            :class="currentIndex === i - 1 ? 'bg-[var(--q-primary)]' : 'bg-black/30'" />
        </div>
      </div>

      <h2 class="text-primary font-bold" :class="isMobileDevice ? 'mb-2 text-xl' : 'mb-3 text-2xl'">
        輸入玩家名稱
      </h2>

      <div class="mb-4" :class="isMobileDevice ? 'w-[85%]' : 'w-[50%]'">
        <input
          ref="inputRef"
          v-model="playerName"
          type="text"
          maxlength="10"
          placeholder="請輸入名稱（最多10字）"
          class="w-full rounded-lg border-2 border-gray-300 px-4 py-3 text-center text-lg focus:border-blue-500 focus:outline-none"
          @keyup.enter="handleSubmit"
          @focus="onInputFocus" />
        <p v-if="errorMessage" class="mt-2 text-center text-sm text-red-500">
          {{ errorMessage }}
        </p>
      </div>

      <button
        class="bg-secondary rounded-lg px-8 py-3 text-lg font-bold text-white disabled:cursor-not-allowed disabled:opacity-50"
        :class="isMobileDevice ? 'mt-1' : 'mt-4'"
        :disabled="!isValid"
        @click="handleSubmit">
        確定
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { matChevronLeft, matChevronRight } from '@quasar/extras/material-icons';
import { ref, computed, onMounted, onUnmounted } from 'vue';
import bgImg from '../assets/images/bg.webp';
import { useRouter } from 'vue-router';
import Filter from 'leo-profanity';
import { chineseProfanityWords } from 'src/data/profanityWords';
import { useGameStore } from 'src/stores/game-store';
import { preloadOkSound, playOkSound } from 'src/utils/soundEffects';
import ZoomOut from 'src/components/ZoomOut.vue';
import { isMobileDevice } from 'src/composables/useDeviceLayout';

const STORAGE_KEY = 'versusPlayerName';

const router = useRouter();
const gameStore = useGameStore();

const playerName = ref('');
const errorMessage = ref('');
const inputRef = ref<HTMLInputElement | null>(null);

// Carousel state
const currentIndex = ref(0);
// 手機／平板：前兩張（鍵盤操作）換成觸控操作版
const images = isMobileDevice
  ? [
      '/images/description/touch-1.webp',
      '/images/description/touch-2.webp',
      ...[3, 4, 5].map((i) => `/images/description/${i}.webp`),
    ]
  : [1, 2, 3, 4, 5].map((i) => `/images/description/${i}.webp`);

const currentImage = computed(() => images[currentIndex.value]);

function prevSlide(): void {
  currentIndex.value = (currentIndex.value - 1 + images.length) % images.length;
}

function nextSlide(): void {
  currentIndex.value = (currentIndex.value + 1) % images.length;
}

// 手機：鍵盤彈出後把輸入框捲到可見位置（舊版 Android 會把整頁壓扁）
function onInputFocus(): void {
  if (!isMobileDevice) return;
  setTimeout(() => inputRef.value?.scrollIntoView({ block: 'center', behavior: 'smooth' }), 350);
}

// 手機：左右滑動切換說明圖
let swipeStartX = 0;
function onSwipeStart(e: TouchEvent): void {
  swipeStartX = e.touches[0]?.clientX ?? 0;
}
function onSwipeEnd(e: TouchEvent): void {
  const dx = (e.changedTouches[0]?.clientX ?? swipeStartX) - swipeStartX;
  if (Math.abs(dx) < 40) return;
  if (dx < 0) nextSlide();
  else prevSlide();
}

// Keyboard event handling
function handleKeydown(event: KeyboardEvent): void {
  if (event.key === 'ArrowLeft') {
    prevSlide();
  } else if (event.key === 'ArrowRight') {
    nextSlide();
  } else if (event.key.length === 1 && !event.ctrlKey && !event.metaKey) {
    // Single character key, focus input
    inputRef.value?.focus();
  }
}

// Load saved name from localStorage on mount
onMounted(() => {
  const savedName = localStorage.getItem(STORAGE_KEY);
  if (savedName) {
    playerName.value = savedName;
  }
  window.addEventListener('keydown', handleKeydown);

  // 預加載確認音效
  void preloadOkSound();
});

onUnmounted(() => {
  window.removeEventListener('keydown', handleKeydown);
});

// Check for profanity (English + Chinese)
function containsProfanity(text: string): boolean {
  // English check using leo-profanity
  if (Filter.check(text)) return true;
  // Chinese check
  const lowerText = text.toLowerCase();
  return chineseProfanityWords.some((word) => lowerText.includes(word));
}

// Validation
const isValid = computed(() => {
  const name = playerName.value.trim();
  if (!name) return false;
  if (name.length > 10) return false;
  if (containsProfanity(name)) return false;
  return true;
});

// Validate and set error message
function validate(): boolean {
  const name = playerName.value.trim();

  if (!name) {
    errorMessage.value = '請輸入玩家名稱';
    return false;
  }

  if (name.length > 10) {
    errorMessage.value = '名稱不可超過10字';
    return false;
  }

  if (containsProfanity(name)) {
    errorMessage.value = '名稱包含不當用語，請重新輸入';
    return false;
  }

  errorMessage.value = '';
  return true;
}

// Handle submit
function handleSubmit(): void {
  if (!validate()) return;

  // 播放確認音效
  playOkSound();

  const name = playerName.value.trim();

  // Save to localStorage
  localStorage.setItem(STORAGE_KEY, name);

  // Save to store
  gameStore.setPlayerName(name);

  // Navigate to select page
  void router.push('/versus/select');
}
</script>
