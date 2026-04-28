<template>
  <ZoomOut>
    <button
      class="flex flex-col items-center rounded-lg border-[2px] border-white bg-[#ffffff80] p-1 hover:bg-white"
      :class="{ 'bg-secondary': isSelected }"
      @click="$emit('select', character)">
      <img
        :src="character.image"
        :alt="character.name"
        class="h-full w-full rounded-lg object-cover" />
    </button>
  </ZoomOut>
</template>

<script setup lang="ts">
import ZoomOut from 'src/components/ZoomOut.vue';
import type { Character } from 'src/types/Character';

defineProps<{
  character: Character;
  isSelected: boolean;
}>();

defineEmits<{
  select: [character: Character];
}>();
</script>
