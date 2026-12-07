import * as THREE from 'three';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import { carpentry, rng, stage } from './stage';
import { wbox } from './world';

// Set study: "the flooded jungle". Only the place, no characters yet.
// A swamp the hero wades through; rickety stilt huts, a watchtower and plank bridges built board by
// board; layers of jungle fading back; one muted palette.
// Dev only: #blaster-swamp?cam=play|wide

const WATER = 0.35;

export async function mountBlasterSwamp(root: HTMLElement) {
  const r = rng(4242);
  const { rand, between, pick, wob } = r;
  const { scene, kit, B, W, H, makeCards, shoot } = await stage(root, {
    hdr: 'kloofendal_28d_misty', sky: ['#b4c2b4', '#8e9e8a', '#7f907c'], env: 0.55,
    hemi: [0xc9d3c0, 0x353d2c, 0.7], sun: { color: 0xf3ecd6, intensity: 1.7, from: [-14, 22, 16] },
    fog: [0x7f907c, 0.016],
  });

  // ---- surfaces, all pulled into one swampy grey-green-brown ----
  const M = {
    planks: kit.surface('weathered_brown_planks', { tint: 0xb2aa98 }),
    alt: kit.surface('green_rough_planks', { tint: 0xa5a894 }),
    bark: kit.surface('bark_brown_02', { tint: 0x9a9888 }),
    iron: kit.surface('rusty_corrugated_iron', { metal: 0.4, tint: 0xa09a88 }),
    rust: kit.surface('rusty_metal_02', { metal: 0.4, tint: 0x8f8a7a }),
    mud: kit.surface('brown_mud_leaves_01', { tint: 0x8c8a74 }),
    rope: new THREE.MeshStandardMaterial({ color: 0x5d5340, roughness: 1 }),
    reed: new THREE.MeshStandardMaterial({ color: 0x6f6e45, roughness: 1, side: THREE.DoubleSide }),
    dark: new THREE.MeshStandardMaterial({ color: 0x15140f, roughness: 1 }),
    tarp: new THREE.MeshStandardMaterial({ color: 0x5b6440, roughness: 0.95, side: THREE.DoubleSide }),
    sack: kit.surface('brown_mud_leaves_01', { tint: 0xb4ab90 }),
  };
  await kit.load(['fern_02', 'shrub_01', 'shrub_03', 'root_cluster_01', 'tree_stump_01', 'wooden_barrels_01',
    'dead_tree_trunk', 'Barrel_01', 'island_tree_02', 'jacaranda_tree', 'calathea_orbifolia_01', 'pachira_aquatica_01',
    'wooden_crate_02', 'old_tyre', 'metal_jerrycan', 'propane_tank', 'namaqualand_boulder_02']);
  const { post, deck, brace, hut, ladder, tower, bridge, boardwalk } = carpentry(B, M, r, WATER);


  // ---- water and the mud under it ----
  B.add(wbox(300, 0.4, 160, 4), M.mud, 0, -0.6, -50);
  const mirror = new Reflector(new THREE.PlaneGeometry(300, 160), { color: 0x8d9484, textureWidth: W / 2, textureHeight: H / 2, clipBias: 0.003 });
  mirror.rotation.x = -Math.PI / 2;
  mirror.position.set(0, WATER - 0.01, -50);
  scene.add(mirror);
  const murk = new THREE.Mesh(new THREE.PlaneGeometry(300, 160), new THREE.MeshStandardMaterial({ color: 0x2f3a24, transparent: true, opacity: 0.7, roughness: 0.12, metalness: 0, depthWrite: false }));
  murk.rotation.x = -Math.PI / 2;
  murk.position.set(0, WATER, -50);
  scene.add(murk);

  // ---- the jungle: real scanned trees ----
  // Real scanned trees close by; further back, pictures of the same trees on flat cards.
  const tree = (x: number, z: number, h: number) => {
    const name = pick(['island_tree_02', 'island_tree_02', 'jacaranda_tree']);
    kit.put(scene, name, x, z, { y: WATER - 0.5, scale: h / kit.height(name), ry: rand() * 6, tint: 0x9aa48c });
    if (rand() < 0.6) kit.put(scene, 'root_cluster_01', x + wob(0.5), z, { y: WATER - 0.45, scale: between(1.1, 1.7), ry: rand() * 6, tint: 0x9a9888 });
  };
  /** Reeds and grass poking out of the water. */
  const reeds = (x: number, z: number, n = 14) => {
    for (let i = 0; i < n; i++) {
      const h = between(0.6, 1.7);
      B.add(new THREE.ConeGeometry(0.025, h, 3), M.reed, x + between(-0.7, 0.7), WATER + h / 2 - 0.05, z + between(-0.4, 0.4), wob(0.25), 0, wob(0.25));
    }
  };

  // ---- composing the stretch of stage the camera sees ----
  // Four clear depths: the walkway (z 0), open water (z -5..-14), the village (z -18..-25), the jungle (z -28 on).
  // Play layer (z = 0): the hero wades in from the left; a stilt hut, a raised platform with a sagging
  // bridge to the watchtower, junk stacked on the decks.
  boardwalk(-24, -2.6, 0.3, 0.75);
  boardwalk(0.2, 24, 0.3, 0.75); // the gap between is where the hero wades
  hut(-11.5, -7.2, -4.6, -2.4, 2.7, 2.3);
  ladder(-6.4, 0.3, 3.2, -0.22);
  { // raised firing platform in the middle, open, on six stilts with braces
    const x0 = 0.5, x1 = 6.5, y = 2.5;
    for (const x of [x0, (x0 + x1) / 2, x1]) for (const z of [-1, 1]) post(x, z, y, 0.1);
    brace(x0, (x0 + x1) / 2, 1.1, WATER, y - 0.2);
    brace((x0 + x1) / 2, x1, 1.1, WATER, y - 0.2);
    deck(x0 - 0.3, x1 + 0.3, -1.2, 1.2, y);
    for (let x = x0; x <= x1; x += 1.2) B.add(wbox(0.07, 0.9, 0.07, 1), M.planks, x, y + 0.45, -1.15, wob(0.05), 0, wob(0.06));
    B.add(wbox(x1 - x0, 0.07, 0.07, 1), M.planks, (x0 + x1) / 2, y + 0.88, -1.15);
    kit.put(scene, 'wooden_barrels_01', 1.6, -0.6, { y, part: 'wooden_barrels_01_barrel01', tint: 0xb0a898 });
    kit.put(scene, 'wooden_crate_02', 5.6, -0.4, { y, ry: 1.4, tint: 0xa8a294 });
    kit.put(scene, 'metal_jerrycan', 4.9, -0.7, { y, ry: 0.4, tint: 0xb0aa98 });
    // sandbag-like heap of sacks at the edge, made of muddy cloth lumps
    for (let i = 0; i < 6; i++) B.add(new THREE.SphereGeometry(0.5, 9, 6), M.sack, 3 + i * 0.42, y + 0.18 + (i % 2) * 0.08, 0.6, 0, wob(0.3), wob(0.1), 0.55, 0.32, 0.42);
  }
  tower(11.5, -1.6, 6);
  bridge(6.8, 2.5, 10.1, 6, -0.2, 0.25);
  kit.put(scene, 'Barrel_01', 12.2, -1.2, { y: 6, tint: 0x9a9888 });

  // Mooring posts and a sunk skiff in the open water between the walkway and the village.
  for (let x = -20; x < 22; x += between(2.5, 4.5)) post(x, between(-6, -9), between(0.5, 1.4), 0.08);
  B.add(wbox(3.2, 0.5, 1.1, 1), M.alt, -3, WATER - 0.12, -7.5, 0.08, 0.5, 0.14);

  // The village, well back in the mist: stilt huts in a row, some with an upper room, joined by rope bridges.
  {
    let vx = -30;
    let prev: { x: number; y: number; z: number } | null = null;
    while (vx < 30) {
      const w = between(3.4, 5.4), z1 = -19 + wob(2.2), dy = between(2.3, 3.6);
      hut(vx, vx + w, z1 - 2.4, z1, dy, between(2, 2.6), rand() < 0.75);
      if (rand() < 0.35) hut(vx + 0.5, vx + w - 0.5, z1 - 2.2, z1 - 0.7, dy + 2.6, 1.9, false);
      if (prev && rand() < 0.7) bridge(prev.x + 0.4, prev.y, vx - 0.4, dy, (prev.z + z1) / 2 + 0.6, 0.35);
      prev = { x: vx + w, y: dy, z: z1 };
      vx += w + between(2.6, 5.5);
    }
    tower(-6, -24, 7.5);
    tower(19, -25, 6.5);
  }

  // Junk and life on the water's edge.
  kit.put(scene, 'old_tyre', -4.5, -2.4, { y: WATER - 0.25, rx: 1.45, tint: 0x9a9a90 });
  kit.put(scene, 'propane_tank', -10.3, -0.4, { y: 2.7, tint: 0xa0a090 });
  kit.put(scene, 'Barrel_01', 7.6, -3.3, { y: WATER - 0.45, rz: 1.3, tint: 0x8f8a7a });
  kit.put(scene, 'wooden_barrels_01', -0.8, -3.6, { y: WATER - 0.3, part: 'wooden_barrels_01_barrel02', rz: 0.4, tint: 0xa8a294 });

  // Foreground, in front of the hero: a half-sunken log, a stump, ferns and reeds, a mossy rock.
  kit.put(scene, 'dead_tree_trunk', -2, 3.4, { y: WATER - 0.2, ry: 0.15, scale: 1.4, tint: 0x8a8878 });
  kit.put(scene, 'tree_stump_01', 8.5, 3.6, { y: WATER - 0.5, scale: 1.6, tint: 0x8a8878 });
  kit.put(scene, 'namaqualand_boulder_02', -9, 4.2, { y: WATER - 0.5, scale: 0.6, ry: 1, tint: 0x8a9480 });
  for (const [fx, fz] of [[-7.5, 3.2], [4, 3.8], [11, 3], [-13, 3.5]]) kit.put(scene, 'fern_02', fx, fz, { y: WATER - 0.1, part: 'fern_02_a', scale: 1.4, ry: rand() * 6, tint: 0x8c9878 });
  for (const [rx, rz] of [[-5.5, 2.6], [1.8, 2.9], [6.5, 2.4], [13.5, 2.6], [-12, 2.2], [-1, -2], [9.5, -3], [-8, -4]]) reeds(rx, rz);

  // Mud banks rising out of the water in the middle distance, thick with shrubs and ferns.
  const bank = (x: number, z: number, w: number) => {
    B.add(new THREE.SphereGeometry(1, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), M.mud, x, WATER - 0.35, z, 0, rand() * 3, 0, w, between(0.6, 1.1), w * 0.45);
    for (let i = 0; i < Math.round(w * 1.2); i++) {
      const sx = x + between(-w * 0.8, w * 0.8);
      if (rand() < 0.6) kit.put(scene, pick(['shrub_01', 'shrub_03', 'pachira_aquatica_01', 'calathea_orbifolia_01']), sx, z + wob(w * 0.3), { y: WATER - 0.1, scale: between(0.9, 1.8), ry: rand() * 6, tint: 0x8a9478 });
      else kit.put(scene, 'fern_02', sx, z + wob(w * 0.3), { y: WATER, part: pick(['fern_02_a', 'fern_02_b', 'fern_02_c']), scale: between(1.4, 2.2), ry: rand() * 6, tint: 0x8c9878 });
    }
  };
  for (const [bx, bz, bw] of [[-24, -12, 5], [18, -13, 6], [-14, -30, 6], [6, -31, 7], [24, -29, 5], [-26, -38, 7], [0, -40, 8], [20, -42, 7]] as const) bank(bx, bz, bw);

  // Green scum and lily pads drifting on the water, a few loose boards.
  const scumTex = (() => {
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    const g = c.getContext('2d')!;
    for (let i = 0; i < 900; i++) {
      const r = between(1, 6);
      g.fillStyle = `rgba(${pick(['92,110,52', '70,92,40', '110,122,62', '60,80,38'])},${between(0.4, 0.9)})`;
      g.beginPath();
      g.arc(128 + Math.cos(i) * between(0, 120) * rand(), 128 + Math.sin(i * 1.7) * between(0, 120) * rand(), r, 0, Math.PI * 2);
      g.fill();
    }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  })();
  const scum = new THREE.MeshStandardMaterial({ map: scumTex, transparent: true, depthWrite: false, roughness: 0.8 });
  for (let i = 0; i < 26; i++) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(between(2, 5), between(1.2, 3)), scum);
    m.rotation.set(-Math.PI / 2, 0, rand() * 6);
    m.position.set(between(-18, 18), WATER + 0.01, between(-12, 3));
    scene.add(m);
  }
  for (let i = 0; i < 6; i++) B.add(wbox(between(1, 2.2), 0.05, 0.22, 1), M.planks, between(-14, 14), WATER + 0.01, between(-4, 2.5), 0, rand() * 6, 0);

  // Sun shafts slanting through the mist.
  const shaftTex = (() => {
    const c = document.createElement('canvas');
    c.width = 64; c.height = 256;
    const g = c.getContext('2d')!;
    const lg = g.createLinearGradient(0, 0, 64, 0);
    lg.addColorStop(0, 'rgba(255,248,225,0)');
    lg.addColorStop(0.5, 'rgba(255,248,225,1)');
    lg.addColorStop(1, 'rgba(255,248,225,0)');
    g.fillStyle = lg;
    g.fillRect(0, 0, 64, 256);
    const fade = g.createLinearGradient(0, 0, 0, 256);
    fade.addColorStop(0, 'rgba(0,0,0,0)');
    fade.addColorStop(0.3, 'rgba(0,0,0,1)');
    fade.addColorStop(1, 'rgba(0,0,0,0)');
    g.globalCompositeOperation = 'destination-in';
    g.fillStyle = fade;
    g.fillRect(0, 0, 64, 256);
    return new THREE.CanvasTexture(c);
  })();
  const shaft = new THREE.MeshBasicMaterial({ map: shaftTex, transparent: true, opacity: 0.1, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, side: THREE.DoubleSide });
  for (const [sx, sz, sw] of [[-9, -15, 2.5], [-2, -27, 4], [7, -16, 2.2], [13, -30, 3.5], [-16, -28, 3]] as const) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(sw, 26), shaft);
    m.position.set(sx, 9, sz);
    m.rotation.z = -0.45;
    scene.add(m);
  }

  // Four layers of jungle, each further into the mist.
  const cardTree = makeCards(['island_tree_02', 'jacaranda_tree'], 0xd8dccf);
  for (const [z, gap, h] of [[-11, 9, 15], [-29, 6, 17], [-39, 4.6, 19], [-51, 4.2, 21], [-66, 4.5, 23]] as const) {
    for (let x = -44; x < 46; x += gap * between(0.7, 1.3)) {
      if (z === -11 && x > -13 && x < 15) continue; // the open water in front of the village stays open
      if (z > -35) tree(x, z + wob(2), h * between(0.8, 1.15));
      else cardTree(r, x, WATER - 0.4, z + wob(2), h * between(0.8, 1.15));
    }
  }
  for (let x = -26; x < 28; x += between(2.5, 5)) reeds(x, between(-9, -14), 10);

  // A dark trunk right in front, at the left edge, to frame the picture and push everything else back.
  kit.put(scene, 'island_tree_02', -6.3, 5.2, { y: WATER - 0.5, scale: 16 / kit.height('island_tree_02'), ry: 1, tint: 0x8a9480 });

  return shoot();
}
