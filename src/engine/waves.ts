import type { Balance } from './balance';
import { applyPending, delta, type Counts } from './pillars';
import type { Vec, Pillars, Role, ImpactHit } from './types';

export type Wave = Balance['waves'][number];
export const distance = (a: Vec, b: Vec) => Math.hypot(a.x - b.x, a.z - b.z);
export function selectTargets(p: Pillars, wave: Wave, b: Balance): Role[] {
  if (wave.target === 'all') return [...b.roles.order];
  return [b.targetTieBreakOrder.reduce((best, r) => (p[r].h < p[best].h ? r : best))];
}
/**
 * Số người cần cho **mỗi** trụ mục tiêu (docs/02 mục 4.3). Tổng của mọi trụ mục tiêu không vượt
 * floor(maxTotalRequiredFrac × N); vượt thì chia đều trần cho các trụ, tối thiểu 1 mỗi trụ.
 * −1e-9 / +1e-9: tránh sai số dấu phẩy động (0,1 × 30 = 3,0000000000000004).
 */
export function requiredFor(n: number, wave: Wave, targets: number, b: Balance) {
  const each = Math.max(b.shield.minRequired, Math.ceil(wave.requiredFrac * n - 1e-9));
  const cap = Math.floor(b.shield.maxTotalRequiredFrac * n + 1e-9);
  return each * targets <= cap ? each : Math.max(1, Math.floor(cap / targets));
}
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

/**
 * Bot (không phải luật): trụ mục tiêu để một người ra bảo vệ. Ưu tiên trụ gần nhất còn thiếu
 * người so với required; đủ cả thì trụ gần nhất.
 */
export function pickGuardTarget(
  pos: Vec,
  targets: Role[],
  required: number,
  assigned: Map<Role, number>,
  b: Balance,
) {
  const near = (list: Role[]) =>
    list.reduce((a, c) => (distance(pos, b.map.pillars[c]) < distance(pos, b.map.pillars[a]) ? c : a));
  const open = targets.filter((r) => (assigned.get(r) ?? 0) < required);
  return near(open.length ? open : targets);
}
