// Module-level singletons — one instance across the app
import { isSoundEnabled } from './useSoundEnabled';
import { getAudioBytesCopy } from 'src/utils/audioCache';

export { isSoundEnabled }; // re-export for MainLayout

let audioContext: AudioContext | null = null;
const audioBuffers = new Map<string, AudioBuffer>(); // cache by src URL
let audioSource: AudioBufferSourceNode | null = null;
let gainNode: GainNode | null = null;
let isPlaying = false;
let currentVolume = 0.5;
let currentSrc = '/audio/bg.mp3';
let playingSrc = ''; // src of the currently playing source node

// Cancellation token: incremented by stopBgMusic/disableMusic to cancel
// any in-flight ensureReady().then() callbacks.
let playRequestId = 0;

async function ensureReady(src: string): Promise<void> {
  if (!audioContext) {
    audioContext = new AudioContext();
    gainNode = audioContext.createGain();
    gainNode.connect(audioContext.destination);
  }

  if (audioContext.state === 'suspended') {
    await audioContext.resume();
  }

  if (!audioBuffers.has(src)) {
    const arrayBuffer = await getAudioBytesCopy(src); // 預載時已下載，這裡直接取用
    const buffer = await audioContext.decodeAudioData(arrayBuffer);
    audioBuffers.set(src, buffer);
  }
}

export function playBgMusic(volume: number, src = '/audio/bg.mp3'): void {
  currentVolume = volume; // always remember target volume
  currentSrc = src; // always remember target src
  if (!isSoundEnabled.value) return; // respect user preference

  if (isPlaying) {
    if (playingSrc === src) {
      setVolume(volume); // same track, just adjust volume
      return;
    }
    stopBgMusic(); // different track — stop before starting new one
  }

  const requestId = ++playRequestId; // capture token for this play request

  void ensureReady(src).then(() => {
    if (requestId !== playRequestId) return; // superseded by stop or newer play
    if (!isSoundEnabled.value) return;
    if (!audioContext || !gainNode) return;
    const buffer = audioBuffers.get(src);
    if (!buffer) return;

    audioSource = audioContext.createBufferSource();
    audioSource.buffer = buffer;
    audioSource.loop = true;
    audioSource.connect(gainNode);
    gainNode.gain.value = currentVolume;
    audioSource.start();
    isPlaying = true;
    playingSrc = src;
  });
}

export function stopBgMusic(): void {
  playRequestId++; // cancel any pending ensureReady callback
  if (audioSource) {
    audioSource.stop();
    audioSource.disconnect();
    audioSource = null;
  }
  isPlaying = false;
  playingSrc = '';
}

export function setVolume(volume: number): void {
  if (gainNode) {
    gainNode.gain.value = volume;
  }
}

export function clearBgMusic(): void {
  currentSrc = ''; // no bg music for current route — enableMusic won't restart anything
  stopBgMusic();
}

export function enableMusic(): void {
  isSoundEnabled.value = true;
  if (currentSrc) {
    playBgMusic(currentVolume, currentSrc);
  }
}

export function disableMusic(): void {
  isSoundEnabled.value = false;
  stopBgMusic();
}

export function cleanupBgMusic(): void {
  stopBgMusic();
  if (audioContext) {
    void audioContext.close();
    audioContext = null;
  }
  audioBuffers.clear();
  gainNode = null;
}
