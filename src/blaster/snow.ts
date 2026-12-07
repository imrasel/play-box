import * as THREE from 'three';
import { snowify } from './kit';
import { carpentry, rng, stage } from './stage';
import { wbox } from './world';

// Set study: "the snowy pass". Only the place, no characters yet.
// A snowy ledge with a rope bridge over a gully; behind it a deep gorge; across the gorge a log fort with
// watchtowers and a cable car swinging over the drop; fir forest climbing the slope; snowy peaks; falling snow.
// Dev only: #blaster-snow?cam=play|wide

const EDGE = -5;     // where the near ledge drops into the gorge
const FAR = -18;     // the far side of the gorge
const DEEP = -32;    // the gorge floor

export async function mountBlasterSnow(root: HTMLElement) {
  const r = rng(9090);
  const { rand, between, pick, wob } = r;
  const { scene, kit, B, makeCards, shoot } = await stage(root, {
    hdr: 'snowy_hillside', photo: { rot: 0.3, intensity: 0.85 }, env: 0.75,
    hemi: [0xdce6f2, 0x56606c, 0.6], sun: { color: 0xffeedd, intensity: 2.3, from: [-16, 14, 12] },
    fog: [0xc4cfdb, 0.0065], exposure: 1.0,
  });

  // ---- surfaces: snow, dark wet rock, weathered logs and planks ----
  const M = {
    planks: kit.surface('weathered_brown_planks', { tint: 0xa89c90 }),
    alt: kit.surface('brown_planks_09', { tint: 0xa09488 }),
    bark: kit.surface('bark_brown_02', { tint: 0x9c9088 }),
    logs: kit.surface('wood_trunk_wall', { tint: 0xb0a498 }),
    iron: kit.surface('rusty_corrugated_iron', { metal: 0.4, tint: 0xa09a94 }),
    rust: kit.surface('rusty_metal_02', { metal: 0.5, tint: 0x9a948e }),
    snow: kit.surface('snow_02', { tint: 0xeef2f8 }),
    rock: kit.surface('dark_rock', { tint: 0x8c9098 }),
    stone: kit.surface('mossy_rock', { tint: 0x8a9090 }),
    rope: new THREE.MeshStandardMaterial({ color: 0x4e4438, roughness: 1 }),
    cable: new THREE.MeshStandardMaterial({ color: 0x222428, roughness: 0.5, metalness: 0.6 }),
    dark: new THREE.MeshStandardMaterial({ color: 0x141418, roughness: 1 }),
    tarp: new THREE.MeshStandardMaterial({ color: 0x4e5648, roughness: 0.95, side: THREE.DoubleSide }),
    glow: new THREE.MeshStandardMaterial({ color: 0x2a2018, emissive: 0xffa040, emissiveIntensity: 1.6 }),
  };
  await kit.load(['fir_tree_01', 'fir_sapling_medium', 'pine_sapling_small', 'rock_moss_set_01', 'rock_moss_set_02',
    'boulder_01', 'tree_stump_02', 'pine_roots', 'dead_tree_trunk', 'Barrel_01', 'wooden_crate_02', 'wooden_military_crate',
    'propane_tank', 'metal_jerrycan', 'wooden_barrels_01']);
  kit.eachMaterial((m) => snowify(m)); // before the tree cards are drawn, so the far forest has snow too
  const { post, deck, boards, roof, rope, ladder, tower, bridge, platform } = carpentry(B, M, r, 0);

  // ---- the land: near ledge, the gully the rope bridge crosses, the gorge, the far side ----
  const ground = (x0: number, x1: number, z0: number, z1: number, y = 0) => B.add(wbox(x1 - x0, 1, z1 - z0, 4), M.snow, (x0 + x1) / 2, y - 0.5, (z0 + z1) / 2);
  ground(-80, -3, EDGE, 16);
  ground(2.4, 80, EDGE, 16);
  ground(-80, 80, -160, FAR);
  // Cliff faces: rough rock, broken up by real boulders along every edge.
  // `into` is the direction of the gorge from this edge (-1 for the near side, +1 for the far side).
  const ROCKS = [...['01', '02', '03', '04', '05', '06'].map((n) => ['rock_moss_set_01', `rock_moss_set_01_rock${n}`]),
    ...['08', '09', '10', '11', '12', '13'].map((n) => ['rock_moss_set_02', `rock_moss_set_02_rock${n}`])];
  const cliff = (x0: number, x1: number, z: number, into: 1 | -1, wall: boolean) => {
    B.add(wbox(x1 - x0, -DEEP, 2, 5), M.rock, (x0 + x1) / 2, DEEP / 2 - 0.02, z - into, 0, 0, 0);
    for (let x = x0; x < x1; x += between(1.5, 3)) {
      const [n, part] = pick(ROCKS);
      kit.put(scene, n, x, z + into * between(0, 0.5), { part, y: between(-2.6, -1.4), scale: between(0.7, 1.3), ry: rand() * 6 });
    }
    if (!wall) return;
    // The face the camera looks at: rock piled on rock all the way down.
    for (let y = -6; y > DEEP; y -= between(2.2, 3.5)) {
      for (let x = x0; x < x1; x += between(2, 3.5)) {
        const [n, part] = pick(ROCKS);
        kit.put(scene, n, x, z + into * between(0.3, 1.2), { part, y, scale: between(1.4, 2.6), ry: rand() * 6 });
      }
    }
  };
  cliff(-80, -3, EDGE, -1, false);
  cliff(2.4, 80, EDGE, -1, false);
  cliff(-45, 45, FAR, 1, true);
  for (const sx of [-3, 2.4]) { // the gully's sides
    B.add(wbox(2, -DEEP, 16 - EDGE, 5), M.rock, sx + (sx < 0 ? -1 : 1), DEEP / 2 - 0.02, (16 + EDGE) / 2);
    for (let z = EDGE; z < 14; z += between(1.5, 3)) kit.put(scene, 'rock_moss_set_01', sx + (sx < 0 ? 0.2 : -0.2), z, { part: 'rock_moss_set_01_rock0' + pick(['1', '2', '3', '4']), y: between(-2.4, -1.4), scale: between(0.6, 1.1), ry: rand() * 6 });
  }
  B.add(wbox(200, 1, 60, 6), M.rock, 0, DEEP, -10);

  // ---- near ledge: the rope bridge over the gully, a log cabin, a platform, a watchtower ----
  bridge(-3.4, 0, 2.8, 0, 0.6, 0.45);
  for (const bx of [-3.4, 2.8]) for (const dz of [-0.6, 0.6]) post(bx, 0.6 + dz, 1.1, 0.09);

  /** A log cabin: round logs stacked with their ends crossing at the corners, a plank gable roof, a stone chimney. */
  const cabin = (x0: number, x1: number, zf: number, depth: number, base: number, logs = 9, lit = true) => {
    const zb = zf - depth, R = 0.16, w = x1 - x0;
    for (let i = 0; i < logs; i++) {
      const y = base + R + i * R * 1.85;
      for (const z of [zf, zb]) {
        const holes = z === zf && i >= 2 && i <= 5;
        if (holes) { // a window and the door cut through the front logs
          const segs = [[x0 - 0.35, x0 + w * 0.25 - 0.45], [x0 + w * 0.25 + 0.45, x0 + w * 0.62 - 0.5], [x0 + w * 0.62 + 0.5, x1 + 0.35]];
          for (const [a, b] of segs) B.add(new THREE.CylinderGeometry(R, R, b - a, 10), M.bark, (a + b) / 2, y, z, 0, 0, Math.PI / 2 + wob(0.01));
        } else if (i < 2 && z === zf) {
          for (const [a, b] of [[x0 - 0.35, x0 + w * 0.62 - 0.5], [x0 + w * 0.62 + 0.5, x1 + 0.35]]) B.add(new THREE.CylinderGeometry(R, R, b - a, 10), M.bark, (a + b) / 2, y, z, 0, 0, Math.PI / 2 + wob(0.01));
        } else {
          B.add(new THREE.CylinderGeometry(R, R, w + 0.7, 10), M.bark, (x0 + x1) / 2, y, z, 0, 0, Math.PI / 2 + wob(0.01));
        }
      }
      for (const x of [x0, x1]) B.add(new THREE.CylinderGeometry(R, R, depth + 0.7, 10), M.bark, x, y + R * 0.9, (zf + zb) / 2, Math.PI / 2 + wob(0.01), 0, 0);
    }
    const top = base + logs * R * 1.85;
    B.add(wbox(w - 0.1, top - base, depth - 0.1, 2), M.logs, (x0 + x1) / 2, (top + base) / 2, (zf + zb) / 2);
    const wx = x0 + w * 0.25, dx = x0 + w * 0.62;
    B.add(wbox(0.8, 0.75, 0.05, 1), lit ? M.glow : M.dark, wx, base + R + 3.5 * R * 1.85, zf + 0.02);
    B.add(wbox(0.95, 1.9, 0.05, 1), M.dark, dx, base + 0.95, zf + 0.02);
    boards(dx - 0.45, dx + 0.45, zf + 0.12, base, 1.85);
    // Gable roof: planks down both slopes, overhanging, with a ridge beam.
    const ridge = top + w * 0.32, half = w / 2 + 0.6, slope = Math.atan2(ridge - top, w / 2);
    for (const side of [-1, 1]) {
      for (let z = zb - 0.6; z < zf + 0.7; z += 0.26) {
        if (rand() < 0.03) continue;
        B.add(wbox(Math.hypot(half, ridge - top) + 0.1, 0.05, 0.24, 1), pick([M.planks, M.alt]), (x0 + x1) / 2 + side * half / 2, (top + ridge) / 2 + 0.08 + wob(0.02), z, wob(0.02), 0, -side * slope + wob(0.015));
      }
    }
    B.add(new THREE.CylinderGeometry(0.12, 0.12, depth + 1.4, 8), M.bark, (x0 + x1) / 2, ridge + 0.12, (zf + zb) / 2, Math.PI / 2, 0, 0);
    // Gable ends filled with boards; a stone chimney.
    for (const z of [zf + 0.05, zb - 0.05]) for (let x = x0 + 0.1; x < x1; x += 0.24) {
      const hh = (1 - Math.abs(x - (x0 + x1) / 2) / (w / 2)) * (ridge - top);
      if (hh > 0.1) B.add(wbox(0.22, hh, 0.05, 1), M.alt, x, top + hh / 2, z);
    }
    B.add(wbox(0.7, ridge - base + 1, 0.7, 1), M.stone, x1 - 0.6, (ridge + base + 1) / 2, zb + 0.9);
    // Firewood stacked against the side.
    for (let i = 0; i < 14; i++) B.add(new THREE.CylinderGeometry(0.1, 0.1, 0.6, 7), M.bark, x1 + 0.6, base + 0.1 + Math.floor(i / 5) * 0.19, zf - 0.6 - (i % 5) * 0.21, Math.PI / 2, 0, 0);
    return top;
  };

  cabin(-12.5, -7.5, -1.4, 3.4, 0);
  platform(4, 9.5, -2.4, -1, 2.6);
  ladder(3.3, -1.4, 3.1, 0.2);
  tower(14, -2.4, 5.5, M.planks);
  kit.put(scene, 'Barrel_01', 5, -1.9, { y: 2.6 });
  kit.put(scene, 'wooden_crate_02', 8.6, -1.6, { y: 2.6, ry: 0.4 });
  kit.put(scene, 'wooden_military_crate', -6.2, -0.6, { ry: 0.2 });
  kit.put(scene, 'wooden_barrels_01', -5.4, -1.8, { part: 'wooden_barrels_01_barrel01' });
  kit.put(scene, 'propane_tank', -13.4, -0.8);
  // A low fence of posts and rails along the drop.
  for (let x = -26; x < 26; x += 2.2) {
    if (x > -4.5 && x < 3.5) continue;
    post(x, EDGE + 0.4, 1.05, 0.06, M.planks);
  }
  for (const [a, b] of [[-26, -4.5], [3.5, 26]]) for (const y of [0.55, 0.95]) B.add(wbox(b - a, 0.06, 0.06, 1), M.planks, (a + b) / 2, y, EDGE + 0.4, 0, 0, wob(0.01));

  // Foreground: rocks and a stump poking out of the snow, young firs, drifts.
  kit.put(scene, 'boulder_01', -9, 5, { scale: 1.3 / kit.height('boulder_01'), ry: 1 });
  kit.put(scene, 'tree_stump_02', 8, 4.6, { scale: 1.4, ry: 2 });
  kit.put(scene, 'dead_tree_trunk', 0.5, 6.5, { ry: 0.1, scale: 1.2 });
  for (const [fx, fz] of [[-15, 4], [11, 5.5], [17, 3.6], [-4.5, 5.2], [-19, 2]]) { const n = pick(['pine_sapling_small', 'fir_sapling_medium']); kit.put(scene, n, fx, fz, { scale: between(1.5, 3) / kit.height(n), ry: rand() * 6 }); }
  for (let i = 0; i < 18; i++) B.add(new THREE.SphereGeometry(1, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), M.snow, between(-24, 24), -0.05, between(1.5, 8), 0, rand() * 3, 0, between(0.8, 2.2), between(0.15, 0.35), between(0.6, 1.2));

  // ---- across the gorge: a log fort, watchtowers, cabins climbing the slope ----
  for (let x = -30; x < 32; x += 0.42) { // palisade of sharpened logs along the far edge
    if (x > -2 && x < 1.5) continue; // the gate
    const h = between(3.2, 3.8);
    B.add(new THREE.CylinderGeometry(0.2, 0.21, h, 8), M.bark, x, h / 2, FAR - 0.6 + wob(0.05), wob(0.03), rand() * 3, wob(0.03));
    B.add(new THREE.ConeGeometry(0.2, 0.5, 8), M.bark, x, h + 0.25, FAR - 0.6, 0, rand() * 3, 0);
  }
  deck(-31, 32, FAR - 2.2, FAR - 1, 2.4); // the walk behind the palisade
  tower(-2.8, FAR - 1.2, 6.5, M.planks);
  tower(2.6, FAR - 1.2, 6.5, M.planks);
  tower(-24, FAR - 1.5, 7.5, M.planks);
  tower(22, FAR - 1.5, 7, M.planks);
  {
    let x = -34;
    while (x < 34) {
      const w = between(4, 6), z = FAR - between(5, 9), base = rand() < 0.4 ? between(1.5, 3) : 0;
      if (base > 0) for (const px of [x, x + w]) for (const pz of [z, z - 3.4]) post(px, pz, base, 0.12);
      if (base > 0) deck(x - 0.3, x + w + 0.3, z - 3.6, z + 0.4, base);
      cabin(x, x + w, z, 3.4, base, between(8, 11) | 0, rand() < 0.5);
      x += w + between(2.5, 5);
    }
  }
  roof(-6, -1, FAR - 15, FAR - 12, 4.2, 3.6, [M.iron, M.rust]); // a lean-to shed further up

  // ---- the cable car: a station on each side, two cables over the gorge, a cabin halfway ----
  const stA = new THREE.Vector3(20, 9.5, EDGE + 1), stB = new THREE.Vector3(-14, 15, FAR - 14);
  tower(stA.x, stA.z, stA.y - 1.6, M.iron);
  tower(stB.x, stB.z, stB.y - 1.6, M.iron);
  for (const dz of [-0.35, 0.35]) rope(stA.clone().add(new THREE.Vector3(0, 0, dz)), stB.clone().add(new THREE.Vector3(0, 0, dz)), 2.4, 0.03, M.cable);
  {
    const t = 0.22;
    const p = stA.clone().lerp(stB, t);
    p.y -= Math.sin(t * Math.PI) * 2.4 * 0.95;
    const dir = Math.atan2(stB.x - stA.x, stB.z - stA.z);
    B.add(new THREE.CylinderGeometry(0.05, 0.05, 1.4, 6), M.rust, p.x, p.y - 0.7, p.z);
    B.add(wbox(2.2, 1.7, 1.6, 1), M.rust, p.x, p.y - 2.2, p.z, 0, dir + Math.PI / 2, 0);
    B.add(wbox(2.3, 0.12, 1.7, 1), M.iron, p.x, p.y - 1.3, p.z, 0, dir + Math.PI / 2, 0);
    B.add(wbox(1.6, 0.6, 1.62, 1), M.dark, p.x, p.y - 2, p.z, 0, dir + Math.PI / 2, 0);
  }

  // ---- the forest climbing behind the fort, and the peaks ----
  const firH = kit.height('fir_tree_01');
  for (let x = -40; x < 42; x += between(4, 7)) {
    const z = FAR - between(11, 17);
    if (Math.abs(x + 3) < 4) continue;
    kit.put(scene, 'fir_tree_01', x, z, { part: pick(['fir_tree_01_a_LOD0', 'fir_tree_01_b_LOD0', 'fir_tree_01_c_LOD0']), scale: between(11, 16) / firH, ry: rand() * 6, y: -0.3 });
  }
  const far = makeCards(['fir_tree_01'], 0xffffff);
  // The slope rises from the fort up to the peaks; trees thin out as it climbs.
  const slope = (z: number) => Math.max(0, (FAR - 20 - z) * 0.35);
  const hill = new THREE.PlaneGeometry(300, 140, 60, 40);
  hill.rotateX(-Math.PI / 2);
  const hp = hill.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < hp.count; i++) {
    const z = hp.getZ(i) - 90;
    hp.setY(i, slope(z) + Math.sin(hp.getX(i) * 0.08) * 1.5 + Math.sin(hp.getX(i) * 0.21 + z * 0.1) * 0.8);
  }
  hill.computeVertexNormals();
  B.add(hill, M.snow, 0, 0, -90);
  for (let z = FAR - 22; z > -110; z -= between(3, 5)) {
    for (let x = -80; x < 80; x += between(3, 7) * (1 + (FAR - z) / 60)) {
      if (rand() < (FAR - z) / 140) continue;
      far(r, x + wob(2), slope(z) - 0.5, z, between(9, 15));
    }
  }
  // Two ranges of peaks: steep rock with snow on every ledge, fading into the cold haze.
  const range = (z: number, height: number, seed: number) => {
    const g = new THREE.PlaneGeometry(700, 1, 200, 30);
    const p = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), v = p.getY(i) + 0.5;
      const ridge = height * (0.55 + 0.25 * Math.sin(x * 0.011 + seed) + 0.2 * Math.sin(x * 0.037 + seed * 2) + 0.12 * Math.abs(Math.sin(x * 0.09 + seed * 3)));
      const n = Math.sin(x * 0.3 + v * 9 + seed) * 0.8 + Math.sin(x * 0.71 + v * 23) * 0.5;
      p.setY(i, v * ridge + n * v * 2);
      p.setZ(i, -v * ridge * 0.9 + n * 2.5);
    }
    g.computeVertexNormals();
    B.add(g, M.rock, 0, slope(z) - 2, z);
  };
  range(-150, 95, 1);
  range(-230, 140, 4);

  // ---- falling snow ----
  {
    const n = 4000, pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) pos.set([between(-30, 30), between(-1, 18), between(-14, 10)], i * 3);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const dot = document.createElement('canvas');
    dot.width = dot.height = 32;
    const dg = dot.getContext('2d')!;
    const rg = dg.createRadialGradient(16, 16, 0, 16, 16, 16);
    rg.addColorStop(0, 'rgba(255,255,255,1)');
    rg.addColorStop(1, 'rgba(255,255,255,0)');
    dg.fillStyle = rg;
    dg.fillRect(0, 0, 32, 32);
    scene.add(new THREE.Points(g, new THREE.PointsMaterial({ size: 0.09, map: new THREE.CanvasTexture(dot), transparent: true, depthWrite: false, opacity: 0.9, color: 0xffffff })));
  }

  // Snow on every upward face of everything built and placed.
  for (const m of Object.values(M)) if (m !== M.glow && m !== M.dark) snowify(m as THREE.Material);
  scene.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (mesh.isMesh) (Array.isArray(mesh.material) ? mesh.material : [mesh.material]).forEach((m) => snowify(m));
  });
  return shoot({ bloom: 0.2 });
}
