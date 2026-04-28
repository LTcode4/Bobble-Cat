import { route } from 'quasar/wrappers';
import {
  createMemoryHistory,
  createRouter,
  createWebHashHistory,
  createWebHistory,
} from 'vue-router';

import routes from './routes';
import { useGameStore } from 'src/stores/game-store';

/*
 * If not building with SSR mode, you can
 * directly export the Router instantiation;
 *
 * The function below can be async too; either use
 * async/await or return a Promise which resolves
 * with the Router instance.
 */

export default route((/* { store, ssrContext } */) => {
  const webHistory =
    process.env.VUE_ROUTER_MODE === 'history' ? createWebHistory : createWebHashHistory;
  const createHistory = process.env.SERVER ? createMemoryHistory : webHistory;

  const Router = createRouter({
    scrollBehavior: () => ({ left: 0, top: 0 }),
    routes,

    // Leave this as is and make changes in quasar.conf.js instead!
    // quasar.conf.js -> build -> vueRouterMode
    // quasar.conf.js -> build -> publicPath
    history: createHistory(process.env.VUE_ROUTER_BASE),
  });

  const ROUTES_REQUIRING_NAME = [
    '/versus/select',
    '/versus/playing',
    '/versus/loading',
    '/versus/final',
  ];

  Router.beforeEach((to) => {
    if (ROUTES_REQUIRING_NAME.includes(to.path)) {
      const gameStore = useGameStore();
      if (!gameStore.playerName) {
        return '/';
      }
    }
  });

  return Router;
});
