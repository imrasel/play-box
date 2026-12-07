import * as THREE from 'three';
import { Effects } from './fx';
import { MAT, makeCrate, makeDrone, makeHero, makeTrooper } from './models';
import { THEMES, addReflections, buildWorld } from './world';

// A frozen action shot of the stage, for choosing the look before the game is finished.
// Dev only: #blaster-preview?theme=noon|dusk|jungle&cam=wide|close&at=<x>

export function mountBlasterPreview(root: HTMLElement) {
  const q = new URLSearchParams(location.search);
  const theme = THEMES[q.get('theme') ?? 'noon'] ?? THEMES.noon;
  const close = q.get('cam') === 'close';
  const at = Number(q.get('at') ?? 56);

  const canvas = document.createElement('canvas');
  canvas.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;display:block';
  root.append(canvas);
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(1);
  renderer.setSize(innerWidth, innerHeight, false);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = theme.id === 'dusk' ? 1.05 : 1;

  const scene = new THREE.Scene();
  addReflections(renderer, scene);
  const world = buildWorld(scene, theme);
  const fx = new Effects(scene);

  // The hero mid-stride, firing the heavy machine gun to the right.
  const hero = makeHero();
  hero.setGun('mg');
  hero.root.position.set(at, 0, 0);
  hero.legs[0].hip.rotation.z = 0.6;
  hero.legs[0].knee.rotation.z = -0.3;
  hero.legs[1].hip.rotation.z = -0.5;
  hero.legs[1].knee.rotation.z = -0.9;
  hero.torso.rotation.z = -0.06;
  scene.add(hero.root);

  const trooper = (x: number, y: number, step: number) => {
    const t = makeTrooper();
    t.root.position.set(x, y, 0);
    t.root.rotation.y = Math.PI; // facing the hero, to the left
    t.legs[0].rotation.z = step;
    t.legs[1].rotation.z = -step;
    scene.add(t.root);
    return t;
  };
  trooper(at + 6, 2.2, 0.3);
  trooper(at + 9.5, 0, -0.4);
  const drone = makeDrone();
  drone.root.position.set(at + 5, 5.6, 0);
  drone.root.rotation.set(0, Math.PI, -0.15);
  scene.add(drone.root);
  const crate = makeCrate();
  crate.position.set(at + 13, 4.2, 0);
  scene.add(crate);

  scene.updateMatrixWorld(true);
  const muzzle = hero.muzzle.getWorldPosition(new THREE.Vector3());

  // Tracers in flight, brass in the air, sparks on the trooper being hit.
  const tracerMat = new THREE.MeshBasicMaterial({ color: 0xfff0b0 });
  for (const d of [1.6, 4.4, 7.4]) {
    const tr = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.035, 0.035), tracerMat);
    tr.position.set(muzzle.x + d, muzzle.y + (d > 5 ? 0.12 : 0.04), muzzle.z);
    scene.add(tr);
  }
  fx.muzzle(muzzle.x, muzzle.y, 1, 0, 0.6);
  for (let i = 0; i < 4; i++) {
    fx.casing(muzzle.x - 0.5, muzzle.y, 1);
    fx.update(0.07);
  }
  // A robot blowing apart, a quarter of a second in.
  fx.explosion(at + 3.2, 0.9, 1.8);
  fx.debris(at + 3.2, 1, MAT.robot, 10, 1.3);
  fx.debris(at + 3.2, 1, MAT.hazard, 4, 1);
  for (let t = 0; t < 0.22; t += 0.02) fx.update(0.02);
  fx.muzzle(muzzle.x, muzzle.y, 1, 0, 0.6);
  fx.sparks(at + 9.3, 1.5, 1, 14);

  // An energy bolt from the drone on its way down to the hero.
  const bolt = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), new THREE.MeshBasicMaterial({ color: 0xff6a4a }));
  bolt.scale.set(1.8, 1, 1);
  bolt.rotation.z = 0.5;
  bolt.position.set(at + 2.6, 3.9, 0);
  scene.add(bolt);
  for (let i = 0; i < 5; i++) fx.ember(at + 2.6 + i * 0.25, 3.9 + i * 0.14, 0.5 - i * 0.07, 1, 0.3, 0.2);
  fx.update(0.001);

  // The game's camera: the hero left of centre, about 21 m of street across.
  const camX = at + (close ? 3 : 4);
  const dist = close ? 10 : 15;
  const aspect = innerWidth / innerHeight;
  const halfW = close ? 7 : 10.5;
  const camera = new THREE.PerspectiveCamera((2 * Math.atan(Math.max(halfW / aspect, close ? 3.3 : 4.6) / dist) * 180) / Math.PI, aspect, 0.1, 900);
  camera.position.set(camX, close ? 3 : 4.4, dist);
  camera.lookAt(camX, close ? 2.2 : 3.4, 0);
  fx.resize(innerHeight, camera.fov);
  world.follow(camX, 0);

  renderer.render(scene, camera);
  (window as unknown as { previewReady: boolean }).previewReady = true;

  return () => {
    renderer.dispose();
    canvas.remove();
  };
}
