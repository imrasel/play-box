import * as THREE from 'three';
import { carpentry, rng, stage } from './stage';
import { wbox } from './world';

// Set study: "the border town". Only the place, no characters yet.
// A dusty street in front; a row of two- and three-storey plaster houses with stalls, awnings, a scaffold
// and rooftop bridges; terraces of houses climbing the hill to an old fort; real rock and mountains behind.
// Dev only: #blaster-desert?cam=play|wide

export async function mountBlasterDesert(root: HTMLElement) {
  const r = rng(777);
  const { rand, between, pick, wob } = r;
  const { scene, kit, B, makeCards, shoot } = await stage(root, {
    hdr: 'goegap', photo: { rot: -1.2, intensity: 0.9 }, env: 0.6,
    hemi: [0xb8c8e0, 0x7a6450, 0.5], sun: { color: 0xffe2b8, intensity: 3.2, from: [20, 13, 12] },
    fog: [0xcdbfa8, 0.009], exposure: 0.92,
  });

  // ---- surfaces: sun-bleached plaster and sandstone, dry wood, rusty iron, faded cloth ----
  const fabric = (() => {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const g = c.getContext('2d')!;
    g.fillStyle = '#fff';
    g.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 2600; i++) {
      g.fillStyle = `rgba(${rand() < 0.5 ? '0,0,0' : '255,255,255'},${between(0.03, 0.12)})`;
      g.fillRect(rand() * 128, rand() * 128, between(1, 3), between(1, 3));
    }
    for (let i = 0; i < 6; i++) { // sun-faded streaks and old stains
      g.fillStyle = `rgba(80,60,40,${between(0.05, 0.12)})`;
      g.fillRect(0, rand() * 128, 128, between(2, 10));
    }
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  })();
  const cloth = (color: number) => new THREE.MeshStandardMaterial({ map: fabric, color, roughness: 1, side: THREE.DoubleSide });
  const M = {
    planks: kit.surface('weathered_brown_planks', { tint: 0xd8c8b0 }),
    alt: kit.surface('brown_planks_09', { tint: 0xcdbca2 }),
    bark: kit.surface('bark_brown_02', { tint: 0xc0ab90 }),
    iron: kit.surface('rusty_corrugated_iron', { metal: 0.4, tint: 0xd0c0a8 }),
    rust: kit.surface('rusty_metal_02', { metal: 0.4 }),
    rope: new THREE.MeshStandardMaterial({ color: 0x8a7458, roughness: 1 }),
    cable: new THREE.MeshStandardMaterial({ color: 0x1c1a18, roughness: 0.7 }),
    dark: new THREE.MeshStandardMaterial({ color: 0x1a1512, roughness: 1 }),
    tarp: cloth(0x8b6e4e),
    walls: [
      kit.surface('white_stucco', { tint: 0xe2d8c8 }),
      kit.surface('clay_plaster', { tint: 0xc8bcae }),
      kit.surface('damaged_plaster', { tint: 0xdcd0bc }),
      kit.surface('rough_plaster_brick_02', { tint: 0xe0d4c4 }),
      kit.surface('rough_plaster_brick_02', { tint: 0xd8c6ae }),
    ],
    stone: kit.surface('sandstone_brick_wall_01', { tint: 0xe0c8a8 }),
    blocks: kit.surface('large_sandstone_blocks_01', { tint: 0xe6cdaa }),
    ground: kit.surface('sandy_gravel_02', { tint: 0xd8c8b4 }),
    street: kit.surface('dry_ground_01', { tint: 0xc8b8a4 }),
    awnings: [0x7a4438, 0x9a7a4a, 0x4a5e5a, 0xb0a48c, 0x5e5060, 0x84603e].map(cloth),
  };
  await kit.load(['Barrel_01', 'barrel_03', 'wooden_crate_02', 'wooden_military_crate', 'ammo_box', 'metal_jerrycan',
    'old_tyre', 'concrete_road_barrier', 'covered_car', 'namaqualand_boulder_02', 'namaqualand_boulder_04',
    'namaqualand_cliff_01', 'modular_electricity_poles', 'quiver_tree_01', 'quiver_tree_02', 'searsia_burchellii',
    'shrub_02', 'propane_tank', 'modular_fort_01', 'utility_box_01', 'dead_tree_trunk']);
  const { deck, rope, railing, ladder, bridge, platform, roof } = carpentry(B, M, r, 0);

  // ---- ground: the street, the dry land around it, all the way to the mountains ----
  B.add(wbox(400, 0.4, 300, 6), M.ground, 0, -0.2, -120);
  B.add(wbox(120, 0.05, 7, 4), M.street, 0, 0.02, 0.5);

  // ---- a house: plaster walls on a stone footing, framed windows, a door or a shop front, beams
  // poking out under the roof, a parapet, and things on the roof ----
  const FLOOR = 3;
  const house = (x0: number, x1: number, zf: number, depth: number, floors: number, base = 0, o: { shop?: boolean; balcony?: boolean; far?: boolean } = {}) => {
    const w = x1 - x0, cx = (x0 + x1) / 2, h = floors * FLOOR, wall = pick(M.walls);
    B.add(wbox(w, h, depth, 3), wall, cx, base + h / 2, zf - depth / 2);
    B.add(wbox(w + 0.1, 0.7, depth + 0.1, 2), M.stone, cx, base + 0.35, zf - depth / 2);
    // Parapet with a broken gap, and the roof beams sticking out under it.
    const gap = rand() < 0.5 ? between(x0 + 0.5, x1 - 1.5) : -999;
    for (const [px, pw] of [[x0, gap - x0], [gap + 1, x1 - gap - 1]] as const) {
      if (pw > 0.2 && gap > -999) B.add(wbox(pw, 0.6, 0.25, 2), wall, px + pw / 2, base + h + 0.3, zf - 0.12);
    }
    if (gap === -999) B.add(wbox(w, 0.6, 0.25, 2), wall, cx, base + h + 0.3, zf - 0.12);
    for (const sx of [x0 + 0.12, x1 - 0.12]) B.add(wbox(0.25, 0.6, depth, 2), wall, sx, base + h + 0.3, zf - depth / 2);
    B.add(wbox(w, 0.6, 0.25, 2), wall, cx, base + h + 0.3, zf - depth + 0.12);
    for (let x = x0 + 0.4; x < x1 - 0.2; x += between(0.6, 0.8)) {
      B.add(new THREE.CylinderGeometry(0.09, 0.1, 0.7, 7), M.bark, x, base + h - 0.35, zf + 0.25, Math.PI / 2 + wob(0.08), 0, wob(0.05));
    }
    // Windows on every floor: a dark opening, a wooden frame, a stone sill, sometimes open shutters or bars.
    for (let f = 0; f < floors; f++) {
      const y = base + f * FLOOR;
      const n = Math.max(1, Math.floor(w / 2.3));
      for (let i = 0; i < n; i++) {
        const wx = x0 + (i + 0.5) * (w / n) + wob(0.2);
        if (f === 0 && i === Math.floor(n / 2)) { // the door, or a shop front with a rolled-up shutter
          if (o.shop) {
            const sw = Math.min(2.6, w / n - 0.4);
            B.add(wbox(sw, 2.3, 0.05, 1), M.dark, wx, y + 1.15, zf + 0.01);
            B.add(wbox(sw + 0.1, 0.45, 0.3, 1), M.rust, wx, y + 2.5, zf + 0.12);
            const aw = new THREE.PlaneGeometry(sw + 0.8, 1.7, 8, 4);
            const pos = aw.attributes.position as THREE.BufferAttribute;
            for (let v = 0; v < pos.count; v++) pos.setZ(v, -Math.sin((pos.getX(v) / (sw + 0.8) + 0.5) * Math.PI) * 0.12);
            aw.computeVertexNormals();
            B.add(aw, pick(M.awnings), wx, y + 2.45, zf + 0.75, -1.05, 0, wob(0.04));
            for (const s of [-1, 1]) B.add(new THREE.CylinderGeometry(0.03, 0.03, 2.2, 5), M.rust, wx + s * (sw / 2 + 0.3), y + 1.1, zf + 1.5);
          } else {
            B.add(wbox(1.1, 2.2, 0.05, 1), M.dark, wx, y + 1.1, zf + 0.01);
            B.add(wbox(0.55, 2.1, 0.06, 1), M.alt, wx - 0.55, y + 1.05, zf + 0.3, 0, -1.1, 0);
            for (const s of [-1, 1]) B.add(wbox(0.12, 2.35, 0.14, 1), M.planks, wx + s * 0.62, y + 1.17, zf + 0.05);
            B.add(wbox(1.4, 0.14, 0.16, 1), M.planks, wx, y + 2.3, zf + 0.05);
          }
          continue;
        }
        const wy = y + 1.5;
        B.add(wbox(0.85, 1.15, 0.05, 1), M.dark, wx, wy, zf + 0.01);
        for (const s of [-1, 1]) B.add(wbox(0.09, 1.3, 0.1, 1), M.planks, wx + s * 0.47, wy, zf + 0.04);
        B.add(wbox(1.03, 0.09, 0.1, 1), M.planks, wx, wy + 0.62, zf + 0.04);
        B.add(wbox(1.15, 0.1, 0.22, 1), M.stone, wx, wy - 0.65, zf + 0.1);
        const kind = rand();
        if (kind < 0.35) for (const s of [-1, 1]) B.add(wbox(0.45, 1.15, 0.04, 1), pick([M.alt, M.planks]), wx + s * 0.68, wy, zf + 0.22, 0, s * between(0.6, 1.2), 0);
        else if (kind < 0.6) for (let b = -0.3; b <= 0.31; b += 0.15) B.add(new THREE.CylinderGeometry(0.015, 0.015, 1.15, 4), M.rust, wx + b, wy, zf + 0.06);
        else if (kind < 0.7 && !o.far) kit.put(scene, 'utility_box_01', wx, zf + 0.25, { y: wy + 0.55, scale: 0.7 });
      }
    }
    // A wooden balcony on the first floor.
    if (o.balcony && floors > 1) {
      deck(x0 + 0.4, x1 - 0.4, zf, zf + 1.2, base + FLOOR);
      railing(x0 + 0.4, x1 - 0.4, zf + 1.15, base + FLOOR);
      for (const bx of [x0 + 0.6, x1 - 0.6]) B.add(wbox(0.1, 0.1, 1.4, 1), M.planks, bx, base + FLOOR - 0.35, zf + 0.6, 0.5, 0, 0);
    }
    // On the roof: a water drum, crates, a tin shed.
    if (!o.far) {
      const ry = base + h;
      if (rand() < 0.8) kit.put(scene, pick(['barrel_03', 'Barrel_01', 'propane_tank']), between(x0 + 0.8, x1 - 0.8), zf - depth * 0.5, { y: ry, ry: rand() * 6 });
      if (rand() < 0.5) kit.put(scene, 'wooden_crate_02', between(x0 + 0.8, x1 - 0.8), zf - depth * 0.3, { y: ry, ry: rand() * 6 });
      if (rand() < 0.35 && w > 4) {
        const sx = between(x0 + 0.5, x1 - 2.5);
        B.add(wbox(2, 1.8, 1.8, 2), pick(M.walls), sx + 1, ry + 0.9, zf - depth + 1.2);
        roof(sx, sx + 2, zf - depth + 0.2, zf - depth + 2.2, ry + 2.1, ry + 1.8);
      }
    }
    return { top: base + h, x0, x1, zf };
  };

  /** A market stall: four poles, a sagging cloth roof, a plank table piled with goods. */
  const stall = (x: number, z: number) => {
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) B.add(new THREE.CylinderGeometry(0.05, 0.06, 2.4, 6), M.bark, x + sx * 1.1, 1.2, z + sz * 0.7, wob(0.04), 0, wob(0.04));
    const top = new THREE.PlaneGeometry(2.6, 1.8, 8, 6);
    const pos = top.attributes.position as THREE.BufferAttribute;
    for (let v = 0; v < pos.count; v++) pos.setZ(v, -Math.sin((pos.getX(v) / 2.6 + 0.5) * Math.PI) * Math.sin((pos.getY(v) / 1.8 + 0.5) * Math.PI) * 0.18);
    top.computeVertexNormals();
    B.add(top, pick(M.awnings), x, 2.4, z, -Math.PI / 2 + 0.12, 0, wob(0.05));
    deck(x - 1, x + 1, z - 0.55, z + 0.55, 0.85);
    for (let i = 0; i < 3; i++) kit.put(scene, pick(['ammo_box', 'metal_jerrycan', 'wooden_crate_02']), x - 0.6 + i * 0.6, z + wob(0.15), { y: 0.88, scale: 0.55, ry: rand() * 6 });
    kit.put(scene, pick(['wooden_crate_02', 'ammo_box', 'metal_jerrycan']), x + between(-0.8, 0.8), z + 0.9, { ry: rand() * 6 });
  };

  /** Washing on a line across an alley or between balconies. */
  const laundry = (a: THREE.Vector3, b: THREE.Vector3) => {
    rope(a, b, 0.3, 0.012, M.cable);
    const n = Math.floor(a.distanceTo(b) / 0.7);
    for (let i = 1; i < n; i++) {
      if (rand() < 0.3) continue;
      const t = i / n;
      const p = a.clone().lerp(b, t);
      p.y -= Math.sin(t * Math.PI) * 0.3;
      const cw = between(0.35, 0.6), ch = between(0.45, 0.8);
      B.add(new THREE.PlaneGeometry(cw, ch, 2, 2), pick(M.awnings), p.x, p.y - ch / 2, p.z, wob(0.15), Math.atan2(b.x - a.x, b.z - a.z) + Math.PI / 2, wob(0.1));
    }
  };

  // ---- play row: houses with alleys between, the street in front ----
  const row: ReturnType<typeof house>[] = [];
  {
    let x = -34;
    let i = 0;
    while (x < 34) {
      const w = between(4.2, 6.8), floors = pick([1, 1, 2, 2, 3]);
      const zf = -2.6 + wob(0.4);
      row.push(house(x, x + w, zf, between(4, 6), floors, 0, { shop: rand() < 0.5, balcony: rand() < 0.4 }));
      x += w + (i++ % 2 ? between(2.5, 4.5) : between(0.1, 0.4)); // every other gap an open lot to see the hill through
    }
  }
  // Alleys and rooftops tied together: laundry lines, power cables, plank bridges between roofs.
  for (let i = 0; i < row.length - 1; i++) {
    const a = row[i], b = row[i + 1];
    if (b.x0 - a.x1 > 0.8) laundry(new THREE.Vector3(a.x1, Math.min(a.top, b.top) - 0.8, a.zf - 0.4), new THREE.Vector3(b.x0, Math.min(a.top, b.top) - 0.7, b.zf - 0.6));
    if (Math.abs(a.top - b.top) < 0.1 && b.x0 - a.x1 > 0.8) bridge(a.x1 - 0.2, a.top + 0.05, b.x0 + 0.2, b.top + 0.05, a.zf - 1.4, 0.15);
    rope(new THREE.Vector3(a.x1 - 0.3, a.top + 0.6, a.zf + 0.3), new THREE.Vector3(b.x0 + 0.3, b.top + 0.6, b.zf + 0.3), 0.5, 0.012, M.cable);
  }
  // A scaffold up a house front: the hero's way onto the roofs.
  platform(1.2, 6.6, -2.4, -0.9, 3.1);
  ladder(0.4, -1.4, 3.6, 0.2);
  platform(-12.5, -9, -2.4, -1.1, 2.4);

  // Stalls and street clutter in front of the houses.
  for (const sx of [-15, -5.5, 9, 18, 27]) stall(sx, -0.6);
  kit.put(scene, 'covered_car', -21, -0.9, { ry: Math.PI / 2 + 0.06 });
  kit.put(scene, 'Barrel_01', -2.6, -1.6); kit.put(scene, 'barrel_03', -2, -1.2, { ry: 0.6 });
  kit.put(scene, 'wooden_military_crate', 12.4, -1.5, { ry: 0.1 });
  kit.put(scene, 'wooden_military_crate', 12.4, -1.5, { ry: -0.05, y: 0.42 });
  kit.put(scene, 'concrete_road_barrier', 22, 0.6, { ry: 0.15 });
  kit.put(scene, 'old_tyre', -8, -1.3, { rx: 1.5 });
  for (let x = -30; x < 34; x += 12) kit.put(scene, 'modular_electricity_poles', x + wob(1), -1.9, { part: 'preset_01_pole' });

  // Foreground, in front of the street: a broken wall, rubble, a boulder, dry shrubs.
  B.add(wbox(3.4, 0.9, 0.5, 2), M.stone, -9, 0.45, 4.6, 0, 0.1, 0);
  B.add(wbox(1.6, 0.5, 0.5, 2), M.stone, -6.9, 0.25, 4.7, 0, -0.2, 0.15);
  for (let i = 0; i < 14; i++) B.add(wbox(between(0.15, 0.4), between(0.1, 0.25), between(0.15, 0.4), 1), M.stone, between(-12, -5), 0.08, between(3.6, 5.5), rand(), rand(), rand());
  kit.put(scene, 'namaqualand_boulder_04', 8.5, 4.6, { scale: 0.7, ry: 1 });
  for (const [fx, fz] of [[-3, 4.2], [13, 4.4], [-15, 4.8]]) kit.put(scene, 'shrub_02', fx, fz, { scale: between(0.5, 0.8), ry: rand() * 6, tint: 0xd8c8a0 });

  // ---- the hill: terraces of houses behind stone retaining walls, up to the old fort ----
  B.add(wbox(120, 3.6, 14, 3), M.blocks, 0, 1.8, -23);
  for (let x = -40; x < 40; x += between(4.5, 7.5)) {
    if (rand() < 0.2) continue;
    const w = between(3.5, 6);
    house(x, x + w, -17.5 + wob(1.2), between(3, 5), pick([1, 2, 2, 3]), 3.6, { far: true, balcony: rand() < 0.3 });
  }
  B.add(wbox(140, 8, 16, 3), M.blocks, 0, 4, -39);
  for (let x = -44; x < 44; x += between(4, 7)) {
    if (rand() < 0.25) continue;
    const w = between(3.5, 5.5);
    house(x, x + w, -32 + wob(1.5), between(3, 5), pick([1, 2, 2]), 8, { far: true });
  }
  const towerH = kit.height('modular_fort_01');
  kit.put(scene, 'modular_fort_01', 16, -44, { part: 'modular_fort_01_tower_round', y: 8, scale: 9 / towerH, ry: -0.4 });
  kit.put(scene, 'modular_fort_01', 8, -44, { part: 'modular_fort_01_wall_thick_straight_01', y: 8, scale: 9 / towerH });
  kit.put(scene, 'modular_fort_01', -24, -45, { part: 'modular_fort_01_tower_round', y: 8, scale: 8 / towerH, ry: 1.2 });
  for (let x = -36; x < 40; x += between(9, 14)) kit.put(scene, 'modular_electricity_poles', x, -16.5, { part: 'preset_01_pole', y: 3.6 });
  // Between the street and the hill: a dusty yard with a dry well wall, trees and scrub.
  for (let x = -30; x < 30; x += between(6, 10)) kit.put(scene, 'shrub_02', x, between(-9, -14), { scale: between(0.6, 1), ry: rand() * 6, tint: 0xd0c0a0 });

  // Desert trees and rocks in the gaps and beyond the town.
  for (const [tx, tz, ty, ts] of [[-26, -11, 0, 1.6], [24, -12, 0, 1.9], [-1.5, -12.5, 0, 1.7], [9, -10.5, 0, 1.4], [-4, -28, 3.6, 1.4], [30, -29, 3.6, 1.6]] as const) {
    kit.put(scene, pick(['quiver_tree_01', 'quiver_tree_02']), tx, tz, { y: ty, scale: ts, ry: rand() * 6 });
  }
  kit.put(scene, 'searsia_burchellii', -15, -12, { part: 'searsia_burchellii_large_LOD0', scale: 1.1, ry: 1 });
  kit.put(scene, 'searsia_burchellii', 15, -13, { part: 'searsia_burchellii_medium_LOD0', scale: 1.2, ry: 3 });
  const scrub = makeCards(['searsia_burchellii', 'quiver_tree_01'], 0xffffff, [0, 2.5]);
  for (let x = -70; x < 70; x += between(5, 11)) scrub(r, x, 8, between(-50, -60), between(3, 6));

  // Rocky hills: real rock scans, made huge, between the town and the mountains in the photo.
  const cliffH = kit.height('namaqualand_cliff_01');
  for (let x = -130; x < 140; x += between(30, 50)) kit.put(scene, 'namaqualand_cliff_01', x, between(-110, -140), { scale: between(14, 24) / cliffH, ry: rand() * 6, y: -1 });
  for (let x = -90; x < 100; x += between(16, 26)) {
    const n = pick(['namaqualand_boulder_02', 'namaqualand_boulder_04']);
    kit.put(scene, n, x, between(-65, -80), { scale: between(3, 6) / kit.height(n), ry: rand() * 6, y: -0.3 });
  }

  return shoot({ bloom: 0.12 });
}
