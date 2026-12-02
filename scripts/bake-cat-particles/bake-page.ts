/**
 * Browser page that bakes a GLB cat model into the particle format read by
 * src/utils/catParticles.ts. Run it through ./bake.mjs (see that file for usage).
 *
 * Steps per model:
 *  1. Oversample the surface (MeshSurfaceSampler) with a prefiltered texture color
 *  2. Drop samples no outside view can see (interior geometry)
 *  3. Grid-thin to an even ~N particles (random drops would punch holes)
 *  4. Find whiskers (thin triangles sticking out, sparse line-like points) and remove them
 *     (or keep them as tiny "strand" particles with ?whiskers=1)
 *  5. Clean up the surface: drop isolated strays, recolor lone outlier colors
 *  6. Per-particle size from local density (capped), then quantize to 9 bytes per particle
 *
 * Debug: BAKE_DEBUG=1 node bake.mjs … colors strands red and enlarged particles blue.
 */
/* eslint-disable */
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { MeshSurfaceSampler } from 'three/examples/jsm/math/MeshSurfaceSampler.js';

const params = new URLSearchParams(location.search);
const ids = (params.get('ids') ?? '1').split(',').map(Number);
const TOTAL = Number(params.get('n') ?? 20000);
// Strand particles are drawn at this fraction of a surface particle (stored size, see catParticles)
const STRAND_SIZE = 0.15;
// Size of small-detail particles (dots / strokes that differ from their surroundings)
const DETAIL_SIZE = Number(params.get('detail') ?? 0.6);
// Largest a sparse surface particle may grow (relative to typical spacing); bigger reads as blobs
const SIZE_MAX = Number(params.get('smax') ?? 1.45);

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
  // Per triangle: world corners + longest edge + area, to find thin "strand" triangles later
  const tris: {
    a: THREE.Vector3;
    b: THREE.Vector3;
    c: THREE.Vector3;
    i: number[];
    len: number;
    area: number;
  }[] = [];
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
      const ta = tri.getArea();
      area += ta;
      const len = Math.max(a.distanceTo(b), b.distanceTo(cc), cc.distanceTo(a));
      tris.push({ a: a.clone(), b: b.clone(), c: cc.clone(), i: [i0, i1, i2], len, area: ta });
    }
  }
  const p = new THREE.Vector3(),
    n = new THREE.Vector3(),
    uv = new THREE.Vector2(),
    c = new THREE.Color();
  const normalMat = new THREE.Matrix3().getNormalMatrix(m.matrixWorld);
  // Even coverage: oversample, then keep one candidate per grid cell (per facing direction)
  const isVisible = buildVisibility(m);
  const candidates = TOTAL * 4;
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
  // Strands (whiskers, thin tufts) get only a few samples, so the surface cleanup would drop
  // them as noise, and sizing them like surface particles turns them into blobs. Find samples
  // with few neighbours in the dense set and keep them separately as tiny particles.
  let strands: Rec[] = [];
  let surface: Rec[] = all;
  {
    const r = Math.sqrt(area / TOTAL) * 1.5,
      r2 = r * r;
    const grid = new Map<string, number[]>();
    const keyOf = (q: THREE.Vector3) =>
      `${Math.floor(q.x / r)},${Math.floor(q.y / r)},${Math.floor(q.z / r)}`;
    all.forEach((rec, i) => {
      const k = keyOf(rec.p);
      (grid.get(k) ?? grid.set(k, []).get(k)!).push(i);
    });
    const surfaceNeighbours = (q: THREE.Vector3): number => {
      const gx = Math.floor(q.x / r),
        gy = Math.floor(q.y / r),
        gz = Math.floor(q.z / r);
      let k = 0;
      for (let dx = -1; dx <= 1; dx++)
        for (let dy = -1; dy <= 1; dy++)
          for (let dz = -1; dz <= 1; dz++)
            for (const j of grid.get(`${gx + dx},${gy + dy},${gz + dz}`) ?? [])
              if (all[j]!.p.distanceToSquared(q) < r2) k++;
      return k;
    };
    const nbCount = all.map((rec) => surfaceNeighbours(rec.p));
    const sorted = [...nbCount].sort((a, b) => a - b);
    const threshold = sorted[Math.floor(sorted.length / 2)]! * Number(params.get('strand') ?? 0.18);
    const isStrand = nbCount.map((v) => v < threshold);
    surface = all.filter((_, i) => !isStrand[i]);
    const strandCandidates = all.filter((_, i) => isStrand[i]);
    // Area-weighted sampling barely touches whiskers, so sample thin triangles along their length
    const spacing = Math.sqrt(area / TOTAL);
    const uvAttr = m.geometry.attributes.uv as THREE.BufferAttribute;
    const ua = new THREE.Vector2(),
      ub = new THREE.Vector2(),
      uc = new THREE.Vector2();
    let thinCount = 0;
    for (const t of tris) {
      const height = (2 * t.area) / t.len;
      if (!(height < spacing * Number(params.get('thinh') ?? 0.15) && t.len > spacing * 0.3))
        continue;
      thinCount++;
      const fn = new THREE.Vector3()
        .subVectors(t.b, t.a)
        .cross(new THREE.Vector3().subVectors(t.c, t.a))
        .normalize();
      ua.fromBufferAttribute(uvAttr, t.i[0]!);
      ub.fromBufferAttribute(uvAttr, t.i[1]!);
      uc.fromBufferAttribute(uvAttr, t.i[2]!);
      const steps = Math.ceil(t.len / (spacing * 0.35));
      for (let k = 0; k < steps; k++) {
        let w1 = Math.random(),
          w2 = Math.random();
        if (w1 + w2 > 1) {
          w1 = 1 - w1;
          w2 = 1 - w2;
        }
        const w0 = 1 - w1 - w2;
        const wp = new THREE.Vector3()
          .addScaledVector(t.a, w0)
          .addScaledVector(t.b, w1)
          .addScaledVector(t.c, w2);
        // Sliver triangles inside the fur surface aren't strands: keep only samples that stick out
        if (surfaceNeighbours(wp) >= threshold) continue;
        if (!isVisible(wp, fn) && !isVisible(wp, fn.clone().negate())) continue;
        const u = ua.x * w0 + ub.x * w1 + uc.x * w2,
          v = ua.y * w0 + ub.y * w1 + uc.y * w2;
        strandCandidates.push({
          p: wp,
          n: fn.clone(),
          c: bilinear(((u % 1) + 1) % 1, ((v % 1) + 1) % 1),
        });
      }
    }
    // One particle per fine cell so strands stay thin lines instead of clumps
    const fine = r * 0.3;
    const seen = new Set<string>();
    for (const rec of strandCandidates) {
      const q = rec.p;
      const k = `${Math.floor(q.x / fine)},${Math.floor(q.y / fine)},${Math.floor(q.z / fine)}`;
      if (seen.has(k)) continue;
      seen.add(k);
      strands.push(rec);
    }
    const maxStrands = Math.floor(TOTAL * 0.08);
    if (strands.length > maxStrands) {
      strands.sort(() => Math.random() - 0.5);
      strands = strands.slice(0, maxStrands);
    }
    console.log(
      `cat ${id}: ${strands.length} strand particles (${thinCount} thin triangles, density threshold ${threshold.toFixed(1)})`,
    );
  }
  let count = TOTAL - strands.length;
  // Grid thinning; grow the cell until about `count` cells are occupied so nothing has to be
  // randomly dropped afterwards (random drops are what punch holes in the surface)
  const thin = (cell: number) => {
    const kept = new Map<string, Rec>();
    const extra: Rec[] = [];
    for (const rec of surface) {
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
  // sparse spots grow to cover small gaps.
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
  // How line-like each point's neighbourhood is (0 = flat surface, 1 = a single line), from the
  // eigenvalues of the neighbour covariance. Whisker points line up; fur surface spreads in 2D.
  const linearityOf = (list: Rec[]): number[] => {
    const rad = spacing0 * 2.5,
      rad2 = rad * rad;
    const grid = new Map<string, number[]>();
    list.forEach((rec, i) => {
      const k = `${Math.floor(rec.p.x / rad)},${Math.floor(rec.p.y / rad)},${Math.floor(rec.p.z / rad)}`;
      (grid.get(k) ?? grid.set(k, []).get(k)!).push(i);
    });
    return list.map((rec) => {
      const gx = Math.floor(rec.p.x / rad),
        gy = Math.floor(rec.p.y / rad),
        gz = Math.floor(rec.p.z / rad);
      const pts: THREE.Vector3[] = [];
      for (let dx = -1; dx <= 1; dx++)
        for (let dy = -1; dy <= 1; dy++)
          for (let dz = -1; dz <= 1; dz++)
            for (const j of grid.get(`${gx + dx},${gy + dy},${gz + dz}`) ?? []) {
              const q = list[j]!.p;
              if (q.distanceToSquared(rec.p) < rad2) pts.push(q);
            }
      if (pts.length < 3) return 1; // isolated: treat as a strand
      const mean = new THREE.Vector3();
      for (const q of pts) mean.add(q);
      mean.divideScalar(pts.length);
      let xx = 0,
        yy = 0,
        zz = 0,
        xy = 0,
        yz = 0,
        xz = 0;
      for (const q of pts) {
        const x = q.x - mean.x,
          y = q.y - mean.y,
          z = q.z - mean.z;
        xx += x * x;
        yy += y * y;
        zz += z * z;
        xy += x * y;
        yz += y * z;
        xz += x * z;
      }
      // Eigenvalues of the symmetric 3x3 covariance (closed form)
      const p1 = xy * xy + yz * yz + xz * xz;
      const q0 = (xx + yy + zz) / 3;
      const p2 = (xx - q0) ** 2 + (yy - q0) ** 2 + (zz - q0) ** 2 + 2 * p1;
      if (p2 < 1e-20) return 0;
      const pp = Math.sqrt(p2 / 6);
      const b00 = (xx - q0) / pp,
        b11 = (yy - q0) / pp,
        b22 = (zz - q0) / pp;
      const b01 = xy / pp,
        b12 = yz / pp,
        b02 = xz / pp;
      const det =
        b00 * (b11 * b22 - b12 * b12) -
        b01 * (b01 * b22 - b12 * b02) +
        b02 * (b01 * b12 - b11 * b02);
      const phi = Math.acos(Math.max(-1, Math.min(1, det / 2))) / 3;
      const l1 = q0 + 2 * pp * Math.cos(phi);
      const l3 = q0 + 2 * pp * Math.cos(phi + (2 * Math.PI) / 3);
      const l2 = 3 * q0 - l1 - l3;
      return l1 > 0 ? (l1 - l2) / l1 : 0;
    });
  };
  // Sparse surface points grow to cover small gaps; line-like or stray points (whiskers, fur
  // strands) are drawn tiny instead — blowing them up is what made blobs around the face.
  {
    const k5 = k5Of(chosen);
    const lin = linearityOf(chosen);
    const linMax = Number(params.get('lin') ?? 0.8);
    const surfaceOnly: Rec[] = [];
    let moved = 0,
      dropped = 0;
    chosen.forEach((rec, i) => {
      const sparse = k5[i]! / spacing0;
      const lineLike = sparse > 0.9 && lin[i]! > linMax;
      if (lineLike) {
        strands.push(rec); // whisker: drawn tiny
        moved++;
      } else if (sparse >= 2.2) {
        dropped++; // lone stray: drawing it at any size shows as a speck or a blob
      } else surfaceOnly.push(rec);
    });
    chosen = surfaceOnly;
    console.log(`cat ${id}: ${moved} line-like points drawn as strands, ${dropped} strays dropped`);
  }
  let nSurface = chosen.length;
  let surfaceK5 = k5Of(chosen);
  // Whiskers are left out: even as tiny particles they read as noise around the face.
  // Bake with ?whiskers=1 to keep them as fine strand particles.
  if (params.get('whiskers')) chosen = chosen.concat(strands);
  else {
    // Whisker roots crowd together on the muzzle and pass as surface: give surface particles
    // next to a removed whisker the colour of the face around them (no hole, no dark clump)
    const near = spacing0 * 1.2,
      gridSize = spacing0 * 3;
    const cell = (q: THREE.Vector3, size: number) =>
      `${Math.floor(q.x / size)},${Math.floor(q.y / size)},${Math.floor(q.z / size)}`;
    const strandGrid = new Map<string, THREE.Vector3[]>();
    for (const st of strands) {
      const k = cell(st.p, gridSize);
      (strandGrid.get(k) ?? strandGrid.set(k, []).get(k)!).push(st.p);
    }
    const nearStrand = (q: THREE.Vector3, radius: number): boolean => {
      const r2 = radius * radius;
      const gx = Math.floor(q.x / gridSize),
        gy = Math.floor(q.y / gridSize),
        gz = Math.floor(q.z / gridSize);
      for (let dx = -1; dx <= 1; dx++)
        for (let dy = -1; dy <= 1; dy++)
          for (let dz = -1; dz <= 1; dz++)
            for (const o of strandGrid.get(`${gx + dx},${gy + dy},${gz + dz}`) ?? [])
              if (o.distanceToSquared(q) < r2) return true;
      return false;
    };
    // Enlarged particles right next to a whisker are its root sticking out of the face: drop
    const keep = chosen.map(
      (rec, i) => !(surfaceK5[i]! / spacing0 / 1.25 > 1.0 && nearStrand(rec.p, spacing0 * 3)),
    );
    const droppedRoots = keep.filter((k) => !k).length;
    chosen = chosen.filter((_, i) => keep[i]);
    surfaceK5 = surfaceK5.filter((_, i) => keep[i]);
    nSurface = chosen.length;
    const tainted = chosen.map((rec) => nearStrand(rec.p, near));
    const far = spacing0 * 3,
      far2 = far * far;
    const surfGrid = new Map<string, number[]>();
    chosen.forEach((rec, i) => {
      if (tainted[i]) return;
      const k = cell(rec.p, far);
      (surfGrid.get(k) ?? surfGrid.set(k, []).get(k)!).push(i);
    });
    let recolored = 0;
    chosen = chosen.map((rec, i) => {
      if (!tainted[i]) return rec;
      const gx = Math.floor(rec.p.x / far),
        gy = Math.floor(rec.p.y / far),
        gz = Math.floor(rec.p.z / far);
      const cs: [number, number, number][] = [];
      for (let dx = -1; dx <= 1; dx++)
        for (let dy = -1; dy <= 1; dy++)
          for (let dz = -1; dz <= 1; dz++)
            for (const j of surfGrid.get(`${gx + dx},${gy + dy},${gz + dz}`) ?? []) {
              const o = chosen[j]!;
              if (o.p.distanceToSquared(rec.p) < far2 && o.n.dot(rec.n) > 0.2) cs.push(o.c);
            }
      if (cs.length < 3) return rec;
      const med = (k: 0 | 1 | 2) => cs.map((c) => c[k]).sort((x, y) => x - y)[cs.length >> 1]!;
      recolored++;
      return { ...rec, c: [med(0), med(1), med(2)] as [number, number, number] };
    });
    console.log(
      `cat ${id}: ${strands.length} whisker/strand particles removed, ` +
        `${droppedRoots} root particles dropped, ${recolored} recolored`,
    );
  }
  count = chosen.length;
  const radii = new Uint8Array(count);
  surfaceK5.forEach((k, i) => {
    const rel = Math.min(SIZE_MAX, Math.max(0.6, k / spacing0 / 1.25)); // 1.0 ~ typical spacing
    radii[i] = Math.round(rel * 64);
  });
  for (let i = nSurface; i < count; i++) radii[i] = Math.round(STRAND_SIZE * 64);
  // Small painted details (whisker-pad dots, thin strokes) are smaller than a particle; drawn at
  // full size they turn into grey blotches. Shrink particles that clearly differ from most of
  // their neighbours so a detail stays a small dot surrounded by its background color.
  {
    const lum = (c: [number, number, number]) => 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2];
    const rad = spacing0 * 2,
      rad2 = rad * rad;
    const grid = new Map<string, number[]>();
    for (let i = 0; i < nSurface; i++) {
      const q = chosen[i]!.p;
      const k = `${Math.floor(q.x / rad)},${Math.floor(q.y / rad)},${Math.floor(q.z / rad)}`;
      (grid.get(k) ?? grid.set(k, []).get(k)!).push(i);
    }
    let shrunk = 0;
    for (let i = 0; i < nSurface; i++) {
      const rec = chosen[i]!;
      const gx = Math.floor(rec.p.x / rad),
        gy = Math.floor(rec.p.y / rad),
        gz = Math.floor(rec.p.z / rad);
      const myL = lum(rec.c);
      let nb = 0,
        similar = 0;
      for (let dx = -1; dx <= 1; dx++)
        for (let dy = -1; dy <= 1; dy++)
          for (let dz = -1; dz <= 1; dz++)
            for (const j of grid.get(`${gx + dx},${gy + dy},${gz + dz}`) ?? []) {
              if (j === i) continue;
              const o = chosen[j]!;
              if (o.p.distanceToSquared(rec.p) >= rad2 || o.n.dot(rec.n) < 0.2) continue;
              nb++;
              if (Math.abs(lum(o.c) - myL) < 45) similar++;
            }
      if (nb >= 6 && similar < nb * 0.35) {
        radii[i] = Math.min(radii[i]!, Math.round(DETAIL_SIZE * 64));
        shrunk++;
      }
    }
    console.log(`cat ${id}: ${shrunk} detail particles shrunk`);
  }
  if (params.get('debug')) {
    // Debug view: strands red, enlarged surface particles blue
    chosen = chosen.map((r, i) =>
      i >= nSurface ? { ...r, c: [255, 0, 0] } : radii[i]! > 64 ? { ...r, c: [0, 80, 255] } : r,
    );
  }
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
