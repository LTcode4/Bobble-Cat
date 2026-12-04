/**
 * 全局音效播放工具
 */

import { isSoundEnabled } from 'src/composables/useSoundEnabled';
import { getAudioBytesCopy } from 'src/utils/audioCache';

let audioContext: AudioContext | null = null;
let okSoundBuffer: AudioBuffer | null = null;

/**
 * 初始化 Web Audio API
 */
function initAudioContext(): void {
  if (!audioContext) {
    const AudioContextClass =
      window.AudioContext ||
      (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;

    if (!AudioContextClass) {
      console.warn('⚠️ 瀏覽器不支援 Web Audio API');
      return;
    }

    audioContext = new AudioContextClass();
  }
}

/**
 * 載入並解碼音頻文件
 */
async function loadAudioBuffer(url: string): Promise<AudioBuffer | null> {
  try {
    const arrayBuffer = await getAudioBytesCopy(url); // 預載時已下載，這裡直接取用

    if (!audioContext) {
      initAudioContext();
    }

    if (!audioContext) return null;

    const audioBuffer = await audioContext.decodeAudioData(arrayBuffer);
    console.log(`🎵 音頻加載成功: ${url}`);
    return audioBuffer;
  } catch (error) {
    console.warn('⚠️ 音頻加載失敗:', error);
    return null;
  }
}

/**
 * 預加載確認音效
 */
export async function preloadOkSound(): Promise<void> {
  initAudioContext();
  okSoundBuffer = await loadAudioBuffer('/audio/ok.mp3');
  if (!okSoundBuffer) {
    console.warn('⚠️ 確認音效加載失敗');
  }
}

/**
 * 播放確認音效
 */
export function playOkSound(): void {
  if (!isSoundEnabled.value) return;
  if (!okSoundBuffer || !audioContext) {
    console.warn('⚠️ 確認音效未加載或 AudioContext 未初始化');
    return;
  }

  const source = audioContext.createBufferSource();
  source.buffer = okSoundBuffer;
  source.connect(audioContext.destination);
  source.start(0);

  console.log('✅ 播放確認音效');
}
