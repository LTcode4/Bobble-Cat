<template>
  <div ref="containerRef" class="relative h-full overflow-hidden" />
</template>

<script setup lang="ts">
import { ref, onMounted, onUnmounted, watch } from 'vue';
import * as THREE from 'three';
import {
  createCatParticles,
  sizeCatParticles,
  disposeCatParticles,
  type CatParticles,
} from 'src/utils/catParticles';

const props = defineProps<{
  characterId: number; // 角色 ID (1-13)
}>();

// Baked particle data per character (~270KB each), fetched only when that cat is shown
const CAT_DATA = import.meta.glob<string>('/src/assets/cats/*.bin', {
  query: '?url',
  import: 'default',
});
const bufferCache = new Map<number, Promise<ArrayBuffer>>();

function loadCatBuffer(id: number): Promise<ArrayBuffer> {
  let pending = bufferCache.get(id);
  if (!pending) {
    const loader = CAT_DATA[`/src/assets/cats/${id}.bin`];
    if (!loader) return Promise.reject(new Error(`No particle data for cat ${id}`));
    pending = loader().then((url) => fetch(url).then((res) => res.arrayBuffer()));
    pending.catch(() => bufferCache.delete(id));
    bufferCache.set(id, pending);
  }
  return pending;
}

const ASSEMBLE_MS = 1100; // particles fly in and form the cat

const containerRef = ref<HTMLDivElement | null>(null);

let scene: THREE.Scene | null = null;
let camera: THREE.PerspectiveCamera | null = null;
let renderer: THREE.WebGLRenderer | null = null;
let model: THREE.Group | null = null; // wrapper that rotates
let cat: CatParticles | null = null;
let modelScale = 1;
let assembleStart = 0;
let loadToken = 0;
let animationFrameId: number;
let isSceneInitialized = false;
let resizeObserver: ResizeObserver | null = null;

function initScene(): void {
  if (!containerRef.value) return;

  scene = new THREE.Scene();
  scene.background = null; // Transparent background

  camera = new THREE.PerspectiveCamera(
    45,
    containerRef.value.clientWidth / containerRef.value.clientHeight,
    0.1,
    1000,
  );
  camera.position.set(0, 1, 3);
  camera.lookAt(0, 0, 0);

  renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
  renderer.setSize(containerRef.value.clientWidth, containerRef.value.clientHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  // Same tone mapping the original model renders used, so particle colors match them
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.5;
  containerRef.value.appendChild(renderer.domElement);

  isSceneInitialized = true;
  animate();
}

function updateParticleSize(): void {
  if (!cat || !camera || !renderer) return;
  const height = renderer.domElement.height; // device pixels
  sizeCatParticles(cat, camera, modelScale, height, 1.85);
}

function removeCurrentCat(): void {
  if (model && scene) scene.remove(model);
  if (cat) disposeCatParticles(cat);
  model = null;
  cat = null;
}

async function loadModel(characterId: number): Promise<void> {
  if (!isSceneInitialized || !scene) return;
  const token = ++loadToken;

  let buffer: ArrayBuffer;
  try {
    buffer = await loadCatBuffer(characterId);
  } catch (error) {
    console.error('Error loading cat particles:', error);
    return;
  }
  // A newer selection (or unmount) happened while loading
  if (token !== loadToken || !scene) return;

  removeCurrentCat();
  cat = createCatParticles(buffer);

  // Center and scale to fit; the wrapper rotates around the cat's center
  const box = cat.points.geometry.boundingBox!;
  const center = box.getCenter(new THREE.Vector3());
  const size = box.getSize(new THREE.Vector3());
  cat.points.position.sub(center);
  modelScale = 1.5 / Math.max(size.x, size.y, size.z);

  model = new THREE.Group();
  model.add(cat.points);
  model.scale.setScalar(modelScale);
  scene.add(model);

  updateParticleSize();
  cat.material.uniforms.uProgress!.value = 0;
  assembleStart = performance.now();
}

function animate(): void {
  animationFrameId = requestAnimationFrame(animate);
  const now = performance.now();

  if (model) {
    // Gentle left-right sway
    model.rotation.y = Math.sin(now * 0.0005) * 0.5;
  }
  if (cat) {
    cat.material.uniforms.uTime!.value = now / 1000;
    cat.material.uniforms.uProgress!.value = Math.min(1, (now - assembleStart) / ASSEMBLE_MS);
  }

  if (renderer && scene && camera) {
    renderer.render(scene, camera);
  }
}

function handleResize(): void {
  if (!containerRef.value || !camera || !renderer) return;

  const width = containerRef.value.clientWidth;
  const height = containerRef.value.clientHeight;

  camera.aspect = width / height;
  camera.updateProjectionMatrix();
  renderer.setSize(width, height);
  updateParticleSize();
}

watch(
  () => props.characterId,
  (newId) => {
    if (newId && isSceneInitialized) {
      void loadModel(newId);
    }
  },
);

onMounted(() => {
  if (!containerRef.value) return;

  let initialized = false;

  const initWhenReady = (): void => {
    initScene();
    if (props.characterId) {
      setTimeout(() => void loadModel(props.characterId), 0);
    }
    initialized = true;
  };

  // 持續監聽容器尺寸變化（初始化 + Transition 動畫完成後的尺寸更新）
  resizeObserver = new ResizeObserver((entries) => {
    const rect = entries[0]?.contentRect;
    if (!rect || rect.width === 0 || rect.height === 0) return;

    if (!initialized) {
      initWhenReady();
    } else {
      handleResize();
    }
  });
  resizeObserver.observe(containerRef.value);

  // 若容器已有尺寸，直接初始化（ResizeObserver 可能不會立即觸發）
  if (containerRef.value.clientWidth > 0 && containerRef.value.clientHeight > 0) {
    initWhenReady();
  }
});

onUnmounted(() => {
  loadToken++; // cancel any in-flight load
  resizeObserver?.disconnect();
  resizeObserver = null;
  if (animationFrameId) {
    cancelAnimationFrame(animationFrameId);
  }
  removeCurrentCat();
  if (renderer) {
    renderer.dispose();
    if (containerRef.value && renderer.domElement) {
      containerRef.value.removeChild(renderer.domElement);
    }
  }
});
</script>
