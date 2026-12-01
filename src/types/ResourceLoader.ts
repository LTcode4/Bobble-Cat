/**
 * 資源載入器類型定義
 */

/** 資源類型 */
export type ResourceType = 'image' | 'font' | 'sound' | 'video' | 'model';

/** 單一資源的載入狀態 */
export interface ResourceItem {
  url: string;
  type: ResourceType;
  status: 'pending' | 'loading' | 'loaded' | 'error';
  error?: Error;
}

/** 進度資訊 */
export interface LoadProgress {
  loaded: number;
  total: number;
  percentage: number;
  currentItem?: ResourceItem | undefined;
}

/** Preloader 配置選項 */
export interface PreloaderOptions {
  /** 要載入的 asset 圖片路徑，例如 ['/src/assets/a/images'] */
  assetImagePaths?: string[];
  /** 要載入的 public 圖片路徑，例如 ['/public/a/images', '/public/common/images'] */
  publicImagePaths?: string[];
  /** 要載入的音效路徑，例如 ['/public/a/sounds'] */
  soundPaths?: string[];
  /** 要載入的影片路徑，例如 ['/public/video'] */
  videoPaths?: string[];
  /** 要載入的 3D 模型路徑，例如 ['/public/3Dmodel'] */
  modelPaths?: string[];
  /** 排除的資源路徑 (正規表示式字串)，符合者不預載，改由遊戲中按需載入 */
  excludePatterns?: string[];
  /** 是否載入圖片，預設 true */
  enableImages?: boolean;
  /** 是否載入字體，預設 true */
  enableFonts?: boolean;
  /** 是否載入音效，預設 true */
  enableSounds?: boolean;
  /** 是否載入影片，預設 true */
  enableVideos?: boolean;
  /** 是否載入 3D 模型，預設 true */
  enableModels?: boolean;
  /** 要載入的字體名稱列表 */
  fonts?: string[];
  /** 進度更新回呼 */
  onProgress?: (progress: LoadProgress) => void;
  /** 單個資源載入完成回呼 */
  onItemLoaded?: (item: ResourceItem) => void;
  /** 單個資源載入失敗回呼 */
  onItemError?: (item: ResourceItem, error: Error) => void;
}

/** 載入結果 */
export interface LoadResult {
  success: boolean;
  loaded: number;
  failed: number;
  errors: Array<{ url: string; error: Error }>;
}
