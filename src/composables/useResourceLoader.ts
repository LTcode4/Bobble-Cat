import { ref, computed, type Ref, type ComputedRef } from 'vue';
import { Preloader } from 'src/utils/preloader';
import type {
  PreloaderOptions,
  LoadProgress,
  ResourceItem,
  LoadResult,
} from 'src/types/ResourceLoader';

export interface UseResourceLoaderOptions extends Omit<
  PreloaderOptions,
  'onProgress' | 'onItemLoaded' | 'onItemError'
> {
  /** 是否自動開始載入，預設 true */
  autoStart?: boolean;
}

export interface UseResourceLoaderReturn {
  // 狀態 (只讀)
  isLoading: Ref<boolean>;
  isLoaded: Ref<boolean>;
  hasError: Ref<boolean>;
  progress: Ref<LoadProgress>;
  currentItem: Ref<ResourceItem | null>;
  errors: Ref<Array<{ url: string; error: Error }>>;
  result: Ref<LoadResult | null>;

  // Computed
  percentage: ComputedRef<number>;
  loadedCount: ComputedRef<number>;
  totalCount: ComputedRef<number>;

  // 方法
  load: () => Promise<LoadResult>;
  reset: () => void;
}

export function useResourceLoader(options: UseResourceLoaderOptions = {}): UseResourceLoaderReturn {
  const { autoStart = true, ...preloaderOptions } = options;

  // 狀態
  const isLoading = ref(false);
  const isLoaded = ref(false);
  const hasError = ref(false);
  const progress = ref<LoadProgress>({
    loaded: 0,
    total: 0,
    percentage: 0,
  });
  const currentItem = ref<ResourceItem | null>(null);
  const errors = ref<Array<{ url: string; error: Error }>>([]);
  const result = ref<LoadResult | null>(null);

  // Computed
  const percentage = computed(() => progress.value.percentage);
  const loadedCount = computed(() => progress.value.loaded);
  const totalCount = computed(() => progress.value.total);

  // 開始載入
  async function load(): Promise<LoadResult> {
    if (isLoading.value && result.value) {
      return result.value;
    }

    isLoading.value = true;
    isLoaded.value = false;
    hasError.value = false;
    errors.value = [];

    const preloader = new Preloader({
      ...preloaderOptions,
      onProgress: (p) => {
        progress.value = p;
        currentItem.value = p.currentItem ?? null;
      },
      onItemError: (item, error) => {
        errors.value.push({ url: item.url, error });
      },
    });

    try {
      const loadResult = await preloader.loadAll();
      result.value = loadResult;
      hasError.value = loadResult.failed > 0;
      isLoaded.value = true;
      return loadResult;
    } finally {
      isLoading.value = false;
    }
  }

  // 重置狀態
  function reset(): void {
    isLoading.value = false;
    isLoaded.value = false;
    hasError.value = false;
    progress.value = { loaded: 0, total: 0, percentage: 0 };
    currentItem.value = null;
    errors.value = [];
    result.value = null;
  }

  // 自動開始
  if (autoStart) {
    void load();
  }

  return {
    // 狀態
    isLoading,
    isLoaded,
    hasError,
    progress,
    currentItem,
    errors,
    result,

    // Computed
    percentage,
    loadedCount,
    totalCount,

    // 方法
    load,
    reset,
  };
}
