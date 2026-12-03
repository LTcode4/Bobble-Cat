/**
 * 版本紀錄（新到舊）。左下角版本文字與「歷屆版本」視窗都讀這份清單，
 * 發佈新版本時只要在最前面新增一筆。
 */
export interface VersionEntry {
  version: string;
  date: string;
  notes: string[];
}

export const VERSION_HISTORY: VersionEntry[] = [
  {
    version: 'v0.3.0',
    date: '2026/12/02',
    notes: [
      '3D 角色改為粒子貓，容量更小、選角更快出現',
      '首頁載入更快（圖片、動畫、字體壓縮，預載容量約 11MB → 9MB）',
      '修正 Game Over 與結果頁背景圖不見',
      '背景音樂提示改為進入首頁後才顯示',
    ],
  },
  {
    version: 'v0.2.0',
    date: '2026/12/01',
    notes: [
      '修正泡泡重疊、外溢與反彈路徑異常',
      '電腦玩家難度由簡到難逐場提升',
      '弱網路與低效能電腦優化，首頁預載容量大幅縮小',
    ],
  },
  {
    version: 'v0.1.0',
    date: '2026/02/27',
    notes: ['測試版本，13 位角色'],
  },
];

export const CURRENT_VERSION = VERSION_HISTORY[0]!.version;
