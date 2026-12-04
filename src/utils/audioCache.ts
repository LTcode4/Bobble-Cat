/**
 * 音效 / 音樂的共用下載快取。
 *
 * 預載畫面用 fetch 把音檔完整下載進記憶體，遊戲中播放（Web Audio decodeAudioData）時
 * 直接取用，不必再下載。以前預載用 <audio preload>：iOS 會忽略、Chrome 只緩衝一部分，
 * 而播放時又是另外 fetch，結果手機上常常要到對戰開始才真正下載音樂。
 */
const cache = new Map<string, Promise<ArrayBuffer>>();

/** '/public/audio/x.mp3'、完整網址 → '/audio/x.mp3'，讓預載與播放使用同一個 key */
export function normalizeAudioUrl(url: string): string {
  let u = url;
  try {
    const parsed = new URL(url, window.location.origin);
    if (parsed.origin === window.location.origin) u = parsed.pathname;
  } catch {
    // 保持原字串
  }
  return u.startsWith('/public/') ? u.slice('/public'.length) : u;
}

/** 下載音檔（同一網址只下載一次；失敗會清掉快取，之後可重試） */
export function fetchAudioBytes(url: string): Promise<ArrayBuffer> {
  const key = normalizeAudioUrl(url);
  let p = cache.get(key);
  if (!p) {
    p = fetch(key).then((res) => {
      if (!res.ok) throw new Error(`HTTP ${res.status}: ${key}`);
      return res.arrayBuffer();
    });
    p.catch(() => cache.delete(key));
    cache.set(key, p);
  }
  return p;
}

/**
 * 取得可交給 decodeAudioData 的副本（decodeAudioData 會「拿走」傳入的 buffer，
 * 所以每次都複製一份，快取裡的原始資料才能重複使用）
 */
export async function getAudioBytesCopy(url: string): Promise<ArrayBuffer> {
  const bytes = await fetchAudioBytes(url);
  return bytes.slice(0);
}
