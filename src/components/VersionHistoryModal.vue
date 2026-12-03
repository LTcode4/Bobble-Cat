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
        <div class="cat-scroll p-4">
          <div
            v-for="(entry, i) in VERSION_HISTORY"
            :key="entry.version"
            :class="i > 0 ? 'mt-4 border-t border-white/15 pt-4' : ''">
            <p class="text-[18px] font-bold text-white">
              {{ entry.version }}
              <span v-if="i === 0" class="ml-1 text-[11px] font-normal text-[#4fc3f7]"
                >目前版本</span
              >
            </p>
            <p class="text-[12px] text-white/70">{{ entry.date }}</p>
            <ul class="mt-1 list-disc pl-4 text-left text-[12px] text-white">
              <li v-for="note in entry.notes" :key="note">{{ note }}</li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { VERSION_HISTORY } from 'src/data/versionHistory';

defineProps<{ modelValue: boolean }>();
defineEmits<{ (e: 'update:modelValue', value: boolean): void }>();
</script>
