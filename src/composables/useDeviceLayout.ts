/**
 * 手機／平板（觸控為主的裝置）一律用直式版面；電腦維持原本的 16:9 版面。
 *
 * - isMobileDevice：手機或平板（不隨轉向改變，避免遊戲中途換掉整個版面）
 * - isMobilePortrait：手機／平板且目前是直式 → 使用直式版面
 * - isMobileLandscape：手機／平板但轉成橫式 → 顯示「請用直式遊玩」提示
 *
 * 開發測試：網址加 ?device=mobile 可在電腦上強制手機版（?device=desktop 強制電腦版）。
 */
import { computed, ref } from 'vue';

function detectMobileDevice(): boolean {
  if (typeof window === 'undefined') return false;
  const forced = new URLSearchParams(window.location.search).get('device');
  if (forced === 'mobile') return true;
  if (forced === 'desktop') return false;

  const ua = navigator.userAgent;
  // iPadOS 13+ 會自稱 Macintosh，用觸控點數辨識
  const isIPad = /iPad/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  const isPhoneOrTablet = /Android|iPhone|iPod|Mobile|Tablet|Silk|Kindle/i.test(ua);
  // 主要指標是手指（觸控筆電的主要指標仍是滑鼠／觸控板，維持電腦版）
  const coarsePointer = window.matchMedia?.('(pointer: coarse)').matches ?? false;
  return isIPad || isPhoneOrTablet || (coarsePointer && navigator.maxTouchPoints > 0);
}

export const isMobileDevice = detectMobileDevice();

function readPortrait(): boolean {
  if (typeof window === 'undefined') return true;
  return window.innerHeight >= window.innerWidth;
}

const isPortrait = ref(readPortrait());
if (typeof window !== 'undefined') {
  const update = (): void => {
    isPortrait.value = readPortrait();
  };
  window.addEventListener('resize', update);
  window.addEventListener('orientationchange', update);
}

export const isMobilePortrait = computed(() => isMobileDevice && isPortrait.value);
export const isMobileLandscape = computed(() => isMobileDevice && !isPortrait.value);

export function useDeviceLayout(): {
  isMobile: boolean;
  isMobilePortrait: typeof isMobilePortrait;
  isMobileLandscape: typeof isMobileLandscape;
} {
  return { isMobile: isMobileDevice, isMobilePortrait, isMobileLandscape };
}
