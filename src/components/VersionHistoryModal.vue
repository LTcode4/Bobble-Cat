<template>
  <div>
    <div
      v-if="modelValue"
      class="fixed inset-0 z-[200] flex items-center justify-center bg-black/60"
      @click.self="$emit('update:modelValue', false)">
      <div
        class="relative flex h-[50vh] w-[min(320px,90%)] flex-col rounded-xl border border-white/15 bg-[#1a1a2e]">
        <!-- Close button -->
        <button
          class="absolute right-0 top-0 flex h-8 w-8 -translate-y-1/2 translate-x-1/2 items-center justify-center rounded-full bg-white text-[18px] text-[#1a1a2e]"
          @click="$emit('update:modelValue', false)">
          ✕
        </button>

        <!-- Scrollable body -->
        <div class="overflow-y-auto overscroll-contain p-4">
          <!-- Current version -->
          <p class="text-[18px] font-bold text-white">v0.1.0</p>
          <p class="text-[12px] text-white">
            2026/02/27<br />
            測試版本，13 位角色
          </p>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
defineProps<{ modelValue: boolean }>();
defineEmits<{ (e: 'update:modelValue', value: boolean): void }>();
</script>
