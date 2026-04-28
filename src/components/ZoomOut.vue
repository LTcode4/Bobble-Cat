<template>
  <div :class="{ btn: isAnimating }" @click="click()">
    <slot />
  </div>
</template>

<script setup lang="ts">
import { ref, watch } from 'vue';
import { useRoute } from 'vue-router';

const props = defineProps({
  active: {
    type: Boolean,
    default: false,
  },
  canAnimate: {
    type: Boolean,
    default: true,
  },
});

const emit = defineEmits<{
  emit: [];
}>();

const isAnimating = ref(false);
const route = useRoute();

const delay = (ms: number): Promise<void> => {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
};

const click = async () => {
  if (!props.active) {
    if (props.canAnimate) {
      isAnimating.value = true;
      await delay(500);
    }
    emit('emit');
    await delay(300);
    isAnimating.value = false;
  }
};

watch(
  () => route.params.id,
  () => {
    isAnimating.value = false;
  },
);
</script>
<style scoped>
@keyframes btnKeyframe {
  0% {
    transform: scale(1);
  }
  30% {
    transform: scale(0.9);
  }
  100% {
    transform: scale(1);
  }
}
.btn {
  animation: btnKeyframe 0.5s linear forwards;
}
</style>
