<template>
  <q-layout>
    <q-page-container :class="['app-container', layoutClass]" :style="mobileContainerStyle">
      <!-- Screen Too Small Message -->
      <ScreenTooSmall v-if="isScreenTooSmall" :min-width="minWidth" :min-height="minHeight" />

      <!-- 手機／平板轉成橫式：提示改用直式（蓋在畫面上，轉回直式即消失）。
           遊戲畫面保持掛載、只是被蓋住，轉回直式不會重新開始；對戰中會暫停 -->
      <ScreenTooSmall
        v-if="isMobileLandscape"
        class="fixed inset-0 z-[400]"
        title="請將裝置轉為直式"
        message="手機與平板請使用直式畫面遊玩，轉回直式即可繼續"
        :show-min-size="false" />

      <div class="game-wrapper" :class="{ invisible: isMobileLandscape }">
        <router-view v-slot="{ Component }">
          <ResourceLoader
            :enable-preload="enablePreload"
            :asset-image-paths="assetImagePaths"
            :public-image-paths="publicImagePaths"
            :sound-paths="soundPaths"
            :video-paths="videoPaths"
            :model-paths="modelPaths"
            :exclude-patterns="excludePatterns"
            :enable-videos="enableVideos"
            :fonts="fonts"
            :logo-src="logoSrc"
            @loaded="onPreloadLoaded"
            @revealed="isContentRevealed = true">
            <template #loading="{ percentage }">
              <div class="paw-loader">
                <div class="paw-loader__paw">
                  <img src="/favicon.png" alt="loading" class="paw-loader__img" />
                </div>
                <div class="paw-loader__dots"><span /><span /><span /></div>
                <div class="paw-loader__percentage">
                  圖片載入中 {{ percentage }} %<br /><span
                    v-if="showDelayedHint"
                    class="text-[12px]">
                    第一次預載會較久(約 1 分鐘左右)，請稍後</span
                  >
                </div>
              </div>
            </template>
            <component :is="Component" class="w-full flex-grow" />
          </ResourceLoader>
        </router-view>

        <template v-if="isPreloadDone">
          <!-- Persistent speaker toggle -->
          <button class="music-toggle-btn" @click="toggleMusic">
            <q-icon :name="isSoundEnabled ? matVolumeUp : matVolumeOff" size="1.8cqw" />
          </button>

          <!-- One-time consent modal -->
          <Transition name="pop">
            <BgMusicConsent
              v-if="showConsentModal"
              @confirm="onConsentConfirm"
              @cancel="onConsentCancel" />
          </Transition>
          <p
            v-if="!(isMobileDevice && route.path === '/versus/playing')"
            class="fixed cursor-pointer text-[8px]"
            :style="isMobileDevice ? { top: '8px', left: '8px' } : { bottom: '8px', left: '8px' }"
            :class="
              ['/', '/versus/name', '/versus/select'].includes(route.path)
                ? 'text-black'
                : 'text-white'
            "
            @click="showVersionModal = true">
            {{ CURRENT_VERSION }} (點擊看歷屆版本)
          </p>

          <!-- Version history modal -->
          <VersionHistoryModal v-model="showVersionModal" />
          <p
            v-if="!(isMobileDevice && route.path === '/versus/playing')"
            class="fixed text-[8px]"
            :class="[
              isMobileDevice ? 'bottom-1 left-2 right-2 text-center' : 'bottom-2 right-2',
              ['/', '/versus/name', '/versus/select'].includes(route.path)
                ? 'text-black'
                : 'text-white',
            ]">
            *非商業用途，向《Puzzle Bobble》與《貓戰士》致敬，所有版權歸原著作權人所有
          </p>
        </template>
      </div>
    </q-page-container>
  </q-layout>
</template>

<script setup lang="ts">
import { matVolumeOff, matVolumeUp } from '@quasar/extras/material-icons';
import { ref, computed, watch, onMounted, onUnmounted } from 'vue';
import { useRoute } from 'vue-router';
import ResourceLoader from 'src/components/ResourceLoader.vue';
import ScreenTooSmall from 'src/components/versus/ScreenTooSmall.vue';
import { isMobileDevice, isMobileLandscape, mobileViewport } from 'src/composables/useDeviceLayout';
import BgMusicConsent from 'src/components/BgMusicConsent.vue';
import VersionHistoryModal from 'src/components/VersionHistoryModal.vue';
import { CURRENT_VERSION } from 'src/data/versionHistory';
import { CHARACTERS, getDefaultGif, getFireGif, getWinGif, getDieGif } from 'src/data/characters';
import { prefetchCatViewer } from 'src/utils/catData';
import { warmInBackground } from 'src/utils/replayableImage';
import {
  playBgMusic,
  clearBgMusic,
  cleanupBgMusic,
  enableMusic,
  disableMusic,
  isSoundEnabled,
} from 'src/composables/useBgMusic';

export type LayoutType = 'mobile' | 'landscape-16x9' | 'kiosk' | 'vertical-ipad' | 'free';

/**
 * MainLayout Props
 *
 * ## 資源預載入設定
 *
 * 互動活動專案建議啟用預載入，確保所有資源載入完成後才顯示畫面。
 * 一般網頁專案可關閉預載入，直接顯示內容。
 */
const props = withDefaults(
  defineProps<{
    layout?: LayoutType;
    /** 是否啟用預載入，互動專案設 true，一般網頁設 false */
    enablePreload?: boolean;
    /** asset 圖片路徑，例如 ['/src/assets/game/images'] */
    assetImagePaths?: string[];
    /** public 圖片路徑，例如 ['/public/game/images', '/public/common/images'] */
    publicImagePaths?: string[];
    /** 音效路徑，例如 ['/public/game/sounds'] */
    soundPaths?: string[];
    /** 影片路徑，例如 ['/public/video'] */
    videoPaths?: string[];
    /** 3D 模型路徑 (目前 3D 貓由程式產生，不需要) */
    modelPaths?: string[];
    /** 不預載的資源 (正規表示式字串)，改由遊戲中按需載入 */
    excludePatterns?: string[];
    /** 是否載入影片，預設 true */
    enableVideos?: boolean;
    /** 字體名稱列表 (需先在 CSS 定義 @font-face) */
    fonts?: string[];
    /** Logo 圖片路徑，用於載入畫面 */
    logoSrc?: string;
    /** 最小螢幕寬度需求 (0 表示不檢查) */
    minWidth?: number;
    /** 最小螢幕高度需求 (0 表示不檢查) */
    minHeight?: number;
  }>(),
  {
    layout: 'free',
    enablePreload: true,
    assetImagePaths: () => ['/src/assets'],
    publicImagePaths: () => ['/public/images'],
    soundPaths: () => ['/public/sounds'],
    videoPaths: () => ['/public/video'],
    modelPaths: () => [],
    excludePatterns: () => [],
    enableVideos: true,
    fonts: () => [],
    logoSrc: '/images/logo.png',
    minWidth: 0,
    minHeight: 0,
  },
);

// 手機／平板：全螢幕直式版面（不套用電腦版 16:9 框）
// 手機：容器用實際量到的像素（不依賴 dvh），「電腦版網站」模式下以螢幕寬度排版再整塊放大
const mobileContainerStyle = computed<Record<string, string> | undefined>(() => {
  if (!isMobileDevice) return undefined;
  const { width, height, scale } = mobileViewport.value;
  if (!width || !height) return undefined;
  return {
    width: `${width}px`,
    height: `${height}px`,
    ...(scale !== 1 ? { transform: `scale(${scale})`, transformOrigin: '0 0' } : {}),
  };
});

const layoutClass = computed(() =>
  isMobileDevice ? 'layout-mobile-portrait' : `layout-${props.layout}`,
);

// 預載入完成狀態（enablePreload=false 時視為已完成）
const isPreloadDone = ref(!props.enablePreload);

// 延遲顯示提示文字（20 秒後才出現）
const showDelayedHint = ref(false);
let delayedHintTimer: ReturnType<typeof setTimeout> | null = null;

let backgroundPrefetchTimer: ReturnType<typeof setTimeout> | null = null;

function onPreloadLoaded(): void {
  isPreloadDone.value = true;
  if (delayedHintTimer !== null) {
    clearTimeout(delayedHintTimer);
    delayedHintTimer = null;
  }
  // The home page is up: quietly fetch what later pages need, so the select page's 3D cat
  // and the battle animations show without waiting
  backgroundPrefetchTimer = setTimeout(() => {
    prefetchCatViewer();
    warmInBackground(
      CHARACTERS.flatMap((c) => [
        getDefaultGif(c.id),
        getFireGif(c.id),
        c.bgGif,
        getWinGif(c.id),
        getDieGif(c.id),
      ]),
    );
  }, 1000);
}

// Consent modal: asked once, only after preloading finishes and the home page is showing
const showConsentModal = ref(false);
let consentAsked = false;
// Set once the loading screen has finished fading out (always true without preloading)
const isContentRevealed = ref(!props.enablePreload);

// Version history modal
const showVersionModal = ref(false);

function onConsentConfirm(): void {
  showConsentModal.value = false;
  enableMusic();
}

function onConsentCancel(): void {
  showConsentModal.value = false;
}

function toggleMusic(): void {
  if (isSoundEnabled.value) {
    disableMusic();
  } else {
    enableMusic();
  }
}

// Background music
const ROUTE_CONFIG: Record<string, { volume: number; src: string }> = {
  '/': { volume: 0.5, src: '/audio/bg.mp3' },
  '/versus/name': { volume: 0.2, src: '/audio/bg.mp3' },
  '/versus/select': { volume: 0.2, src: '/audio/bg.mp3' },
  '/versus/loading': { volume: 0.2, src: '/audio/bg.mp3' },
  '/versus/final': { volume: 0.5, src: '/audio/bg-end.mp3' },
};

const route = useRoute();

function handleRouteAudio(path: string): void {
  const config = ROUTE_CONFIG[path];
  if (config) {
    playBgMusic(config.volume, config.src);
  } else {
    clearBgMusic(); // clears currentSrc so enableMusic() won't restart bg music on this route
  }
}

watch(
  () => route.path,
  (path) => handleRouteAudio(path),
  { immediate: true },
);

watch(
  [isContentRevealed, () => route.path],
  ([revealed, path]) => {
    if (revealed && path === '/' && !consentAsked) {
      consentAsked = true;
      showConsentModal.value = true;
    }
  },
  { immediate: true },
);

// Screen size check
const windowWidth = ref(typeof window !== 'undefined' ? window.innerWidth : 0);
const windowHeight = ref(typeof window !== 'undefined' ? window.innerHeight : 0);

const isScreenTooSmall = computed(() => {
  // 手機／平板有自己的直式版面，不套用電腦版的最小尺寸
  if (isMobileDevice) return false;
  if (props.minWidth === 0 && props.minHeight === 0) return false;
  return windowWidth.value < props.minWidth || windowHeight.value < props.minHeight;
});

function preventGesture(e: Event): void {
  e.preventDefault();
}

function handleResize(): void {
  windowWidth.value = window.innerWidth;
  windowHeight.value = window.innerHeight;
}

onMounted(() => {
  document.documentElement.classList.toggle('is-mobile', isMobileDevice);
  if (isMobileDevice) {
    // iOS Safari 不理會 user-scalable=no，手動擋雙指縮放
    document.addEventListener('gesturestart', preventGesture, { passive: false });
  }
  handleResize();
  window.addEventListener('resize', handleResize);
  if (props.enablePreload) {
    delayedHintTimer = setTimeout(() => {
      showDelayedHint.value = true;
    }, 20000);
  }
});

onUnmounted(() => {
  window.removeEventListener('resize', handleResize);
  document.removeEventListener('gesturestart', preventGesture);
  if (backgroundPrefetchTimer !== null) clearTimeout(backgroundPrefetchTimer);
  cleanupBgMusic();
  if (delayedHintTimer !== null) {
    clearTimeout(delayedHintTimer);
  }
});
</script>

<style>
body {
  background: black;
  color: black;
  font-size: 20px;
  font-weight: 400;
  line-height: 1.5;
  letter-spacing: 0em;
  text-align: center;
}

.main-bg {
  background-size: cover;
  background-position: center top;
  background-repeat: no-repeat;
}

.app-container {
  background: black;
}

.app-container.layout-mobile {
  width: calc(90vh * 9 / 16);
  height: 90vh;
  border: 1px solid #888;
  box-shadow: 5px 5px 10px rgba(0, 0, 0, 0.5);
  position: absolute;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%);
}

.app-container.layout-mobile > div {
  width: 100%;
  overflow-y: auto;
  min-height: 100%;
}

@media screen and (max-width: 767px) {
  .app-container.layout-mobile {
    border: none;
    box-shadow: none;
    width: 100vw;
    height: 100vh;
    height: 100dvh;
  }
}

.app-container.layout-landscape-16x9 {
  border: none;
  box-shadow: none;
  width: 100vw;
  width: 100dvw;
  height: 100vh;
  height: 100dvh;
}

.app-container.layout-landscape-16x9 > div {
  position: absolute;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%);
  aspect-ratio: 16/9;
  max-height: 100%;
  max-width: calc(100dvh * 16 / 9);
}

.app-container.layout-vertical-ipad {
  width: calc(90vh * 3 / 4);
  height: 90vh;
  border: 1px solid #888;
  box-shadow: 5px 5px 10px rgba(0, 0, 0, 0.5);
  position: absolute;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%);
}

.app-container.layout-vertical-ipad > div {
  width: 100%;
  overflow-y: auto;
  min-height: 100%;
}

@media screen and (max-width: 1024px) and (orientation: landscape) {
  .app-container.layout-vertical-ipad {
    width: calc(100dvh * 3 / 4);
    height: 95dvh;
  }
}

@media screen and (max-width: 1024px) and (orientation: portrait) {
  .app-container.layout-vertical-ipad {
    border: none;
    box-shadow: none;
    width: 100vw;
    height: 100vh;
    height: 100dvh;
  }
}

.app-container.layout-kiosk {
  border: none;
  box-shadow: none;
  width: 100vw;
  width: 100dvw;
  height: 100vh;
  height: 100dvh;
}

.app-container.layout-kiosk > div {
  position: absolute;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%);
  aspect-ratio: 9/16;
  max-width: 100%;
  max-height: calc(100dvw * 16 / 9);
}

.app-container.layout-mobile-portrait {
  /* 實際寬高由 JS 設定（mobileContainerStyle）；這裡只是 JS 執行前的備援 */
  position: fixed;
  top: 0;
  left: 0;
  width: 100vw;
  width: 100dvw;
  height: 100vh;
  height: 100dvh;
  overflow: hidden;
}

/* 窄螢幕手機（如 iPhone SE 320px）字級隨容器寬度縮小；390px 以上維持 20px。
   用 cqw 而非 vw：「電腦版網站」模式下 vw 以 980px 計算 */
.app-container.layout-mobile-portrait {
  container-type: inline-size;
}

.app-container.layout-mobile-portrait .game-wrapper {
  font-size: clamp(15px, 5.2cqw, 20px);
}

.app-container.layout-mobile-portrait .music-toggle-btn {
  top: 12px;
  right: 12px;
  width: 40px;
  height: 40px;
}

.app-container.layout-mobile-portrait .music-toggle-btn .q-icon {
  font-size: 22px !important;
}

.app-container.layout-free {
  width: 100vw;
  width: 100dvw;
  height: 100vh;
  height: 100dvh;
}

.game-wrapper {
  width: 100%;
  height: 100%;
}

.paw-loader {
  width: 100%;
  height: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 20px;
  background: linear-gradient(135deg, #fff0f5 0%, #ffe4ef 100%);
}

.paw-loader__paw {
  animation: paw-bounce 0.9s ease-in-out infinite;
  filter: drop-shadow(0 12px 16px rgba(255, 100, 150, 0.4));
}

.paw-loader__img {
  width: 120px;
  height: 120px;
  object-fit: contain;
}

.paw-loader__dots {
  display: flex;
  gap: 10px;
}

.paw-loader__dots span {
  display: block;
  width: 10px;
  height: 10px;
  border-radius: 50%;
  background: #ff85ab;
  animation: paw-dot 1.2s ease-in-out infinite;
}

.paw-loader__dots span:nth-child(2) {
  animation-delay: 0.2s;
}

.paw-loader__dots span:nth-child(3) {
  animation-delay: 0.4s;
}

.paw-loader__percentage {
  font-size: 16px;
  font-weight: bold;
  color: #ff5599;
  letter-spacing: 0.1em;
}

@keyframes paw-bounce {
  0%,
  100% {
    transform: translateY(0) scale(1);
  }
  40% {
    transform: translateY(-24px) scale(1.08);
  }
  60% {
    transform: translateY(-18px) scale(1.05);
  }
}

@keyframes paw-dot {
  0%,
  80%,
  100% {
    transform: scale(1);
    opacity: 0.5;
  }
  40% {
    transform: scale(1.4);
    opacity: 1;
  }
}

.music-toggle-btn {
  filter: drop-shadow(2px 2px 0px #00000080);
  position: absolute;
  top: 1.5cqw;
  right: 1.5cqw;
  z-index: 60;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 3.5cqw;
  height: 3.5cqw;
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.15);
  backdrop-filter: blur(10px);
  -webkit-backdrop-filter: blur(10px);
  color: white;
  cursor: pointer;
  box-shadow: none;
  transition: background 0.2s;
}

.music-toggle-btn:hover {
  background: rgba(255, 255, 255, 0.25);
}
</style>
