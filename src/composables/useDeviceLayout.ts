/**
 * 手機／平板（觸控為主的裝置）一律用直式版面；電腦維持原本的 16:9 版面。
 *
 * - isMobileDevice：手機或平板（載入時判斷一次，不隨轉向改變，避免遊戲中途換掉整個版面）
 * - isMobilePortrait / isMobileLandscape：依「螢幕」方向，不是視窗長寬
 * - mobileViewport：手機版的設計尺寸（CSS px）與放大倍率 scale
 *
 * 需要處理的瀏覽器狀況：
 * 1. 「要求電腦版網站」：Android Chrome 的 UA 變成 Linux 桌機、iPhone Safari 變成 Mac，
 *    且忽略 meta viewport，以約 980px 寬排版再整頁縮小。→ 改用觸控特徵判斷裝置；
 *    版面寬度若比實際螢幕寬很多，就以螢幕寬度排版，再整塊放大 scale 倍，看起來與一般手機版相同。
 * 2. Android 開啟鍵盤時視窗高度變矮，可能比寬度還小 → 若用視窗長寬判斷會誤判成橫式。
 *    → 方向改看 screen.orientation（舊 iOS 用 window.orientation）。
 * 3. 雙指縮放：window.innerWidth 在 Chrome 是「可見區」大小，會隨縮放改變。
 *    → 版面尺寸一律讀 documentElement.clientWidth/clientHeight（版面 viewport，不受縮放影響）。
 * 4. 舊版 Android WebView（LINE、FB 內建瀏覽器）不支援 dvh，100vh 會含網址列 → 底部按鈕被蓋住。
 *    → 容器高度用 JS 量到的實際像素。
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
  const touchPoints = navigator.maxTouchPoints || 0;
  // iPadOS 13+ 與 iPhone「要求電腦版網站」都會自稱 Macintosh，用觸控點數辨識（Mac 為 0）
  const isAppleTouch = /iPad|iPhone|iPod/.test(ua) || (/Macintosh/.test(ua) && touchPoints > 1);
  const isMobileUa = /Android|Mobile|Tablet|Silk|Kindle|HarmonyOS/i.test(ua);
  // Android「要求電腦版網站」UA 變成 X11 Linux，只能靠觸控判斷：主要指標是手指
  // （觸控筆電的主要指標仍是觸控板／滑鼠，pointer 為 fine，維持電腦版）
  const touchPrimary =
    touchPoints > 0 && (window.matchMedia?.('(pointer: coarse)').matches ?? false);
  return isAppleTouch || isMobileUa || touchPrimary;
}

export const isMobileDevice = detectMobileDevice();

/** 依螢幕方向判斷（不受鍵盤、網址列影響） */
function readPortrait(): boolean {
  if (typeof window === 'undefined') return true;
  const type = window.screen?.orientation?.type;
  if (type) return type.startsWith('portrait');
  const legacy = (window as Window & { orientation?: number }).orientation;
  if (typeof legacy === 'number') return legacy % 180 === 0;
  return window.innerHeight >= window.innerWidth;
}

export interface MobileViewport {
  /** 設計尺寸（排版用的 CSS px） */
  width: number;
  height: number;
  /** 整塊放大倍率（一般手機為 1；「電腦版網站」模式約 2～3） */
  scale: number;
}

function readMobileViewport(portrait: boolean): MobileViewport {
  const de = document.documentElement;
  const layoutW = de.clientWidth || window.innerWidth;
  const layoutH = de.clientHeight || window.innerHeight;
  // 實際螢幕寬度（CSS px，依目前方向）
  const sw = window.screen?.width || layoutW;
  const sh = window.screen?.height || layoutH;
  const screenW = portrait ? Math.min(sw, sh) : Math.max(sw, sh);
  let scale = screenW > 0 ? layoutW / screenW : 1;
  // 正常手機 ≈ 1；只在明顯被「電腦版網站」放寬時才縮放
  scale = scale > 1.15 ? Math.min(scale, 4) : 1;
  return { width: layoutW / scale, height: layoutH / scale, scale };
}

const isPortrait = ref(readPortrait());
export const mobileViewport = ref<MobileViewport>(
  typeof window !== 'undefined' && isMobileDevice
    ? readMobileViewport(isPortrait.value)
    : { width: 0, height: 0, scale: 1 },
);

if (typeof window !== 'undefined') {
  const update = (): void => {
    isPortrait.value = readPortrait();
    if (isMobileDevice) mobileViewport.value = readMobileViewport(isPortrait.value);
  };
  window.addEventListener('resize', update);
  window.addEventListener('orientationchange', () => {
    update();
    // 部分 Android 在 orientationchange 當下尺寸尚未更新
    setTimeout(update, 300);
  });
  window.screen?.orientation?.addEventListener?.('change', update);
}

export const isMobilePortrait = computed(() => isMobileDevice && isPortrait.value);
export const isMobileLandscape = computed(() => isMobileDevice && !isPortrait.value);
