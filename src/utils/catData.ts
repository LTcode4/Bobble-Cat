/**
 * Loading the baked particle data for the 3D cats (src/assets/cats/<id>.bin, ~264KB each).
 *
 * The viewer and the data used to download only when the select page opened, so the first cat
 * appeared late on slow networks. `prefetchCatViewer()` starts both in the background once the
 * home page is up; by the time the player reaches the select page they are usually cached.
 */
const CAT_DATA = import.meta.glob<string>('/src/assets/cats/*.bin', {
  query: '?url',
  import: 'default',
});
const bufferCache = new Map<number, Promise<ArrayBuffer>>();

/** Particle data for one cat; shared and cached, so repeat calls cost nothing. */
export function loadCatBuffer(id: number): Promise<ArrayBuffer> {
  let pending = bufferCache.get(id);
  if (!pending) {
    const loader = CAT_DATA[`/src/assets/cats/${id}.bin`];
    if (!loader) return Promise.reject(new Error(`No particle data for cat ${id}`));
    pending = loader().then((url) =>
      fetch(url).then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.arrayBuffer();
      }),
    );
    pending.catch(() => bufferCache.delete(id)); // allow a retry later
    bufferCache.set(id, pending);
  }
  return pending;
}

let prefetchStarted = false;

/**
 * Download the 3D viewer code and every cat's particle data in the background, one cat at a
 * time so it doesn't compete with anything the current page needs.
 * @param firstIds cats to fetch first (e.g. the ones shown first on the select page)
 */
export function prefetchCatViewer(firstIds: number[] = [1]): void {
  if (prefetchStarted) return;
  prefetchStarted = true;
  void (async () => {
    try {
      await import('src/components/versus/Model3DViewer.vue');
    } catch {
      // Not fatal: the select page loads it again when needed
    }
    const ids = Object.keys(CAT_DATA)
      .map((path) => Number(/(\d+)\.bin$/.exec(path)?.[1]))
      .filter((id) => id > 0)
      .sort((a, b) => a - b);
    const order = [...firstIds, ...ids.filter((id) => !firstIds.includes(id))];
    for (const id of order) {
      await loadCatBuffer(id).catch(() => undefined);
    }
  })();
}
