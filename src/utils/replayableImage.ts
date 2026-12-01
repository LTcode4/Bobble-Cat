/**
 * Restart animated images (GIF / WebP) from the first frame without re-downloading them.
 *
 * Browsers keep one animation timeline per URL, so replaying usually needed a cache-busting
 * query string — which forced a full re-download every time. Instead we fetch each image once
 * into a Blob and hand out a fresh object URL per replay: a new URL restarts the animation,
 * while the bytes come from memory.
 */
const blobCache = new Map<string, Promise<Blob | null>>();
const issuedUrls = new Map<string, string>(); // slot -> current object URL

function loadBlob(url: string): Promise<Blob | null> {
  let pending = blobCache.get(url);
  if (!pending) {
    pending = fetch(url)
      .then((res) => (res.ok ? res.blob() : null))
      .catch(() => null);
    blobCache.set(url, pending);
  }
  return pending;
}

/** Start downloading an image so a later replay is instant. */
export function warmReplayableImage(url: string): void {
  if (url) void loadBlob(url);
}

/**
 * Get a URL that plays `url` from its first frame.
 * `slot` identifies the <img> it is for, so the previous object URL for that slot is released.
 * Falls back to the plain URL if the blob isn't available.
 */
export async function getReplayUrl(url: string, slot: string): Promise<string> {
  const blob = await loadBlob(url);
  const previous = issuedUrls.get(slot);
  if (previous) URL.revokeObjectURL(previous);
  if (!blob) {
    issuedUrls.delete(slot);
    return url;
  }
  const objectUrl = URL.createObjectURL(blob);
  issuedUrls.set(slot, objectUrl);
  return objectUrl;
}

// Low-priority background queue: downloads one file at a time so it never competes
// much with what the current battle needs.
const backgroundQueue: string[] = [];
let backgroundRunning = false;

async function drainBackgroundQueue(): Promise<void> {
  if (backgroundRunning) return;
  backgroundRunning = true;
  while (backgroundQueue.length > 0) {
    const url = backgroundQueue.shift()!;
    if (!blobCache.has(url)) await loadBlob(url);
  }
  backgroundRunning = false;
}

/** Queue images to download in the background, one at a time. */
export function warmInBackground(urls: string[]): void {
  for (const url of urls) {
    if (url && !blobCache.has(url) && !backgroundQueue.includes(url)) backgroundQueue.push(url);
  }
  void drainBackgroundQueue();
}
