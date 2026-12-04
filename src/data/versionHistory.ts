/**
 * 版本紀錄（新到舊），給玩家看的簡短說明。左下角版本文字與「歷屆版本」視窗都讀這份清單，
 * 發佈新版本時只要在最前面新增一筆。
 */
export interface VersionEntry {
  version: string;
  notes: string[];
}

export const VERSION_HISTORY: VersionEntry[] = [
  {
    version: 'v0.4.0',
    notes: [
      '手機、平板改為直式畫面，可單手遊玩',
      '手機版新增觸控操作說明',
      '手機轉成橫向時遊戲會暫停，轉回直向即可繼續',
    ],
  },
  {
    version: 'v0.3.0',
    notes: ['選角色時的 3D 貓咪出現得更快', '首頁載入速度更快'],
  },
  {
    version: 'v0.2.0',
    notes: ['修正泡泡重疊、超出邊界與反彈方向錯誤', '網路較慢或電腦較舊時也能順暢遊玩'],
  },
  {
    version: 'v0.1.0',
    notes: ['測試版本，共 13 位角色'],
  },
];

export const CURRENT_VERSION = VERSION_HISTORY[0]!.version;
