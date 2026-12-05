import type { Balance } from './balance';
import { applyPending, delta, type Counts } from './pillars';
import type { Vec, Pillars, Role, ImpactHit } from './types';

export type Wave = Balance['waves'][number];
export const distance = (a: Vec, b: Vec) => Math.hypot(a.x - b.x, a.z - b.z);
export function selectTargets(p: Pillars, wave: Wave, b: Balance): Role[] {
  if (wave.target === 'all') return [...b.roles.order];
  return [b.targetTieBreakOrder.reduce((best, r) => (p[r].h < p[best].h ? r : best))];
}
export const requiredFor = (n: number, wave: Wave, b: Balance) =>
  Math.max(b.shield.minRequired, Math.ceil(wave.requiredFrac * n - 1e-9));
export const shieldValue = (defenders: number, support: number, b: Balance) =>
  defenders * b.shield.defenderWeight + support * b.shield.supportThreadWeight;
export function ringOf(pos: Vec | null, b: Balance): Role | null {
  let nearest = Infinity,
    role: Role | null = null;
  if (pos)
    for (const r of b.roles.order) {
      const d = distance(pos, b.map.pillars[r]);
      if (d >= b.map.ringInner && d <= b.map.ringOuter && d < nearest) {
        role = r;
        nearest = d;
      }
    }
  return role;
}
export function applyImpact(
  p: Pillars,
  targets: Role[],
  wave: Wave,
  required: number,
  defenders: Record<Role, string[]>,
  support: Counts,
  members: Counts,
  b: Balance,
) {
  const hits: Partial<Record<Role, ImpactHit>> = {};
  for (const r of targets) {
    const shield = shieldValue(defenders[r].length, support[r], b);
    const before = p[r].h;
    p[r].h = Math.max(b.pillars.floor, before - wave.damage * (1 - Math.min(1, shield / required)));
    hits[r] = { shield, required, dmg: before - p[r].h, defenders: defenders[r] };
    applyPending(p, r, delta(members[r], b), b);
  }
  return hits;
}
