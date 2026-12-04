import { fetchAudioBytes } from 'src/utils/audioCache';
import type {
  PreloaderOptions,
  LoadProgress,
  ResourceItem,
  LoadResult,
} from 'src/types/ResourceLoader';

// 編譯時掃描所有資源 (eager: false 延遲載入)
const ALL_ASSET_IMAGES = import.meta.glob<string>('/src/assets/**/*.{png,jpg,jpeg,svg,gif,webp}', {
  eager: false,
  query: '?url',
  import: 'default',
});

const ALL_PUBLIC_IMAGES = import.meta.glob<string>('/public/**/*.{png,jpg,jpeg,svg,gif,webp}', {
  eager: false,
  query: '?url',
  import: 'default',
});

const ALL_PUBLIC_SOUNDS = import.meta.glob<string>('/public/**/*.{mp3,wav}', {
  eager: false,
  query: '?url',
  import: 'default',
});

const ALL_PUBLIC_VIDEOS = import.meta.glob<string>('/public/**/*.{mp4,webm,mov}', {
  eager: false,
  query: '?url',
  import: 'default',
});

const ALL_PUBLIC_MODELS = import.meta.glob<string>('/public/**/*.glb', {
  eager: false,
  query: '?url',
  import: 'default',
});

type ModuleLoader = () => Promise<string>;

// 音效 / 影片預載最多等待時間，超過就放行（見 loadMedia）
const MEDIA_TIMEOUT_MS = 8000;
// 單張圖片最多等待時間與失敗重試次數（見 loadImage）
const IMAGE_TIMEOUT_MS = 15000;
const IMAGE_RETRIES = 1;

export class Preloader {
  private options: Required<
    Omit<PreloaderOptions, 'onProgress' | 'onItemLoaded' | 'onItemError'>
  > & {
    onProgress: NonNullable<PreloaderOptions['onProgress']>;
    onItemLoaded: NonNullable<PreloaderOptions['onItemLoaded']>;
    onItemError: NonNullable<PreloaderOptions['onItemError']>;
  };
  private items: ResourceItem[] = [];
  private loadedCount = 0;

  constructor(options: PreloaderOptions = {}) {
    this.options = {
      assetImagePaths: options.assetImagePaths ?? ['/src/assets'],
      publicImagePaths: options.publicImagePaths ?? ['/public'],
      soundPaths: options.soundPaths ?? ['/public'],
      videoPaths: options.videoPaths ?? ['/public'],
      modelPaths: options.modelPaths ?? [],
      excludePatterns: options.excludePatterns ?? [],
      enableImages: options.enableImages ?? true,
      enableFonts: options.enableFonts ?? true,
      enableSounds: options.enableSounds ?? true,
      enableVideos: options.enableVideos ?? true,
      enableModels: options.enableModels ?? true,
      fonts: options.fonts ?? [],
      onProgress: options.onProgress ?? (() => {}),
      onItemLoaded: options.onItemLoaded ?? (() => {}),
      onItemError: options.onItemError ?? (() => {}),
    };
  }

  /** 根據配置的路徑篩選資源 */
  private filterByPaths(
    modules: Record<string, ModuleLoader>,
    allowedPaths: string[],
  ): Array<[string, ModuleLoader]> {
    const excludes = this.options.excludePatterns.map((p) => new RegExp(p));
    return Object.entries(modules).filter(
      ([path]) =>
        allowedPaths.some((allowed) => path.startsWith(allowed)) &&
        !excludes.some((re) => re.test(path)),
    );
  }

  /** 收集所有需要載入的資源 */
  private collectResources(): void {
    this.items = [];

    console.log('[Preloader] 設定:', {
      assetImagePaths: this.options.assetImagePaths,
      publicImagePaths: this.options.publicImagePaths,
      soundPaths: this.options.soundPaths,
      videoPaths: this.options.videoPaths,
      modelPaths: this.options.modelPaths,
      fonts: this.options.fonts,
      enableImages: this.options.enableImages,
      enableSounds: this.options.enableSounds,
      enableVideos: this.options.enableVideos,
      enableModels: this.options.enableModels,
      enableFonts: this.options.enableFonts,
    });

    // 顯示所有可用的資源 (編譯時掃描到的)
    console.log('[Preloader] 編譯時掃描到的所有資源:');
    console.log('  Asset 圖片:', Object.keys(ALL_ASSET_IMAGES));
    console.log('  Public 圖片:', Object.keys(ALL_PUBLIC_IMAGES));
    console.log('  Public 音效:', Object.keys(ALL_PUBLIC_SOUNDS));
    console.log('  Public 影片:', Object.keys(ALL_PUBLIC_VIDEOS));
    console.log('  Public 模型:', Object.keys(ALL_PUBLIC_MODELS));

    if (this.options.enableImages) {
      // Asset images
      const assetImages = this.filterByPaths(
        ALL_ASSET_IMAGES as Record<string, ModuleLoader>,
        this.options.assetImagePaths,
      );
      assetImages.forEach(([path]) => {
        this.items.push({ url: path, type: 'image', status: 'pending' });
      });

      // Public images
      const publicImages = this.filterByPaths(
        ALL_PUBLIC_IMAGES as Record<string, ModuleLoader>,
        this.options.publicImagePaths,
      );
      publicImages.forEach(([path]) => {
        this.items.push({
          url: path,
          type: 'image',
          status: 'pending',
        });
      });
    }

    if (this.options.enableSounds) {
      const sounds = this.filterByPaths(
        ALL_PUBLIC_SOUNDS as Record<string, ModuleLoader>,
        this.options.soundPaths,
      );
      sounds.forEach(([path]) => {
        this.items.push({
          url: path,
          type: 'sound',
          status: 'pending',
        });
      });
    }

    if (this.options.enableVideos) {
      const videos = this.filterByPaths(
        ALL_PUBLIC_VIDEOS as Record<string, ModuleLoader>,
        this.options.videoPaths,
      );
      videos.forEach(([path]) => {
        this.items.push({
          url: path,
          type: 'video',
          status: 'pending',
        });
      });
    }

    if (this.options.enableModels && this.options.modelPaths.length > 0) {
      const models = this.filterByPaths(
        ALL_PUBLIC_MODELS as Record<string, ModuleLoader>,
        this.options.modelPaths,
      );
      models.forEach(([path]) => {
        this.items.push({
          url: path,
          type: 'model',
          status: 'pending',
        });
      });
    }

    if (this.options.enableFonts && this.options.fonts.length > 0) {
      this.options.fonts.forEach((fontName) => {
        this.items.push({ url: fontName, type: 'font', status: 'pending' });
      });
    }

    console.log('[Preloader] 收集完成，共 %d 個資源:', this.items.length);
    this.items.forEach((item) => {
      console.log(`  [${item.type}] ${item.url}`);
    });
  }

  /** 發送進度更新 */
  private emitProgress(currentItem?: ResourceItem): void {
    const progress: LoadProgress = {
      loaded: this.loadedCount,
      total: this.items.length,
      percentage:
        this.items.length > 0 ? Math.round((this.loadedCount / this.items.length) * 100) : 100,
      currentItem,
    };
    this.options.onProgress(progress);
  }

  /** 載入單個圖片 */
  private loadImage(item: ResourceItem): Promise<void> {
    return new Promise((resolve, reject) => {
      item.status = 'loading';

      // 弱網路 / CDN 偶發錯誤：失敗重試一次；逾時就放行（瀏覽器會繼續在背景載完）
      const loadImageSrc = (src: string, attempt = 0): void => {
        const img = new Image();
        let settled = false;
        const done = (): void => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          item.status = 'loaded';
          this.loadedCount++;
          this.options.onItemLoaded(item);
          this.emitProgress(item);
          resolve();
        };
        const timer = setTimeout(() => {
          console.warn(`[Preloader] 圖片預載逾時，略過: ${item.url}`);
          done();
        }, IMAGE_TIMEOUT_MS);
        img.onload = done;
        img.onerror = () => {
          if (settled) return;
          if (attempt < IMAGE_RETRIES) {
            settled = true;
            clearTimeout(timer);
            const sep = src.includes('?') ? '&' : '?';
            setTimeout(() => loadImageSrc(`${src}${sep}retry=${attempt + 1}`, attempt + 1), 500);
            return;
          }
          settled = true;
          clearTimeout(timer);
          const error = new Error(`Failed to load image: ${item.url}`);
          item.status = 'error';
          item.error = error;
          this.loadedCount++;
          this.options.onItemError(item, error);
          this.emitProgress(item);
          reject(error);
        };
        img.src = src;
      };

      // 處理 asset 路徑 (需要動態 import)
      if (item.url.startsWith('/src/assets')) {
        const loader = ALL_ASSET_IMAGES[item.url] as ModuleLoader;
        if (loader) {
          loader()
            .then((url) => loadImageSrc(url))
            .catch(reject);
        } else {
          reject(new Error(`Module not found: ${item.url}`));
        }
      } else if (item.url.startsWith('/public')) {
        // Public 路徑直接使用 (移除 /public 前綴)
        loadImageSrc(item.url.replace('/public', ''));
      } else {
        loadImageSrc(item.url);
      }
    });
  }

  /** 載入單個音效 */
  /**
   * 預載音效 / 影片。
   * 媒體只是「預熱」：瀏覽器可能不觸發 canplaythrough（iOS 忽略 preload、Chrome 會暫停
   * 部分媒體的緩衝），弱網路下請求也可能失敗。這些都不該擋住遊戲或跳出「重新整理」提示，
   * 所以等最多 MEDIA_TIMEOUT_MS 後一律放行，播放時瀏覽器會再自行載入。
   */
  private loadMedia(item: ResourceItem, media: HTMLMediaElement): Promise<void> {
    return new Promise((resolve) => {
      item.status = 'loading';
      let settled = false;
      const finish = (reason: 'ready' | 'timeout' | 'error'): void => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        if (reason !== 'ready') {
          console.warn(
            `[Preloader] 媒體預載${reason === 'timeout' ? '逾時' : '失敗'}，略過: ${item.url}`,
          );
        }
        item.status = 'loaded';
        this.loadedCount++;
        this.options.onItemLoaded(item);
        this.emitProgress(item);
        resolve();
      };
      const timer = setTimeout(() => finish('timeout'), MEDIA_TIMEOUT_MS);
      media.addEventListener('canplaythrough', () => finish('ready'), { once: true });
      media.addEventListener('error', () => finish('error'), { once: true });
      media.preload = 'auto';
      media.src = item.url.replace('/public', '');
      media.load();
    });
  }

  /**
   * 載入單個音效：用 fetch 完整下載進共用快取（遊戲播放時直接取用）。
   * 一樣最多等 MEDIA_TIMEOUT_MS，逾時就放行，下載會在背景繼續、完成後仍會存進快取。
   */
  private loadSound(item: ResourceItem): Promise<void> {
    item.status = 'loading';
    return new Promise((resolve) => {
      let settled = false;
      const finish = (reason: 'ready' | 'timeout' | 'error'): void => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        if (reason !== 'ready') {
          console.warn(
            `[Preloader] 音效預載${reason === 'timeout' ? '逾時（背景繼續下載）' : '失敗'}，略過: ${item.url}`,
          );
        }
        item.status = 'loaded';
        this.loadedCount++;
        this.options.onItemLoaded(item);
        this.emitProgress(item);
        resolve();
      };
      const timer = setTimeout(() => finish('timeout'), MEDIA_TIMEOUT_MS);
      fetchAudioBytes(item.url).then(
        () => finish('ready'),
        () => finish('error'),
      );
    });
  }

  /** 載入單個影片 */
  private loadVideo(item: ResourceItem): Promise<void> {
    return this.loadMedia(item, document.createElement('video'));
  }

  /** 載入單個 3D 模型（fetch 預熱瀏覽器快取） */
  private loadModel(item: ResourceItem): Promise<void> {
    return new Promise((resolve, reject) => {
      item.status = 'loading';
      const src = item.url.replace('/public', '');
      fetch(src)
        .then((res) => {
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          return res.arrayBuffer();
        })
        .then(() => {
          item.status = 'loaded';
          this.loadedCount++;
          this.options.onItemLoaded(item);
          this.emitProgress(item);
          resolve();
        })
        .catch((err: unknown) => {
          const error = new Error(`Failed to load model: ${item.url}: ${String(err)}`);
          item.status = 'error';
          item.error = error;
          this.loadedCount++;
          this.options.onItemError(item, error);
          this.emitProgress(item);
          reject(error);
        });
    });
  }

  /** 載入單個字體 */
  private loadFont(item: ResourceItem): Promise<void> {
    return new Promise((resolve, reject) => {
      item.status = 'loading';

      // 使用原生 document.fonts API
      if (document.fonts) {
        document.fonts
          .load(`1em "${item.url}"`)
          .then(() => {
            item.status = 'loaded';
            this.loadedCount++;
            this.options.onItemLoaded(item);
            this.emitProgress(item);
            resolve();
          })
          .catch(() => {
            const error = new Error(`Failed to load font: ${item.url}`);
            item.status = 'error';
            item.error = error;
            this.loadedCount++;
            this.options.onItemError(item, error);
            this.emitProgress(item);
            reject(error);
          });
      } else {
        // 瀏覽器不支援 document.fonts，直接標記完成
        item.status = 'loaded';
        this.loadedCount++;
        this.options.onItemLoaded(item);
        this.emitProgress(item);
        resolve();
      }
    });
  }

  /** 主要載入方法 */
  async loadAll(): Promise<LoadResult> {
    console.log('[Preloader] loadAll() 開始執行');
    this.collectResources();
    this.loadedCount = 0;
    this.emitProgress();

    const errors: Array<{ url: string; error: Error }> = [];

    const loadPromises = this.items.map(async (item) => {
      try {
        switch (item.type) {
          case 'image':
            await this.loadImage(item);
            break;
          case 'sound':
            await this.loadSound(item);
            break;
          case 'video':
            await this.loadVideo(item);
            break;
          case 'model':
            await this.loadModel(item);
            break;
          case 'font':
            await this.loadFont(item);
            break;
        }
      } catch (error) {
        errors.push({ url: item.url, error: error as Error });
      }
    });

    await Promise.all(loadPromises);

    console.log('[Preloader] 載入完成', {
      success: errors.length === 0,
      loaded: this.items.length - errors.length,
      failed: errors.length,
    });

    if (errors.length > 0) {
      console.warn('[Preloader] 載入失敗的資源:', errors);
    }

    return {
      success: errors.length === 0,
      loaded: this.items.length - errors.length,
      failed: errors.length,
      errors,
    };
  }

  /** 取得當前進度 */
  getProgress(): LoadProgress {
    return {
      loaded: this.loadedCount,
      total: this.items.length,
      percentage:
        this.items.length > 0 ? Math.round((this.loadedCount / this.items.length) * 100) : 100,
    };
  }

  /** 取得所有資源項目 */
  getItems(): ResourceItem[] {
    return [...this.items];
  }
}
