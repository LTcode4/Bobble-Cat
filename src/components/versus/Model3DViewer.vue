<template>
  <div ref="containerRef" class="relative h-full overflow-hidden" />
</template>

<script setup lang="ts">
import { ref, onMounted, onUnmounted, watch } from 'vue';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';

const props = defineProps<{
  modelPath: string; // Path to GLB file (e.g., '/3Dmodel/1.glb')
}>();

const containerRef = ref<HTMLDivElement | null>(null);

let scene: THREE.Scene | null = null;
let camera: THREE.PerspectiveCamera | null = null;
let renderer: THREE.WebGLRenderer | null = null;
let model: THREE.Group | null = null;
let animationFrameId: number;
let isSceneInitialized = false;
let resizeObserver: ResizeObserver | null = null;

function initScene(): void {
  if (!containerRef.value) return;

  // Scene
  scene = new THREE.Scene();
  scene.background = null; // Transparent background

  // Camera
  camera = new THREE.PerspectiveCamera(
    45,
    containerRef.value.clientWidth / containerRef.value.clientHeight,
    0.1,
    1000,
  );
  camera.position.set(0, 1, 3);
  camera.lookAt(0, 0, 0);

  // Renderer
  renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
  renderer.setSize(containerRef.value.clientWidth, containerRef.value.clientHeight);
  renderer.setPixelRatio(window.devicePixelRatio);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.5;
  containerRef.value.appendChild(renderer.domElement);

  // Lights - 增強光照
  // 環境光（模擬天空散射光）
  const ambientLight = new THREE.AmbientLight(0xffffff, 1.2);
  scene.add(ambientLight);

  // 半球光（模擬天空和地面反射光）
  const hemisphereLight = new THREE.HemisphereLight(0xffffff, 0x444444, 1.0);
  hemisphereLight.position.set(0, 20, 0);
  scene.add(hemisphereLight);

  // 主光源（從右前方照射）
  const mainLight = new THREE.DirectionalLight(0xffffff, 1.5);
  mainLight.position.set(5, 8, 5);
  mainLight.castShadow = true;
  mainLight.shadow.mapSize.width = 2048;
  mainLight.shadow.mapSize.height = 2048;
  scene.add(mainLight);

  // 補光（從左側照射，減少陰影）
  const fillLight = new THREE.DirectionalLight(0xffffff, 0.8);
  fillLight.position.set(-5, 3, 3);
  scene.add(fillLight);

  // 背光（從後方照射，增加輪廓感）
  const backLight = new THREE.DirectionalLight(0xffffff, 0.6);
  backLight.position.set(0, 3, -5);
  scene.add(backLight);

  isSceneInitialized = true;

  // Start animation loop
  animate();
}

function loadModel(path: string): void {
  if (!isSceneInitialized || !scene) {
    console.warn('Scene not initialized yet');
    return;
  }

  // Remove previous model
  if (model) {
    scene.remove(model);
    model = null;
  }

  const dracoLoader = new DRACOLoader();
  dracoLoader.setDecoderPath('/draco/');
  const loader = new GLTFLoader();
  loader.setDRACOLoader(dracoLoader);
  loader.load(
    path,
    (gltf: { scene: THREE.Group }) => {
      if (!scene) return;
      model = gltf.scene;

      // Center and scale model
      const box = new THREE.Box3().setFromObject(model);
      const center = box.getCenter(new THREE.Vector3());
      const size = box.getSize(new THREE.Vector3());

      // Move model to center
      model.position.sub(center);

      // Scale to fit
      const maxDim = Math.max(size.x, size.y, size.z);
      const scale = 1.5 / maxDim;
      model.scale.multiplyScalar(scale);

      // Enable shadows
      model.traverse((child: THREE.Object3D) => {
        if ((child as THREE.Mesh).isMesh) {
          child.castShadow = true;
          child.receiveShadow = true;
        }
      });

      scene.add(model);
    },
    undefined,
    (error: unknown) => {
      console.error('Error loading model:', error);
    },
  );
}

function animate(): void {
  animationFrameId = requestAnimationFrame(animate);

  // Rotate model left to right (oscillating)
  if (model) {
    const time = Date.now() * 0.0005;
    model.rotation.y = Math.sin(time) * 0.5; // Oscillate between -0.5 and 0.5 radians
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
}

// Watch for model path changes
watch(
  () => props.modelPath,
  (newPath) => {
    if (newPath && isSceneInitialized) {
      loadModel(newPath);
    }
  },
);

onMounted(() => {
  if (!containerRef.value) return;

  let initialized = false;

  const initWhenReady = () => {
    initScene();
    if (props.modelPath) {
      setTimeout(() => loadModel(props.modelPath), 0);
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
  resizeObserver?.disconnect();
  resizeObserver = null;
  if (animationFrameId) {
    cancelAnimationFrame(animationFrameId);
  }
  if (renderer) {
    renderer.dispose();
    if (containerRef.value && renderer.domElement) {
      containerRef.value.removeChild(renderer.domElement);
    }
  }
});
</script>
