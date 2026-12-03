<template>
  <div
    class="flex flex-col flex-nowrap items-center justify-center"
    :class="isMobileDevice ? 'w-full max-w-[600px] px-3 py-2' : 'p-6'">
    <!-- Selected Character Preview (固定高度避免動畫時跳動) -->
    <div
      class="relative mb-[0.5%]"
      :class="isMobileDevice ? 'w-full [aspect-ratio:7/4]' : 'w-[60%] [aspect-ratio:7/3]'">
      <Transition name="pop" mode="out-in">
        <div
          v-if="selectedCharacter"
          :key="selectedCharacter.id"
          class="absolute inset-0 flex w-full flex-nowrap items-center rounded-lg"
          :class="isMobileDevice ? 'gap-2 p-1' : 'gap-4 p-3'">
          <Model3DViewer
            :character-id="selectedCharacter.id"
            class="rounded-lg drop-shadow-[0_0_5px_#fff]"
            :class="isMobileDevice ? 'w-[55%]' : 'w-[50%]'" />
          <div class="flex flex-1 flex-col flex-nowrap items-center gap-2">
            <div class="text-lg font-bold">{{ selectedCharacter.name }}</div>
            <div class="flex flex-col flex-nowrap gap-1 rounded-lg bg-[#ffffff80] p-2">
              <div class="flex gap-1">
                <div
                  v-for="(colorIndex, i) in selectedCharacter.map.slice(0, 5)"
                  :key="`top-${i}`"
                  class="preview-bubble relative flex h-6 w-6 items-center justify-center rounded-full"
                  :class="getBubbleClass(colorIndex)"
                  :style="getBubbleStyle(colorIndex)">
                  <span
                    v-if="getBubbleSymbol(colorIndex)"
                    class="relative z-[1] select-none text-[10px] font-bold leading-none"
                    :style="{
                      color: BUBBLE_COLOR_MAP[colorIndex]?.type === 'black' ? '#ffffff' : '#000000',
                    }">
                    {{ getBubbleSymbol(colorIndex) }}
                  </span>
                </div>
              </div>
              <div class="flex gap-1">
                <div
                  v-for="(colorIndex, i) in selectedCharacter.map.slice(5, 10)"
                  :key="`bottom-${i}`"
                  class="preview-bubble relative flex h-6 w-6 items-center justify-center rounded-full"
                  :class="getBubbleClass(colorIndex)"
                  :style="getBubbleStyle(colorIndex)">
                  <span
                    v-if="getBubbleSymbol(colorIndex)"
                    class="relative z-[1] select-none text-[10px] font-bold leading-none"
                    :style="{
                      color: BUBBLE_COLOR_MAP[colorIndex]?.type === 'black' ? '#ffffff' : '#000000',
                    }">
                    {{ getBubbleSymbol(colorIndex) }}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </Transition>
    </div>

    <h2 class="text-primary mb-2 text-2xl font-bold">選擇角色</h2>

    <article
      class="flex flex-nowrap items-center"
      :class="isMobileDevice ? 'w-full gap-2' : 'w-[60%] gap-4'">
      <!-- Left Arrow -->
      <ZoomOut>
        <button
          class="nav-button bg-secondary flex shrink-0 items-center justify-center rounded-full"
          :class="[isMobileDevice ? 'h-9 w-9' : 'h-12 w-12', { 'opacity-50': currentPage <= 0 }]"
          @click="prevPage">
          <q-icon :name="matChevronLeft" size="35px" class="text-white" />
        </button>
      </ZoomOut>

      <!-- Character Grid -->
      <div
        class="grid grid-cols-4 grid-rows-2"
        :class="isMobileDevice ? 'min-w-0 flex-1 gap-2' : 'gap-3'"
        @touchstart.passive="onSwipeStart"
        @touchend.passive="onSwipeEnd">
        <CharacterCard
          v-for="character in currentPageCharacters"
          :key="character.id"
          :character="character"
          :is-selected="selectedCharacter?.id === character.id"
          @select="selectCharacter" />
      </div>

      <!-- Right Arrow -->
      <ZoomOut>
        <button
          class="nav-button bg-secondary flex shrink-0 items-center justify-center rounded-full"
          :class="[
            isMobileDevice ? 'h-9 w-9' : 'h-12 w-12',
            { 'opacity-50': currentPage >= totalPages - 1 },
          ]"
          @click="nextPage">
          <q-icon :name="matChevronRight" size="35px" class="text-white" />
        </button>
      </ZoomOut>
    </article>

    <!-- Page Indicators -->
    <div class="mt-4 flex gap-2">
      <div
        v-for="page in totalPages"
        :key="page"
        class="h-2.5 w-2.5 cursor-pointer rounded-full transition-all duration-200"
        :class="currentPage === page - 1 ? 'scale-[1.2] bg-[#838fe0cc]' : 'bg-[#ffffff80]'"
        @click="goToPage(page - 1)" />
    </div>

    <!-- Confirm Button -->
    <ZoomOut>
      <button
        class="bg-secondary mt-6 rounded-lg px-8 py-3 text-lg font-bold text-white"
        :disabled="!selectedCharacter"
        @click="confirmSelection">
        確認選擇
      </button>
    </ZoomOut>
  </div>
</template>

<script setup lang="ts">
import { matChevronLeft, matChevronRight } from '@quasar/extras/material-icons';
import { ref, computed, onMounted, onUnmounted, defineAsyncComponent } from 'vue';
import type { Character } from 'src/types/Character';
import { CHARACTERS, BUBBLE_COLOR_MAP } from 'src/data/characters';
import CharacterCard from './CharacterCard.vue';
import ZoomOut from 'src/components/ZoomOut.vue';
// three.js is large: load the 3D viewer separately so the selection UI shows immediately
const Model3DViewer = defineAsyncComponent(() => import('./Model3DViewer.vue'));
import { preloadOkSound, playOkSound } from 'src/utils/soundEffects';
import { isMobileDevice } from 'src/composables/useDeviceLayout';

// 手機：在角色格子上左右滑動換頁
let swipeStartX = 0;
function onSwipeStart(e: TouchEvent): void {
  swipeStartX = e.touches[0]?.clientX ?? 0;
}
function onSwipeEnd(e: TouchEvent): void {
  const dx = (e.changedTouches[0]?.clientX ?? swipeStartX) - swipeStartX;
  if (Math.abs(dx) < 40) return;
  if (dx < 0) nextPage();
  else prevPage();
}

function getBubbleClass(colorIndex: number): string {
  const bubbleInfo = BUBBLE_COLOR_MAP[colorIndex];
  if (!bubbleInfo) return '';
  if (bubbleInfo.type === 'brown_square') return 'bubble-square';
  if (bubbleInfo.type === 'transparent') return 'bubble-transparent';
  return '';
}

function getBubbleStyle(colorIndex: number): Record<string, string> {
  const bubbleInfo = BUBBLE_COLOR_MAP[colorIndex];
  if (!bubbleInfo) return { background: '#666' };
  if (bubbleInfo.type === 'transparent') {
    return { background: 'rgba(255, 255, 255, 0.5)' };
  }
  return { background: bubbleInfo.color };
}

function getBubbleSymbol(colorIndex: number): string {
  const type = BUBBLE_COLOR_MAP[colorIndex]?.type;
  if (type === 'white') return '★';
  if (type === 'red') return '↔';
  if (type === 'black') return '✦';
  return '';
}

const emit = defineEmits<{
  select: [character: Character];
}>();

const ITEMS_PER_PAGE = 8;
const COLS = 4;
const currentPage = ref(0);
// 預設選擇第一個角色
const selectedCharacter = ref<Character | null>(CHARACTERS[0] ?? null);

const totalPages = computed(() => Math.ceil(CHARACTERS.length / ITEMS_PER_PAGE));

const currentPageCharacters = computed(() => {
  const start = currentPage.value * ITEMS_PER_PAGE;
  const end = start + ITEMS_PER_PAGE;
  return CHARACTERS.slice(start, end);
});

// 取得當前選中角色在全部角色中的索引
const selectedIndex = computed(() => {
  if (!selectedCharacter.value) return 0;
  return CHARACTERS.findIndex((c) => c.id === selectedCharacter.value!.id);
});

function prevPage(): void {
  if (currentPage.value > 0) {
    currentPage.value--;
  }
}

function nextPage(): void {
  if (currentPage.value < totalPages.value - 1) {
    currentPage.value++;
  }
}

function goToPage(page: number): void {
  currentPage.value = page;
}

function selectCharacter(character: Character): void {
  selectedCharacter.value = character;
}

// 選擇指定索引的角色，並自動切換頁面
function selectByIndex(index: number): void {
  if (index < 0 || index >= CHARACTERS.length) return;
  selectedCharacter.value = CHARACTERS[index]!;
  // 自動切換到該角色所在的頁面
  const targetPage = Math.floor(index / ITEMS_PER_PAGE);
  if (currentPage.value !== targetPage) {
    currentPage.value = targetPage;
  }
}

function confirmSelection(): void {
  if (selectedCharacter.value) {
    // 播放確認音效
    playOkSound();
    emit('select', selectedCharacter.value);
  }
}

// 鍵盤導航
function handleKeydown(e: KeyboardEvent): void {
  const current = selectedIndex.value;

  switch (e.key) {
    case 'ArrowLeft':
      e.preventDefault();
      if (current > 0) {
        selectByIndex(current - 1);
      }
      break;
    case 'ArrowRight':
      e.preventDefault();
      if (current < CHARACTERS.length - 1) {
        selectByIndex(current + 1);
      }
      break;
    case 'ArrowUp':
      e.preventDefault();
      if (current >= COLS) {
        selectByIndex(current - COLS);
      }
      break;
    case 'ArrowDown':
      e.preventDefault();
      if (current + COLS < CHARACTERS.length) {
        selectByIndex(current + COLS);
      }
      break;
    case 'Enter':
      e.preventDefault();
      confirmSelection();
      break;
  }
}

onMounted(() => {
  window.addEventListener('keydown', handleKeydown);

  // 預加載確認音效
  void preloadOkSound();
});

onUnmounted(() => {
  window.removeEventListener('keydown', handleKeydown);
});
</script>
