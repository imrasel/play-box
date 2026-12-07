// Blaster's rules with no drawing and no sound, so they can be unit tested.
// The world is a side view in metres: x runs right, y runs up, the ground is y = 0.

export type Mode = 'easy' | 'arcade';
export type WeaponId = 'pistol' | 'mg' | 'shotgun' | 'rocket';
export type FoeKind = 'trooper' | 'drone' | 'turret' | 'walker';

export type Weapon = {
  id: WeaponId; name: string; letter: string;
  every: number; // seconds between shots
  damage: number; speed: number; life: number;
  pellets: number; spread: number;
  splash: number; // explosion radius, 0 for bullets
  ammo: number; // a pickup's worth; pistol never runs out
};

export const WEAPONS: Record<WeaponId, Weapon> = {
  pistol: { id: 'pistol', name: 'Pistol', letter: 'P', every: 0.24, damage: 1, speed: 32, life: 0.9, pellets: 1, spread: 0, splash: 0, ammo: Infinity },
  mg: { id: 'mg', name: 'Heavy MG', letter: 'H', every: 0.075, damage: 1, speed: 36, life: 0.8, pellets: 1, spread: 0.06, splash: 0, ammo: 160 },
  shotgun: { id: 'shotgun', name: 'Shotgun', letter: 'S', every: 0.62, damage: 2, speed: 28, life: 0.32, pellets: 6, spread: 0.2, splash: 0, ammo: 24 },
  rocket: { id: 'rocket', name: 'Rockets', letter: 'R', every: 0.7, damage: 9, speed: 15, life: 1.6, pellets: 1, spread: 0, splash: 2.6, ammo: 18 },
};

export const GRAVITY = -32;
export const RUN = 6.2;
export const JUMP = 12.5;
export const HERO_W = 0.7;
export const HERO_H = 1.85;
export const CROUCH_H = 1.15;
export const GRENADE = { damage: 7, splash: 3.2, start: 10, pickup: 5 };

export type Foe = {
  id: number; kind: FoeKind;
  x: number; y: number; vx: number; vy: number;
  w: number; h: number; hp: number; max: number;
  face: number; cool: number; t: number;
  homeY: number; dead: boolean; hitFlash: number;
};

export const FOE_STATS: Record<FoeKind, { w: number; h: number; hp: number; score: number }> = {
  trooper: { w: 0.9, h: 2, hp: 4, score: 100 },
  drone: { w: 1.2, h: 0.7, hp: 3, score: 150 },
  turret: { w: 1.6, h: 1.4, hp: 10, score: 300 },
  walker: { w: 4.2, h: 5.2, hp: 160, score: 5000 },
};

export type Platform = { x0: number; x1: number; y: number };
export type Crate = { id: number; x: number; y: number; hp: number; drop: Drop; dead: boolean };
export type Drop = WeaponId | 'grenades';
export type Pickup = { id: number; x: number; y: number; vy: number; drop: Drop; gone: boolean };

export type Shot = {
  id: number; x: number; y: number; vx: number; vy: number;
  life: number; damage: number; splash: number; mine: boolean;
  kind: 'bullet' | 'pellet' | 'rocket' | 'grenade' | 'bolt' | 'shell';
  dead: boolean;
};

/** A wave starts when the hero reaches `at`; `lock` holds the camera until it is cleared. */
export type Wave = { at: number; lock?: boolean; foes: { kind: FoeKind; x: number; y?: number }[] };

export const STAGE_END = 236;
export const BOSS_AT = 214;

export const PLATFORMS: Platform[] = [
  { x0: 34, x1: 42, y: 2.4 }, { x0: 58, x1: 64, y: 2.2 }, { x0: 66, x1: 72, y: 4.2 },
  { x0: 104, x1: 114, y: 2.6 }, { x0: 140, x1: 146, y: 2.3 }, { x0: 148, x1: 156, y: 4.4 },
  { x0: 180, x1: 190, y: 2.5 },
];

export const CRATES: { x: number; y: number; drop: Drop }[] = [
  { x: 18, y: 0, drop: 'mg' }, { x: 46, y: 0, drop: 'grenades' }, { x: 69, y: 4.2, drop: 'shotgun' },
  { x: 96, y: 0, drop: 'mg' }, { x: 122, y: 0, drop: 'rocket' }, { x: 152, y: 4.4, drop: 'grenades' },
  { x: 176, y: 0, drop: 'mg' }, { x: 205, y: 0, drop: 'rocket' }, { x: 208, y: 0, drop: 'grenades' },
];

export const WAVES: Wave[] = [
  { at: 6, foes: [{ kind: 'trooper', x: 24 }, { kind: 'trooper', x: 27 }] },
  { at: 22, foes: [{ kind: 'drone', x: 36, y: 5 }, { kind: 'trooper', x: 38, y: 2.4 }, { kind: 'trooper', x: 44 }] },
  { at: 40, lock: true, foes: [{ kind: 'turret', x: 54 }, { kind: 'trooper', x: 57 }, { kind: 'drone', x: 58, y: 6 }, { kind: 'drone', x: 61, y: 4.5 }] },
  { at: 62, foes: [{ kind: 'trooper', x: 70, y: 4.2 }, { kind: 'trooper', x: 76 }, { kind: 'trooper', x: 80 }, { kind: 'drone', x: 82, y: 5.5 }] },
  { at: 84, lock: true, foes: [{ kind: 'turret', x: 104, y: 2.6 }, { kind: 'trooper', x: 99 }, { kind: 'trooper', x: 102 }, { kind: 'drone', x: 100, y: 6 }, { kind: 'drone', x: 103, y: 5 }] },
  { at: 112, foes: [{ kind: 'trooper', x: 126 }, { kind: 'trooper', x: 129 }, { kind: 'trooper', x: 132 }, { kind: 'drone', x: 130, y: 6 }] },
  { at: 134, lock: true, foes: [{ kind: 'turret', x: 150, y: 4.4 }, { kind: 'turret', x: 156 }, { kind: 'trooper', x: 146, y: 2.3 }, { kind: 'drone', x: 152, y: 7 }, { kind: 'drone', x: 147, y: 6 }] },
  { at: 160, foes: [{ kind: 'trooper', x: 174 }, { kind: 'trooper', x: 177 }, { kind: 'drone', x: 176, y: 6 }, { kind: 'drone', x: 180, y: 5 }, { kind: 'trooper', x: 185, y: 2.5 }] },
  { at: 186, lock: true, foes: [{ kind: 'turret', x: 200 }, { kind: 'trooper', x: 198 }, { kind: 'trooper', x: 201 }, { kind: 'trooper', x: 203 }, { kind: 'drone', x: 199, y: 6.5 }, { kind: 'drone', x: 202, y: 5 }] },
  { at: BOSS_AT, lock: true, foes: [{ kind: 'walker', x: 229 }] },
];

/** The rules that change with the mode. Easy never ends: the hero cannot be hurt. */
export function modeRules(mode: Mode) {
  return mode === 'easy'
    ? { lives: Infinity, hurt: false, foeHp: 0.6, foeFire: 0.55, boltSpeed: 7 }
    : { lives: 3, hurt: true, foeHp: 1, foeFire: 1, boltSpeed: 10 };
}

/** The highest floor under x at or below y: a platform you land on, or the ground. */
export function floorAt(x: number, y: number, platforms = PLATFORMS) {
  let best = 0;
  for (const p of platforms) if (x >= p.x0 && x <= p.x1 && p.y <= y + 0.001 && p.y > best) best = p.y;
  return best;
}

/** The direction a shot leaves the gun: along the facing, or straight up, or down when jumping. */
export function aimVector(face: number, up: boolean, down: boolean, airborne: boolean) {
  if (up) return { x: 0, y: 1 };
  if (down && airborne) return { x: 0, y: -1 };
  return { x: face, y: 0 };
}

/** Bullets for one trigger pull, fanned out by the weapon's spread. `random` is 0..1. */
export function fire(w: Weapon, x: number, y: number, dir: { x: number; y: number }, random: () => number) {
  const out: Omit<Shot, 'id'>[] = [];
  const base = Math.atan2(dir.y, dir.x);
  for (let i = 0; i < w.pellets; i++) {
    const fan = w.pellets > 1 ? (i / (w.pellets - 1) - 0.5) * w.spread * 2 : 0;
    const a = base + fan + (random() - 0.5) * w.spread;
    out.push({
      x, y, vx: Math.cos(a) * w.speed, vy: Math.sin(a) * w.speed, life: w.life, damage: w.damage, splash: w.splash,
      mine: true, kind: w.id === 'rocket' ? 'rocket' : w.id === 'shotgun' ? 'pellet' : 'bullet', dead: false,
    });
  }
  return out;
}

export const overlaps = (ax: number, ay: number, aw: number, ah: number, bx: number, by: number, bw: number, bh: number) =>
  Math.abs(ax - bx) * 2 < aw + bw && ay < by + bh && by < ay + ah;

/** How much of a blast reaches something `d` metres from its centre: full in the middle, none at the edge. */
export const splashDamage = (damage: number, radius: number, d: number) => (d >= radius ? 0 : Math.ceil(damage * (1 - (d / radius) * 0.6)));

/** Picking up a weapon refills it, or swaps to it with a full load. */
export function collect(state: { weapon: WeaponId; ammo: number; grenades: number }, drop: Drop) {
  if (drop === 'grenades') return { ...state, grenades: state.grenades + GRENADE.pickup };
  if (drop === state.weapon) return { ...state, ammo: state.ammo + WEAPONS[drop].ammo };
  return { ...state, weapon: drop, ammo: WEAPONS[drop].ammo };
}

/** One shot used. An empty special weapon falls back to the pistol. */
export function spend(state: { weapon: WeaponId; ammo: number }) {
  if (state.weapon === 'pistol') return state;
  const ammo = state.ammo - 1;
  return ammo > 0 ? { ...state, ammo } : { ...state, weapon: 'pistol' as WeaponId, ammo: Infinity };
}

export function makeFoe(id: number, kind: FoeKind, x: number, y: number, hpScale: number): Foe {
  const s = FOE_STATS[kind];
  const hp = Math.max(1, Math.round(s.hp * hpScale));
  return { id, kind, x, y, vx: 0, vy: 0, w: s.w, h: s.h, hp, max: hp, face: -1, cool: 1 + (id % 3) * 0.4, t: 0, homeY: y, dead: false, hitFlash: 0 };
}

export const VIEW_HALF = 10.5; // half the width the camera shows at the hero's depth, in metres

/** The camera centre only moves forward, keeps the hero left of centre, and stops at a locked wave. */
export function cameraTarget(current: number, heroX: number, lockAt: number | null) {
  const want = Math.max(current, heroX + 4);
  return Math.min(want, lockAt ?? STAGE_END - VIEW_HALF);
}

/** Where the camera stops for a locked wave: far enough on that every robot of it is on screen. */
export const lockPoint = (wave: Wave) => Math.max(...wave.foes.map((f) => f.x)) - (VIEW_HALF - 1.5);
