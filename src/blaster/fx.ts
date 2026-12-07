import * as THREE from 'three';

// Effects, each one pool drawn in a single call: glowing particles (fire, sparks, muzzle flash),
// smoke and dust, brass casings and robot parts that bounce, and a flash of light.

const VERT = `
attribute float size;
attribute vec4 tint;
varying vec4 vTint;
uniform float scale;
void main() {
  vTint = tint;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_PointSize = size * scale / -mv.z;
  gl_Position = projectionMatrix * mv;
}`;
const FRAG = `
varying vec4 vTint;
uniform sampler2D map;
void main() {
  vec4 t = texture2D(map, gl_PointCoord);
  gl_FragColor = vec4(vTint.rgb * t.rgb, vTint.a * t.a);
  if (gl_FragColor.a < 0.01) discard;
}`;

function softDot(hard: number) {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, 'rgba(255,255,255,1)');
  r.addColorStop(hard, 'rgba(255,255,255,.7)');
  r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r;
  g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

type P = { x: number; y: number; z: number; vx: number; vy: number; vz: number; life: number; max: number; size: number; grow: number; r: number; g: number; b: number; a: number; drag: number; lift: number };

/** A pool of point particles sharing one material. */
class Particles {
  private list: P[] = [];
  private geo = new THREE.BufferGeometry();
  private pos: Float32Array;
  private size: Float32Array;
  private tint: Float32Array;
  readonly points: THREE.Points;

  constructor(private max: number, additive: boolean, hard: number) {
    this.pos = new Float32Array(max * 3);
    this.size = new Float32Array(max);
    this.tint = new Float32Array(max * 4);
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute('size', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute('tint', new THREE.BufferAttribute(this.tint, 4).setUsage(THREE.DynamicDrawUsage));
    const mat = new THREE.ShaderMaterial({
      vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      uniforms: { map: { value: softDot(hard) }, scale: { value: 400 } },
    });
    this.points = new THREE.Points(this.geo, mat);
    this.points.frustumCulled = false;
  }

  setScale(px: number) {
    (this.points.material as THREE.ShaderMaterial).uniforms.scale.value = px;
  }

  add(p: Partial<P> & { x: number; y: number }) {
    if (this.list.length >= this.max) this.list.shift();
    this.list.push({ z: 0, vx: 0, vy: 0, vz: 0, life: 0.5, max: 0.5, size: 0.5, grow: 0, r: 1, g: 1, b: 1, a: 1, drag: 0, lift: 0, ...p, ...(p.life ? { max: p.life } : {}) });
  }

  update(dt: number) {
    let n = 0;
    for (const p of this.list) {
      p.life -= dt;
      if (p.life <= 0) continue;
      const k = 1 - p.drag * dt;
      p.vx *= k; p.vy = p.vy * k + p.lift * dt; p.vz *= k;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      p.size += p.grow * dt;
      const fade = p.life / p.max;
      this.pos.set([p.x, p.y, p.z], n * 3);
      this.size[n] = p.size;
      this.tint.set([p.r, p.g, p.b, p.a * Math.min(1, fade * 2)], n * 4);
      this.list[n++] = p;
    }
    this.list.length = n;
    this.geo.setDrawRange(0, n);
    for (const name of ['position', 'size', 'tint']) (this.geo.attributes[name] as THREE.BufferAttribute).needsUpdate = true;
  }
}

type Bit = { mesh: THREE.Object3D; vx: number; vy: number; vz: number; spin: THREE.Vector3; life: number; bounce: number };

export class Effects {
  private glow = new Particles(700, true, 0.25);
  private smoke = new Particles(380, false, 0.5);
  private bits: Bit[] = [];
  private casingGeo = new THREE.CylinderGeometry(0.018, 0.018, 0.07, 6);
  private casingMat = new THREE.MeshStandardMaterial({ color: 0xd6a94a, metalness: 1, roughness: 0.25 });
  private light = new THREE.PointLight(0xffb060, 0, 14, 1.6);
  private lightLeft = 0;
  shake = 0;

  constructor(private scene: THREE.Scene) {
    scene.add(this.glow.points, this.smoke.points, this.light);
  }

  /** Point sizes are in world metres; this turns them into pixels for the current screen. */
  resize(height: number, fov: number) {
    const px = height / (2 * Math.tan((fov * Math.PI) / 360));
    this.glow.setScale(px);
    this.smoke.setScale(px);
  }

  private flash(x: number, y: number, z: number, power: number) {
    this.light.position.set(x, y, z);
    this.light.intensity = Math.max(this.light.intensity, power);
    this.lightLeft = 0.06;
  }

  muzzle(x: number, y: number, dx: number, dy: number, big: number) {
    for (let i = 0; i < 6 + big * 6; i++) {
      const s = Math.random();
      this.glow.add({ x: x + dx * s * 0.3, y: y + dy * s * 0.3, z: 0.3, vx: dx * (2 + s * 6) + (Math.random() - 0.5), vy: dy * (2 + s * 6) + (Math.random() - 0.5), life: 0.05 + Math.random() * 0.04, size: (0.35 + big * 0.35) * (1 - s * 0.5), r: 1, g: 0.75, b: 0.35, drag: 8 });
    }
    this.smoke.add({ x: x + dx * 0.2, y, z: 0.2, vx: dx * 0.8, vy: 0.6, life: 0.6, size: 0.25 + big * 0.2, grow: 0.9, r: 0.75, g: 0.72, b: 0.68, a: 0.35, drag: 2 });
    this.flash(x + dx * 0.3, y, 0.8, 3 + big * 4);
  }

  /** A brass case flicked out of the right side of the gun, bouncing on the ground. */
  casing(x: number, y: number, face: number) {
    const mesh = new THREE.Mesh(this.casingGeo, this.casingMat);
    mesh.position.set(x, y, 0.25);
    this.scene.add(mesh);
    this.bits.push({ mesh, vx: -face * (1 + Math.random() * 1.5), vy: 3 + Math.random() * 2, vz: 0.5 + Math.random(), spin: new THREE.Vector3(Math.random() * 20, Math.random() * 20, Math.random() * 20), life: 1.6, bounce: 0.4 });
  }

  /** A bullet striking metal: white-hot sparks and a puff. */
  sparks(x: number, y: number, dir: number, n = 8) {
    for (let i = 0; i < n; i++) {
      this.glow.add({ x, y, z: 0.3, vx: -dir * Math.random() * 7 + (Math.random() - 0.5) * 5, vy: (Math.random() - 0.3) * 7, vz: (Math.random() - 0.5) * 4, life: 0.15 + Math.random() * 0.2, size: 0.08 + Math.random() * 0.06, r: 1, g: 0.85, b: 0.55, drag: 2, lift: -18 });
    }
    this.smoke.add({ x, y, z: 0.3, vy: 0.4, life: 0.35, size: 0.2, grow: 0.8, r: 0.6, g: 0.6, b: 0.62, a: 0.4 });
  }

  /** Sand kicked up by a shot that hit the ground. */
  dust(x: number, y: number, n = 5) {
    for (let i = 0; i < n; i++) {
      this.smoke.add({ x: x + (Math.random() - 0.5) * 0.3, y: y + 0.05, z: (Math.random() - 0.5) * 0.6, vx: (Math.random() - 0.5) * 2, vy: 1 + Math.random() * 2, life: 0.5 + Math.random() * 0.4, size: 0.25, grow: 0.9, r: 0.85, g: 0.7, b: 0.5, a: 0.55, drag: 3, lift: -3 });
    }
  }

  /** `size` is the blast radius in metres. */
  explosion(x: number, y: number, size: number) {
    const n = Math.round(18 + size * 14);
    for (let i = 0; i < n; i++) { // fireball
      const a = Math.random() * Math.PI * 2;
      const sp = Math.random() * size * 3;
      this.glow.add({ x, y: y + 0.3, z: 0.2, vx: Math.cos(a) * sp, vy: Math.abs(Math.sin(a)) * sp + 1, vz: (Math.random() - 0.5) * sp, life: 0.35 + Math.random() * 0.35, size: size * (0.4 + Math.random() * 0.5), grow: size * 0.7, r: 1, g: 0.38 + Math.random() * 0.3, b: 0.08, a: 0.45, drag: 3, lift: 3 });
    }
    for (let i = 0; i < n * 0.8; i++) { // sparks thrown wide
      const a = Math.random() * Math.PI;
      const sp = 6 + Math.random() * 10;
      this.glow.add({ x, y: y + 0.3, z: 0.2, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, vz: (Math.random() - 0.5) * 6, life: 0.4 + Math.random() * 0.5, size: 0.1, r: 1, g: 0.8, b: 0.4, drag: 1, lift: -20 });
    }
    for (let i = 0; i < n * 0.7; i++) { // black smoke rolling up
      this.smoke.add({ x: x + (Math.random() - 0.5) * size, y: y + Math.random() * size * 0.6, z: (Math.random() - 0.5) * size * 0.6, vx: (Math.random() - 0.5) * 1.5, vy: 1 + Math.random() * 2, life: 1.2 + Math.random() * 1.2, size: size * 0.6, grow: size * 0.9, r: 0.22, g: 0.2, b: 0.19, a: 0.75, drag: 1.5, lift: 0.8 });
    }
    this.dust(x, 0, 6);
    this.flash(x, y + 1, 1.5, 8 + size * 5);
    this.shake = Math.max(this.shake, 0.15 + size * 0.12);
  }

  /** Pieces of a destroyed robot or crate flying apart. */
  debris(x: number, y: number, material: THREE.Material, n: number, scale = 1) {
    for (let i = 0; i < n; i++) {
      const s = (0.12 + Math.random() * 0.22) * scale;
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(s, s * (0.5 + Math.random()), s * (0.5 + Math.random())), material);
      mesh.castShadow = true;
      mesh.position.set(x + (Math.random() - 0.5) * scale, y + Math.random() * scale, (Math.random() - 0.5) * 0.8);
      this.scene.add(mesh);
      this.bits.push({ mesh, vx: (Math.random() - 0.5) * 9, vy: 4 + Math.random() * 7, vz: (Math.random() - 0.5) * 5, spin: new THREE.Vector3(Math.random() * 12, Math.random() * 12, Math.random() * 12), life: 2.2 + Math.random(), bounce: 0.3 });
    }
  }

  /** A short-lived glowing dot: the halo of an energy bolt. */
  ember(x: number, y: number, size: number, r: number, g: number, b: number) {
    this.glow.add({ x, y, z: 0.1, life: 0.05, size, r, g, b });
  }

  /** Water thrown up by a blast or a shot landing in the swamp: a white column, droplets, spreading mist. */
  splash(x: number, y: number, size: number) {
    for (let i = 0; i < 26 * size; i++) {
      const a = (Math.random() - 0.5) * 0.9;
      const sp = (3 + Math.random() * 6) * size;
      this.smoke.add({ x: x + (Math.random() - 0.5) * 0.4 * size, y, z: (Math.random() - 0.5) * 0.6 * size, vx: Math.sin(a) * sp * 0.5, vy: Math.cos(a) * sp, vz: (Math.random() - 0.5) * 1.5, life: 0.6 + Math.random() * 0.5, size: (0.12 + Math.random() * 0.18) * size, grow: 0.3, r: 0.9, g: 0.94, b: 0.92, a: 0.85, lift: -16 });
    }
    for (let i = 0; i < 10 * size; i++) {
      this.smoke.add({ x: x + (Math.random() - 0.5) * size, y: y + 0.2, z: (Math.random() - 0.5) * size, vx: (Math.random() - 0.5) * 2, vy: 0.6 + Math.random(), life: 1 + Math.random(), size: 0.5 * size, grow: 1.2 * size, r: 0.85, g: 0.88, b: 0.85, a: 0.35, drag: 1.5 });
    }
  }

  /** Engine trail behind a rocket. */
  trail(x: number, y: number) {
    this.smoke.add({ x, y, z: 0, vx: (Math.random() - 0.5) * 0.4, vy: 0.3, life: 0.7, size: 0.22, grow: 0.7, r: 0.8, g: 0.78, b: 0.74, a: 0.5 });
    this.glow.add({ x, y, z: 0.05, life: 0.06, size: 0.3, r: 1, g: 0.6, b: 0.25 });
  }

  update(dt: number) {
    this.glow.update(dt);
    this.smoke.update(dt);
    this.lightLeft -= dt;
    if (this.lightLeft <= 0) this.light.intensity *= 0.6;
    this.shake = Math.max(0, this.shake - dt * 0.9);
    let n = 0;
    for (const b of this.bits) {
      b.life -= dt;
      const m = b.mesh;
      if (b.life <= 0) {
        this.scene.remove(m);
        if (m instanceof THREE.Mesh && m.geometry !== this.casingGeo) m.geometry.dispose();
        continue;
      }
      b.vy -= 22 * dt;
      m.position.x += b.vx * dt;
      m.position.y += b.vy * dt;
      m.position.z += b.vz * dt;
      m.rotation.x += b.spin.x * dt;
      m.rotation.y += b.spin.y * dt;
      m.rotation.z += b.spin.z * dt;
      if (m.position.y < 0.03) {
        m.position.y = 0.03;
        b.vy = Math.abs(b.vy) * b.bounce;
        b.vx *= 0.6; b.vz *= 0.6; b.spin.multiplyScalar(0.6);
      }
      this.bits[n++] = b;
    }
    this.bits.length = n;
  }

  dispose() {
    for (const b of this.bits) this.scene.remove(b.mesh);
    this.bits = [];
  }
}
