import * as THREE from 'three';
import type { Drop, WeaponId } from './logic';

// Stand-in models made from shapes. Step 2 swaps these for Mixamo characters and CC0 guns;
// each maker returns the same parts the game animates, so the swap stays inside this file.

const std = (color: number, metalness: number, roughness: number, extra: THREE.MeshStandardMaterialParameters = {}) =>
  new THREE.MeshStandardMaterial({ color, metalness, roughness, ...extra });

export const MAT = {
  gunmetal: std(0x2b2e33, 0.85, 0.38),
  steel: std(0x8d949c, 0.9, 0.3),
  black: std(0x141518, 0.5, 0.55),
  wood: std(0x6b4026, 0.05, 0.6),
  brass: std(0xc9a14a, 1, 0.3),
  olive: std(0x4d5a35, 0.05, 0.85),
  khaki: std(0x8a7a55, 0.05, 0.9),
  skin: std(0xc48b64, 0.05, 0.6),
  boot: std(0x2a2118, 0.1, 0.7),
  robot: std(0x6f7782, 0.75, 0.42),
  robotDark: std(0x2f343b, 0.7, 0.5),
  hazard: std(0xd8a420, 0.4, 0.5),
  eye: new THREE.MeshStandardMaterial({ color: 0xff3b2f, emissive: 0xff2010, emissiveIntensity: 3 }),
  crate: std(0x7a5a33, 0.05, 0.8),
  crateBand: std(0x3b3f45, 0.8, 0.45),
};

const box = (w: number, h: number, d: number, m: THREE.Material, x = 0, y = 0, z = 0) => {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  return mesh;
};
const cyl = (r: number, len: number, m: THREE.Material, x = 0, y = 0, z = 0, axis: 'x' | 'y' | 'z' = 'x', seg = 14) => {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, seg), m);
  if (axis === 'x') mesh.rotation.z = Math.PI / 2;
  if (axis === 'z') mesh.rotation.x = Math.PI / 2;
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  return mesh;
};
const ball = (r: number, m: THREE.Material, x = 0, y = 0, z = 0) => {
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(r, 18, 12), m);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  return mesh;
};
const group = (...children: THREE.Object3D[]) => {
  const g = new THREE.Group();
  g.add(...children);
  return g;
};

/** A gun lying along +x, grip at the origin. `muzzle` marks where shots leave. */
export function makeGun(id: WeaponId) {
  const g = new THREE.Group();
  let length = 0.5;
  if (id === 'pistol') {
    g.add(box(0.24, 0.07, 0.045, MAT.gunmetal, 0.08, 0.06), box(0.06, 0.13, 0.04, MAT.black, 0, -0.02),
      cyl(0.012, 0.05, MAT.black, 0.22, 0.065));
    length = 0.25;
  } else if (id === 'mg') {
    g.add(box(0.42, 0.11, 0.07, MAT.gunmetal, 0.12, 0.05), cyl(0.028, 0.48, MAT.black, 0.55, 0.06),
      cyl(0.04, 0.22, MAT.steel, 0.42, 0.06), box(0.08, 0.16, 0.05, MAT.black, 0.2, -0.07),
      box(0.22, 0.09, 0.05, MAT.black, -0.2, 0.02), box(0.05, 0.13, 0.04, MAT.black, 0, -0.04),
      box(0.12, 0.04, 0.03, MAT.steel, 0.1, 0.13), box(0.07, 0.11, 0.09, MAT.brass, 0.17, -0.02, 0.06));
    length = 0.8;
  } else if (id === 'shotgun') {
    g.add(box(0.26, 0.1, 0.06, MAT.gunmetal, 0.1, 0.05), cyl(0.025, 0.55, MAT.black, 0.5, 0.08),
      cyl(0.022, 0.42, MAT.black, 0.44, 0.03), cyl(0.035, 0.16, MAT.wood, 0.36, 0.03),
      box(0.3, 0.1, 0.05, MAT.wood, -0.2, 0), box(0.05, 0.12, 0.04, MAT.black, 0, -0.04));
    length = 0.78;
  } else {
    g.add(cyl(0.075, 0.95, MAT.olive, 0.2, 0.1), cyl(0.085, 0.12, MAT.black, 0.66, 0.1),
      cyl(0.085, 0.1, MAT.black, -0.26, 0.1), box(0.05, 0.13, 0.04, MAT.black, 0.05, -0.02),
      box(0.1, 0.06, 0.04, MAT.black, 0.12, 0.2), box(0.05, 0.1, 0.04, MAT.black, 0.25, -0.02));
    length = 0.72;
  }
  const muzzle = new THREE.Object3D();
  muzzle.position.set(length, id === 'pistol' ? 0.065 : 0.07, 0);
  g.add(muzzle);
  return { group: g, muzzle };
}

export type Hero = ReturnType<typeof makeHero>;

/** A soldier in fatigues and a helmet. Pivots: hips, knees, shoulders (the gun arm aims). */
export function makeHero() {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const leg = (z: number) => {
    const hip = new THREE.Group();
    hip.position.set(0, 0.95, z);
    const knee = new THREE.Group();
    knee.position.y = -0.45;
    knee.add(box(0.16, 0.48, 0.17, MAT.olive, 0, -0.22), box(0.2, 0.12, 0.3, MAT.boot, 0.04, -0.44));
    hip.add(box(0.19, 0.48, 0.2, MAT.olive, 0, -0.22), knee);
    body.add(hip);
    return { hip, knee };
  };
  const legs = [leg(0.12), leg(-0.12)];

  const torso = new THREE.Group();
  torso.position.y = 0.95;
  torso.add(
    box(0.36, 0.6, 0.48, MAT.olive, 0, 0.32), box(0.4, 0.42, 0.52, MAT.khaki, 0.02, 0.38), // vest
    box(0.08, 0.14, 0.14, MAT.khaki, 0.22, 0.25, 0.14), box(0.08, 0.14, 0.14, MAT.khaki, 0.22, 0.25, -0.14), // pouches
    box(0.3, 0.32, 0.38, MAT.olive, -0.26, 0.42), // pack
    box(0.38, 0.08, 0.5, MAT.black, 0, 0.04), // belt
  );
  const head = group(ball(0.15, MAT.skin, 0, 0, 0), ball(0.175, MAT.olive, -0.01, 0.06, 0),
    box(0.38, 0.03, 0.4, MAT.olive, 0.02, 0.02, 0), box(0.04, 0.05, 0.22, MAT.black, 0.15, 0.0, 0));
  head.position.set(0.02, 0.86, 0);
  torso.add(head);
  body.add(torso);

  // Both hands hold the gun, so one pivot at the shoulders aims arms and gun together.
  const aim = new THREE.Group();
  aim.position.set(0.05, 0.6, 0);
  const arm = (z: number, reach: number) => group(box(reach, 0.12, 0.12, MAT.olive, reach / 2, 0, z), ball(0.065, MAT.skin, reach, -0.02, z));
  aim.add(arm(0.2, 0.42), arm(-0.2, 0.6));
  const mount = new THREE.Group();
  mount.position.set(0.42, -0.04, 0);
  aim.add(mount);
  torso.add(aim);

  let gun = makeGun('pistol');
  mount.add(gun.group);
  const setGun = (id: WeaponId) => {
    mount.remove(gun.group);
    gun = makeGun(id);
    mount.add(gun.group);
  };
  return { root, body, legs, torso, aim, head, setGun, get muzzle() { return gun.muzzle; } };
}

/** A robot trooper: armoured torso, red eye slit, an arm cannon. */
export function makeTrooper() {
  const root = new THREE.Group();
  const legs = [0.17, -0.17].map((z) => {
    const hip = new THREE.Group();
    hip.position.set(0, 1, z);
    hip.add(box(0.2, 0.55, 0.2, MAT.robotDark, 0, -0.27), box(0.24, 0.5, 0.22, MAT.robot, 0, -0.72), box(0.34, 0.1, 0.3, MAT.robotDark, 0.05, -0.97));
    root.add(hip);
    return hip;
  });
  const torso = new THREE.Group();
  torso.position.y = 1;
  torso.add(box(0.5, 0.65, 0.62, MAT.robot, 0, 0.38), box(0.3, 0.25, 0.66, MAT.hazard, 0.08, 0.2),
    box(0.3, 0.3, 0.34, MAT.robotDark, 0, 0.86), box(0.06, 0.06, 0.26, MAT.eye, 0.16, 0.9),
    box(0.2, 0.3, 0.4, MAT.robotDark, -0.3, 0.45));
  const gunArm = group(box(0.5, 0.16, 0.16, MAT.robotDark, 0.25, 0), cyl(0.07, 0.4, MAT.gunmetal, 0.62, 0));
  gunArm.position.set(0.05, 0.6, 0.38);
  torso.add(gunArm);
  root.add(torso);
  return { root, legs, torso, gunArm };
}

/** A hovering gun drone with four spinning rotors. */
export function makeDrone() {
  const root = new THREE.Group();
  root.add(box(0.9, 0.28, 0.7, MAT.robot, 0, 0), box(0.5, 0.2, 0.5, MAT.robotDark, 0, -0.2),
    box(0.06, 0.06, 0.3, MAT.eye, 0.4, -0.05), cyl(0.05, 0.4, MAT.gunmetal, 0.2, -0.34));
  const rotors: THREE.Mesh[] = [];
  for (const [x, z] of [[0.45, 0.45], [-0.45, 0.45], [0.45, -0.45], [-0.45, -0.45]]) {
    root.add(box(0.5, 0.06, 0.06, MAT.robotDark, x / 2, 0.05, z / 2).rotateY(Math.atan2(z, x)));
    const blade = box(0.6, 0.015, 0.06, MAT.black, x, 0.14, z);
    rotors.push(blade);
    root.add(blade, cyl(0.04, 0.1, MAT.robotDark, x, 0.1, z, 'y'));
  }
  return { root, rotors };
}

/** A gun emplacement: armoured base, a head that turns, twin barrels. */
export function makeTurret() {
  const root = new THREE.Group();
  root.add(box(1.6, 0.5, 1.3, MAT.robotDark, 0, 0.25), box(1.7, 0.1, 1.4, MAT.hazard, 0, 0.52));
  const head = new THREE.Group();
  head.position.y = 0.9;
  head.add(box(0.9, 0.6, 0.8, MAT.robot, 0, 0), box(0.07, 0.07, 0.5, MAT.eye, -0.46, 0.1),
    cyl(0.07, 0.9, MAT.gunmetal, -0.8, -0.05, 0.18), cyl(0.07, 0.9, MAT.gunmetal, -0.8, -0.05, -0.18));
  root.add(head);
  return { root, head };
}

/** The stage boss: a two-legged walker with a cannon and missile pods. */
export function makeWalker() {
  const root = new THREE.Group();
  const legs = [0.9, -0.9].map((z) => {
    const hip = new THREE.Group();
    hip.position.set(0, 2.6, z);
    const knee = new THREE.Group();
    knee.position.set(0.5, -1.3, 0);
    knee.add(box(0.5, 1.5, 0.5, MAT.robot, -0.2, -0.7), box(1.4, 0.3, 0.9, MAT.robotDark, 0, -1.4));
    hip.add(box(0.6, 1.5, 0.6, MAT.robotDark, 0.25, -0.6).rotateZ(-0.35), knee);
    root.add(hip);
    return { hip, knee };
  });
  const torso = new THREE.Group();
  torso.position.y = 3;
  torso.add(box(3, 1.6, 2.4, MAT.robot, 0, 0.5), box(2.2, 0.5, 2.5, MAT.hazard, 0.2, -0.2),
    box(1.2, 0.8, 1.6, MAT.robotDark, -1.2, 1.3), box(0.1, 0.18, 1.4, MAT.eye, -1.52, 0.75));
  const cannon = group(cyl(0.22, 2, MAT.gunmetal, -1, 0), cyl(0.3, 0.5, MAT.robotDark, -0.1, 0));
  cannon.position.set(-1.2, 0.2, 1.4);
  const pods = group(box(0.9, 0.7, 0.8, MAT.robotDark, 0, 0), box(0.06, 0.5, 0.6, MAT.black, -0.46, 0));
  pods.position.set(0.4, 1.6, -0.9);
  torso.add(cannon, pods);
  root.add(torso);
  return { root, legs, torso, cannon, pods };
}

/** A wooden supply crate with steel bands. */
export function makeCrate() {
  return group(box(1, 1, 1, MAT.crate, 0, 0.5), box(1.02, 0.1, 1.02, MAT.crateBand, 0, 0.2), box(1.02, 0.1, 1.02, MAT.crateBand, 0, 0.8));
}

const LETTER_COLOR: Record<Drop, string> = { pistol: '#fff', mg: '#ffcf3a', shotgun: '#ff7a3a', rocket: '#ff4b4b', grenades: '#7dff7a' };

/** A supply box with its letter on it, so even a child who cannot read sees "a new gun". */
export function makePickup(drop: Drop) {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  g.fillStyle = '#20242a';
  g.fillRect(0, 0, 64, 64);
  g.strokeStyle = LETTER_COLOR[drop];
  g.lineWidth = 6;
  g.strokeRect(4, 4, 56, 56);
  g.fillStyle = LETTER_COLOR[drop];
  g.font = 'bold 44px system-ui, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(drop === 'grenades' ? 'G' : drop === 'mg' ? 'H' : drop[0].toUpperCase(), 32, 35);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const face = new THREE.MeshStandardMaterial({ map: tex, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.5, roughness: 0.6 });
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.6, 0.6), [MAT.black, MAT.black, MAT.black, MAT.black, face, face]);
  mesh.castShadow = true;
  mesh.position.y = 0.3;
  return group(mesh);
}
