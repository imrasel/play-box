import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';

// Shared pieces for building stages from real assets: scanned surfaces, real models placed on the
// ground, and the finishing passes. Assets come from blaster-raw/ (scripts/blaster-assets.py) for now.

export const RAW = '/blaster-raw';

/** Loads textures and models, and remembers what is still on its way. */
export class Kit {
  private pending: Promise<unknown>[] = [];
  private gltf = new GLTFLoader();
  private models = new Map<string, GLTF>();
  private tex = new THREE.TextureLoader();

  /** A photo-scanned surface: colour, normal map, and AO/roughness(/metal) packed in one image. */
  surface(name: string, opts: { metal?: number; tint?: number; repeat?: number } = {}) {
    const load = (kind: string, srgb: boolean) => {
      const t = this.tex.load(`${RAW}/textures/${name}/${kind}.jpg`);
      this.pending.push(new Promise((ok) => { const check = () => (t.image ? ok(null) : setTimeout(check, 30)); check(); }));
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.anisotropy = 8;
      if (srgb) t.colorSpace = THREE.SRGBColorSpace;
      return t;
    };
    const arm = load('arm', false);
    return new THREE.MeshStandardMaterial({
      map: load('Diffuse', true), normalMap: load('nor_gl', false), aoMap: arm, roughnessMap: arm,
      metalness: opts.metal ?? 0, color: opts.tint ?? 0xffffff,
    });
  }

  async load(names: string[]) {
    await Promise.all(names.map(async (n) => {
      const g = await this.gltf.loadAsync(`${RAW}/models/${n}/${n}.gltf`);
      g.scene.traverse((o) => { if ((o as THREE.Mesh).isMesh) { o.castShadow = true; o.receiveShadow = true; } });
      this.models.set(n, g);
    }));
  }

  /** Every texture loaded, so the first frame is not drawn with black surfaces. */
  ready() {
    return Promise.all(this.pending);
  }

  /** Every material of every loaded model, e.g. to put snow on all of them. */
  eachMaterial(fn: (m: THREE.Material) => void) {
    for (const g of this.models.values()) g.scene.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (mesh.isMesh) (Array.isArray(mesh.material) ? mesh.material : [mesh.material]).forEach(fn);
    });
  }

  /** Height of a model as it comes, to scale it to a wanted size. */
  height(name: string) {
    return new THREE.Box3().setFromObject(this.models.get(name)!.scene).getSize(new THREE.Vector3()).y;
  }

  /**
   * A picture of a real model, lit like the stage, for far layers: a flat card costs almost nothing
   * to draw, where a scanned tree is millions of triangles. Returns the image and its width/height.
   */
  card(renderer: THREE.WebGLRenderer, name: string, light: { env: THREE.Texture | null; sun: THREE.Vector3 }, ry = 0, px = 512) {
    const obj = this.models.get(name)!.scene.clone();
    obj.rotation.y = ry;
    const box = new THREE.Box3().setFromObject(obj);
    const size = box.getSize(new THREE.Vector3()), mid = box.getCenter(new THREE.Vector3());
    const w = Math.max(size.x, size.z), h = size.y;
    const studio = new THREE.Scene();
    studio.environment = light.env;
    studio.environmentIntensity = 0.55;
    studio.add(obj, new THREE.HemisphereLight(0xc9d3c0, 0x353d2c, 0.7));
    const sun = new THREE.DirectionalLight(0xf3ecd6, 1.7);
    sun.position.copy(light.sun);
    studio.add(sun);
    const cam = new THREE.OrthographicCamera(-w / 2, w / 2, h / 2, -h / 2, 0.1, 1000);
    cam.position.set(mid.x, mid.y, mid.z + 500);
    cam.lookAt(mid);
    const rt = new THREE.WebGLRenderTarget(Math.round(px * w / h), px, { samples: 4 });
    rt.texture.generateMipmaps = true;
    rt.texture.minFilter = THREE.LinearMipmapLinearFilter;
    const clear = renderer.getClearAlpha();
    renderer.setClearAlpha(0);
    renderer.setRenderTarget(rt);
    renderer.clear();
    renderer.render(studio, cam);
    renderer.setRenderTarget(null);
    renderer.setClearAlpha(clear);
    return { map: rt.texture, aspect: w / h, base: (box.min.y - mid.y) / h + 0.5 };
  }

  /** A copy of a model (or one named part) standing on y at x, z. `tint` darkens it into the stage's palette. */
  put(scene: THREE.Object3D, name: string, x: number, z: number, o: { ry?: number; rx?: number; rz?: number; scale?: number; y?: number; part?: string; tint?: number } = {}) {
    let src: THREE.Object3D = this.models.get(name)!.scene;
    if (o.part) src = src.getObjectByName(o.part) ?? src;
    const obj = src.clone();
    obj.position.set(0, 0, 0);
    obj.rotation.set(0, 0, 0);
    const holder = new THREE.Group();
    holder.add(obj);
    const box = new THREE.Box3().setFromObject(holder);
    obj.position.set(-(box.min.x + box.max.x) / 2, -box.min.y, -(box.min.z + box.max.z) / 2);
    holder.position.set(x, o.y ?? 0, z);
    holder.rotation.set(o.rx ?? 0, o.ry ?? 0, o.rz ?? 0);
    holder.scale.setScalar(o.scale ?? 1);
    if (o.tint !== undefined) {
      const c = new THREE.Color(o.tint);
      holder.traverse((m) => {
        const mesh = m as THREE.Mesh;
        if (!mesh.isMesh) return;
        mesh.material = (mesh.material as THREE.MeshStandardMaterial).clone();
        (mesh.material as THREE.MeshStandardMaterial).color.multiply(c);
      });
    }
    scene.add(holder);
    return holder;
  }
}

/**
 * Snow lying on everything that faces up: roofs, rails, rock tops, branches. Steep sides stay bare.
 * Works on any standard material, scanned or not; `amount` 0..1.
 */
const snowed = new WeakSet<THREE.Material>();
export function snowify(m: THREE.Material, amount = 1) {
  if (!(m as THREE.MeshStandardMaterial).isMeshStandardMaterial || snowed.has(m)) return;
  snowed.add(m);
  m.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      float snowUp = (vec4(normal, 0.0) * viewMatrix).y;
      float snowAmt = smoothstep(0.3, 0.65, snowUp) * ${amount.toFixed(2)};
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.84, 0.88, 0.94), snowAmt);
      roughnessFactor = mix(roughnessFactor, 0.8, snowAmt);
      metalnessFactor = mix(metalnessFactor, 0.0, snowAmt);`);
  };
  m.customProgramCacheKey = () => `snow${amount}`;
  m.needsUpdate = true;
}

/** Soft corner shading and a glow on bright things (fire, muzzle flashes, robot eyes). */
export function finish(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera, w: number, h: number, bloom = 0.25) {
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const ao = new GTAOPass(scene, camera, w, h);
  ao.blendIntensity = 0.9;
  composer.addPass(ao);
  composer.addPass(new UnrealBloomPass(new THREE.Vector2(w, h), bloom, 0.4, 0.92));
  composer.addPass(new OutputPass());
  return composer;
}
