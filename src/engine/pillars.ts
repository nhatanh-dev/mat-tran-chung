import { balance, type Balance } from './balance';
import { INTERNATIONAL, type Role, type Pillars, type Applied } from './types';

export const EPS = 1e-9;
export type Counts = Record<Role, number>;
export function byRole<T>(get: (r: Role) => T): Record<Role, T> {
  return {
    dan_toc: get('dan_toc'),
    dong_duong: get('dong_duong'),
    a_phi: get('a_phi'),
    the_gioi: get('the_gioi'),
  };
}
export const initialPillars = (b = balance): Pillars => byRole(() => ({ h: b.pillars.initial, pending: 0 }));
export const cap = (p: Pillars, r: Role, b: Balance) =>
  r === 'dan_toc' ? b.pillars.max : Math.min(b.pillars.max, p.dan_toc.h + b.pillars.ceilingMargin);
export const delta = (members: number, b: Balance) =>
  100 / (b.pillars.threadsPerMemberToFill * Math.max(members, b.pillars.minEffectiveMembers));

export function addToPillar(p: Pillars, r: Role, d: number, b: Balance): Applied {
  const limit = cap(p, r, b);
  if (p[r].h < limit - EPS) {
    p[r].h = Math.min(limit, p[r].h + d);
    return 'h';
  }
  if (p[r].pending >= b.pillars.pendingMax) return 'none';
  p[r].pending++;
  return 'pending';
}
export function applyPending(p: Pillars, r: Role, d: number, b: Balance) {
  const limit = cap(p, r, b);
  while (p[r].pending && p[r].h < limit - EPS) {
    p[r].pending--;
    p[r].h = Math.min(limit, p[r].h + d);
  }
}
export function build(p: Pillars, r: Role, members: Counts, b: Balance) {
  const applied = addToPillar(p, r, delta(members[r], b), b);
  if (r === 'dan_toc' && applied === 'h') {
    for (const intl of INTERNATIONAL) applyPending(p, intl, delta(members[intl], b), b);
  }
  return applied;
}
