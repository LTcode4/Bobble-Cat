<template>
  <div class="h-full w-full">
    <!-- 不啟用預載入時，直接顯示內容 -->
    <template v-if="!props.enablePreload">
      <slot :result="null" :errors="[]" />
    </template>

    <!-- 啟用預載入時，顯示載入畫面 -->
    <transition
      v-else
      appear
      :enter-active-class="enterActiveClass"
      :leave-active-class="leaveActiveClass"
      mode="out-in"
      @after-enter="onContentShown">
      <!-- 載入中狀態 -->
      <div v-if="showLoading" key="loading" class="flex h-full w-full items-center justify-center">
        <slot name="loading" :progress="progress" :percentage="displayPercentage">
          <!-- Logo 載入失敗時顯示 fallback spinner -->
          <div v-if="logoLoadError" class="flex flex-col items-center gap-6">
            <q-spinner color="primary" size="80px" />
            <div class="text-base font-bold text-[rgba(50,50,50,0.6)]">
              {{ displayPercentage }} %
            </div>
          </div>

          <!-- Logo Reveal 效果 -->
          <div v-else class="flex flex-col items-center gap-6">
            <!-- Logo 容器 -->
            <div class="relative w-[200px]">
              <!-- 底層：半透明 Logo -->
              <img :src="logoSrc" class="w-full opacity-30" @error="onLogoError" />

              <!-- 上層：實心 Logo (用 clip-path 裁切) -->
              <img
                :src="logoSrc"
                class="absolute left-0 top-0 w-full opacity-100"
                :style="{ clipPath: `inset(${100 - displayPercentage}% 0 0 0)` }"
                @error="onLogoError" />
            </div>

            <!-- 百分比顯示 -->
            <div class="text-base font-bold text-[rgba(50,50,50,0.6)]">
              {{ displayPercentage }} %
            </div>
          </div>
        </slot>
      </div>

      <!-- 載入完成，顯示內容 -->
      <div v-else key="content" class="h-full w-full">
        <slot :result="result" :errors="errors" />
      </div>
    </transition>
  </div>
</template>

<script setup lang="ts">
import { watch, onMounted, onUnmounted, computed, ref } from 'vue';
import { QSpinner, useQuasar } from 'quasar';
import { useResourceLoader } from 'src/composables/useResourceLoader';
import type { LoadResult } from 'src/types/ResourceLoader';
import { infraSdk } from 'src/services/infraSdk';

interface Props {
  // 是否啟用預載入 (互動專案需要，一般網頁不需要)
  enablePreload?: boolean;

  // 資源路徑配置
  assetImagePaths?: string[];
  publicImagePaths?: string[];
  soundPaths?: string[];
  videoPaths?: string[];
  modelPaths?: string[];
  excludePatterns?: string[];
  enableImages?: boolean;
  enableFonts?: boolean;
  enableSounds?: boolean;
  enableVideos?: boolean;
  enableModels?: boolean;
  fonts?: string[];

  // UI 配置
  /** Logo 圖片路徑 */
  logoSrc?: string;

  // 動畫配置
  enterActiveClass?: string;
  leaveActiveClass?: string;

  // 錯誤處理
  showErrorNotification?: boolean;
  errorMessage?: string;
  enableRetry?: boolean;

  // 調試用
  /** 強制顯示 loading 狀態，用於調試樣式 */
  debugLoading?: boolean;
  /** 啟用動畫測試模式，模擬進度從 0% 到 100% 循環播放 */
  debugAnimateLoading?: boolean;
}

const props = withDefaults(defineProps<Props>(), {
  enablePreload: true,
  assetImagePaths: () => ['/src/assets'],
  publicImagePaths: () => ['/public'],
  soundPaths: () => ['/public'],
  videoPaths: () => ['/public'],
  modelPaths: () => [],
  excludePatterns: () => [],
  enableImages: true,
  enableFonts: true,
  enableSounds: true,
  enableVideos: true,
  enableModels: true,
  fonts: () => [],
  logoSrc: '/images/logo.png',
  enterActiveClass: 'animated fadeIn slow',
  leaveActiveClass: 'animated fadeOut slow',
  showErrorNotification: true,
  errorMessage: '網頁有新的內容，重新整理取得新版本',
  enableRetry: true,
  debugLoading: false,
  debugAnimateLoading: false,
});

const emit = defineEmits<{
  (e: 'progress', progress: { loaded: number; total: number; percentage: number }): void;
  (e: 'loaded', result: LoadResult): void;
  (e: 'error', errors: Array<{ url: string; error: Error }>): void;
  /** The loading screen has faded out and the page content is on screen */
  (e: 'revealed'): void;
}>();

const $q = useQuasar();

const { isLoaded, hasError, progress, errors, result, percentage, load, reset } = useResourceLoader(
  {
    assetImagePaths: props.assetImagePaths,
    publicImagePaths: props.publicImagePaths,
    soundPaths: props.soundPaths,
    videoPaths: props.videoPaths,
    modelPaths: props.modelPaths,
    excludePatterns: props.excludePatterns,
    enableImages: props.enableImages,
    enableFonts: props.enableFonts,
    enableSounds: props.enableSounds,
    enableVideos: props.enableVideos,
    enableModels: props.enableModels,
    fonts: props.fonts,
    autoStart: false,
  },
);

// debugLoading 為 true 時強制顯示 loading 狀態
const showLoading = computed(
  () => props.debugLoading || props.debugAnimateLoading || !isLoaded.value,
);

function onContentShown(): void {
  if (!showLoading.value) emit('revealed');
}

// 動畫測試模式
const debugPercentage = ref(0);
let animationTimer: ReturnType<typeof setInterval> | null = null;

// Logo 載入錯誤處理
const logoLoadError = ref(false);
function onLogoError() {
  logoLoadError.value = true;
}

// 實際顯示的百分比
const displayPercentage = computed(() =>
  props.debugAnimateLoading ? debugPercentage.value : percentage.value,
);

// 監聽進度變化
watch(progress, (p) => {
  emit('progress', { loaded: p.loaded, total: p.total, percentage: p.percentage });
});

// 監聽載入完成
watch(isLoaded, (loaded) => {
  if (loaded && result.value) {
    emit('loaded', result.value);
  }
});

// 監聯錯誤
watch(hasError, (hasErr) => {
  if (hasErr && props.showErrorNotification) {
    emit('error', errors.value);
    displayErrorNotification();
  }
});

function displayErrorNotification(): void {
  // 記錄錯誤
  errors.value.forEach((err) => {
    infraSdk.logInfo(err.error);
  });

  const actions = props.enableRetry
    ? [
        {
          label: '重新整理',
          color: 'white',
          handler: () => window.location.reload(),
        },
      ]
    : [];

  $q.notify({
    message: props.errorMessage,
    timeout: 0,
    position: 'top',
    actions,
  });
}

onMounted(() => {
  if (props.enablePreload) {
    void load();
  }

  // 動畫測試模式：每 50ms 增加 1%，約 5 秒完成一輪
  if (props.debugAnimateLoading) {
    animationTimer = setInterval(() => {
      debugPercentage.value = (debugPercentage.value + 1) % 101;
    }, 50);
  }
});

onUnmounted(() => {
  if (animationTimer) {
    clearInterval(animationTimer);
  }
});

defineExpose({
  load,
  reset,
  isLoaded,
  hasError,
  progress,
  percentage,
});
</script>
