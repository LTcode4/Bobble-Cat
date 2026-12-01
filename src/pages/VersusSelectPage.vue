<template>
  <div
    class="relative flex h-full w-full flex-col items-center justify-center overflow-hidden bg-cover bg-center bg-no-repeat"
    :style="{ backgroundImage: `url(${bgImg})` }">
    <CharacterSelect @select="onCharacterSelect" />
  </div>
</template>

<script setup lang="ts">
import { useRouter } from 'vue-router';
import bgImg from '../assets/images/bg-no-title.webp';
import CharacterSelect from 'src/components/versus/CharacterSelect.vue';
import { useGameStore } from 'src/stores/game-store';
import type { Character } from 'src/types/Character';

const router = useRouter();
const gameStore = useGameStore();

function onCharacterSelect(character: Character): void {
  gameStore.selectPlayerCharacter(character);
  const opponent = gameStore.selectRandomOpponent();
  gameStore.setOpponentName(opponent.name);
  void router.push('/versus/playing');
}
</script>
