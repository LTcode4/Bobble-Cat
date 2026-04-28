import { defineStore } from 'pinia';
import type { User } from 'src/types/User';

interface State {
  currentUser: User | null;
}

export const useUserStore = defineStore('user', {
  state: (): State => ({
    currentUser: null,
  }),
  getters: {
    isLoggedIn: (state) => !!state.currentUser,
  },
  actions: {
    setLineProfile(profile: { displayName: string; pictureUrl?: string; userId: string }) {
      this.currentUser = {
        provider: 'line',
        id: profile.userId,
        name: profile.displayName,
        ...(profile.pictureUrl && { avatarUrl: profile.pictureUrl }),
      };
    },
  },
});
