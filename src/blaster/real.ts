import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { HDRLoader } from 'three/examples/jsm/loaders/HDRLoader.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { Effects } from './fx';
import { PLATFORMS } from './logic';
import { SetBuilder, wbox } from './world';

// The photoreal look test: the market street built from photo-scanned CC0 surfaces and models
// (Poly Haven), lit by a real sky, with ambient occlusion and bloom. Dev only, reading the raw
// downloads in blaster-raw/ (scripts/blaster-assets.py).
// #blaster-real?cam=wide|close&light=day|dusk

const RAW = '/blaster-raw';

const rand = (() => {
  let s = 77;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
})();
const between = (a: number, b: number) => a + rand() * (b - a);
const pick = <T,>(a: T[]) => a[Math.floor(rand() * a.length)];

const pending: Promise<unknown>[] = [];

/** A photo-scanned surface: colour, normal map, and AO/roughness/metal packed in one image. */
function surface(name: string, opts: { metal?: boolean; tint?: number } = {}) {
  const tl = new THREE.TextureLoader();
  const load = (kind: string, srgb: boolean) => {
    const t = tl.load(`${RAW}/textures/${name}/${kind}.jpg`);
    pending.push(new Promise((ok) => { const img = t; const check = () => (img.image ? ok(null) : setTimeout(check, 30)); check(); }));
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 8;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    return t;
  };
  const arm = load('arm', false);
  return new THREE.MeshStandardMaterial({
    map: load('Diffuse', true), normalMap: load('nor_gl', false), aoMap: arm, roughnessMap: arm,
    metalnessMap: opts.metal ? arm : null, metalness: opts.metal ? 1 : 0, color: opts.tint ?? 0xffffff,
  });
}

export async function mountBlasterReal(root: HTMLElement) {
  const q = new URLSearchParams(location.search);
  const close = q.get('cam') === 'close';
  const dusk = q.get('light') === 'dusk';
  const at = 56;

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
  renderer.toneMappingExposure = dusk ? 0.8 : 0.95;

  const scene = new THREE.Scene();
  const gltf = new GLTFLoader();
  const model = (name: string) => gltf.loadAsync(`${RAW}/models/${name}/${name}.gltf`);

  // ---- sky and light from the real sky photo ----
  const [hdr, skyJpg] = await Promise.all([
    new HDRLoader().loadAsync(`${RAW}/sky/kloofendal_48d_partly_cloudy_puresky_1k.hdr`),
    new THREE.TextureLoader().loadAsync(`${RAW}/sky/kloofendal_48d_partly_cloudy_puresky.jpg`),
  ]);
  hdr.mapping = THREE.EquirectangularReflectionMapping;
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromEquirectangular(hdr).texture;
  scene.environmentIntensity = dusk ? 0.55 : 0.9;
  skyJpg.mapping = THREE.EquirectangularReflectionMapping;
  skyJpg.colorSpace = THREE.SRGBColorSpace;
  scene.background = skyJpg;
  // Unrotated, the camera looks at the low clouds; the sun sits behind it to the right.
  scene.backgroundIntensity = dusk ? 0.7 : 1;
  scene.fog = new THREE.Fog(dusk ? 0xc98a62 : 0xd9c4a4, 60, 260);

  const sun = new THREE.DirectionalLight(dusk ? 0xff9e5e : 0xffe0b8, dusk ? 3.4 : 3.2);
  // Where the sun is in the sky photo (about 48 degrees up, behind the camera to the right).
  const toSun = new THREE.Vector3(0.54, dusk ? 0.3 : 0.74, 0.4).normalize();
  sun.target.position.set(at + 4, 0, -4);
  sun.position.copy(sun.target.position).addScaledVector(toSun, 50);
  sun.castShadow = true;
  sun.shadow.mapSize.set(4096, 4096);
  Object.assign(sun.shadow.camera, { left: -30, right: 30, top: 22, bottom: -16, near: 1, far: 120 });
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.04;
  scene.add(sun, sun.target);

  // ---- surfaces ----
  const S = {
    sand: surface('aerial_sand'), gravel: surface('sandy_gravel_02', { tint: 0xe6d6c0 }),
    plaster: [surface('clay_plaster'), surface('rough_plaster_brick_02'), surface('damaged_plaster'), surface('clay_plaster', { tint: 0xe8d2b8 })],
    stone: surface('large_sandstone_blocks_01'), planks: surface('weathered_brown_planks'),
    rust: surface('rusty_metal_02', { metal: true }), iron: surface('rusty_corrugated_iron', { metal: true }),
    hole: new THREE.MeshStandardMaterial({ color: 0x120d09, roughness: 1 }),
    wire: new THREE.MeshStandardMaterial({ color: 0x151515, roughness: 0.7 }),
    cloth: [0x8a3a30, 0x3d5770, 0xa07a45, 0x66703f, 0xb9ab92].map((c) => {
      const m = surface('clay_plaster', { tint: c }); // woven, slightly dirty cloth: the plaster's grain reads as weave
      m.side = THREE.DoubleSide;
      return m;
    }),
  };
  const B = new SetBuilder();

  // Ground: open sand, a gravel street, a stone kerb.
  B.add(wbox(260, 0.4, 120, 2.5), S.sand, at, -0.2, -40);
  B.add(wbox(260, 0.04, 7.2, 2), S.gravel, at, 0.02, 0.4);
  B.add(wbox(260, 0.22, 0.55, 1.2), S.stone, at, 0.11, -3.2);

  // Houses along the street: scanned plaster, timber lintels and shutters, iron awnings, roof beams.
  const house = (x: number, z: number, w: number, h: number, d: number) => {
    const wall = pick(S.plaster);
    B.block(w, h, d, wall, x, 0, z, 0, 3);
    B.block(w + 0.24, 0.28, d + 0.24, wall, x, h, z, 0, 3);
    for (let i = 0; i < Math.floor(w / 0.8); i++) B.add(new THREE.CylinderGeometry(0.075, 0.085, 0.55, 8), S.planks, x - w / 2 + 0.4 + i * 0.8, h - 0.32, z + d / 2 + 0.22, Math.PI / 2, 0, 0);
    const floors = Math.max(1, Math.round(h / 3.2));
    for (let f = 0; f < floors; f++) {
      const n = Math.max(1, Math.floor(w / 2.1));
      for (let i = 0; i < n; i++) {
        if (f === 0 && i === Math.floor(n / 2)) continue;
        const wx = x - w / 2 + (w / n) * (i + 0.5), wy = 1.25 + f * 3.1;
        B.block(0.8, 1.1, 0.12, S.hole, wx, wy, z + d / 2 - 0.02);
        B.block(1.0, 0.14, 0.28, S.planks, wx, wy + 1.1, z + d / 2 + 0.04, 0, 1);
        B.block(0.95, 0.08, 0.3, S.stone, wx, wy - 0.06, z + d / 2 + 0.06, 0, 1);
        if (rand() < 0.45) B.block(0.42, 1.1, 0.05, S.planks, wx - 0.62, wy, z + d / 2 + 0.2, 0.45, 1);
        if (rand() < 0.45) B.block(0.42, 1.1, 0.05, S.planks, wx + 0.62, wy, z + d / 2 + 0.2, -0.45, 1);
      }
    }
    B.block(1.15, 2.2, 0.12, S.hole, x, 0, z + d / 2 - 0.02);
    B.block(0.55, 2.1, 0.06, S.planks, x - 0.3, 0, z + d / 2 + 0.03, 0, 1);
    B.block(1.5, 0.2, 0.32, S.planks, x, 2.2, z + d / 2 + 0.05, 0, 1);
    if (rand() < 0.65) { // corrugated iron awning on timber posts
      const aw = Math.min(w * 0.7, 3.6);
      const ax = x + between(-w / 5, w / 5);
      B.add(wbox(aw, 0.03, 1.9, 1.2), S.iron, ax, 2.75, z + d / 2 + 0.9, 0.22, 0, 0);
      for (const sx of [-1, 1]) B.add(new THREE.CylinderGeometry(0.06, 0.07, 2.6, 8), S.planks, ax + sx * (aw / 2 - 0.12), 1.3, z + d / 2 + 1.75);
    }
  };
  let x = 34;
  while (x < 92) {
    const w = between(4.6, 7.4);
    house(x + w / 2, between(-7, -8.2), w, pick([3.5, 3.9, 6.6, 7]), between(4.2, 5.4));
    x += w + between(0.1, 1.2);
  }
  for (let bx = 30; bx < 100; bx += between(4, 7)) { // the town behind
    const w = between(4, 8);
    B.block(w, between(4, 12), between(4, 7), pick(S.plaster), bx, 0, between(-20, -32), between(-0.08, 0.08), 3);
  }

  // Scaffold decks where the hero can climb: weathered planks on timber posts with braces.
  for (const p of PLATFORMS.filter((pl) => pl.x1 > at - 20 && pl.x0 < at + 30)) {
    const w = p.x1 - p.x0, cx = (p.x0 + p.x1) / 2;
    B.block(w, 0.16, 2.3, S.planks, cx, p.y - 0.16, 0, 0, 1.2);
    for (let px = p.x0 + 0.15; px <= p.x1; px += w / Math.ceil(w / 2.2)) for (const pz of [-1, 1]) B.add(new THREE.CylinderGeometry(0.09, 0.11, p.y, 8), S.planks, px, p.y / 2 - 0.08, pz);
    for (const pz of [-1, 1]) B.add(wbox(Math.hypot(w, p.y) * 0.98, 0.1, 0.06, 1), S.planks, cx, p.y * 0.45, pz * 1.02, 0, 0, Math.atan2(p.y * 0.8, w) * (pz > 0 ? 1 : -1));
    B.block(w, 0.08, 0.07, S.planks, cx, p.y + 0.9, -1.05, 0, 1);
    for (let rx = p.x0 + 0.3; rx < p.x1; rx += 1.4) B.block(0.07, 0.9, 0.07, S.planks, rx, p.y, -1.05, 0, 1);
  }

  // Laundry on ropes between the houses.
  for (let lx = at - 14; lx < at + 26; lx += between(8, 12)) {
    const rope = new THREE.QuadraticBezierCurve3(new THREE.Vector3(lx - 1.3, 5.3, -4.9), new THREE.Vector3(lx + 1.3, 4.6, -4.9), new THREE.Vector3(lx + 3.9, 5.3, -4.9));
    B.add(new THREE.TubeGeometry(rope, 10, 0.012, 4), S.wire, 0, 0, 0);
    for (let i = 0; i < 4; i++) {
      const cloth = new THREE.PlaneGeometry(0.65, between(0.7, 1), 3, 3);
      B.add(cloth, pick(S.cloth), lx + i * 0.85, 4.45 - Math.sin((i / 3) * Math.PI) * 0.3, -4.9, 0, between(-0.2, 0.2), between(-0.06, 0.06));
    }
  }
  B.build(scene, () => ({ cast: true, receive: true }));

  // ---- real models ----
  const names = ['Barrel_01', 'barrel_03', 'wooden_crate_02', 'wooden_military_crate', 'ammo_box', 'metal_jerrycan', 'old_tyre',
    'concrete_road_barrier', 'covered_car', 'namaqualand_boulder_02', 'modular_electricity_poles', 'quiver_tree_01', 'dead_tree_trunk',
    'shrub_02', 'propane_tank', 'modular_fort_01', 'compost_bags', 'service_pistol', 'utility_box_01'];
  const loaded = Object.fromEntries(await Promise.all(names.map(async (n) => [n, await model(n)] as [string, GLTF])));
  for (const g of Object.values(loaded)) g.scene.traverse((o) => { if ((o as THREE.Mesh).isMesh) { o.castShadow = true; o.receiveShadow = true; } });

  /** Places a copy of a model (or one named part of it) on the ground at x, z. */
  const put = (name: string, px: number, pz: number, ry = 0, scale = 1, py = 0, part?: string) => {
    let src: THREE.Object3D = loaded[name].scene;
    if (part) src = src.getObjectByName(part) ?? src;
    const obj = src.clone();
    obj.position.set(0, 0, 0);
    obj.rotation.set(0, 0, 0);
    const holder = new THREE.Group();
    holder.add(obj);
    const box = new THREE.Box3().setFromObject(holder);
    obj.position.y -= box.min.y; // sit on the ground whatever the model's own origin
    obj.position.x -= (box.min.x + box.max.x) / 2;
    obj.position.z -= (box.min.z + box.max.z) / 2;
    holder.position.set(px, py, pz);
    holder.rotation.y = ry;
    holder.scale.setScalar(scale);
    scene.add(holder);
    return holder;
  };

  // Poles and wires along the street.
  const poleXs = [at - 18, at - 4, at + 10, at + 24, at + 38];
  for (const px of poleXs) put('modular_electricity_poles', px, -3.6, 0, 1, 0, 'preset_01_pole');
  for (let i = 1; i < poleXs.length; i++) for (const dz of [-0.5, 0, 0.5]) {
    const a = new THREE.Vector3(poleXs[i - 1], 9.2, -3.6 + dz), b = new THREE.Vector3(poleXs[i], 9.2, -3.6 + dz);
    const curve = new THREE.QuadraticBezierCurve3(a, new THREE.Vector3((a.x + b.x) / 2, 8, a.z), b);
    const wire = new THREE.Mesh(new THREE.TubeGeometry(curve, 16, 0.014, 4), S.wire);
    scene.add(wire);
  }

  // Street dressing.
  put('covered_car', at - 9, -4.8, Math.PI / 2 + 0.08);
  put('Barrel_01', at - 4, -3.9); put('barrel_03', at - 3.4, -4.4, 0.6); put('Barrel_01', at - 3.6, -3.4, 1.2);
  put('wooden_military_crate', at + 1.5, -4.2, 0.1); put('wooden_military_crate', at + 1.5, -4.2, -0.05, 1, 0.42); put('ammo_box', at + 1.9, -4.1, 0.4, 1, 0.84);
  put('metal_jerrycan', at + 3.1, -3.8, 0.3); put('metal_jerrycan', at + 3.5, -3.9, -0.2);
  put('wooden_crate_02', at + 9.5, -4.0, 1.4); put('propane_tank', at + 13.6, -4.3); put('propane_tank', at + 14.0, -4.0);
  put('old_tyre', at + 15.5, -3.7, 0, 1, 0); put('utility_box_01', at - 6.2, -5.05);
  put('concrete_road_barrier', at + 19, -1.8, 0.15); put('concrete_road_barrier', at + 20.6, -1.6, -0.1);
  put('quiver_tree_01', at - 12, -6.2, 0, 1.6); put('quiver_tree_01', at + 22, -5.8, 2, 1.9);
  put('shrub_02', at + 6, -5.2, 0, 0.7); put('shrub_02', at - 15, -4.6, 1, 0.6);
  put('dead_tree_trunk', at + 11, -2.6, 0.4);
  put('Barrel_01', at + 13, 0, 0, 1, 4.2); put('wooden_crate_02', at + 15, 0.2, 0.3, 1, 4.2);

  // Foreground, in front of the hero and kept low: sandbag-like sacks, boulders, scrub.
  put('compost_bags', at - 7, 4.2, 0.2, 1.2, 0, 'compost_bags_floorstacked');
  put('namaqualand_boulder_02', at + 4, 5.2, 0.3, 0.8);
  put('compost_bags', at + 16, 4.0, -0.3, 1.2, 0, 'compost_bags_floor');
  put('shrub_02', at + 25, 5.4, 0, 0.5);
  put('namaqualand_boulder_02', at - 16, 4.8, 2, 0.6);

  // An old fort tower over the rooftops, and mesas far off (boulders at a giant scale).
  put('modular_fort_01', at + 30, -16, -0.4, 1, 0, 'modular_fort_01_tower_round');
  put('modular_fort_01', at + 19, -14, 0, 1, 0, 'modular_fort_01_wall_thick_straight_01');
  for (let mx = at - 120; mx < at + 160; mx += between(35, 60)) put('namaqualand_boulder_02', mx, between(-150, -190), rand() * 6, between(18, 30));

  // ---- the hero: a Mixamo soldier (borrowed from Delta Rush) firing a real pistol ----
  const [soldier, anims] = await Promise.all([gltf.loadAsync(`${RAW}/chars/shield.json`), gltf.loadAsync(`${RAW}/chars/anims.json`)]);
  const hero = soldier.scene;
  const box = new THREE.Box3().setFromObject(hero);
  const s = 1.82 / (box.max.y - box.min.y);
  hero.scale.setScalar(s);
  hero.position.set(at, -box.min.y * s, 0);
  hero.rotation.y = Math.PI / 2; // face along +x, into the street
  hero.traverse((o) => { if ((o as THREE.Mesh).isMesh) { o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false; } });
  scene.add(hero);
  let animHips = 1, heroHips = 1;
  anims.scene.traverse((o) => { if (/Hips$/.test(o.name)) animHips = o.position.y; });
  hero.traverse((o) => { if ((o as THREE.Bone).isBone && /Hips$/.test(o.name)) heroHips = o.position.y; });
  const clip = anims.animations.find((c) => c.name === 'pistol')!.clone();
  for (const t of clip.tracks) if (/Hips\.position$/.test(t.name)) for (let i = 0; i < t.values.length; i++) t.values[i] *= heroHips / animHips;
  const mixer = new THREE.AnimationMixer(hero);
  mixer.clipAction(clip).play();
  mixer.setTime(0.6);
  scene.updateMatrixWorld(true);
  let hand: THREE.Object3D | undefined;
  hero.traverse((o) => { if (/RightHand$/.test(o.name)) hand = o; });
  const handPos = hand ? hand.getWorldPosition(new THREE.Vector3()) : new THREE.Vector3(at + 0.6, 1.4, 0.2);
  const pistol = put('service_pistol', handPos.x + 0.08, handPos.z, 0, 1.05, handPos.y - 0.05);
  pistol.rotation.set(0, 0, 0.04);
  scene.updateMatrixWorld(true);
  const muzzle = new THREE.Vector3(handPos.x + 0.24, handPos.y + 0.03, handPos.z);

  // ---- robots: still stand-ins, now in scanned painted metal with rounded armour ----
  // Painted steel over rust: half metallic, so it shows paint colour and not only reflections.
  const armour = surface('rusty_metal_02', { tint: 0xa9b0b8 });
  armour.metalness = 0.5;
  const dark = surface('rusty_metal_02', { tint: 0x5a6068 });
  dark.metalness = 0.5;
  const eye = new THREE.MeshStandardMaterial({ color: 0xff3b2f, emissive: 0xff2010, emissiveIntensity: 6 });
  const rb = (w: number, h: number, d: number, m: THREE.Material, px: number, py: number, pz: number) => {
    const mesh = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 3, Math.min(w, h, d) * 0.18), m);
    mesh.position.set(px, py, pz);
    mesh.castShadow = mesh.receiveShadow = true;
    return mesh;
  };
  const robot = (px: number, py: number, step: number) => {
    const g = new THREE.Group();
    for (const [z, a] of [[0.17, step], [-0.17, -step]] as const) {
      const hip = new THREE.Group();
      hip.position.set(0, 1, z);
      hip.rotation.z = a;
      hip.add(rb(0.22, 0.56, 0.22, dark, 0, -0.27, 0), rb(0.26, 0.52, 0.24, armour, 0, -0.72, 0), rb(0.36, 0.12, 0.32, dark, 0.05, -0.96, 0));
      g.add(hip);
    }
    g.add(rb(0.52, 0.7, 0.64, armour, 0, 1.4, 0), rb(0.34, 0.34, 0.36, dark, 0.02, 1.95, 0), rb(0.07, 0.07, 0.26, eye, 0.19, 1.98, 0),
      rb(0.26, 0.36, 0.44, dark, -0.34, 1.45, 0), rb(0.55, 0.17, 0.17, dark, 0.3, 1.6, 0.4), new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.45, 12).rotateZ(Math.PI / 2), dark).translateX(0.72).translateY(1.6).translateZ(0.4));
    g.position.set(px, py, 0);
    g.rotation.y = Math.PI;
    scene.add(g);
  };
  robot(at + 6, 2.2, 0.3);
  robot(at + 9.5, 0, -0.4);

  // ---- the action ----
  const fx = new Effects(scene);
  fx.explosion(at + 3.4, 0.9, 1.8);
  fx.debris(at + 3.4, 1, armour, 10, 1.3);
  for (let t = 0; t < 0.22; t += 0.02) fx.update(0.02);
  fx.muzzle(muzzle.x, muzzle.y, 1, 0, 0.4);
  for (let i = 0; i < 2; i++) { fx.casing(muzzle.x - 0.2, muzzle.y, 1); fx.update(0.06); }
  fx.muzzle(muzzle.x, muzzle.y, 1, 0, 0.4);
  fx.sparks(at + 9.3, 1.55, 1, 14);
  const tracer = new THREE.MeshBasicMaterial({ color: 0xffe9a8 });
  for (const d of [2.2, 5.6]) scene.add(new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.025, 0.025), tracer).translateX(muzzle.x + d).translateY(muzzle.y + 0.02).translateZ(muzzle.z));
  fx.update(0.001);

  // ---- camera and finishing ----
  const camX = at + (close ? 3 : 4);
  const dist = close ? 10 : 15;
  const aspect = W / H;
  const camera = new THREE.PerspectiveCamera((2 * Math.atan(Math.max((close ? 7 : 10.5) / aspect, close ? 3.3 : 4.6) / dist) * 180) / Math.PI, aspect, 0.1, 1500);
  camera.position.set(camX, close ? 3 : 4.4, dist);
  camera.lookAt(camX, close ? 2.2 : 3.4, 0);
  fx.resize(H, camera.fov);

  await Promise.all(pending); // every scanned texture in place before the frame is drawn

  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const ao = new GTAOPass(scene, camera, W, H);
  ao.blendIntensity = 0.9;
  composer.addPass(ao);
  composer.addPass(new UnrealBloomPass(new THREE.Vector2(W, H), 0.22, 0.35, 0.97));
  composer.addPass(new OutputPass());
  composer.render();
  (window as unknown as { previewReady: boolean }).previewReady = true;

  return () => {
    renderer.dispose();
    canvas.remove();
  };
}
