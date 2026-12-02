/**
 * 3D particle cats.
 *
 * Each character is a cloud of ~30k surface particles baked from the original 3D model
 * (see scripts/bake-cat-particles). Every particle stores a position, normal, fur color and
 * size, and is drawn by a small custom shader as a lit, sphere-shaded dot. Whiskers are left
 * out by the bake (it can keep them as tiny "strand" particles, see below). Packed at 9 bytes per particle, a cat
 * is ~264KB instead of a ~1MB GLB + 2MB Draco decoder.
 *
 * Binary layout (little endian):
 *   0  'CATP' magic        4  u8 version (1)     8  u32 count
 *   12 f32 x3 bbox min     24 f32 scale (largest bbox side)     28 f32 surface area
 *   32 u8 x3N positions (0..255 across `scale`)
 *      u8 x2N normals (octahedral)
 *      u8 x3N colors (sRGB)
 *      u8 x N  particle size, /64 (version 2+): bigger where the surface is sparse;
 *              < 0.4 marks a strand particle (whiskers) drawn tiny and never back-face hidden
 */
import * as THREE from 'three';

const HEADER = 32;

const VERTEX = /* glsl */ `
uniform float uTime;
uniform float uProgress;   // 0 = scattered, 1 = assembled
uniform float uPointScale; // world point size -> pixels at distance 1
attribute vec3 aScatter;
attribute float aSeed;
attribute float aSize;
varying vec3 vColor;
varying float vLight;
varying float vHide;
varying float vRim;

void main() {
  // Particles fly in from a cloud, staggered by seed
  float t = clamp((uProgress - aSeed * 0.4) / 0.6, 0.0, 1.0);
  t = 1.0 - pow(1.0 - t, 3.0);
  vec3 p = mix(position + aScatter, position, t);

  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  // Size from the particle's final depth: while flying in, particles passing close to the
  // camera would otherwise balloon into big blobs
  float finalDepth = -(modelViewMatrix * vec4(position, 1.0)).z;
  vec3 n = normalize(normalMatrix * normal);
  // Back-facing particles sit behind the visible surface; drop them so they can't
  // peek through the gaps between front particles (only once assembled)
  vec3 toCam = normalize(-mv.xyz);
  // Strand particles (whiskers, aSize < 0.4) are thin lines seen from both sides: never hidden
  float isStrand = step(aSize, 0.4);
  vHide = step(dot(n, toCam), -0.05) * step(0.999, t) * (1.0 - isStrand);

  // Fur colors already contain baked shading, so the lighting here is gentle:
  // a key light, a little wrap, and a cool rim to pop the silhouette.
  vec3 keyDir = normalize(vec3(0.45, 0.75, 0.6));
  float key = max(dot(n, keyDir), 0.0);
  float rim = pow(1.0 - clamp(n.z, 0.0, 1.0), 3.0);
  vLight = mix(0.95 + 0.22 * key, 1.0, isStrand);
  vRim = rim;
  vColor = color;

  float twinkle = 1.0 + 0.06 * sin(uTime * 2.2 + aSeed * 60.0);
  float ps = uPointScale * aSize * twinkle / finalDepth;
  // Keep strands at least one pixel so whiskers don't flicker out, but never bigger than tiny
  gl_PointSize = mix(ps, max(ps, 1.0), isStrand);
  gl_Position = projectionMatrix * mv;
  // Enlarged particles only exist to fill gaps: push them slightly behind their neighbours so
  // normal-size particles (the actual detail) always draw on top instead of being covered
  gl_Position.z += max(aSize - 1.0, 0.0) * 0.002 * gl_Position.w;
}
`;

const FRAGMENT = /* glsl */ `
uniform float uGain;
varying vec3 vColor;
varying float vLight;
varying float vHide;
varying float vRim;

void main() {
  if (vHide > 0.5) discard;
  vec2 d = gl_PointCoord * 2.0 - 1.0;
  float r2 = dot(d, d);
  if (r2 > 1.0) discard;
  // Each particle is shaded like a tiny sphere, lit from the upper left
  float sphere = sqrt(1.0 - r2);
  float spec = pow(max(dot(vec3(d.x, -d.y, sphere), normalize(vec3(-0.4, 0.5, 0.75))), 0.0), 18.0);
  // Light in linear space and let the renderer apply the same ACES tone mapping
  // the original model renders used, so colors match them
  vec3 lin = pow(vColor, vec3(2.2));
  lin *= vLight * (0.88 + 0.12 * sphere) * uGain;
  lin += spec * 0.06 + vRim * 0.04;
  gl_FragColor = vec4(lin, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

export interface CatParticles {
  points: THREE.Points;
  material: THREE.ShaderMaterial;
  /** Surface spacing between particles in model units (before any scaling) */
  spacing: number;
}

function octDecode(a: number, b: number, out: THREE.Vector3): THREE.Vector3 {
  let x = (a / 255) * 2 - 1;
  let y = (b / 255) * 2 - 1;
  const z = 1 - Math.abs(x) - Math.abs(y);
  if (z < 0) {
    const ox = (1 - Math.abs(y)) * Math.sign(x || 1);
    const oy = (1 - Math.abs(x)) * Math.sign(y || 1);
    x = ox;
    y = oy;
  }
  return out.set(x, y, z).normalize();
}

// Deterministic random so the scatter/jitter pattern is stable
function seeded(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return (s >>> 0) / 4294967296;
  };
}

/** Decode a baked particle buffer into a renderable Points object. */
export function createCatParticles(buffer: ArrayBuffer): CatParticles {
  const dv = new DataView(buffer);
  const magic = String.fromCharCode(dv.getUint8(0), dv.getUint8(1), dv.getUint8(2), dv.getUint8(3));
  if (magic !== 'CATP') throw new Error('Invalid cat particle data');
  const version = dv.getUint8(4);
  const count = dv.getUint32(8, true);
  const min = [dv.getFloat32(12, true), dv.getFloat32(16, true), dv.getFloat32(20, true)];
  const scale = dv.getFloat32(24, true);
  const area = dv.getFloat32(28, true);
  const bytes = new Uint8Array(buffer, HEADER);

  const pos = new Float32Array(count * 3);
  const nor = new Float32Array(count * 3);
  const col = new Float32Array(count * 3);
  const scatter = new Float32Array(count * 3);
  const seed = new Float32Array(count);
  const size = new Float32Array(count).fill(1);
  const rand = seeded(count);
  const n = new THREE.Vector3();
  const step = scale / 256;

  for (let i = 0; i < count; i++) {
    for (let a = 0; a < 3; a++) {
      // Jitter inside the quantization cell so no grid pattern shows
      pos[i * 3 + a] = min[a]! + (bytes[i * 3 + a]! + rand()) * step;
    }
    octDecode(bytes[count * 3 + i * 2]!, bytes[count * 3 + i * 2 + 1]!, n);
    nor[i * 3] = n.x;
    nor[i * 3 + 1] = n.y;
    nor[i * 3 + 2] = n.z;
    for (let a = 0; a < 3; a++) col[i * 3 + a] = bytes[count * 5 + i * 3 + a]! / 255;

    // Scatter: push outward along the normal plus a random swirl, mostly sideways so the cloud
    // stays in view and nothing flies right at the camera
    const r = scale * (0.45 + rand() * 0.6);
    const theta = rand() * Math.PI * 2;
    scatter[i * 3] = n.x * r * 0.5 + Math.cos(theta) * r * 0.6;
    scatter[i * 3 + 1] = n.y * r * 0.5 + (rand() - 0.3) * r;
    scatter[i * 3 + 2] = (n.z * r * 0.5 + Math.sin(theta) * r * 0.6) * 0.35;
    seed[i] = rand();
    if (version >= 2) size[i] = bytes[count * 8 + i]! / 64;
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geometry.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geometry.setAttribute('aScatter', new THREE.BufferAttribute(scatter, 3));
  geometry.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
  geometry.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();

  const material = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uProgress: { value: 1 },
      uPointScale: { value: 1 },
      uGain: { value: 1.0 },
    },
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    vertexColors: true,
  });

  return {
    points: new THREE.Points(geometry, material),
    material,
    spacing: Math.sqrt(area / count),
  };
}

/**
 * Set the particle size so neighbours overlap into a solid-looking surface.
 * @param modelScale scale applied to the points object
 * @param viewportHeight canvas height in device pixels
 */
export function sizeCatParticles(
  cat: CatParticles,
  camera: THREE.PerspectiveCamera,
  modelScale: number,
  viewportHeight: number,
  overlap = 2.1,
): void {
  const worldSize = cat.spacing * modelScale * overlap;
  const pixelsPerUnitAtDist1 =
    viewportHeight / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));
  cat.material.uniforms.uPointScale!.value = worldSize * pixelsPerUnitAtDist1;
}

export function disposeCatParticles(cat: CatParticles): void {
  cat.points.geometry.dispose();
  cat.material.dispose();
}
