<template>
  <div
    ref="gameContainerRef"
    class="relative flex h-full w-full flex-col items-center justify-center overflow-hidden bg-cover bg-center bg-no-repeat"
    :style="{ backgroundImage: `url(${opponentBg})` }">
    <!-- VS Animation Overlay -->
    <div
      v-if="showVsAnimation"
      class="absolute inset-0 z-50 flex items-center justify-center bg-[#ffffff80] [container-type:inline-size]">
      <!-- 手機：頭像與 VS 放大約 2.3～2.6 倍（總寬約 75cqw，含撞擊動畫也不會超出畫面） -->
      <div
        class="flex flex-nowrap items-center justify-center"
        :class="isMobileDevice ? 'gap-[3cqw]' : 'gap-[2cqw]'">
        <div
          class="player-avatar flex items-center justify-center overflow-hidden rounded-full border-white shadow-[0_8px_32px_rgba(0,0,0,0.3)]"
          :class="vsAvatarClass">
          <img :src="playerImage" alt="Player" class="h-full w-full object-cover" />
        </div>
        <div
          class="vs-text text-accent font-black"
          :class="[isMobileDevice ? 'text-[13cqw]' : 'text-[5cqw]', { show: showVsText }]">
          VS
        </div>
        <div
          class="opponent-avatar flex items-center justify-center overflow-hidden rounded-full border-white shadow-[0_8px_32px_rgba(0,0,0,0.3)]"
          :class="vsAvatarClass">
          <img :src="opponentImage" alt="Opponent" />
        </div>
      </div>
    </div>

    <!-- Countdown Overlay -->
    <div
      v-if="showCountdown"
      class="absolute inset-0 z-50 flex items-center justify-center bg-[#00000080] backdrop-blur-[10px] [container-type:inline-size]">
      <div
        class="text-[20cqw] font-black text-white [animation:countdown-pop_1s_cubic-bezier(0.34,1.56,0.64,1)_infinite] [text-shadow:0_0_20px_rgba(255,255,255,0.8),0_0_40px_rgba(255,255,255,0.5)]">
        {{ countdownNumber }}
      </div>
    </div>

    <div
      v-show="!showVsAnimation"
      class="game-area flex flex-col items-center"
      :class="isMobileDevice ? 'mobile-game-area' : ''">
      <div :class="isMobileDevice ? 'mobile-board-grid' : 'flex items-start gap-2'">
        <!-- Player Board -->
        <div
          class="flex flex-col rounded-lg [grid-area:player]"
          :class="lowPerformance ? 'bg-[#ffffff30]' : 'bg-[#ffffff1c] backdrop-blur-[20px]'">
          <div class="relative">
            <!-- 手機：標示玩家 -->
            <div v-if="isMobileDevice" class="board-tag board-tag--player">
              玩家<span class="board-tag__name">{{ gameStore.playerName }}</span>
            </div>
            <!-- Background canvas for GIF first frame (static) - hidden when GIF is playing -->
            <canvas
              v-show="!isPlayerGifPlaying"
              ref="playerBgCanvasRef"
              class="pointer-events-none absolute left-0 top-0"
              :style="{
                zIndex: -2,
                width: canvasDisplayWidth,
                height: canvasDisplayHeight,
              }" />
            <!-- Background GIF for animation (only visible when playing) -->
            <img
              v-show="isPlayerGifPlaying"
              ref="playerBgImgRef"
              :src="playerBgUrl"
              alt="Player Background"
              class="pointer-events-none absolute left-0 top-0 overflow-hidden object-cover object-top"
              :style="{ zIndex: -1, width: canvasDisplayWidth, height: bgGifDisplayHeight }" />
            <!-- Bottom background image (below red line) -->
            <img
              v-if="playerBgBottom"
              :src="playerBgBottom"
              alt="Player Bottom Background"
              class="pointer-events-none absolute bottom-0 left-0 z-[2] block rounded-b-lg object-cover object-center"
              :style="{
                width: canvasDisplayWidth,
                height: bottomAreaHeight,
              }" />
            <!-- 玩家角色 GIF（紅線左下） -->
            <img
              v-if="playerCharGifUrl"
              :src="playerCharGifUrl"
              alt="Player Character"
              class="pointer-events-none absolute object-contain"
              :style="{
                bottom: '-5%',
                left: '-30%',
                zIndex: 15,
                imageRendering: 'auto',
                width: characterGifSize,
                height: characterGifSize,
                transform: playerGifFlipped ? 'scaleX(-1)' : undefined,
              }" />
            <!-- 閑置倒數對話框 -->
            <div
              v-if="playerIdleCountdown > 0"
              class="idle-countdown-bubble pointer-events-none absolute whitespace-nowrap rounded-[10px] bg-white px-[10px] py-[3px] text-[1.1em] font-bold text-[#333] shadow-[0_2px_8px_rgba(0,0,0,0.25)] [animation:bubble-pulse_0.4s_ease-in-out]"
              :style="{ left: '-18%', zIndex: 25, bottom: `${characterGifSizeNum * 0.8}px` }">
              {{ playerIdleCountdown }}
            </div>
            <canvas
              ref="playerCanvasRef"
              class="relative block [image-rendering:pixelated]"
              :style="{ zIndex: 10, width: canvasDisplayWidth, height: canvasDisplayHeight }" />
            <!-- 玩家自己的卡牌顯示在玩家畫面 -->
            <CardDisplay :cards="playerCards" side="player" :scale="playerCardScale" />
          </div>
        </div>

        <!-- Divider -->
        <div
          v-if="!isMobileDevice"
          class="w-1 rounded-lg bg-white/20"
          :style="{ height: totalGameHeight }" />

        <!-- 手機：左旋轉鍵（敵方泡泡牆左側） -->
        <button
          v-if="isMobileDevice"
          class="mobile-turn-btn glass-bubble [grid-area:left]"
          :class="{ 'glass-bubble--lite': lowPerformance }"
          :style="turnBtnStyle"
          aria-label="向左旋轉"
          @pointerdown.prevent="pressPlayerKey('ArrowLeft')"
          @pointerup.prevent="releasePlayerKey('ArrowLeft')"
          @pointerleave="releasePlayerKey('ArrowLeft')"
          @pointercancel="releasePlayerKey('ArrowLeft')"
          @contextmenu.prevent>
          <q-icon :name="matRotateLeft" class="mobile-turn-btn__icon" />
          <span class="mobile-turn-btn__label">左轉</span>
        </button>

        <!-- AI Board -->
        <div
          class="flex flex-col rounded-lg [grid-area:ai]"
          :class="lowPerformance ? 'bg-[#ffffff30]' : 'bg-[#ffffff1c] backdrop-blur-[20px]'">
          <div class="relative">
            <!-- 手機：標示敵方 -->
            <div v-if="isMobileDevice" class="board-tag board-tag--enemy">
              敵方<span class="board-tag__name">{{ gameStore.opponentName }}</span>
            </div>
            <!-- Background canvas for GIF first frame (static) - hidden when GIF is playing -->
            <canvas
              v-show="!isAiGifPlaying"
              ref="aiBgCanvasRef"
              class="pointer-events-none absolute left-0 top-0"
              :style="{
                zIndex: -2,
                width: aiCanvasDisplayWidth,
                height: aiCanvasDisplayHeight,
              }" />
            <!-- Background GIF for animation (only visible when playing) -->
            <img
              v-show="isAiGifPlaying"
              ref="aiBgImgRef"
              :src="aiBgUrl"
              alt="AI Background"
              class="pointer-events-none absolute left-0 top-0 overflow-hidden object-cover object-top"
              :style="{ zIndex: -1, width: aiCanvasDisplayWidth, height: aiBgGifDisplayHeight }" />
            <!-- Bottom background image (below red line) -->
            <img
              v-if="aiBgBottom"
              :src="aiBgBottom"
              alt="AI Bottom Background"
              class="pointer-events-none absolute bottom-0 left-0 z-[2] block rounded-b-lg object-cover object-center"
              :style="{
                width: aiCanvasDisplayWidth,
                height: aiBottomAreaHeight,
              }" />
            <!-- AI 角色 GIF（紅線右下） -->
            <img
              v-if="aiCharGifUrl"
              :src="aiCharGifUrl"
              alt="AI Character"
              class="pointer-events-none absolute object-contain"
              :style="{
                bottom: '-5%',
                right: '-30%',
                zIndex: 15,
                imageRendering: 'auto',
                width: aiCharacterGifSize,
                height: aiCharacterGifSize,
                transform: aiGifFlipped ? 'scaleX(-1)' : undefined,
              }" />
            <canvas
              ref="aiCanvasRef"
              class="relative block [image-rendering:pixelated]"
              :style="{ zIndex: 10, width: aiCanvasDisplayWidth, height: aiCanvasDisplayHeight }" />
            <!-- AI 自己的卡牌顯示在 AI 畫面 -->
            <CardDisplay :cards="aiCards" side="ai" :scale="aiCardScale" />
          </div>
        </div>

        <!-- 手機：右旋轉鍵（敵方泡泡牆右側） -->
        <button
          v-if="isMobileDevice"
          class="mobile-turn-btn glass-bubble [grid-area:right]"
          :class="{ 'glass-bubble--lite': lowPerformance }"
          :style="turnBtnStyle"
          aria-label="向右旋轉"
          @pointerdown.prevent="pressPlayerKey('ArrowRight')"
          @pointerup.prevent="releasePlayerKey('ArrowRight')"
          @pointerleave="releasePlayerKey('ArrowRight')"
          @pointercancel="releasePlayerKey('ArrowRight')"
          @contextmenu.prevent>
          <q-icon :name="matRotateRight" class="mobile-turn-btn__icon" />
          <span class="mobile-turn-btn__label">右轉</span>
        </button>
      </div>
    </div>

    <!-- 手機：底部 100% 寬發射鍵 -->
    <button
      v-if="isMobileDevice && !showVsAnimation && !showCountdown"
      class="mobile-fire-btn"
      @pointerdown.prevent="shootPlayer()"
      @contextmenu.prevent>
      <!-- 整條都可以按；視覺上是一顆橫長的泡泡玻璃膠囊 -->
      <span
        class="mobile-fire-btn__glass glass-bubble"
        :class="{ 'glass-bubble--lite': lowPerformance }">
        <span class="mobile-fire-btn__fizz" aria-hidden="true"><i /><i /><i /><i /></span>
        <span class="mobile-fire-btn__text">發射</span>
      </span>
    </button>
    <!-- On-screen controls (shown when no keyboard detected) -->
    <div
      v-if="!isMobileDevice && !hasKeyboard && !showVsAnimation && !showCountdown"
      class="absolute bottom-4 left-1/2 z-20 flex -translate-x-1/2 flex-nowrap items-stretch gap-4">
      <button
        class="flex h-14 w-14 cursor-pointer touch-none select-none items-center justify-center rounded-full border-2 border-white/50 bg-white/25 text-[1.4rem] text-white backdrop-blur-[8px] transition-[background] duration-100 focus:bg-white/45 focus:outline-none active:bg-white/45"
        @pointerdown.prevent="pressPlayerKey('ArrowLeft')"
        @pointerup.prevent="releasePlayerKey('ArrowLeft')"
        @pointerleave="releasePlayerKey('ArrowLeft')"
        @pointercancel="releasePlayerKey('ArrowLeft')">
        ◀
      </button>
      <button
        class="cursor-pointer touch-none select-none rounded-[5px] border border-white/60 bg-[rgba(131,143,224,0.75)] px-4 text-[1.6rem] text-white focus:bg-[rgba(131,143,224,0.95)] focus:outline-none active:bg-[rgba(131,143,224,0.95)]"
        @pointerdown.prevent="shootPlayer()">
        SPACE
      </button>
      <button
        class="flex h-14 w-14 cursor-pointer touch-none select-none items-center justify-center rounded-full border-2 border-white/50 bg-white/25 text-[1.4rem] text-white backdrop-blur-[8px] transition-[background] duration-100 focus:bg-white/45 focus:outline-none active:bg-white/45"
        @pointerdown.prevent="pressPlayerKey('ArrowRight')"
        @pointerup.prevent="releasePlayerKey('ArrowRight')"
        @pointerleave="releasePlayerKey('ArrowRight')"
        @pointercancel="releasePlayerKey('ArrowRight')">
        ▶
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { getAudioBytesCopy } from 'src/utils/audioCache';
import { ref, onMounted, onUnmounted, computed, watch } from 'vue';
import { useRouter } from 'vue-router';
import { matRotateLeft, matRotateRight } from '@quasar/extras/material-icons';
import CardDisplay from 'src/components/versus/CardDisplay.vue';
import { isMobileDevice, isMobileLandscape, mobileViewport } from 'src/composables/useDeviceLayout';
import { useVersusGame } from 'src/composables/useVersusGame';
import { useGameStore } from 'src/stores/game-store';
import { CHARACTERS, getDefaultGif, getFireGif, getWinGif, getDieGif } from 'src/data/characters';
import { isSoundEnabled } from 'src/composables/useSoundEnabled';
import { getReplayUrl, warmReplayableImage, warmInBackground } from 'src/utils/replayableImage';
import type { Character } from 'src/types/Character';

// Track whether character bg music should be playing (battle active, not between rounds)
let bgMusicActive = false;

const router = useRouter();
const gameStore = useGameStore();

// Background canvas refs (for GIF first frame)
const playerBgCanvasRef = ref<HTMLCanvasElement | null>(null);
const aiBgCanvasRef = ref<HTMLCanvasElement | null>(null);

// Background image refs (for animated GIF)
const playerBgImgRef = ref<HTMLImageElement | null>(null);
const aiBgImgRef = ref<HTMLImageElement | null>(null);

// GIF playing state
const isPlayerGifPlaying = ref(false);
const isAiGifPlaying = ref(false);

// Timers for GIF animation (to prevent overlapping)
let playerGifTimer: ReturnType<typeof setTimeout> | null = null;
let aiGifTimer: ReturnType<typeof setTimeout> | null = null;

// Background GIF URLs
const playerBgUrl = ref('');
const aiBgUrl = ref('');

// 角色動畫狀態類型
type CharacterAnimationState = 'default' | 'fire' | 'win' | 'die';

// 玩家和 AI 的當前動畫狀態
const playerAnimState = ref<CharacterAnimationState>('default');
const aiAnimState = ref<CharacterAnimationState>('default');

// 角色 GIF URL
const playerCharGifUrl = ref('');
const aiCharGifUrl = ref('');

// 動畫計時器
let playerCharGifTimer: ReturnType<typeof setTimeout> | null = null;
let aiCharGifTimer: ReturnType<typeof setTimeout> | null = null;

// 角色 GIF 尺寸（響應式）
const characterGifSize = ref('80px');
const characterGifSizeNum = ref(80);

// 背景音樂 - 使用 Web Audio API 實現無縫循環
let audioContext: AudioContext | null = null;
let audioSource: AudioBufferSourceNode | null = null;
let gainNode: GainNode | null = null;
let currentAudioBuffer: AudioBuffer | null = null;
let shotSoundBuffer: AudioBuffer | null = null; // 發射音效緩衝區
let pkSoundBuffer: AudioBuffer | null = null; // PK 碰撞音效緩衝區
let readyGoSoundBuffer: AudioBuffer | null = null; // 倒數音效緩衝區
let popSoundBuffer: AudioBuffer | null = null; // 泡泡消失音效緩衝區
let endSoundBuffer: AudioBuffer | null = null; // 遊戲結束音效緩衝區
let winSoundBuffer: AudioBuffer | null = null; // 勝利音效緩衝區
let dieSoundBuffer: AudioBuffer | null = null; // 失敗音效緩衝區
const fireSoundBuffers = new Map<number, AudioBuffer>(); // Fire 音效緩衝區（按角色 ID）

/**
 * 根據角色 ID 獲取背景音樂路徑
 * @param characterId - 角色 ID (1-13)
 * @returns 音樂檔案路徑
 */
function getBgMusicPath(characterId: number): string {
  if (characterId >= 1 && characterId <= 4) {
    return '/audio/bg/1.mp3';
  } else if (characterId >= 5 && characterId <= 6) {
    return '/audio/bg/2.mp3';
  } else if (characterId >= 7 && characterId <= 8) {
    return '/audio/bg/3.mp3';
  } else if (characterId === 9 || characterId === 10 || characterId === 12) {
    return '/audio/bg/7.mp3';
  } else if (characterId === 11) {
    return '/audio/bg/4.mp3';
  } else if (characterId === 13) {
    return '/audio/bg/5.mp3';
  }
  return '/audio/bg/1.mp3'; // 預設音樂
}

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
    gainNode = audioContext.createGain();
    gainNode.gain.value = isSoundEnabled.value ? 0.5 : 0; // respect current setting
    gainNode.connect(audioContext.destination);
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

    const audioBuffer = await audioContext!.decodeAudioData(arrayBuffer);
    console.log(`🎵 音頻加載成功: ${url}`);
    return audioBuffer;
  } catch (error) {
    console.warn('⚠️ 音頻加載失敗:', error);
    return null;
  }
}

/**
 * 播放背景音樂（使用 Web Audio API 實現無縫循環）
 */
async function playBgMusic(): Promise<void> {
  if (!gameStore.currentOpponent) return;
  if (!isSoundEnabled.value) return;

  // 停止舊的音樂
  stopBgMusic();

  // 初始化 Audio Context
  initAudioContext();

  // 載入音頻
  const musicPath = getBgMusicPath(gameStore.currentOpponent.id);
  currentAudioBuffer = await loadAudioBuffer(musicPath);

  if (!currentAudioBuffer || !audioContext || !gainNode) {
    console.warn('⚠️ 音頻加載失敗，無法播放');
    return;
  }

  // 創建並啟動音頻源（循環播放）
  audioSource = audioContext.createBufferSource();
  audioSource.buffer = currentAudioBuffer;
  audioSource.loop = true; // Web Audio API 的 loop 是真正的無縫循環
  audioSource.connect(gainNode);
  audioSource.start(0);

  console.log(`🎵 開始播放背景音樂（Web Audio API）: ${musicPath}`);
}

/**
 * 停止背景音樂
 */
function stopBgMusic(): void {
  if (audioSource) {
    try {
      audioSource.stop();
      audioSource.disconnect();
      audioSource = null;
      console.log('🎵 停止背景音樂');
    } catch {
      // 音頻源可能已經停止，忽略錯誤
      audioSource = null;
    }
  }
}

/**
 * 播放發射音效（支持疊加播放）
 */
function playShotSound(): void {
  if (!isSoundEnabled.value) return;
  if (!shotSoundBuffer || !audioContext || !gainNode) {
    console.warn('⚠️ 音效未加載或 AudioContext 未初始化');
    return;
  }

  // 每次創建新的 source，支持音效疊加
  const source = audioContext.createBufferSource();
  source.buffer = shotSoundBuffer;
  source.connect(gainNode);
  source.start(0);
  // 不保存引用，播放完自動釋放
}

/**
 * 播放泡泡消失音效（支持疊加播放）
 */
function playPopSound(): void {
  if (!isSoundEnabled.value) return;
  if (!popSoundBuffer || !audioContext || !gainNode) {
    console.warn('⚠️ 泡泡消失音效未加載或 AudioContext 未初始化');
    return;
  }

  // 每次創建新的 source，支持音效疊加
  const source = audioContext.createBufferSource();
  source.buffer = popSoundBuffer;
  source.connect(gainNode);
  source.start(0);
  // 不保存引用，播放完自動釋放
}

/**
 * 播放 PK 碰撞音效
 */
function playPkSound(): void {
  if (!isSoundEnabled.value) return;
  if (!pkSoundBuffer || !audioContext || !gainNode) {
    console.warn('⚠️ PK 音效未加載或 AudioContext 未初始化');
    return;
  }

  // 創建音頻源節點
  const source = audioContext.createBufferSource();
  source.buffer = pkSoundBuffer;
  source.connect(gainNode);
  source.start(0);

  console.log('🔊 播放 PK 碰撞音效');
}

/**
 * 播放倒數音效
 */
function playReadyGoSound(): void {
  if (!isSoundEnabled.value) return;
  if (!readyGoSoundBuffer || !audioContext || !gainNode) {
    console.warn('⚠️ 倒數音效未加載或 AudioContext 未初始化');
    return;
  }

  // 創建音頻源節點
  const source = audioContext.createBufferSource();
  source.buffer = readyGoSoundBuffer;
  source.connect(gainNode);
  source.start(0);

  console.log('🔊 播放倒數音效 (Ready Go)');
}

/**
 * 播放角色 Fire 音效
 * @param characterId - 角色 ID (1-13)
 */
function playFireSound(characterId: number): void {
  if (!isSoundEnabled.value) return;
  if (!audioContext || !gainNode) {
    console.warn('⚠️ AudioContext 未初始化');
    return;
  }

  const fireBuffer = fireSoundBuffers.get(characterId);
  if (!fireBuffer) {
    console.warn(`⚠️ 角色 ${characterId} 的 Fire 音效未加載`);
    return;
  }

  // 創建音頻源節點
  const source = audioContext.createBufferSource();
  source.buffer = fireBuffer;
  source.connect(gainNode);
  source.start(0);

  console.log(`🔥 播放角色 ${characterId} Fire 音效`);
}

/**
 * 播放遊戲結束音效
 */
function playEndSound(): void {
  if (!isSoundEnabled.value) return;
  if (!endSoundBuffer || !audioContext || !gainNode) {
    console.warn('⚠️ 遊戲結束音效未加載或 AudioContext 未初始化');
    return;
  }

  const source = audioContext.createBufferSource();
  source.buffer = endSoundBuffer;
  source.connect(gainNode);
  source.start(0);

  console.log('🏁 播放遊戲結束音效');
}

/**
 * 播放勝利音效
 */
function playWinSound(): void {
  if (!isSoundEnabled.value) return;
  if (!winSoundBuffer || !audioContext || !gainNode) {
    console.warn('⚠️ 勝利音效未加載或 AudioContext 未初始化');
    return;
  }

  const source = audioContext.createBufferSource();
  source.buffer = winSoundBuffer;
  source.connect(gainNode);
  source.start(0);

  console.log('🎉 播放勝利音效');
}

/**
 * 播放失敗音效
 */
function playDieSound(): void {
  if (!isSoundEnabled.value) return;
  if (!dieSoundBuffer || !audioContext || !gainNode) {
    console.warn('⚠️ 失敗音效未加載或 AudioContext 未初始化');
    return;
  }

  const source = audioContext.createBufferSource();
  source.buffer = dieSoundBuffer;
  source.connect(gainNode);
  source.start(0);

  console.log('💀 播放失敗音效');
}

// Redirect to home if no character selected
if (!gameStore.playerCharacter || !gameStore.currentOpponent) {
  void router.replace('/');
}

/**
 * Draw GIF first frame on background canvas
 * @param isPlayer - true for player, false for AI
 */
function drawGifFirstFrame(isPlayer: boolean): void {
  const character = isPlayer ? gameStore.playerCharacter : gameStore.currentOpponent;
  const canvas = isPlayer ? playerBgCanvasRef.value : aiBgCanvasRef.value;

  console.log(`🔍 ${isPlayer ? 'Player' : 'AI'} bgGif value:`, character?.bgGif);

  if (!character?.bgGif || !canvas) {
    console.warn(`⚠️ ${isPlayer ? 'Player' : 'AI'} bgGif is empty or canvas not ready`);
    return;
  }

  const ctx = canvas.getContext('2d', { alpha: true });
  if (!ctx) return;

  // Set canvas size to match display
  const scale = window.devicePixelRatio || 1;
  canvas.width = 360 * scale;
  canvas.height = 740 * scale;
  ctx.scale(scale, scale);

  // Load GIF image
  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.onload = () => {
    // Clear canvas
    ctx.clearRect(0, 0, 360, 740);

    // Calculate clipping area (above red line: 740 - 174 = 566)
    const clipHeight = 566;

    // Save context
    ctx.save();

    // Create clipping path
    ctx.beginPath();
    ctx.rect(0, 0, 360, clipHeight);
    ctx.clip();

    // Calculate scaling to cover while maintaining aspect ratio
    const imageAspect = img.width / img.height;
    const clipAspect = 360 / clipHeight;

    let drawWidth: number;
    let drawHeight: number;
    let offsetX = 0;
    let offsetY = 0;

    if (imageAspect > clipAspect) {
      drawHeight = clipHeight;
      drawWidth = drawHeight * imageAspect;
      offsetX = (360 - drawWidth) / 2;
    } else {
      drawWidth = 360;
      drawHeight = drawWidth / imageAspect;
      offsetY = (clipHeight - drawHeight) / 2;
    }

    // Draw first frame
    ctx.drawImage(img, offsetX, offsetY, drawWidth, drawHeight);

    // Restore context
    ctx.restore();

    console.log(`🖼️ ${isPlayer ? 'Player' : 'AI'} GIF first frame drawn on canvas`);
  };

  img.onerror = () => {
    console.warn(`Failed to load ${isPlayer ? 'player' : 'AI'} background GIF`);
  };

  img.src = character.bgGif;
}

/**
 * Play background GIF animation temporarily when using a card
 * - Hides Canvas (static first frame)
 * - Shows animated GIF <img> for 8 seconds
 * - Then hides GIF and shows Canvas again
 * @param isPlayer - true for player, false for AI
 */
function replayBackgroundGif(isPlayer: boolean): void {
  const timestamp = Date.now();
  const caller = new Error().stack?.split('\n')[1]?.trim() || 'unknown';

  const character = isPlayer ? gameStore.playerCharacter : gameStore.currentOpponent;
  console.log(
    `🎬 [${timestamp}] replayBackgroundGif called for ${isPlayer ? 'Player' : 'AI'}`,
    '\n   bgGif:',
    character?.bgGif,
    '\n   Caller:',
    caller,
  );

  if (!character?.bgGif) {
    console.warn(
      `⚠️ [${timestamp}] ${isPlayer ? 'Player' : 'AI'} bgGif is empty, animation skipped`,
    );
    return;
  }

  const bgUrlRef = isPlayer ? playerBgUrl : aiBgUrl;
  const isPlayingRef = isPlayer ? isPlayerGifPlaying : isAiGifPlaying;
  const timerRef = isPlayer ? playerGifTimer : aiGifTimer;

  // Clear previous timer to prevent overlapping animations
  if (timerRef !== null) {
    clearTimeout(timerRef);
    console.log(`🎬 [${timestamp}] ${isPlayer ? 'Player' : 'AI'} previous timer cleared`);
  }

  // Restart the GIF from frame 1 (served from memory, no re-download)
  void getReplayUrl(character.bgGif, isPlayer ? 'player-bg' : 'ai-bg').then((url) => {
    bgUrlRef.value = url;
  });

  // Show animated GIF
  isPlayingRef.value = true;

  console.log(
    `🎬 [${timestamp}] ${isPlayer ? 'Player' : 'AI'} GIF animation started (isPlaying = true)`,
  );
  console.log(`🎬 [${timestamp}] Animation will end at: ${timestamp + 8000}`);

  // After 8 seconds, hide GIF and show canvas with first frame
  const timer = setTimeout(() => {
    const endTimestamp = Date.now();
    isPlayingRef.value = false;
    if (isPlayer) {
      playerGifTimer = null;
    } else {
      aiGifTimer = null;
    }
    console.log(
      `🎬 [${endTimestamp}] ${isPlayer ? 'Player' : 'AI'} returned to GIF first frame (isPlaying = false)`,
    );
  }, 5000);

  // Store timer reference
  if (isPlayer) {
    playerGifTimer = timer;
  } else {
    aiGifTimer = timer;
  }
}

/**
 * 播放角色動畫
 * @param isPlayer - true 為玩家，false 為 AI
 * @param animState - 動畫狀態
 * @param duration - 動畫持續時間（毫秒），0 表示永久
 */
function playCharacterAnimation(
  isPlayer: boolean,
  animState: CharacterAnimationState,
  duration: number = 0,
): void {
  const character = isPlayer ? gameStore.playerCharacter : gameStore.currentOpponent;
  if (!character) return;

  const currentState = isPlayer ? playerAnimState : aiAnimState;
  const charGifUrl = isPlayer ? playerCharGifUrl : aiCharGifUrl;
  const timerRef = isPlayer ? playerCharGifTimer : aiCharGifTimer;

  // 🟢 新增：如果當前正在播放 fire 動畫，且新動畫也是 fire，跳過重複調用
  if (currentState.value === 'fire' && animState === 'fire' && timerRef !== null) {
    console.log(`⚠️ ${isPlayer ? 'Player' : 'AI'} fire 動畫已在播放，跳過重複調用`);
    return;
  }

  // 清除舊計時器
  if (timerRef !== null) {
    clearTimeout(timerRef);
    if (isPlayer) {
      playerCharGifTimer = null;
    } else {
      aiCharGifTimer = null;
    }
  }

  // 載入對應的 GIF
  let gifUrl = '';
  switch (animState) {
    case 'default':
      gifUrl = getDefaultGif(character.id);
      break;
    case 'fire':
      gifUrl = getFireGif(character.id);
      // 播放 Fire 音效
      playFireSound(character.id);
      break;
    case 'win':
      gifUrl = getWinGif(character.id);
      break;
    case 'die':
      gifUrl = getDieGif(character.id);
      break;
  }

  if (!gifUrl) {
    console.warn(`⚠️ ${isPlayer ? 'Player' : 'AI'} ${animState}.gif not found`);
    return;
  }

  // 從第一格重新播放（從記憶體取得，不重新下載）
  const slot = isPlayer ? 'player-char' : 'ai-char';
  void getReplayUrl(gifUrl, slot).then((url) => {
    if (currentState.value === animState) charGifUrl.value = url;
  });
  currentState.value = animState;

  console.log(
    `🎭 ${isPlayer ? 'Player' : 'AI'} 播放動畫: ${animState}` +
      (duration > 0 ? ` (${duration}ms)` : ' (永久)'),
  );

  // 如果有持續時間，設定返回 default 的計時器
  if (duration > 0 && animState !== 'die') {
    const timer = setTimeout(() => {
      currentState.value = 'default';
      const defaultGif = getDefaultGif(character.id);
      void getReplayUrl(defaultGif, slot).then((url) => {
        if (currentState.value === 'default') charGifUrl.value = url;
      });
      console.log(`🎭 ${isPlayer ? 'Player' : 'AI'} 返回 default 狀態`);

      if (isPlayer) {
        playerCharGifTimer = null;
      } else {
        aiCharGifTimer = null;
      }
    }, duration);

    if (isPlayer) {
      playerCharGifTimer = timer;
    } else {
      aiCharGifTimer = timer;
    }
  }
}

// Call useVersusGame with replayBackgroundGif callback
// 鍵盤偵測：初始以 hover/pointer 媒體查詢判斷，鍵盤事件確認後更新
const hasKeyboard = ref(window.matchMedia('(hover: hover) and (pointer: fine)').matches);

function onKeyboardDetected(): void {
  if (!hasKeyboard.value) hasKeyboard.value = true;
}

const {
  playerCanvasRef,
  aiCanvasRef,
  gameContainerRef,
  playerCards,
  aiCards,
  playerIdleCountdown,
  startBattle,
  cleanup,
  calculateScale,
  pressPlayerKey,
  releasePlayerKey,
  shootPlayer,
  lowPerformance,
} = useVersusGame({
  onNextBattleReady: () => {
    // 新對手準備好，停止舊音樂，播放 VS 動畫
    bgMusicActive = false;
    stopBgMusic();
    playVsAnimation();
  },
  onReplayBackgroundGif: replayBackgroundGif, // Pass the function directly
  onPlayCharacterAnimation: (isPlayer, animState, duration = 0) => {
    playCharacterAnimation(isPlayer, animState, duration);
  },
  onPlayShotSound: playShotSound, // 發射音效回調
  onPlayPopSound: playPopSound, // 泡泡消失音效回調
  onGameEnd: playEndSound, // 遊戲結束音效回調
  onPlayerWin: playWinSound, // 玩家勝利音效回調
  onPlayerLose: playDieSound, // 玩家失敗音效回調
  isPaused: () => isMobileLandscape.value, // 手機轉成橫式時暫停
});

console.log('✅ useVersusGame called with replayBackgroundGif callback');

// Respond to global sound toggle while on this page
watch(isSoundEnabled, (enabled) => {
  if (gainNode) {
    gainNode.gain.value = enabled ? 0.5 : 0; // instantly mute/unmute all sounds via gainNode
  }
  if (!enabled) {
    stopBgMusic();
  } else if (bgMusicActive) {
    void playBgMusic();
  }
});

// Watch GIF playing state for debugging
watch(isPlayerGifPlaying, (newVal, oldVal) => {
  if (newVal !== oldVal) {
    console.log(
      `🔄 [${Date.now()}] isPlayerGifPlaying changed: ${oldVal} → ${newVal}`,
      newVal ? '(SHOWING GIF)' : '(SHOWING CANVAS)',
    );
  }
});

watch(isAiGifPlaying, (newVal, oldVal) => {
  if (newVal !== oldVal) {
    console.log(
      `🔄 [${Date.now()}] isAiGifPlaying changed: ${oldVal} → ${newVal}`,
      newVal ? '(SHOWING GIF)' : '(SHOWING CANVAS)',
    );
  }
});

// 計算響應式顯示尺寸 - 使用 ref 而非 computed 以便動態更新
const canvasDisplayWidth = ref('360px');
const canvasDisplayHeight = ref('520px');
const totalGameHeight = ref('560px');
const bottomAreaHeight = ref('122.25px'); // 紅線以下高度 (23.51% of 520px)
const bgGifDisplayHeight = ref('397.75px'); // 紅線以上高度 (76.486% of 520px)

// 敵方泡泡牆顯示尺寸（電腦版與玩家相同；手機版較小）
const aiCanvasDisplayWidth = ref('360px');
const aiCanvasDisplayHeight = ref('520px');
const aiBottomAreaHeight = ref('122.25px');
const aiBgGifDisplayHeight = ref('397.75px');
const aiCharacterGifSize = ref('80px');
// PK（VS）動畫頭像大小：手機放大
const vsAvatarClass = isMobileDevice
  ? 'h-[28cqw] w-[28cqw] border-[1cqw]'
  : 'h-[12cqw] w-[12cqw] border-[0.4cqw]';

// 卡牌大小：電腦版維持原尺寸；手機版依泡泡牆寬度等比縮小
// （以電腦版常見的泡泡牆寬 440px 為基準，太小時保留最低 0.3 倍以便辨識）
const CARD_BASE_BOARD_WIDTH = 440;
const cardScaleFor = (width: string): number =>
  isMobileDevice ? Math.max(0.3, Math.min(1, parseFloat(width) / CARD_BASE_BOARD_WIDTH)) : 1;
const playerCardScale = computed(() => cardScaleFor(canvasDisplayWidth.value));
const aiCardScale = computed(() => cardScaleFor(aiCanvasDisplayWidth.value));

// 手機：敵方泡泡牆兩側旋轉鍵的大小
const turnBtnStyle = ref<Record<string, string>>({});

function syncAiSizeToPlayer(): void {
  aiCanvasDisplayWidth.value = canvasDisplayWidth.value;
  aiCanvasDisplayHeight.value = canvasDisplayHeight.value;
  aiBottomAreaHeight.value = bottomAreaHeight.value;
  aiBgGifDisplayHeight.value = bgGifDisplayHeight.value;
  aiCharacterGifSize.value = characterGifSize.value;
}

// 手機／平板直式：上方大的玩家泡泡牆、下方小的敵方泡泡牆（左右夾旋轉鍵），底部發射鍵
const MOBILE_FIRE_H = 80; // 底部發射鍵高度（不含 safe-area）
const MOBILE_TAG_H = 26; // 每塊泡泡牆上方標籤高度
const MOBILE_GAP = 10;
const MOBILE_PLAYER_RATIO = 3; // 玩家泡泡牆至少是敵方的 3 倍（寬高各 3 倍）

function updateCanvasSizeMobile(vw: number, vh: number): void {
  const aspectRatio = 740 / 360;
  const availH = vh - MOBILE_FIRE_H - 2 * MOBILE_TAG_H - 4 * MOBILE_GAP;
  // 依 3:1 分配高度，玩家寬度不可超出螢幕
  let hp = (availH * MOBILE_PLAYER_RATIO) / (MOBILE_PLAYER_RATIO + 1);
  let wp = hp / aspectRatio;
  const maxW = vw - 2 * MOBILE_GAP;
  if (wp > maxW) {
    wp = maxW;
    hp = wp * aspectRatio;
  }
  // 敵方：剩餘高度，但不超過玩家的 1/3
  const he = Math.min(availH - hp, hp / MOBILE_PLAYER_RATIO);
  const we = he / aspectRatio;

  canvasDisplayWidth.value = `${wp}px`;
  canvasDisplayHeight.value = `${hp}px`;
  totalGameHeight.value = `${hp}px`;
  bottomAreaHeight.value = `${hp * 0.2351}px`;
  bgGifDisplayHeight.value = `${hp * 0.76486}px`;
  const gifSize = hp * 0.3;
  characterGifSize.value = `${gifSize}px`;
  characterGifSizeNum.value = gifSize;

  aiCanvasDisplayWidth.value = `${we}px`;
  aiCanvasDisplayHeight.value = `${he}px`;
  aiBottomAreaHeight.value = `${he * 0.2351}px`;
  aiBgGifDisplayHeight.value = `${he * 0.76486}px`;
  aiCharacterGifSize.value = `${he * 0.35}px`;

  // 旋轉鍵：圓形泡泡，直徑不超過敵方泡泡牆高度、兩側空間與 120px
  const sideW = (vw - we) / 2 - 2 * MOBILE_GAP;
  const btnD = Math.max(56, Math.min(he, 120, sideW));
  turnBtnStyle.value = { height: `${btnD}px`, width: `${btnD}px` };
}

function updateCanvasSize(): void {
  if (isMobileDevice) {
    // 用版面設計尺寸（已排除「電腦版網站」放大、雙指縮放、網址列等影響）
    updateCanvasSizeMobile(mobileViewport.value.width, mobileViewport.value.height);
    return;
  }
  const vw = window.innerWidth;
  const vh = window.innerHeight;

  // Canvas 原始尺寸（僅用於計算寬高比）
  const aspectRatio = 740 / 360; // 2.056

  // 計算基於寬度的尺寸 (40vw)
  const widthBasedWidth = vw * 0.4;
  const widthBasedHeight = widthBasedWidth * aspectRatio;

  // 計算基於高度的尺寸 (95vh 的 88.1%)
  const heightBasedHeight = vh * 0.95 * (740 / 840);
  const heightBasedWidth = heightBasedHeight / aspectRatio;

  // 選擇較小的尺寸（確保不超出螢幕，但可以放大）
  const finalWidth = Math.min(widthBasedWidth, heightBasedWidth);
  const finalHeight = Math.min(widthBasedHeight, heightBasedHeight);

  // 更新尺寸
  canvasDisplayWidth.value = `${finalWidth}px`;
  canvasDisplayHeight.value = `${finalHeight}px`;
  totalGameHeight.value = `${finalHeight}px`; // 移除 header 後，高度等於 canvas 高度
  bottomAreaHeight.value = `${finalHeight * 0.2351}px`; // 紅線以下高度 (174/740 = 0.2351)
  bgGifDisplayHeight.value = `${finalHeight * 0.76486}px`; // 紅線以上高度 (566/740 = 0.76486)

  // 角色 GIF 尺寸
  const gifSize = finalHeight * 0.35;
  characterGifSize.value = `${gifSize}px`;
  characterGifSizeNum.value = gifSize;

  // Debug log
  console.log('🎮 Canvas RWD 計算:', {
    viewport: `${vw}x${vh}`,
    widthBased: `${widthBasedWidth.toFixed(1)}x${widthBasedHeight.toFixed(1)}`,
    heightBased: `${heightBasedWidth.toFixed(1)}x${heightBasedHeight.toFixed(1)}`,
    final: `${finalWidth.toFixed(1)}x${finalHeight.toFixed(1)}`,
    canvasDisplayWidth: canvasDisplayWidth.value,
    canvasDisplayHeight: canvasDisplayHeight.value,
    characterGifSize: characterGifSize.value,
  });
  syncAiSizeToPlayer();
}

let backgroundWarmTimer: ReturnType<typeof setTimeout> | null = null;

// Prefetch a character's animations so replays are instant and never re-downloaded
function warmCharacterAnimations(character: Character | null): void {
  if (!character) return;
  warmReplayableImage(character.bgGif);
  for (const get of [getDefaultGif, getFireGif, getWinGif, getDieGif]) {
    warmReplayableImage(get(character.id));
  }
}

// Watch for opponent changes (when starting next battle)
watch(
  () => gameStore.currentOpponent,
  (newOpponent) => {
    warmCharacterAnimations(newOpponent);
    if (newOpponent?.bgGif) {
      // Update AI's background GIF URL
      aiBgUrl.value = newOpponent.bgGif;

      // Redraw AI's GIF first frame on canvas
      setTimeout(() => {
        drawGifFirstFrame(false);
      }, 100);
    }

    // 重置 AI 角色 GIF 為 default
    if (newOpponent) {
      setTimeout(() => {
        playCharacterAnimation(false, 'default', 0);
      }, 100);
    }
  },
);

// Watch for canvas size changes to redraw first frames
watch([canvasDisplayWidth, canvasDisplayHeight], () => {
  setTimeout(() => {
    drawGifFirstFrame(true);
    drawGifFirstFrame(false);
  }, 50);
});

// Dynamic background and images
const opponentBg = computed(() => gameStore.currentOpponent?.gameBg ?? '');
const playerImage = computed(() => gameStore.playerCharacter?.image ?? '');
const opponentImage = computed(() => gameStore.currentOpponent?.image ?? '');
const playerBgBottom = computed(() => {
  const bgBottom = gameStore.playerCharacter?.bgBottom ?? '';
  console.log('🔍 Player bgBottom:', bgBottom);
  return bgBottom;
});
const aiBgBottom = computed(() => {
  const bgBottom = gameStore.currentOpponent?.bgBottom ?? '';
  console.log('🔍 AI bgBottom:', bgBottom);
  return bgBottom;
});

// 玩家欄位期望 right；若角色為 left 則鏡像
const playerGifFlipped = computed(() => gameStore.playerCharacter?.facing === 'left');
// 對手欄位期望 left；若角色為 right 則鏡像
const aiGifFlipped = computed(() => gameStore.currentOpponent?.facing === 'right');

// VS Animation state
const showVsAnimation = ref(true);
const showVsText = ref(false);

// Countdown state
const showCountdown = ref(false);
const countdownNumber = ref(3);

function playVsAnimation(): void {
  showVsAnimation.value = true;
  showVsText.value = false;
  showCountdown.value = false;

  // 600ms: 碰撞時刻，播放 PK 音效
  setTimeout(() => {
    playPkSound();
  }, 600);

  // 650ms: 碰撞後顯示 VS 文字 (動畫 60% 碰撞點 = 600ms)
  setTimeout(() => {
    showVsText.value = true;
  }, 650);

  // 3s: VS 動畫結束，開始倒數
  setTimeout(() => {
    showVsAnimation.value = false;
    showCountdown.value = true;
    countdownNumber.value = 3;

    // 1s 後播放 ready-go.wav
    setTimeout(() => {
      playReadyGoSound();
    }, 1000);

    // 倒數 3 → 2 → 1
    setTimeout(() => {
      countdownNumber.value = 2;
    }, 1000);

    setTimeout(() => {
      countdownNumber.value = 1;
    }, 2000);

    // 3s 後 (6s 總時長): 開始遊戲並播放背景音樂
    setTimeout(() => {
      showCountdown.value = false;
      startBattle();
      bgMusicActive = true;
      void playBgMusic();
    }, 3000);
  }, 3000);
}

function handleResize(): void {
  calculateScale();
  updateCanvasSize();
}

// 手機：設計尺寸改變（網址列、轉向、電腦版模式切換）時重算泡泡牆大小
watch(mobileViewport, () => {
  if (isMobileDevice) updateCanvasSize();
});

onMounted(() => {
  calculateScale();
  updateCanvasSize();
  window.addEventListener('resize', handleResize);
  window.addEventListener('keydown', onKeyboardDetected);

  warmCharacterAnimations(gameStore.playerCharacter);
  warmCharacterAnimations(gameStore.currentOpponent);
  // Once the current battle's assets are in, quietly fetch the other opponents for later battles
  backgroundWarmTimer = setTimeout(() => {
    warmInBackground(
      CHARACTERS.flatMap((c) => [
        getDefaultGif(c.id),
        c.bgGif,
        getFireGif(c.id),
        getWinGif(c.id),
        getDieGif(c.id),
      ]),
    );
  }, 4000);

  // Initialize background GIF URLs
  if (gameStore.playerCharacter?.bgGif) {
    playerBgUrl.value = gameStore.playerCharacter.bgGif;
  }
  if (gameStore.currentOpponent?.bgGif) {
    aiBgUrl.value = gameStore.currentOpponent.bgGif;
  }

  // Debug bgBottom URLs
  console.log('🎮 Canvas sizes:', {
    canvasDisplayWidth: canvasDisplayWidth.value,
    canvasDisplayHeight: canvasDisplayHeight.value,
    bottomAreaHeight: bottomAreaHeight.value,
  });
  console.log('🖼️ Player bgBottom URL:', gameStore.playerCharacter?.bgBottom);
  console.log('🖼️ AI bgBottom URL:', gameStore.currentOpponent?.bgBottom);

  // Draw GIF first frames on background canvases after a short delay
  setTimeout(() => {
    drawGifFirstFrame(true); // Player
    drawGifFirstFrame(false); // AI
  }, 100);

  // 初始化角色 GIF 為 default 狀態
  if (gameStore.playerCharacter) {
    playCharacterAnimation(true, 'default', 0);
  }
  if (gameStore.currentOpponent) {
    playCharacterAnimation(false, 'default', 0);
  }

  // 預加載發射音效
  void (async () => {
    shotSoundBuffer = await loadAudioBuffer('/audio/push.mp3');
    if (!shotSoundBuffer) {
      console.warn('⚠️ 發射音效加載失敗');
    }
  })();

  // 預加載泡泡消失音效
  void (async () => {
    popSoundBuffer = await loadAudioBuffer('/audio/pop.mp3');
    if (!popSoundBuffer) {
      console.warn('⚠️ 泡泡消失音效加載失敗');
    }
  })();

  // 預加載 PK 音效
  void (async () => {
    pkSoundBuffer = await loadAudioBuffer('/audio/pk.mp3');
    if (!pkSoundBuffer) {
      console.warn('⚠️ PK 音效加載失敗');
    }
  })();

  // 預加載倒數音效
  void (async () => {
    readyGoSoundBuffer = await loadAudioBuffer('/audio/ready-go.wav');
    if (!readyGoSoundBuffer) {
      console.warn('⚠️ 倒數音效加載失敗');
    }
  })();

  // 預加載所有角色的 Fire 音效 (1-13)
  void (async () => {
    for (let i = 1; i <= 13; i++) {
      const buffer = await loadAudioBuffer(`/audio/fire/${i}.mp3`);
      if (buffer) {
        fireSoundBuffers.set(i, buffer);
      } else {
        console.warn(`⚠️ 角色 ${i} Fire 音效加載失敗`);
      }
    }
    console.log(`🔥 已預加載 ${fireSoundBuffers.size} 個角色 Fire 音效`);
  })();

  // 預加載遊戲結束音效
  void (async () => {
    endSoundBuffer = await loadAudioBuffer('/audio/end.mp3');
    if (!endSoundBuffer) {
      console.warn('⚠️ 遊戲結束音效加載失敗');
    }
  })();

  // 預加載勝利音效
  void (async () => {
    winSoundBuffer = await loadAudioBuffer('/audio/win.mp3');
    if (!winSoundBuffer) {
      console.warn('⚠️ 勝利音效加載失敗');
    }
  })();

  // 預加載失敗音效
  void (async () => {
    dieSoundBuffer = await loadAudioBuffer('/audio/die.mp3');
    if (!dieSoundBuffer) {
      console.warn('⚠️ 失敗音效加載失敗');
    }
  })();

  playVsAnimation();
});

onUnmounted(() => {
  if (backgroundWarmTimer) clearTimeout(backgroundWarmTimer);
  bgMusicActive = false;
  cleanup();
  window.removeEventListener('resize', handleResize);
  window.removeEventListener('keydown', onKeyboardDetected);

  // Clear GIF animation timers
  if (playerGifTimer !== null) {
    clearTimeout(playerGifTimer);
  }
  if (aiGifTimer !== null) {
    clearTimeout(aiGifTimer);
  }

  // 清除角色 GIF 計時器
  if (playerCharGifTimer !== null) {
    clearTimeout(playerCharGifTimer);
  }
  if (aiCharGifTimer !== null) {
    clearTimeout(aiCharGifTimer);
  }

  // 停止背景音樂並清理 Audio Context
  stopBgMusic();
  if (audioContext) {
    audioContext.close().catch(() => {
      // 忽略關閉錯誤
    });
    audioContext = null;
  }
});
</script>

<style scoped>
/* ===== 手機／平板直式版面 ===== */
.mobile-game-area {
  position: absolute;
  inset: 0 0 calc(80px + env(safe-area-inset-bottom)) 0;
  justify-content: center;
}

.mobile-board-grid {
  /* 按鍵大小以容器寬度計算（vw 在「電腦版網站」模式下會以 980px 計，太大） */
  container-type: inline-size;
  display: grid;
  width: 100%;
  grid-template-columns: 1fr auto 1fr;
  grid-template-areas:
    'player player player'
    'left ai right';
  justify-items: center;
  align-items: center;
  row-gap: 36px;
  column-gap: 10px;
  padding: 28px 10px 0;
}

.board-tag {
  position: absolute;
  bottom: calc(100% + 4px);
  left: 0;
  z-index: 30;
  display: flex;
  align-items: center;
  gap: 6px;
  max-width: 160%;
  padding: 2px 10px;
  border: 2px solid #fff;
  border-radius: 999px;
  color: #fff;
  font-size: 13px;
  font-weight: 900;
  line-height: 1.3;
  white-space: nowrap;
  box-shadow: 0 2px 6px rgba(0, 0, 0, 0.25);
}

.board-tag--player {
  background: linear-gradient(180deg, #a3adf0, #6f7bd6);
}

.board-tag--enemy {
  /* 敵方泡泡牆很窄：標籤置中、不限寬度，名字才不會被截斷 */
  left: 50%;
  max-width: none;
  transform: translateX(-50%);
  background: linear-gradient(180deg, #f28b8b, #d9534f);
}

.board-tag__name {
  overflow: hidden;
  text-overflow: ellipsis;
  font-weight: 700;
  opacity: 0.9;
}

/* ===== 泡泡玻璃（液態玻璃）按鈕 =====
   半透明 + 背景模糊 + 左上高光 + 邊緣彩虹光暈（肥皂泡），配合主色 #838fe0 */
.glass-bubble {
  position: relative;
  isolation: isolate;
  overflow: hidden;
  border: 1.5px solid rgba(255, 255, 255, 0.75);
  background: radial-gradient(
    120% 120% at 30% 22%,
    rgba(255, 255, 255, 0.5) 0%,
    rgba(255, 255, 255, 0.08) 38%,
    rgba(131, 143, 224, 0.28) 70%,
    rgba(111, 123, 214, 0.55) 100%
  );
  box-shadow:
    inset 0 0 16px rgba(255, 255, 255, 0.45),
    inset -6px -10px 20px rgba(98, 108, 214, 0.45),
    inset 6px 8px 14px rgba(255, 255, 255, 0.3),
    0 8px 20px rgba(30, 28, 90, 0.35);
  backdrop-filter: blur(6px) saturate(170%);
  -webkit-backdrop-filter: blur(6px) saturate(170%);
}

/* 左上角的鏡面高光 */
.glass-bubble::before {
  content: '';
  position: absolute;
  z-index: 1;
  top: 9%;
  left: 16%;
  width: 42%;
  height: 24%;
  border-radius: 50%;
  background: radial-gradient(closest-side, rgba(255, 255, 255, 0.95), rgba(255, 255, 255, 0));
  transform: rotate(-24deg);
  pointer-events: none;
}

/* 邊緣的彩虹薄膜光暈 */
.glass-bubble::after {
  content: '';
  position: absolute;
  z-index: 0;
  inset: 0;
  border-radius: inherit;
  padding: 4px;
  background: conic-gradient(
    from 210deg,
    rgba(255, 160, 210, 0.55),
    rgba(150, 225, 255, 0.55),
    rgba(255, 245, 160, 0.45),
    rgba(190, 155, 255, 0.55),
    rgba(255, 160, 210, 0.55)
  );
  -webkit-mask:
    linear-gradient(#000 0 0) content-box,
    linear-gradient(#000 0 0);
  -webkit-mask-composite: xor;
  mask-composite: exclude;
  opacity: 0.8;
  pointer-events: none;
}

/* 低效能裝置：不做背景模糊，改用較不透明的底色 */
.glass-bubble--lite {
  backdrop-filter: none;
  -webkit-backdrop-filter: none;
  background: radial-gradient(
    120% 120% at 30% 22%,
    rgba(255, 255, 255, 0.55) 0%,
    rgba(180, 188, 245, 0.55) 40%,
    rgba(111, 123, 214, 0.85) 100%
  );
}

/* 按下：像泡泡被壓扁再彈回 */
@keyframes bubble-squish {
  0% {
    transform: scale(1, 1);
  }
  35% {
    transform: scale(1.08, 0.88);
  }
  65% {
    transform: scale(0.95, 1.05);
  }
  100% {
    transform: scale(1, 1);
  }
}

.mobile-turn-btn {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 2px;
  border-radius: 50%;
  color: #fff;
  text-shadow: 0 1px 3px rgba(50, 48, 124, 0.6);
  touch-action: none;
  user-select: none;
  -webkit-user-select: none;
  -webkit-touch-callout: none;
  transition: filter 0.1s;
}

.mobile-turn-btn > * {
  position: relative;
  z-index: 2;
}

.mobile-turn-btn:active {
  filter: brightness(1.12);
  animation: bubble-squish 0.35s ease-out;
}

.mobile-turn-btn__icon {
  font-size: clamp(24px, 8cqw, 40px);
}

.mobile-turn-btn__label {
  font-size: clamp(11px, 3.2cqw, 16px);
  font-weight: 900;
  letter-spacing: 2px;
}

.mobile-fire-btn {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  z-index: 30;
  display: flex;
  height: calc(80px + env(safe-area-inset-bottom));
  padding: 6px 10px calc(8px + env(safe-area-inset-bottom));
  background: transparent;
  touch-action: none;
  user-select: none;
  -webkit-user-select: none;
  -webkit-touch-callout: none;
}

.mobile-fire-btn__glass {
  display: flex;
  flex: 1;
  align-items: center;
  justify-content: center;
  border-radius: 999px;
  transition: filter 0.1s;
}

.mobile-fire-btn:active .mobile-fire-btn__glass {
  filter: brightness(1.12);
  animation: bubble-squish 0.3s ease-out;
}

.mobile-fire-btn__text {
  position: relative;
  z-index: 2;
  padding-left: 12px; /* 抵銷字距，讓文字視覺置中 */
  color: #fff;
  font-size: 28px;
  font-weight: 900;
  letter-spacing: 12px;
  text-shadow:
    0 2px 4px rgba(50, 48, 124, 0.55),
    0 0 12px rgba(255, 255, 255, 0.35);
}

/* 膠囊裡慢慢往上冒的小氣泡 */
.mobile-fire-btn__fizz {
  position: absolute;
  inset: 0;
  z-index: 1;
  pointer-events: none;
}

.mobile-fire-btn__fizz i {
  position: absolute;
  bottom: -14px;
  width: 10px;
  height: 10px;
  border: 1px solid rgba(255, 255, 255, 0.8);
  border-radius: 50%;
  background: radial-gradient(
    circle at 30% 30%,
    rgba(255, 255, 255, 0.9),
    rgba(255, 255, 255, 0.1) 60%
  );
  animation: fizz-rise 3.2s linear infinite;
}

.mobile-fire-btn__fizz i:nth-child(1) {
  left: 12%;
}
.mobile-fire-btn__fizz i:nth-child(2) {
  left: 30%;
  width: 7px;
  height: 7px;
  animation-delay: 1.1s;
}
.mobile-fire-btn__fizz i:nth-child(3) {
  left: 72%;
  animation-delay: 0.5s;
}
.mobile-fire-btn__fizz i:nth-child(4) {
  left: 88%;
  width: 6px;
  height: 6px;
  animation-delay: 2s;
}

@keyframes fizz-rise {
  0% {
    transform: translateY(0);
    opacity: 0;
  }
  15% {
    opacity: 1;
  }
  100% {
    transform: translateY(-80px);
    opacity: 0;
  }
}

@media (prefers-reduced-motion: reduce) {
  .mobile-fire-btn__fizz {
    display: none;
  }
  .mobile-turn-btn:active,
  .mobile-fire-btn:active .mobile-fire-btn__glass {
    animation: none;
  }
}

/* VS avatar entry animations */
.player-avatar {
  animation: slide-from-left 1s ease-out forwards;
}
.opponent-avatar {
  animation: slide-from-right 1s ease-out forwards;
}

@keyframes slide-from-left {
  0% {
    transform: translateX(-50cqw);
    opacity: 0;
  }
  60% {
    transform: translateX(5cqw);
    opacity: 1;
  }
  80% {
    transform: translateX(-2cqw);
  }
  100% {
    transform: translateX(0);
  }
}

@keyframes slide-from-right {
  0% {
    transform: translateX(50cqw);
    opacity: 0;
  }
  60% {
    transform: translateX(-5cqw);
    opacity: 1;
  }
  80% {
    transform: translateX(2cqw);
  }
  100% {
    transform: translateX(0);
  }
}

/* VS text pop */
.vs-text {
  opacity: 0;
  transform: scale(0);
}
.vs-text.show {
  animation: vs-pop 0.5s cubic-bezier(0.34, 1.56, 0.64, 1) forwards;
}

@keyframes vs-pop {
  0% {
    opacity: 0;
    transform: scale(0);
  }
  50% {
    transform: scale(1.3);
  }
  100% {
    opacity: 1;
    transform: scale(1);
  }
}

@keyframes countdown-pop {
  0% {
    opacity: 0;
    transform: scale(0.5);
  }
  20% {
    opacity: 1;
    transform: scale(1.2);
  }
  40% {
    transform: scale(1);
  }
  100% {
    opacity: 1;
    transform: scale(1);
  }
}

/* Particle effects */
:deep(.particle) {
  pointer-events: none;
  position: absolute;
  border-radius: 50%;
  animation: particle-explode 0.6s ease-out forwards;
}

@keyframes particle-explode {
  to {
    transform: translate(var(--dx), var(--dy)) scale(0);
    opacity: 0;
  }
}

/* Idle countdown bubble tail */
.idle-countdown-bubble::after {
  content: '';
  position: absolute;
  bottom: -8px;
  left: 14px;
  border-left: 6px solid transparent;
  border-right: 6px solid transparent;
  border-top: 8px solid white;
}

@keyframes bubble-pulse {
  0% {
    transform: scale(0.6);
    opacity: 0;
  }
  70% {
    transform: scale(1.1);
  }
  100% {
    transform: scale(1);
    opacity: 1;
  }
}
</style>
