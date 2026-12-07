import * as THREE from 'three';
import { HDRLoader } from 'three/examples/jsm/loaders/HDRLoader.js';
import { Kit, RAW, finish } from './kit';
import { SetBuilder, wbox } from './world';

// What every Blaster location shares: the renderer and its light, a seeded dice, carpentry built
// board by board, far trees as cards, and the two cameras (gameplay and wide).

export type Rng = ReturnType<typeof rng>;

/** Seeded random numbers, so a set looks the same every time it is built. */
export function rng(seed: number) {
  let s = seed;
  const rand = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  const between = (a: number, b: number) => a + rand() * (b - a);
  return {
    rand, between,
    pick: <T,>(a: readonly T[]) => a[Math.floor(rand() * a.length)],
    wob: (n = 0.04) => between(-n, n),
  };
}

export type StageLight = {
  hdr: string;                 // sky light: blaster-raw/sky/<hdr>_1k.hdr
  photo?: { rot: number; intensity?: number }; // show the sky photo itself as the backdrop, turned by rot
  sky?: string[];              // otherwise a painted gradient, top to bottom
  env: number;                 // how strongly the sky lights things
  hemi: [number, number, number];
  sun: { color: number; intensity: number; from: [number, number, number] };
  fog: [number, number];       // colour, density
  exposure?: number;
};

export async function stage(root: HTMLElement, L: StageLight) {
  const wide = new URLSearchParams(location.search).get('cam') === 'wide';
  const canvas = document.createElement('canvas');
  canvas.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;display:block';
  root.append(canvas);
  const W = innerWidth, H = innerHeight;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(1);
  renderer.setSize(W, H, false);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = L.exposure ?? 1.05;

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(L.fog[0], L.fog[1]);
  const hdr = await new HDRLoader().loadAsync(`${RAW}/sky/${L.hdr}_1k.hdr`);
  hdr.mapping = THREE.EquirectangularReflectionMapping;
  scene.environment = new THREE.PMREMGenerator(renderer).fromEquirectangular(hdr).texture;
  scene.environmentIntensity = L.env;
  if (L.photo) {
    const t = await new THREE.TextureLoader().loadAsync(`${RAW}/sky/${L.hdr}.jpg`);
    t.mapping = THREE.EquirectangularReflectionMapping;
    t.colorSpace = THREE.SRGBColorSpace;
    scene.background = t;
    scene.backgroundRotation.set(0, L.photo.rot, 0);
    scene.backgroundIntensity = L.photo.intensity ?? 1;
  } else {
    const c = document.createElement('canvas');
    c.width = 4; c.height = 256;
    const g = c.getContext('2d')!;
    const grad = g.createLinearGradient(0, 0, 0, 256);
    (L.sky ?? ['#888', '#888']).forEach((col, i, a) => grad.addColorStop(i / (a.length - 1), col));
    g.fillStyle = grad;
    g.fillRect(0, 0, 4, 256);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    scene.background = t;
  }
  scene.add(new THREE.HemisphereLight(...L.hemi));
  const sun = new THREE.DirectionalLight(L.sun.color, L.sun.intensity);
  sun.position.set(...L.sun.from);
  sun.target.position.set(2, 0, -4);
  sun.castShadow = true;
  sun.shadow.mapSize.set(4096, 4096);
  Object.assign(sun.shadow.camera, { left: -26, right: 26, top: 20, bottom: -14, near: 1, far: 90 });
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.04;
  sun.shadow.radius = 4;
  scene.add(sun, sun.target);

  const kit = new Kit();
  const B = new SetBuilder();

  /** Pictures of real trees on flat cards, for the far layers. */
  const cards: { map: THREE.Texture; aspect: number; base: number }[] = [];
  const makeCards = (names: string[], tint: number, angles = [0, 2.1, 4.2]) => {
    const light = { env: scene.environment, sun: sun.position.clone().sub(sun.target.position) };
    for (const n of names) for (const ry of angles) cards.push(kit.card(renderer, n, light, ry));
    return (r: Rng, x: number, y: number, z: number, h: number) => {
      const c = r.pick(cards);
      const m = new THREE.Mesh(new THREE.PlaneGeometry(h * c.aspect, h), new THREE.MeshBasicMaterial({ map: c.map, alphaTest: 0.45, side: THREE.DoubleSide, color: tint }));
      m.position.set(x, y + h * (0.5 - c.base), z);
      if (r.rand() < 0.5) m.scale.x = -1;
      scene.add(m);
    };
  };

  /** Build everything, aim the camera (gameplay or wide), draw one finished frame. */
  const shoot = async (o: { playX?: number; bloom?: number } = {}) => {
    B.build(scene, () => ({ cast: true, receive: true }));
    await kit.ready();
    const aspect = W / H;
    const halfW = wide ? 13 : 7.6, dist = wide ? 19 : 11;
    const camX = wide ? 0 : (o.playX ?? -0.5);
    const camera = new THREE.PerspectiveCamera((2 * Math.atan(Math.max(halfW / aspect, 3.4) / dist) * 180) / Math.PI, aspect, 0.1, 600);
    camera.position.set(camX, wide ? 5.5 : 3.3, dist);
    camera.lookAt(camX, wide ? 4 : 2.5, 0);
    finish(renderer, scene, camera, W, H, o.bloom ?? 0.18).render();
    (window as unknown as { previewReady: boolean }).previewReady = true;
    return () => { renderer.dispose(); canvas.remove(); };
  };

  return { renderer, scene, kit, B, sun, W, H, wide, makeCards, shoot };
}

export type Wood = {
  planks: THREE.Material; alt: THREE.Material; bark: THREE.Material; iron: THREE.Material; rust: THREE.Material;
  rope: THREE.Material; dark: THREE.Material; tarp: THREE.Material;
};

/** Rough carpentry built board by board: every plank a little crooked, the odd one missing. */
export function carpentry(B: SetBuilder, M: Wood, r: Rng, ground: number) {
  const { rand, between, pick, wob } = r;

  const post = (x: number, z: number, top: number, rad = 0.1, mat = M.bark) =>
    B.add(new THREE.CylinderGeometry(rad * 0.85, rad, top - ground + 1, 8), mat, x + wob(0.05), (top + ground - 1) / 2, z + wob(0.05), wob(0.05), rand() * 3, wob(0.05));

  /** Floor boards running front to back, with gaps and the odd missing one, on two beams. */
  const deck = (x0: number, x1: number, z0: number, z1: number, y: number) => {
    for (let x = x0; x < x1; x += 0.27) {
      if (rand() < 0.08) continue;
      const len = (z1 - z0) * between(0.86, 1.04);
      B.add(wbox(0.24, 0.06, len, 1), pick([M.planks, M.planks, M.alt]), x + wob(0.02), y + wob(0.025), (z0 + z1) / 2 + wob(0.12), wob(0.03), wob(0.04), wob(0.03));
    }
    for (const z of [z0 + 0.25, z1 - 0.25]) B.add(wbox(x1 - x0 + 0.3, 0.16, 0.16, 1), M.planks, (x0 + x1) / 2, y - 0.11, z, 0, 0, wob(0.02));
  };

  /** A wall of upright boards facing the camera; `holes` are door or window gaps [x0, x1, y0, y1]. */
  const boards = (x0: number, x1: number, z: number, y0: number, h: number, holes: number[][] = []) => {
    for (let x = x0; x < x1; x += 0.24) {
      const bh = h * between(0.9, 1.04);
      const gap = holes.find(([a, b]) => x >= a && x <= b);
      if (rand() < 0.05) continue;
      if (gap) {
        const [, , g0, g1] = gap;
        if (g0 > y0) B.add(wbox(0.22, g0 - y0, 0.05, 1), pick([M.planks, M.alt]), x, y0 + (g0 - y0) / 2, z, wob(0.02), 0, wob(0.03));
        if (g1 < y0 + bh) B.add(wbox(0.22, y0 + bh - g1, 0.05, 1), pick([M.planks, M.alt]), x, g1 + (y0 + bh - g1) / 2, z, wob(0.02), 0, wob(0.03));
      } else {
        B.add(wbox(0.22, bh, 0.05, 1), pick([M.planks, M.planks, M.alt]), x, y0 + bh / 2, z, wob(0.02), 0, wob(0.03));
      }
    }
    for (const yy of [y0 + 0.3, y0 + h - 0.3]) B.add(wbox(x1 - x0, 0.1, 0.06, 1), M.planks, (x0 + x1) / 2, yy, z - 0.06, 0, 0, wob(0.02));
  };

  /** Corrugated iron sheets, overlapping and a bit askew, one sloping roof. */
  const roof = (x0: number, x1: number, z0: number, z1: number, yBack: number, yFront: number, mats = [M.iron, M.iron, M.rust]) => {
    const slope = Math.atan2(yBack - yFront, z1 - z0);
    const len = Math.hypot(z1 - z0, yBack - yFront) + 0.5;
    for (let x = x0 - 0.3; x < x1 + 0.3; x += 0.85) {
      if (rand() < 0.06) continue;
      B.add(wbox(0.95, 0.025, len * between(0.92, 1.03), 1), pick(mats), x + wob(0.06), (yBack + yFront) / 2 + wob(0.05), (z0 + z1) / 2 + wob(0.1), slope + wob(0.04), wob(0.05), wob(0.05));
    }
  };

  const rope = (a: THREE.Vector3, b: THREE.Vector3, sag: number, rad = 0.018, mat = M.rope) => {
    const mid = a.clone().add(b).multiplyScalar(0.5);
    mid.y -= sag;
    B.add(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(a, mid, b), 16, rad, 4), mat, 0, 0, 0);
  };

  /** Diagonal braces in an X between two posts. */
  const brace = (xa: number, xb: number, z: number, y0: number, y1: number) => {
    const len = Math.hypot(xb - xa, y1 - y0);
    const a = Math.atan2(y1 - y0, xb - xa);
    B.add(wbox(len, 0.1, 0.06, 1), M.planks, (xa + xb) / 2, (y0 + y1) / 2, z, 0, 0, a + wob(0.02));
    B.add(wbox(len, 0.1, 0.06, 1), M.planks, (xa + xb) / 2, (y0 + y1) / 2, z + 0.08, 0, 0, -a + wob(0.02));
  };

  const railing = (x0: number, x1: number, z: number, y: number) => {
    for (let x = x0; x <= x1; x += 1.1) B.add(wbox(0.07, 0.9, 0.07, 1), M.planks, x, y + 0.45, z, wob(0.06), 0, wob(0.06));
    B.add(wbox(x1 - x0, 0.07, 0.07, 1), M.planks, (x0 + x1) / 2, y + 0.88, z, 0, 0, wob(0.03));
  };

  /** A hut on stilts: posts, a deck, three board walls, an iron roof, a porch rail, a tarp. */
  const hut = (x0: number, x1: number, z0: number, z1: number, deckY: number, wallH: number, door = true) => {
    for (const x of [x0, (x0 + x1) / 2, x1]) for (const z of [z0, z1]) post(x, z, deckY + wallH + 0.2, 0.11);
    if (deckY - ground > 0.8) {
      brace(x0, (x0 + x1) / 2, z1 + 0.1, ground, deckY - 0.2);
      brace((x0 + x1) / 2, x1, z1 + 0.1, ground, deckY - 0.2);
    }
    deck(x0 - 0.4, x1 + 0.4, z0 - 0.2, z1 + 1.1, deckY);
    const wx = x0 + (x1 - x0) * 0.25, dx = x0 + (x1 - x0) * 0.62;
    boards(x0, x1, z1, deckY, wallH, [[wx - 0.4, wx + 0.4, deckY + 0.9, deckY + 1.6], ...(door ? [[dx - 0.45, dx + 0.45, deckY, deckY + 1.9]] : [])]);
    B.add(wbox(0.8, 0.7, 0.04, 1), M.dark, wx, deckY + 1.25, z1 - 0.15);
    if (door) B.add(wbox(0.9, 1.9, 0.04, 1), M.dark, dx, deckY + 0.95, z1 - 0.15);
    boards(x0, x1, z0, deckY, wallH);
    for (const sx of [x0, x1]) for (let z = z0; z < z1; z += 0.24) B.add(wbox(0.05, wallH * between(0.9, 1.02), 0.22, 1), pick([M.planks, M.alt]), sx, deckY + wallH / 2, z + 0.12, wob(0.02), 0, wob(0.02));
    roof(x0, x1, z0 - 0.4, z1 + 1.2, deckY + wallH + 0.5, deckY + wallH - 0.35);
    railing(x0 - 0.3, x1 + 0.3, z1 + 1, deckY);
    B.add(new THREE.PlaneGeometry(1.4, 1.1, 4, 4), M.tarp, x1 + 0.5, deckY + 0.8, (z0 + z1) / 2, 0, Math.PI / 2 + 0.2, 0.15);
    rope(new THREE.Vector3(x0 - 0.3, deckY + wallH, z1 + 1), new THREE.Vector3(x1 + 0.3, deckY + wallH - 0.1, z1 + 1), 0.4);
  };

  /** A home-made ladder leaning on something: two crooked rails and uneven rungs. */
  const ladder = (x: number, z: number, h: number, lean = 0.2, y0 = ground) => {
    for (const dz of [-0.24, 0.24]) B.add(new THREE.CylinderGeometry(0.035, 0.045, h, 6), M.bark, x + Math.sin(lean) * h / 2, y0 + h / 2 - 0.1, z + dz, wob(0.03), 0, -lean);
    for (let y = 0.4; y < h - 0.2; y += between(0.3, 0.38)) B.add(wbox(0.06, 0.05, 0.6, 1), M.planks, x + Math.sin(lean) * y, y0 + y, z, wob(0.06), 0, wob(0.1));
  };

  /** A watchtower: four leaning legs, braces every few metres, a lookout box with a peaked roof. */
  const tower = (x: number, z: number, h: number, roofMat = M.iron) => {
    const half = 1.3, top = 0.95, span = h - ground;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const bx = x + sx * half, bz = z + sz * half, tx = x + sx * top, tz = z + sz * top;
      const len = Math.hypot(bx - tx, span + 1, bz - tz);
      B.add(new THREE.CylinderGeometry(0.1, 0.13, len, 8), M.bark, (bx + tx) / 2, ground + (span - 1) / 2, (bz + tz) / 2, -(tz - bz) / (span + 1), 0, (tx - bx) / (span + 1));
    }
    for (let y = ground + 1.2; y < h - 0.4; y += 1.8) {
      const k = 1 - (y - ground) / span * (1 - top / half);
      brace(x - half * k, x + half * k, z + half * k + 0.05, y, Math.min(y + 1.6, h - 0.2));
    }
    deck(x - 1.4, x + 1.4, z - 1.4, z + 1.4, h);
    boards(x - 1.3, x + 1.3, z + 1.3, h, 1.1);
    boards(x - 1.3, x + 1.3, z - 1.3, h, 1.1);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) post(x + sx * 1.25, z + sz * 1.25, h + 2.4, 0.07, M.planks);
    for (const side of [-1, 1]) for (let zz = z - 1.7; zz < z + 1.7; zz += 0.85) B.add(wbox(1.9, 0.025, 0.95, 1), roofMat, x + side * 0.85, h + 2.75, zz + wob(0.05), wob(0.04), 0, -side * 0.5 + wob(0.04));
    ladder(x - 2.1, z + 1.45, h - ground + 0.7, 0.18);
  };

  /** A plank bridge sagging between two decks, with rope rails. */
  const bridge = (xa: number, ya: number, xb: number, yb: number, z: number, sag = 0.5) => {
    const n = Math.round(Math.abs(xb - xa) / 0.3);
    for (let i = 0; i <= n; i++) {
      if (rand() < 0.07) continue;
      const t = i / n;
      const x = xa + (xb - xa) * t, y = ya + (yb - ya) * t - Math.sin(t * Math.PI) * sag;
      B.add(wbox(0.24, 0.05, 1.1 * between(0.9, 1.05), 1), M.planks, x, y, z + wob(0.05), wob(0.05), wob(0.05), wob(0.08));
    }
    for (const dz of [-0.55, 0.55]) {
      rope(new THREE.Vector3(xa, ya + 0.9, z + dz), new THREE.Vector3(xb, yb + 0.9, z + dz), sag + 0.15);
      rope(new THREE.Vector3(xa, ya + 0.05, z + dz), new THREE.Vector3(xb, yb + 0.05, z + dz), sag);
    }
  };

  /** The walkway the hero runs along: planks across low posts, wobbling a little, the odd board gone. */
  const boardwalk = (x0: number, x1: number, z: number, y: number) => {
    for (let x = x0; x < x1; x += 0.3) {
      if (rand() < 0.05) continue;
      B.add(wbox(0.26, 0.06, 1.7 * between(0.92, 1.02), 1), pick([M.planks, M.planks, M.alt]), x + wob(0.02), y + wob(0.02) + Math.sin(x * 0.7) * 0.03, z + wob(0.06), wob(0.03), wob(0.03), wob(0.03));
    }
    for (const dz of [-0.7, 0.7]) B.add(wbox(x1 - x0, 0.14, 0.14, 1), M.planks, (x0 + x1) / 2, y - 0.1, z + dz);
    for (let x = x0 + 0.2; x < x1; x += 1.8) for (const dz of [-0.75, 0.75]) post(x, z + dz, y - 0.05, 0.08);
  };

  /** An open platform on stilts with a back rail: somewhere to jump up to. */
  const platform = (x0: number, x1: number, z0: number, z1: number, y: number) => {
    for (const x of [x0, (x0 + x1) / 2, x1]) for (const z of [z0, z1]) post(x, z, y, 0.1);
    brace(x0, (x0 + x1) / 2, z1 + 0.1, ground, y - 0.2);
    brace((x0 + x1) / 2, x1, z1 + 0.1, ground, y - 0.2);
    deck(x0 - 0.3, x1 + 0.3, z0 - 0.2, z1 + 0.2, y);
    railing(x0, x1, z0 - 0.15, y);
  };

  return { post, deck, boards, roof, rope, brace, railing, hut, ladder, tower, bridge, boardwalk, platform };
}
