import type { RouteRecordRaw } from 'vue-router';

const routes: RouteRecordRaw[] = [
  {
    path: '/',
    component: () => import('src/layouts/MainLayout.vue'),
    props: {
      layout: 'landscape-16x9',
      enablePreload: true,
      assetImagePaths: ['/src/assets/images'],
      publicImagePaths: ['/public/images'],
      soundPaths: ['/public/audio'],
      videoPaths: ['/public/video'],
      // 3D 模型與角色動畫不在首頁預載（共 ~60MB），改為進入選角／對戰時按需載入
      excludePatterns: ['/images/\\d+/(bg|default|fire|win|die)\\.(gif|webp)$'],
      fonts: ['GenSenRounded2TW'],
      minWidth: 900,
      minHeight: 675,
    },
    children: [
      { path: '', component: () => import('pages/HomePage.vue') },
      { path: 'versus/name', component: () => import('pages/VersusNamePage.vue') },
      { path: 'versus/select', component: () => import('pages/VersusSelectPage.vue') },
      { path: 'versus/playing', component: () => import('pages/VersusPlayingPage.vue') },
      { path: 'versus/loading', component: () => import('pages/VersusLoadingPage.vue') },
      { path: 'versus/final', component: () => import('pages/VersusFinalPage.vue') },
    ],
  },

  // Always leave this as last one,
  // but you can also remove it
  {
    path: '/:catchAll(.*)*',
    redirect: '/',
  },
];

export default routes;
