import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { PLATFORMS, STAGE_END } from './logic';

// Stage 1, "Sunbaked Ford": a desert river town. The owner judges a game by its sets, so the
// scene is built in many layers and dressed densely:
//   z  +3 .. +6   foreground props in front of the hero (kept low)
//   z   0         the play layer: ground, scaffold decks, crates
//   z  -3 .. -12  the street: houses, walls, palms, wrecks, poles and wires
//   z -18 .. -45  the town behind, then dunes
//   z -70 .. -160 mesas in the haze, and the sky
// Everything static is merged per material, so the whole set costs a handful of draw calls.

const rand = (() => {
  let s = 20261206;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
})();
const pick = <T,>(a: T[]) => a[Math.floor(rand() * a.length)];
const between = (a: number, b: number) => a + rand() * (b - a);

export type Theme = {
  id: string; name: string;
  ground: string[]; dirt: string; stone: string; plaster: string[]; leaves: string[];
  sky: [string, string, string, string]; sun: { x: number; y: number; color: number; power: number; glow: string };
  hemi: [number, number, number]; fog: { color: number; near: number; far: number };
  water: number; dune: number; far: number; jungle: boolean;
};

export const THEMES: Record<string, Theme> = {
  noon: {
    id: 'noon', name: 'Desert town, midday',
    ground: ['#d9b47c', '#c9a16a', '#e8c993', '#b88f5c', '#f0d8a8'], dirt: '#a88358', stone: '#b98b5b',
    plaster: ['#d8b98c', '#e2c9a0', '#c99a6a', '#d6a77c', '#b9c4b0'], leaves: ['#55762a', '#6a8a33', '#4a6524', '#7c9a3f'],
    sky: ['#5f93c4', '#a9c7d8', '#ecd3a4', '#f3c98a'], sun: { x: -18, y: 26, color: 0xffe2b0, power: 2.6, glow: '255,240,200' },
    hemi: [0xcfe0f0, 0xb88a55, 1.1], fog: { color: 0xe9cf9f, near: 45, far: 210 }, water: 0x4d7f86, dune: 0xd4a46a, far: 0xc28a5c, jungle: false,
  },
  dusk: {
    id: 'dusk', name: 'Desert town, sunset',
    ground: ['#c98f5c', '#b97c4c', '#dba06a', '#a86c40', '#e6b07a'], dirt: '#8f6243', stone: '#a5714a',
    plaster: ['#c99a72', '#d6a882', '#b77f58', '#c98f6a', '#a99a8a'], leaves: ['#4a5a26', '#5c6c2c', '#3d4b1f', '#6d7a35'],
    sky: ['#3b3f78', '#a4628a', '#f08a52', '#ffb35c'], sun: { x: -40, y: 9, color: 0xff9a52, power: 3.2, glow: '255,190,110' },
    hemi: [0x8a7ab8, 0x8a4a2a, 0.75], fog: { color: 0xd98a5a, near: 35, far: 190 }, water: 0x8a5a6a, dune: 0xb9784a, far: 0x8a4e44, jungle: false,
  },
  jungle: {
    id: 'jungle', name: 'Jungle river ruins, misty morning',
    ground: ['#6b6a3c', '#5a5a32', '#7a7444', '#4c4a2a', '#8a8450'], dirt: '#6a5338', stone: '#8a8c78',
    plaster: ['#8f9480', '#7f8a74', '#9a9a84', '#868c70', '#7a8470'], leaves: ['#2f6a2a', '#3f7d30', '#245a22', '#4f8f3a'],
    sky: ['#8fb3b0', '#b9cfc4', '#dfe6d4', '#eef0e0'], sun: { x: -14, y: 30, color: 0xfff1cf, power: 2.1, glow: '255,250,230' },
    hemi: [0xd4e8dc, 0x55603a, 1.2], fog: { color: 0xc9d8cc, near: 22, far: 120 }, water: 0x4f6e5a, dune: 0x4f7a3c, far: 0x5f7f5a, jungle: true,
  },
};

// ---- textures painted once on canvases --------------------------------------------------

function paint(size: number, draw: (g: CanvasRenderingContext2D, s: number) => void, repeat = true) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  draw(c.getContext('2d')!, size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

function speckle(g: CanvasRenderingContext2D, s: number, n: number, colors: string[], max = 2) {
  for (let i = 0; i < n; i++) {
    g.fillStyle = pick(colors);
    const r = between(0.5, max);
    g.fillRect(rand() * s, rand() * s, r, r);
  }
}

const sandTex = (T: Theme) => paint(256, (g, s) => {
  g.fillStyle = T.ground[0];
  g.fillRect(0, 0, s, s);
  for (let i = 0; i < 40; i++) { // soft wind ripples
    g.strokeStyle = `rgba(150,105,60,${between(0.05, 0.12)})`;
    g.lineWidth = between(1, 3);
    g.beginPath();
    const y = rand() * s;
    g.moveTo(0, y);
    g.bezierCurveTo(s * 0.3, y + between(-8, 8), s * 0.6, y + between(-8, 8), s, y);
    g.stroke();
  }
  speckle(g, s, 2600, T.ground.slice(1), 2.2);
  speckle(g, s, 60, ['#8f6b48', '#7a5a3c', '#a58a6b'], 5); // pebbles
});

const dirtTex = (T: Theme) => paint(256, (g, s) => {
  g.fillStyle = T.dirt;
  g.fillRect(0, 0, s, s);
  speckle(g, s, 3000, ['#96714a', '#b8946a', '#8a6844', '#c4a274'], 2.5);
  for (let i = 0; i < 6; i++) { // cart ruts
    g.fillStyle = 'rgba(90,64,40,.18)';
    g.fillRect(0, rand() * s, s, between(3, 7));
  }
});

/** Sandstone blocks with mortar, chips and a dusty base. */
const stoneTex = (T: Theme) => paint(256, (g, s) => {
  g.fillStyle = T.stone;
  const base = new THREE.Color(T.stone);
  const [br, bg, bb] = [base.r * 255 + 15, base.g * 255 + 15, base.b * 255 + 15];
  g.fillRect(0, 0, s, s);
  const rows = 8;
  const rh = s / rows;
  for (let r = 0; r < rows; r++) {
    let x = r % 2 ? -rh : 0;
    while (x < s) {
      const w = between(rh * 1.3, rh * 2.4);
      const tone = between(-18, 18);
      g.fillStyle = `rgb(${br + tone},${bg + tone},${bb + tone})`;
      g.fillRect(x + 2, r * rh + 2, w - 4, rh - 4);
      g.fillStyle = 'rgba(255,240,210,.12)';
      g.fillRect(x + 2, r * rh + 2, w - 4, 3);
      x += w;
    }
  }
  speckle(g, s, 1400, ['rgba(80,50,30,.25)', 'rgba(255,235,200,.2)'], 2);
  if (T.jungle) for (let i = 0; i < 30; i++) { // moss in the joints
    g.fillStyle = `rgba(${pick(['60,100,40', '80,120,50', '45,80,35'])},${between(0.3, 0.6)})`;
    g.beginPath();
    g.ellipse(rand() * s, rand() * s, between(6, 26), between(3, 10), 0, 0, Math.PI * 2);
    g.fill();
  }
  for (let i = 0; i < 7; i++) { // cracks
    g.strokeStyle = 'rgba(60,40,25,.45)';
    g.lineWidth = 1.2;
    g.beginPath();
    let x = rand() * s, y = rand() * s;
    g.moveTo(x, y);
    for (let k = 0; k < 5; k++) g.lineTo((x += between(-14, 14)), (y += between(4, 14)));
    g.stroke();
  }
});

/** Lime plaster over mud brick, flaking at the edges. */
const plasterTex = (base: string) => paint(256, (g, s) => {
  g.fillStyle = base;
  g.fillRect(0, 0, s, s);
  speckle(g, s, 2200, ['rgba(0,0,0,.06)', 'rgba(255,255,255,.08)'], 3);
  for (let i = 0; i < 4; i++) { // bare brick where the plaster fell off, with ragged edges
    const cx = rand() * s, cy = rand() * s, rx = between(10, 30), ry = between(6, 16);
    g.save();
    g.beginPath();
    for (let a = 0; a < Math.PI * 2; a += 0.5) g.lineTo(cx + Math.cos(a) * rx * between(0.6, 1.2), cy + Math.sin(a) * ry * between(0.6, 1.2));
    g.closePath();
    g.clip();
    g.fillStyle = 'rgba(150,100,66,.55)';
    g.fillRect(cx - rx * 1.3, cy - ry * 1.3, rx * 2.6, ry * 2.6);
    g.strokeStyle = 'rgba(80,52,32,.35)';
    for (let yy = cy - ry * 1.3; yy < cy + ry * 1.3; yy += 6) g.strokeRect(cx - rx * 1.3 + ((yy / 6) % 2) * 5, yy, 11, 6);
    g.restore();
  }
  for (let i = 0; i < 5; i++) { // rain streaks under the roof line
    g.fillStyle = 'rgba(80,60,40,.07)';
    g.fillRect(rand() * s, 0, between(4, 12), between(30, 120));
  }
  const grime = g.createLinearGradient(0, s * 0.65, 0, s);
  grime.addColorStop(0, 'rgba(90,60,35,0)');
  grime.addColorStop(1, 'rgba(90,60,35,.35)');
  g.fillStyle = grime;
  g.fillRect(0, 0, s, s);
});

const woodTex = () => paint(128, (g, s) => {
  const planks = 4;
  for (let i = 0; i < planks; i++) {
    const tone = between(-20, 15);
    g.fillStyle = `rgb(${120 + tone},${82 + tone},${50 + tone})`;
    g.fillRect(0, (i * s) / planks, s, s / planks);
    g.strokeStyle = 'rgba(40,25,15,.5)';
    g.strokeRect(0, (i * s) / planks, s, s / planks);
    for (let k = 0; k < 6; k++) {
      g.strokeStyle = 'rgba(60,40,22,.25)';
      g.beginPath();
      const y = (i * s) / planks + rand() * (s / planks);
      g.moveTo(0, y);
      g.lineTo(s, y + between(-3, 3));
      g.stroke();
    }
  }
});

const clothTex = (a: string, b: string) => paint(64, (g, s) => {
  for (let i = 0; i < 8; i++) {
    g.fillStyle = i % 2 ? a : b;
    g.fillRect((i * s) / 8, 0, s / 8, s);
  }
  speckle(g, s, 200, ['rgba(0,0,0,.08)', 'rgba(255,255,255,.08)'], 2);
});

const frondTex = (T: Theme) => paint(128, (g, s) => {
  g.clearRect(0, 0, s, s);
  g.strokeStyle = '#5b6b2c';
  g.lineWidth = 3;
  g.beginPath();
  g.moveTo(0, s / 2);
  g.lineTo(s, s / 2);
  g.stroke();
  for (let i = 0; i < 26; i++) { // leaflets along the rib, shorter towards the tip
    const x = (i / 26) * s;
    const len = (1 - i / 30) * s * 0.42;
    for (const side of [-1, 1]) {
      g.strokeStyle = pick(T.leaves);
      g.lineWidth = 3;
      g.beginPath();
      g.moveTo(x, s / 2);
      g.lineTo(x + len * 0.5, s / 2 + side * len);
      g.stroke();
    }
  }
}, false);

const skyTex = (T: Theme) => paint(512, (g, s) => {
  const sky = g.createLinearGradient(0, 0, 0, s);
  T.sky.forEach((c, i) => sky.addColorStop([0, 0.45, 0.72, 1][i], c));
  g.fillStyle = sky;
  g.fillRect(0, 0, s, s);
  const sun = g.createRadialGradient(s * 0.3, s * 0.42, 4, s * 0.3, s * 0.42, s * 0.35);
  sun.addColorStop(0, 'rgba(255,250,225,1)');
  sun.addColorStop(0.08, `rgba(${T.sun.glow},.85)`);
  sun.addColorStop(1, `rgba(${T.sun.glow},0)`);
  g.fillStyle = sun;
  g.fillRect(0, 0, s, s);
  for (let i = 0; i < 14; i++) { // thin high clouds
    g.fillStyle = `rgba(255,255,255,${between(0.08, 0.22)})`;
    g.beginPath();
    g.ellipse(rand() * s, between(0.08, 0.4) * s, between(30, 90), between(3, 8), 0, 0, Math.PI * 2);
    g.fill();
  }
}, false);

// ---- building blocks ---------------------------------------------------------------------

/** A box whose texture repeats every `tile` metres, so big walls do not stretch their bricks. */
export function wbox(w: number, h: number, d: number, tile = 2) {
  const geo = new THREE.BoxGeometry(w, h, d);
  const uv = geo.attributes.uv as THREE.BufferAttribute;
  const dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]]; // +x -x +y -y +z -z
  for (let f = 0; f < 6; f++) {
    for (let v = 0; v < 4; v++) {
      const i = f * 4 + v;
      uv.setXY(i, (uv.getX(i) * dims[f][0]) / tile, (uv.getY(i) * dims[f][1]) / tile);
    }
  }
  return geo;
}

type Mat = THREE.Material;

/** Collects pieces per material, then merges each material's pieces into one mesh. */
export class SetBuilder {
  private parts = new Map<Mat, THREE.BufferGeometry[]>();
  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private e = new THREE.Euler();

  add(geo: THREE.BufferGeometry, mat: Mat, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
    this.q.setFromEuler(this.e.set(rx, ry, rz));
    this.m.compose(new THREE.Vector3(x, y, z), this.q, new THREE.Vector3(sx, sy, sz));
    const g = (geo.index ? geo.toNonIndexed() : geo.clone()).applyMatrix4(this.m);
    for (const name of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(name)) g.deleteAttribute(name);
    if (!this.parts.has(mat)) this.parts.set(mat, []);
    this.parts.get(mat)!.push(g);
  }

  /** A box standing on y (its base), centred on x and z. */
  block(w: number, h: number, d: number, mat: Mat, x: number, y: number, z: number, ry = 0, tile = 2) {
    this.add(wbox(w, h, d, tile), mat, x, y + h / 2, z, 0, ry);
  }

  build(scene: THREE.Scene, shadows: (m: Mat) => { cast: boolean; receive: boolean }) {
    for (const [mat, list] of this.parts) {
      const mesh = new THREE.Mesh(mergeGeometries(list), mat);
      const s = shadows(mat);
      mesh.castShadow = s.cast;
      mesh.receiveShadow = s.receive;
      mesh.matrixAutoUpdate = false;
      mesh.updateMatrix();
      scene.add(mesh);
    }
    this.parts.clear();
  }
}

// ---- the stage ------------------------------------------------------------------------

/** Soft reflections for metal (guns, robots, barrels); without them polished metal renders black. */
export function addReflections(renderer: THREE.WebGLRenderer, scene: THREE.Scene) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.4;
  pmrem.dispose();
}

export function buildWorld(scene: THREE.Scene, T: Theme = THEMES.noon) {
  const tex = { sand: sandTex(T), dirt: dirtTex(T), stone: stoneTex(T), wood: woodTex(), frond: frondTex(T) };
  const plasters = T.plaster.map(plasterTex);
  const cloths = [['#b8312f', '#e8d6b0'], ['#2f5f8a', '#e6dcc4'], ['#c9822b', '#5d3b22'], ['#6b8a3a', '#e9dcc0']].map(([a, b]) => clothTex(a, b));

  const M = {
    sand: new THREE.MeshStandardMaterial({ map: tex.sand, roughness: 1 }),
    dirt: new THREE.MeshStandardMaterial({ map: tex.dirt, roughness: 1 }),
    stone: new THREE.MeshStandardMaterial({ map: tex.stone, roughness: 0.95 }),
    farStone: new THREE.MeshStandardMaterial({ color: T.far, roughness: 1, flatShading: true }),
    plaster: plasters.map((t) => new THREE.MeshStandardMaterial({ map: t, roughness: 0.95 })),
    wood: new THREE.MeshStandardMaterial({ map: tex.wood, roughness: 0.85 }),
    darkWood: new THREE.MeshStandardMaterial({ color: 0x4a3322, roughness: 0.9 }),
    cloth: cloths.map((t) => new THREE.MeshStandardMaterial({ map: t, roughness: 0.9, side: THREE.DoubleSide })),
    hole: new THREE.MeshStandardMaterial({ color: 0x1d140e, roughness: 1 }),
    rust: new THREE.MeshStandardMaterial({ color: 0x7a4428, metalness: 0.5, roughness: 0.8 }),
    paintedRust: new THREE.MeshStandardMaterial({ color: 0x5c6b4a, metalness: 0.4, roughness: 0.75 }),
    tyre: new THREE.MeshStandardMaterial({ color: 0x1b1b1b, roughness: 0.95 }),
    sack: new THREE.MeshStandardMaterial({ color: 0xa8916a, roughness: 1 }),
    trunk: new THREE.MeshStandardMaterial({ color: 0x7a6248, roughness: 1 }),
    frond: new THREE.MeshStandardMaterial({ map: tex.frond, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.9 }),
    wire: new THREE.MeshStandardMaterial({ color: 0x1a1a1a, roughness: 0.8 }),
    barrelRed: new THREE.MeshStandardMaterial({ color: 0x9b2f22, metalness: 0.5, roughness: 0.55 }),
    barrelBlue: new THREE.MeshStandardMaterial({ color: 0x2c4d6e, metalness: 0.5, roughness: 0.55 }),
    pot: new THREE.MeshStandardMaterial({ color: 0xa4552f, roughness: 0.9 }),
    water: new THREE.MeshStandardMaterial({ color: T.water, metalness: 0.2, roughness: 0.15, transparent: true, opacity: 0.88 }),
    dune: new THREE.MeshStandardMaterial({ color: T.dune, roughness: 1, flatShading: true }),
    canopy: T.leaves.map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.9, flatShading: true })),
    bark: new THREE.MeshStandardMaterial({ color: 0x4f4232, roughness: 1 }),
    vine: new THREE.MeshStandardMaterial({ color: 0x2f5424, roughness: 1 }),
  };
  tex.sand.repeat.set(1, 1);

  const near = new SetBuilder();
  const S = near;

  // Ground: sand everywhere, a packed-dirt street through the town, a river far behind.
  const LEN = STAGE_END + 40;
  S.add(wbox(LEN, 0.4, 60, 4), M.sand, LEN / 2 - 20, -0.2, -22);
  S.add(wbox(LEN, 0.02, 7, 3), M.dirt, LEN / 2 - 20, 0.01, 0.3);
  const river = new THREE.Mesh(new THREE.PlaneGeometry(LEN + 200, 18), M.water);
  river.rotation.x = -Math.PI / 2;
  river.position.set(LEN / 2, 0.05, -56);
  scene.add(river);

  // ---- props ----
  const palm = (x: number, z: number, h = between(5, 8)) => {
    const lean = between(-0.25, 0.25);
    const segs = 6;
    let px = x, py = 0;
    for (let i = 0; i < segs; i++) {
      const len = h / segs;
      const a = lean * (i / segs) * 1.6;
      const geo = new THREE.CylinderGeometry(0.15 - i * 0.012, 0.2 - i * 0.012, len, 9);
      S.add(geo, M.trunk, px - Math.sin(a) * len / 2, py + Math.cos(a) * len / 2, z, 0, 0, a);
      S.add(new THREE.TorusGeometry(0.19 - i * 0.012, 0.03, 4, 9), M.darkWood, px, py + 0.05, z, Math.PI / 2, 0, a);
      px -= Math.sin(a) * len;
      py += Math.cos(a) * len;
    }
    // Each frond is two crossed planes, so it never shows edge-on to the side camera.
    const flat = new THREE.PlaneGeometry(2.8, 0.9).translate(1.4, 0, 0);
    const frond = mergeGeometries([flat, flat.clone().rotateX(Math.PI / 2)]);
    for (let i = 0; i < 10; i++) {
      S.add(frond, M.frond, px, py, z, between(-0.3, 0.3), (i / 10) * Math.PI * 2 + between(-0.2, 0.2), -between(0.25, 0.85));
    }
    for (let i = 0; i < 4; i++) S.add(new THREE.SphereGeometry(0.11, 7, 5), M.darkWood, px + between(-0.2, 0.2), py - 0.15, z + between(-0.2, 0.2));
  };

  const barrel = (x: number, z: number, y = 0, tipped = false) => {
    const mat = pick([M.barrelRed, M.barrelBlue, M.rust, M.paintedRust]);
    const geo = new THREE.CylinderGeometry(0.32, 0.32, 0.9, 14);
    if (tipped) S.add(geo, mat, x, y + 0.32, z, Math.PI / 2, between(-1, 1), 0);
    else {
      S.add(geo, mat, x, y + 0.45, z);
      for (const ry of [0.2, 0.7]) S.add(new THREE.TorusGeometry(0.325, 0.025, 4, 14), M.rust, x, y + ry, z, Math.PI / 2);
    }
  };

  const sandbags = (x: number, z: number, width: number, rows = 3, ry = 0) => {
    for (let r = 0; r < rows; r++) {
      const n = Math.max(1, Math.floor(width / 0.6) - r);
      for (let i = 0; i < n; i++) {
        const lx = -((n - 1) * 0.6) / 2 + i * 0.6 + between(-0.04, 0.04);
        const geo = new THREE.SphereGeometry(0.5, 10, 6);
        S.add(geo, M.sack, x + Math.cos(ry) * lx, 0.15 + r * 0.26, z - Math.sin(ry) * lx, 0, ry + between(-0.1, 0.1), between(-0.05, 0.05), 0.62, 0.3, 0.42);
      }
    }
  };

  const rubble = (x: number, z: number, n = 8, spread = 1.4) => {
    for (let i = 0; i < n; i++) {
      const s = between(0.15, 0.6);
      S.add(wbox(s, s * between(0.4, 0.9), s * between(0.6, 1.2), 1), M.stone, x + between(-spread, spread), s * 0.2, z + between(-spread * 0.5, spread * 0.5), between(-0.4, 0.4), between(0, 3), between(-0.4, 0.4));
    }
  };

  const wreck = (x: number, z: number, ry: number) => { // a burnt-out truck
    const tilt = between(-0.08, 0.08);
    const at = (dx: number, dz: number) => [x + Math.cos(ry) * dx + Math.sin(ry) * dz, z - Math.sin(ry) * dx + Math.cos(ry) * dz] as const;
    let [px, pz] = at(1.3, 0);
    S.add(wbox(1.6, 1.4, 2, 1), M.paintedRust, px, 1.25, pz, 0, ry, tilt);
    [px, pz] = at(1.6, 0);
    S.add(wbox(0.6, 0.6, 1.8, 1), M.hole, px + 0.01, 1.55, pz, 0, ry, tilt);
    [px, pz] = at(-1, 0);
    S.add(wbox(3, 0.5, 2.1, 1), M.rust, px, 0.85, pz, 0, ry, tilt);
    [px, pz] = at(-1, 1.02);
    S.add(wbox(3, 0.6, 0.08, 1), M.rust, px, 1.35, pz, 0, ry, 0.15); // a bent side panel
    for (const [dx, dz] of [[1.4, 1.05], [1.4, -1.05], [-1.6, 1.05], [-1.6, -1.05]]) {
      [px, pz] = at(dx, dz);
      const flat = dx < 0 && dz > 0;
      S.add(new THREE.CylinderGeometry(0.45, 0.45, 0.35, 14), M.tyre, px, flat ? 0.3 : 0.45, pz, Math.PI / 2, ry, 0);
    }
  };

  const pole = (x: number, z: number) => {
    S.add(new THREE.CylinderGeometry(0.09, 0.12, 7.5, 7), M.darkWood, x, 3.75, z, 0, 0, between(-0.05, 0.05));
    S.add(wbox(1.4, 0.12, 0.12, 1), M.darkWood, x, 6.9, z);
    return { x, z, y: 6.95 };
  };

  const awning = (x: number, z: number, w: number, y: number) => {
    const mat = pick(M.cloth);
    const geo = new THREE.PlaneGeometry(w, 1.6, 8, 1);
    const pos = geo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) pos.setZ(i, Math.sin((pos.getX(i) / w) * Math.PI * 4) * 0.04); // sag between ribs
    S.add(geo, mat, x, y, z + 0.75, -1.1, 0, 0);
    S.add(new THREE.CylinderGeometry(0.04, 0.04, y, 6), M.darkWood, x - w / 2 + 0.1, y / 2 - 0.35, z + 1.4);
    S.add(new THREE.CylinderGeometry(0.04, 0.04, y, 6), M.darkWood, x + w / 2 - 0.1, y / 2 - 0.35, z + 1.4);
  };

  /** A rainforest giant: buttressed trunk, layered canopy, vines hanging down. */
  const tree = (x: number, z: number, h = between(9, 15)) => {
    S.add(new THREE.CylinderGeometry(0.35, 0.6, h, 9), M.bark, x, h / 2, z);
    for (let i = 0; i < 4; i++) S.add(wbox(0.15, 1.4, 1.2, 1), M.bark, x, 0.6, z, 0, (i / 4) * Math.PI * 2 + 0.4, 0); // buttress roots
    for (let i = 0; i < 6; i++) {
      const r = between(1.8, 3.4);
      S.add(new THREE.IcosahedronGeometry(r, 1), pick(M.canopy), x + between(-2.5, 2.5), h + between(-1.5, 1.5), z + between(-1.5, 1.5), 0, 0, 0, 1, 0.6, 1);
    }
    for (let i = 0; i < 5; i++) {
      const len = between(2, 6);
      S.add(new THREE.CylinderGeometry(0.03, 0.03, len, 4), M.vine, x + between(-2.5, 2.5), h - 1 - len / 2, z + between(0.5, 2));
    }
  };

  /** Ferns and bushes on the forest floor. */
  const bush = (x: number, z: number) => {
    for (let i = 0; i < 3; i++) S.add(new THREE.IcosahedronGeometry(between(0.4, 0.9), 0), pick(M.canopy), x + between(-0.6, 0.6), 0.3, z + between(-0.4, 0.4), 0, rand() * 3, 0, 1, 0.7, 1);
  };

  /** A flat-roofed town house: plaster, beam ends, dark windows, a door, sometimes an awning. */
  const house = (x: number, z: number, w: number, h: number, d: number) => {
    const wall = T.jungle ? M.stone : pick(M.plaster);
    S.block(w, h, d, wall, x, 0, z, 0, 3);
    S.block(w + 0.2, 0.3, d + 0.2, wall, x, h, z, 0, 3); // parapet
    for (let i = 0; i < Math.floor(w / 0.9); i++) { // roof beams poking out
      S.add(new THREE.CylinderGeometry(0.08, 0.08, 0.5, 6), M.darkWood, x - w / 2 + 0.45 + i * 0.9, h - 0.35, z + d / 2 + 0.2, Math.PI / 2, 0, 0);
    }
    const floors = Math.max(1, Math.floor(h / 3));
    for (let f = 0; f < floors; f++) {
      const n = Math.max(1, Math.floor(w / 2.2));
      for (let i = 0; i < n; i++) {
        if (f === 0 && i === Math.floor(n / 2)) continue; // door goes here
        const wx = x - w / 2 + (w / n) * (i + 0.5);
        const wy = 1.3 + f * 3;
        S.block(0.75, 1.05, 0.1, M.hole, wx, wy, z + d / 2 + 0.01);
        S.block(0.95, 0.12, 0.25, M.darkWood, wx, wy - 0.1, z + d / 2 + 0.05);
        if (rand() < 0.35) S.block(0.38, 1.0, 0.06, M.darkWood, wx - 0.2, wy + 0.02, z + d / 2 + 0.1, 0.5); // a shutter hanging open
      }
    }
    S.block(1.1, 2.1, 0.1, M.hole, x, 0, z + d / 2 + 0.01);
    S.block(1.4, 0.18, 0.3, M.darkWood, x, 2.1, z + d / 2 + 0.05);
    if (rand() < 0.55) awning(x + between(-w / 4, w / 4), z + d / 2, Math.min(w * 0.6, 3.2), 2.7);
    if (rand() < 0.5) for (let i = 0; i < 3; i++) S.add(new THREE.SphereGeometry(0.28, 9, 7), M.pot, x + w / 2 - 0.4 - i * 0.6, 0.25, z + d / 2 + 0.4, 0, 0, 0, 1, 1.25, 1);
    if (rand() < 0.4) barrel(x - w / 2 + 0.5, z + d / 2 + 0.5, h + 0.15);
  };

  /** A broken stretch of fort wall: crenellations missing, holes punched through. */
  const fortWall = (x0: number, x1: number, z: number, h: number) => {
    for (let x = x0; x < x1; x += 2) {
      const top = h - (rand() < 0.3 ? between(1, 3) : 0);
      S.block(2, top, 1.4, M.stone, x + 1, 0, z, 0, 2.5);
      if (top === h && rand() < 0.75) S.block(0.9, 0.8, 1.5, M.stone, x + 0.5, h, z, 0, 2.5);
      if (top < h) rubble(x + 1, z + 1.4, 6, 1);
    }
  };

  /** A wooden scaffold deck under each platform the hero can stand on. */
  for (const p of PLATFORMS) {
    const w = p.x1 - p.x0;
    S.block(w, 0.18, 2.2, M.wood, (p.x0 + p.x1) / 2, p.y - 0.18, 0, 0, 1.5);
    for (let x = p.x0 + 0.2; x <= p.x1; x += Math.max(1.2, (w - 0.4) / Math.ceil(w / 2.5))) {
      for (const z of [-0.95, 0.95]) S.add(new THREE.CylinderGeometry(0.08, 0.1, p.y, 6), M.darkWood, x, p.y / 2 - 0.1, z);
    }
    S.add(wbox(w, 0.08, 0.08, 1), M.darkWood, (p.x0 + p.x1) / 2, p.y * 0.45, -0.95, 0, 0, Math.atan2(p.y * 0.6, w) * (rand() < 0.5 ? 1 : -1));
    for (let x = p.x0 + 0.5; x < p.x1; x += 1.6) S.block(0.06, 0.9, 0.06, M.darkWood, x, p.y, -1.0); // back rail posts
    S.block(w, 0.07, 0.07, M.darkWood, (p.x0 + p.x1) / 2, p.y + 0.85, -1.0);
  }

  // Section 1, outskirts (0-40): palms, a checkpoint of sandbags, wrecks.
  for (let x = -14; x < 40; x += between(4, 7)) palm(x, between(-5, -9));
  wreck(12, -4, 0.3);
  wreck(-6, -6, -0.4);
  sandbags(26, -2.2, 3.5);
  sandbags(31, -2.6, 2.5, 2, 0.3);
  barrel(8, -2.5);
  barrel(8.8, -2.2, 0, true);
  rubble(3, -3);
  house(-10, -14, 6, 3.2, 5);
  house(34, -12, 5, 3.4, 4);

  // Section 2, market street (40-95): houses close together, awnings, pots, cloth lines.
  let x = 40;
  while (x < 95) {
    const w = between(4.5, 7.5);
    house(x + w / 2, between(-6.5, -8), w, pick([3.4, 3.8, 6.4, 6.8]), between(4, 5.5));
    x += w + between(0.2, 1.5);
  }
  for (let xx = 44; xx < 92; xx += between(6, 10)) { // laundry lines across the street side
    const cloth = new THREE.PlaneGeometry(0.7, 0.9);
    const rope = new THREE.QuadraticBezierCurve3(new THREE.Vector3(xx - 1.2, 5.2, -4.6), new THREE.Vector3(xx + 1.35, 4.4, -4.6), new THREE.Vector3(xx + 3.9, 5.2, -4.6));
    S.add(new THREE.TubeGeometry(rope, 8, 0.015, 3), M.wire, 0, 0, 0);
    for (let i = 0; i < 4; i++) S.add(cloth, pick(M.cloth), xx + i * 0.9, 4.3 - Math.sin((i / 3) * Math.PI) * 0.3, -4.6, 0, 0, between(-0.1, 0.1));
  }
  barrel(52, -3.4);
  barrel(52.7, -3.6);
  barrel(78, -3.2, 0, true);
  sandbags(88, -2.6, 3);

  // Section 3, scaffolds and the water tower (95-140).
  for (let xx = 95; xx < 140; xx += between(6, 9)) house(xx, between(-8, -10), between(5, 7), pick([6.4, 9.2]), 5);
  { // water tower on four legs
    const tx = 118, tz = -5;
    for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) S.add(new THREE.CylinderGeometry(0.1, 0.12, 7, 6), M.darkWood, tx + dx * 1.1, 3.5, tz + dz * 1.1, dz * 0.04, 0, -dx * 0.04);
    S.add(new THREE.CylinderGeometry(1.6, 1.6, 2.6, 18), M.rust, tx, 8.3, tz);
    S.add(new THREE.ConeGeometry(1.8, 0.8, 18), M.paintedRust, tx, 10, tz);
    for (const h of [2.2, 4.6]) S.block(2.4, 0.1, 0.1, M.darkWood, tx, h, tz + 1.1);
  }
  palm(100, -4.5);
  palm(133, -5);
  wreck(128, -4.5, -0.2);
  rubble(108, -3.5);

  // Section 4, the old fort (140-195): broken walls, a gate arch, a watchtower.
  fortWall(140, 196, -7, 7);
  for (const gx of [160, 184]) { // gate arches
    S.block(1.2, 6, 1.8, M.stone, gx - 2, 0, -6.6);
    S.block(1.2, 6, 1.8, M.stone, gx + 2, 0, -6.6);
    S.add(new THREE.TorusGeometry(2, 0.6, 6, 12, Math.PI), M.stone, gx, 6, -6.6);
    S.block(2.8, 4.8, 0.1, M.hole, gx, 0, -6.0);
  }
  { // watchtower
    const tx = 172, tz = -4;
    for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) S.add(new THREE.CylinderGeometry(0.1, 0.12, 8, 6), M.darkWood, tx + dx, 4, tz + dz);
    S.block(2.6, 0.2, 2.6, M.wood, tx, 8, tz, 0, 1.5);
    S.block(2.6, 1, 0.08, M.wood, tx, 8.2, tz + 1.25, 0, 1.5);
    S.add(new THREE.ConeGeometry(2.1, 1.2, 4), M.darkWood, tx, 10.5, tz, 0, Math.PI / 4, 0);
    for (const h of [9.4, 8.6]) S.block(0.1, 2, 0.1, M.darkWood, tx + 1.2, h - 1, tz + 1.2);
  }
  sandbags(150, -3, 4);
  sandbags(178, -2.8, 3, 2);
  rubble(166, -3, 12, 2);
  barrel(192, -3);

  // Section 5, the boss yard (195-240): open ground, broken towers, wrecks pushed aside.
  for (let xx = 196; xx < 250; xx += 6) S.block(1.6, between(2, 9), 1.6, M.stone, xx, 0, between(-9, -12), between(0, 0.3), 2.5);
  wreck(222, -6, 0.5);
  wreck(236, -5, -0.3);
  rubble(214, -4, 14, 3);
  rubble(240, -3.5, 10, 2);
  palm(244, -7);

  // A stone kerb between the street and the houses, and the clutter of a lived-in street.
  S.add(wbox(STAGE_END + 40, 0.18, 0.5, 1.5), M.stone, STAGE_END / 2, 0.09, -3.1);
  const clutter = [
    (cx: number, cz: number) => { // stacked crates
      for (let i = 0; i < 3; i++) S.block(0.7, 0.7, 0.7, M.wood, cx + (i % 2) * 0.75, Math.floor(i / 2) * 0.7, cz, between(-0.15, 0.15), 0.7);
    },
    (cx: number, cz: number) => { // grain sacks
      for (let i = 0; i < 4; i++) S.add(new THREE.SphereGeometry(0.5, 9, 6), M.sack, cx + i * 0.45, 0.2, cz + between(-0.2, 0.2), 0, between(0, 3), 0.2, 0.55, 0.4, 0.4);
    },
    (cx: number, cz: number) => { // a hand cart, tipped
      S.add(wbox(1.6, 0.12, 1, 1), M.wood, cx, 0.75, cz, 0, 0.3, 0.25);
      S.add(new THREE.CylinderGeometry(0.4, 0.4, 0.08, 12), M.darkWood, cx + 0.3, 0.4, cz + 0.55, Math.PI / 2, 0.3, 0);
      S.add(wbox(1.2, 0.06, 0.06, 1), M.darkWood, cx - 1.1, 0.4, cz, 0, 0.3, -0.4);
    },
    (cx: number, cz: number) => { // pots and a jar
      for (let i = 0; i < 3; i++) S.add(new THREE.SphereGeometry(0.22 + i * 0.06, 9, 7), M.pot, cx + i * 0.5, 0.2 + i * 0.05, cz, 0, 0, 0, 1, 1.3, 1);
    },
    (cx: number) => rubble(cx, -2.6, 5, 0.6),
  ];
  for (let cx = -8; cx < STAGE_END + 10; cx += between(3, 6)) pick(clutter)(cx, between(-3.6, -4.4));
  for (let sx = -8; sx < STAGE_END + 10; sx += between(0.8, 2.5)) { // loose stones on the street
    const r = between(0.05, 0.16);
    S.add(new THREE.IcosahedronGeometry(r, 0), M.stone, sx, r * 0.4, between(-2.6, 2.6), rand() * 3, rand() * 3, 0, 1, 0.6, 1);
  }

  // Poles with sagging wires along the whole street.
  const poles: { x: number; z: number; y: number }[] = [];
  for (let px = -10; px < STAGE_END + 20; px += 14) poles.push(pole(px, -3.2));
  for (let i = 1; i < poles.length; i++) {
    const a = poles[i - 1], b = poles[i];
    for (const dz of [-0.55, 0.55]) {
      const curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(a.x, a.y, a.z + dz), new THREE.Vector3((a.x + b.x) / 2, a.y - 1.2, a.z + dz), new THREE.Vector3(b.x, b.y, b.z + dz));
      S.add(new THREE.TubeGeometry(curve, 10, 0.02, 3), M.wire, 0, 0, 0);
    }
  }

  // Foreground: low things in front of the hero, sparse so they never hide the fight.
  for (let fx = -4; fx < STAGE_END + 20; fx += between(7, 13)) {
    const r = rand();
    const fz = between(3.4, 5);
    if (r < 0.35) sandbags(fx, fz, between(1.5, 2.6), 2);
    else if (r < 0.6) rubble(fx, fz, 6, 0.8);
    else if (r < 0.8) barrel(fx, fz, 0, rand() < 0.4);
    else for (let i = 0; i < 3; i++) S.add(new THREE.ConeGeometry(0.12, between(0.6, 1.1), 4), M.frond, fx + i * 0.25, 0.4, fz); // dry grass
  }

  // Town behind (z -18..-40): simpler blocks that read as rooftops and domes in the haze.
  for (let bx = -20; bx < STAGE_END + 40; bx += between(3, 6)) {
    const z = between(-18, -34);
    const w = between(3, 7);
    const h = between(3, 11);
    S.block(w, h, between(3, 6), pick(M.plaster), bx, 0, z, between(-0.1, 0.1), 3);
    if (rand() < 0.15) S.add(new THREE.SphereGeometry(w * 0.32, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), M.plaster[1], bx, h, z);
    if (rand() < 0.1) S.block(1, h + between(4, 8), 1, M.stone, bx + w / 2, 0, z); // minaret-like tower
    if (rand() < 0.25) palm(bx + between(-2, 2), z + 3, between(6, 9));
    if (T.jungle) tree(bx + between(-2, 2), z + between(1, 5), between(12, 20));
  }
  if (T.jungle) {
    for (let jx = -16; jx < STAGE_END + 20; jx += between(8, 14)) tree(jx, between(-10, -15));
    for (let jx = -10; jx < STAGE_END + 20; jx += between(2, 5)) bush(jx, between(-2.6, -4.5));
    for (let jx = -6; jx < STAGE_END + 20; jx += between(9, 15)) bush(jx, between(3.6, 5.5));
  }
  // Dunes beyond the river, mesas in the far haze.
  for (let dx = -40; dx < STAGE_END + 80; dx += 24) {
    S.add(new THREE.SphereGeometry(1, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), M.dune, dx + between(-6, 6), 0, between(-68, -80), 0, 0, 0, between(14, 22), between(3, 6), between(6, 10));
  }
  for (let mx = -60; mx < STAGE_END + 120; mx += between(30, 50)) {
    const w = between(16, 34), h = between(10, 24);
    const shape = new THREE.Shape();
    shape.moveTo(-w / 2 - 6, 0);
    shape.lineTo(-w / 2, h * 0.75);
    shape.lineTo(-w / 2 + 2, h);
    shape.lineTo(w / 2 - 3, h * between(0.92, 1.05));
    shape.lineTo(w / 2, h * 0.7);
    shape.lineTo(w / 2 + 7, 0);
    S.add(new THREE.ExtrudeGeometry(shape, { depth: 10, bevelEnabled: false }), M.farStone, mx, 0, between(-110, -150));
  }

  const backdrop = new Set<Mat>([M.farStone, M.dune]);
  near.build(scene, (m) => ({ cast: !backdrop.has(m) && m !== M.sand && m !== M.dirt, receive: !backdrop.has(m) }));

  // Sky: a big painted dome far behind, matched by the haze colour.
  const sky = new THREE.Mesh(new THREE.SphereGeometry(400, 24, 12), new THREE.MeshBasicMaterial({ map: skyTex(T), side: THREE.BackSide, fog: false, depthWrite: false }));
  sky.position.set(STAGE_END / 2, -40, 0);
  scene.add(sky);
  scene.fog = new THREE.Fog(T.fog.color, T.fog.near, T.fog.far);

  // Warm late-morning sun, sky fill, and sand bouncing light back up.
  scene.add(new THREE.HemisphereLight(T.hemi[0], T.hemi[1], T.hemi[2] * 0.7));
  const sun = new THREE.DirectionalLight(T.sun.color, T.sun.power * 1.15);
  sun.position.set(T.sun.x, T.sun.y, 20);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1536, 1536);
  const cam = sun.shadow.camera;
  cam.left = -26; cam.right = 26; cam.top = 20; cam.bottom = -14; cam.near = 1; cam.far = 90;
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.03;
  scene.add(sun, sun.target);

  // Dust floating in the light.
  const motes = new THREE.BufferGeometry();
  const count = 260;
  const pos = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) pos.set([between(-15, 15), between(0.3, 9), between(-8, 6)], i * 3);
  motes.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const dust = new THREE.Points(motes, new THREE.PointsMaterial({ color: 0xfff0d0, size: 0.06, transparent: true, opacity: 0.55, depthWrite: false }));
  scene.add(dust);

  return {
    /** Keeps the sun's shadow box and the dust around the camera. */
    follow(camX: number, t: number) {
      sun.position.set(camX + T.sun.x, T.sun.y, 20);
      sun.target.position.set(camX, 0, 0);
      dust.position.set(camX, Math.sin(t * 0.3) * 0.2, 0);
      dust.rotation.y = Math.sin(t * 0.05) * 0.05;
    },
  };
}
