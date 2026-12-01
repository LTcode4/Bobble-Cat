/**
 * Browser page that bakes a GLB cat model into the particle format read by
 * src/utils/catParticles.ts. Run it through ./bake.mjs (see that file for usage).
 *
 * Steps per model:
 *  1. Oversample the surface (MeshSurfaceSampler) with a prefiltered texture color
 *  2. Drop samples no outside view can see (interior geometry)
 *  3. Grid-thin to an even ~N particles (random drops would punch holes)
 *  4. Clean up: remove isolated strands (whiskers), recolor lone outlier colors
 *  5. Per-particle size from local density, then quantize to 9 bytes per particle
 */
/* eslint-disable */
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { MeshSurfaceSampler } from 'three/examples/jsm/math/MeshSurfaceSampler.js';

const params = new URLSearchParams(location.search);
const ids = (params.get('ids') ?? '1').split(',').map(Number);
const count = Number(params.get('n') ?? 20000);

const draco = new DRACOLoader();
draco.setDecoderPath('/draco/');
const loader = new GLTFLoader();
loader.setDRACOLoader(draco);

function octEncode(n: THREE.Vector3): [number, number] {
  const l1 = Math.abs(n.x) + Math.abs(n.y) + Math.abs(n.z);
  let x = n.x / l1,
    y = n.y / l1;
  if (n.z < 0) {
    const ox = (1 - Math.abs(y)) * Math.sign(x || 1);
    const oy = (1 - Math.abs(x)) * Math.sign(y || 1);
    x = ox;
    y = oy;
  }
  return [Math.round((x * 0.5 + 0.5) * 255), Math.round((y * 0.5 + 0.5) * 255)];
}

// Visibility: render linear depth from many directions; a point counts as visible if at least
// one view sees it at the front. Removes interior geometry (eye sockets, mouth insides...).
const VIEWS = 40;
const RES = 512;
const visRenderer = new THREE.WebGLRenderer({ antialias: false });
visRenderer.setSize(RES, RES);
const depthMat = new THREE.ShaderMaterial({
  vertexShader:
    'varying float vD; void main(){ vec4 mv = modelViewMatrix * vec4(position,1.0); vD = -mv.z; gl_Position = projectionMatrix * mv; }',
  fragmentShader: 'varying float vD; void main(){ gl_FragColor = vec4(vD, 0.0, 0.0, 1.0); }',
  side: THREE.DoubleSide,
});
function buildVisibility(mesh: THREE.Mesh): (p: THREE.Vector3, n: THREE.Vector3) => boolean {
  const box = new THREE.Box3().setFromObject(mesh);
  const center = box.getCenter(new THREE.Vector3());
  const radius = box.getSize(new THREE.Vector3()).length() / 2;
  const scene = new THREE.Scene();
  const clone = new THREE.Mesh(mesh.geometry, depthMat);
  clone.matrixAutoUpdate = false;
  clone.matrix.copy(mesh.matrixWorld);
  clone.matrixWorld.copy(mesh.matrixWorld);
  scene.add(clone);
  const rt = new THREE.WebGLRenderTarget(RES, RES, { type: THREE.FloatType });
  const views: { cam: THREE.OrthographicCamera; dir: THREE.Vector3; depth: Float32Array }[] = [];
  for (let i = 0; i < VIEWS; i++) {
    const y = 1 - ((i + 0.5) / VIEWS) * 2,
      rr = Math.sqrt(1 - y * y),
      th = i * Math.PI * (3 - Math.sqrt(5));
    const dir = new THREE.Vector3(Math.cos(th) * rr, y, Math.sin(th) * rr);
    const cam = new THREE.OrthographicCamera(-radius, radius, radius, -radius, 0.01, radius * 4);
    cam.position.copy(center).addScaledVector(dir, radius * 2);
    cam.lookAt(center);
    cam.updateMatrixWorld();
    cam.updateProjectionMatrix();
    visRenderer.setRenderTarget(rt);
    visRenderer.setClearColor(0x000000, 0);
    visRenderer.clear();
    visRenderer.render(scene, cam);
    const depth = new Float32Array(RES * RES * 4);
    visRenderer.readRenderTargetPixels(rt, 0, 0, RES, RES, depth);
    views.push({ cam, dir, depth });
  }
  visRenderer.setRenderTarget(null);
  const v = new THREE.Vector3();
  const eps = radius * 0.012;
  return (p, n) => {
    for (const view of views) {
      if (n.dot(view.dir) <= 0.05) continue; // must face this view
      v.copy(p).applyMatrix4(view.cam.matrixWorldInverse);
      const d = -v.z;
      const px = Math.floor(((v.x + radius) / (2 * radius)) * RES),
        py = Math.floor(((v.y + radius) / (2 * radius)) * RES);
      if (px < 1 || py < 1 || px >= RES - 1 || py >= RES - 1) continue;
      let front = Infinity;
      for (let oy = -1; oy <= 1; oy++)
        for (let ox = -1; ox <= 1; ox++) {
          const z = view.depth[((py + oy) * RES + (px + ox)) * 4]!;
          if (z > 0 && z < front) front = z; // 0 = background (cleared)
        }
      if (d <= front + eps) return true;
    }
    return false;
  };
}

async function bakeOne(id: number): Promise<string> {
  const gltf = await loader.loadAsync(`/glb/${id}.glb`);
  gltf.scene.updateMatrixWorld(true);
  let mesh: THREE.Mesh | null = null;
  gltf.scene.traverse((o) => {
    if ((o as THREE.Mesh).isMesh && !mesh) mesh = o as THREE.Mesh;
  });
  if (!mesh) throw new Error('no mesh');
  const m = mesh as THREE.Mesh;
  const material = m.material as THREE.MeshStandardMaterial;
  const src = material.map!.image as ImageBitmap;
  // Prefilter: a particle covers far more than one texel, so average over its footprint
  // (downscale + slight blur) — otherwise thin dark fur strokes turn into speckles.
  const texSize = Number(params.get('tex') ?? 384);
  const blurPx = Number(params.get('blur') ?? 0.6);
  const cv = document.createElement('canvas');
  cv.width = texSize;
  cv.height = texSize;
  const cx = cv.getContext('2d')!;
  cx.imageSmoothingQuality = 'high';
  cx.filter = `blur(${blurPx}px)`;
  cx.drawImage(src, 0, 0, texSize, texSize);
  const pix = cx.getImageData(0, 0, texSize, texSize).data;
  const bilinear = (u: number, v: number): [number, number, number] => {
    const x = u * texSize - 0.5,
      y = v * texSize - 0.5;
    const x0 = Math.max(0, Math.min(texSize - 1, Math.floor(x))),
      y0 = Math.max(0, Math.min(texSize - 1, Math.floor(y)));
    const x1 = Math.min(texSize - 1, x0 + 1),
      y1 = Math.min(texSize - 1, y0 + 1);
    const fx = Math.min(1, Math.max(0, x - x0)),
      fy = Math.min(1, Math.max(0, y - y0));
    const out: [number, number, number] = [0, 0, 0];
    for (let ch = 0; ch < 3; ch++) {
      const a = pix[(y0 * texSize + x0) * 4 + ch]!,
        b = pix[(y0 * texSize + x1) * 4 + ch]!;
      const c2 = pix[(y1 * texSize + x0) * 4 + ch]!,
        d = pix[(y1 * texSize + x1) * 4 + ch]!;
      out[ch] = Math.round((a * (1 - fx) + b * fx) * (1 - fy) + (c2 * (1 - fx) + d * fx) * fy);
    }
    return out;
  };

  const sampler = new MeshSurfaceSampler(m).build();
  // Surface area in world units (for point sizing): sum of triangle areas after the world transform
  let area = 0;
  {
    const g = m.geometry;
    const pa = g.attributes.position!;
    const idx = g.index;
    const a = new THREE.Vector3(),
      b = new THREE.Vector3(),
      cc = new THREE.Vector3();
    const tri = new THREE.Triangle();
    const triCount = idx ? idx.count / 3 : pa.count / 3;
    for (let t = 0; t < triCount; t++) {
      const i0 = idx ? idx.getX(t * 3) : t * 3,
        i1 = idx ? idx.getX(t * 3 + 1) : t * 3 + 1,
        i2 = idx ? idx.getX(t * 3 + 2) : t * 3 + 2;
      a.fromBufferAttribute(pa, i0).applyMatrix4(m.matrixWorld);
      b.fromBufferAttribute(pa, i1).applyMatrix4(m.matrixWorld);
      cc.fromBufferAttribute(pa, i2).applyMatrix4(m.matrixWorld);
      tri.set(a, b, cc);
      area += tri.getArea();
    }
  }
  const p = new THREE.Vector3(),
    n = new THREE.Vector3(),
    uv = new THREE.Vector2(),
    c = new THREE.Color();
  const normalMat = new THREE.Matrix3().getNormalMatrix(m.matrixWorld);
  // Even coverage: oversample, then keep one candidate per grid cell (per facing direction)
  const isVisible = buildVisibility(m);
  const candidates = count * 4;
  let hidden = 0;
  type Rec = { p: THREE.Vector3; n: THREE.Vector3; c: [number, number, number] };
  const all: Rec[] = [];
  for (let i = 0; i < candidates; i++) {
    sampler.sample(p, n, c, uv);
    const wp = p.clone().applyMatrix4(m.matrixWorld);
    const wn = n.clone().applyMatrix3(normalMat).normalize();
    const u = ((uv.x % 1) + 1) % 1,
      v = ((uv.y % 1) + 1) % 1;
    if (!isVisible(wp, wn)) {
      hidden++;
      continue;
    }
    const rec = { p: wp, n: wn, c: bilinear(u, v) };
    all.push(rec);
  }
  // Grid thinning; grow the cell until about `count` cells are occupied so nothing has to be
  // randomly dropped afterwards (random drops are what punch holes in the surface)
  const thin = (cell: number) => {
    const kept = new Map<string, Rec>();
    const extra: Rec[] = [];
    for (const rec of all) {
      const wn = rec.n,
        wp = rec.p;
      const ax =
        Math.abs(wn.x) > Math.abs(wn.y) && Math.abs(wn.x) > Math.abs(wn.z)
          ? 0
          : Math.abs(wn.y) > Math.abs(wn.z)
            ? 1
            : 2;
      const dirKey = ax * 2 + ((ax === 0 ? wn.x : ax === 1 ? wn.y : wn.z) > 0 ? 1 : 0);
      const key = `${Math.floor(wp.x / cell)},${Math.floor(wp.y / cell)},${Math.floor(wp.z / cell)},${dirKey}`;
      if (!kept.has(key)) kept.set(key, rec);
      else extra.push(rec);
    }
    return { kept, extra };
  };
  let cell = Math.sqrt(area / count);
  let { kept, extra } = thin(cell);
  for (let it = 0; it < 6 && Math.abs(kept.size / count - 1) > 0.02; it++) {
    cell *= Math.pow(kept.size / count, 0.5);
    ({ kept, extra } = thin(cell));
  }
  let chosen = [...kept.values()];
  // Shuffle so truncation / fill is unbiased
  const shuffle = <T>(arr: T[]): T[] => {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j]!, arr[i]!];
    }
    return arr;
  };
  shuffle(chosen);
  if (chosen.length > count) chosen = chosen.slice(0, count);
  else chosen.push(...shuffle(extra).slice(0, count - chosen.length));
  // Point-cloud cleanup:
  //  1. drop isolated points (whisker strands floating off the face)
  //  2. replace lone outlier colors (thin fur strokes) with the neighbourhood median
  {
    const spacing = Math.sqrt(area / count);
    const rad = spacing * 2.4,
      rad2 = rad * rad;
    const grid = new Map<string, number[]>();
    const keyOf = (q: THREE.Vector3) =>
      `${Math.floor(q.x / rad)},${Math.floor(q.y / rad)},${Math.floor(q.z / rad)}`;
    chosen.forEach((rec, i) => {
      const k = keyOf(rec.p);
      (grid.get(k) ?? grid.set(k, []).get(k)!).push(i);
    });
    const lum = (c: [number, number, number]) => 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2];
    const minNeighbors = Number(params.get('minnb') ?? 4);
    const keep: boolean[] = [];
    const newColors: [number, number, number][] = [];
    let dropped = 0,
      fixed = 0;
    chosen.forEach((rec, i) => {
      const gx = Math.floor(rec.p.x / rad),
        gy = Math.floor(rec.p.y / rad),
        gz = Math.floor(rec.p.z / rad);
      const nb: number[] = [];
      for (let dx = -1; dx <= 1; dx++)
        for (let dy = -1; dy <= 1; dy++)
          for (let dz = -1; dz <= 1; dz++) {
            for (const j of grid.get(`${gx + dx},${gy + dy},${gz + dz}`) ?? []) {
              if (j === i) continue;
              const o = chosen[j]!;
              if (o.p.distanceToSquared(rec.p) < rad2 && o.n.dot(rec.n) > 0.2) nb.push(j);
            }
          }
      if (nb.length < minNeighbors) {
        keep.push(false);
        newColors.push(rec.c);
        dropped++;
        return;
      }
      keep.push(true);
      const myL = lum(rec.c);
      const ls = nb.map((j) => lum(chosen[j]!.c)).sort((a, b) => a - b);
      const med = ls[Math.floor(ls.length / 2)]!;
      const similar = ls.filter((l) => Math.abs(l - myL) < 30).length;
      if (Math.abs(myL - med) > 55 && similar < Math.max(2, nb.length * 0.15)) {
        const ch = (k: 0 | 1 | 2) => {
          const v = nb.map((j) => chosen[j]!.c[k]).sort((a, b) => a - b);
          return v[Math.floor(v.length / 2)]!;
        };
        newColors.push([ch(0), ch(1), ch(2)]);
        fixed++;
      } else newColors.push(rec.c);
    });
    const cleaned = chosen
      .map((rec, i) => ({ ...rec, c: newColors[i]! }))
      .filter((_, i) => keep[i]);
    console.log(`cat ${id}: dropped ${dropped} isolated, recolored ${fixed} outliers`);
    // refill to exact count from the cleaned set (duplicates get jittered on decode)
    chosen = cleaned;
    while (chosen.length < count) chosen.push(cleaned[Math.floor(Math.random() * cleaned.length)]!);
  }
  // Per-particle size: distance to the 5th nearest same-facing neighbour, so particles in
  // sparse spots grow to cover small gaps. Points far from any neighbours are stray strands
  // (whiskers etc.) and are removed instead of being blown up.
  const spacing0 = Math.sqrt(area / count);
  const k5Of = (list: Rec[]): number[] => {
    const rad = spacing0 * 3;
    const grid = new Map<string, number[]>();
    list.forEach((rec, i) => {
      const k = `${Math.floor(rec.p.x / rad)},${Math.floor(rec.p.y / rad)},${Math.floor(rec.p.z / rad)}`;
      (grid.get(k) ?? grid.set(k, []).get(k)!).push(i);
    });
    return list.map((rec, i) => {
      const gx = Math.floor(rec.p.x / rad),
        gy = Math.floor(rec.p.y / rad),
        gz = Math.floor(rec.p.z / rad);
      const d: number[] = [];
      for (let dx = -1; dx <= 1; dx++)
        for (let dy = -1; dy <= 1; dy++)
          for (let dz = -1; dz <= 1; dz++)
            for (const j of grid.get(`${gx + dx},${gy + dy},${gz + dz}`) ?? []) {
              if (j === i) continue;
              const o = list[j]!;
              if (o.n.dot(rec.n) < 0.2) continue;
              d.push(o.p.distanceTo(rec.p));
            }
      d.sort((x, y) => x - y);
      return d[4] ?? rad;
    });
  };
  {
    const k5 = k5Of(chosen);
    const before = chosen.length;
    const good = chosen.filter((_, i) => k5[i]! / spacing0 < 2.2);
    chosen = good.slice();
    while (chosen.length < count) chosen.push(good[Math.floor(Math.random() * good.length)]!);
    console.log(`cat ${id}: removed ${before - good.length} stray points`);
  }
  const radii = new Uint8Array(count);
  k5Of(chosen).forEach((k, i) => {
    const rel = Math.min(1.6, Math.max(0.6, k / spacing0 / 1.25)); // 1.0 ~ typical spacing
    radii[i] = Math.round(rel * 64);
  });
  (window as any).__stats = (window as any).__stats || {};
  (window as any).__stats[id] = { cells: kept.size, count, hidden, candidates };
  console.log(
    `cat ${id}: hidden ${hidden}/${candidates} (${((hidden / candidates) * 100).toFixed(1)}%), cells ${kept.size}`,
  );
  const pos = new Float32Array(count * 3),
    nor: THREE.Vector3[] = [],
    col = new Uint8Array(count * 3);
  chosen.forEach((r, i) => {
    pos.set([r.p.x, r.p.y, r.p.z], i * 3);
    nor.push(r.n);
    col.set(r.c, i * 3);
  });
  // bbox, uniform scale (keep aspect)
  const min = [Infinity, Infinity, Infinity],
    max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < count; i++)
    for (let a = 0; a < 3; a++) {
      min[a] = Math.min(min[a]!, pos[i * 3 + a]!);
      max[a] = Math.max(max[a]!, pos[i * 3 + a]!);
    }
  const scale = Math.max(max[0]! - min[0]!, max[1]! - min[1]!, max[2]! - min[2]!);
  // Layout: header(32) | pos u8 x3N | normal oct u8 x2N | color u8 x3N
  const buf = new ArrayBuffer(32 + count * 9);
  const dv = new DataView(buf);
  [67, 65, 84, 80].forEach((b, i) => dv.setUint8(i, b)); // 'CATP'
  dv.setUint8(4, 2);
  dv.setUint32(8, count, true);
  dv.setFloat32(12, min[0]!, true);
  dv.setFloat32(16, min[1]!, true);
  dv.setFloat32(20, min[2]!, true);
  dv.setFloat32(24, scale, true);
  dv.setFloat32(28, area, true);
  const bytes = new Uint8Array(buf);
  let o = 32;
  for (let i = 0; i < count; i++)
    for (let a = 0; a < 3; a++) {
      bytes[o++] = Math.min(
        255,
        Math.max(0, Math.floor(((pos[i * 3 + a]! - min[a]!) / scale) * 256)),
      );
    }
  for (let i = 0; i < count; i++) {
    const [a, b] = octEncode(nor[i]!);
    bytes[o++] = a;
    bytes[o++] = b;
  }
  bytes.set(col, o);
  bytes.set(radii, o + count * 3);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]!);
  return btoa(bin);
}

(async () => {
  const out: Record<number, string> = {};
  for (const id of ids) out[id] = await bakeOne(id);
  (window as any).__result = out;
  (window as any).__done = true;
})().catch((e) => {
  (window as any).__error = String(e);
  (window as any).__done = true;
});
