import type { Balance } from './balance';
import { INTERNATIONAL, ROLES, type Role } from './types';

/** Số người mục tiêu mỗi vai với tổng n (docs/02 mục 2). */
export function roleTargets(n: number, b: Balance): Record<Role, number> {
  const danToc = Math.round(n * b.roles.danTocShare);
  const rest = n - danToc;
  const intl = b.roles.order.filter((r) => r !== 'dan_toc');
  const out = { dan_toc: danToc, dong_duong: 0, a_phi: 0, the_gioi: 0 };
  intl.forEach(
    (r, i) => (out[r] = Math.floor(rest / INTERNATIONAL.length) + (i < rest % INTERNATIONAL.length ? 1 : 0)),
  );
  return out;
}

/** Vai cho người mới: thiếu hụt lớn nhất so với mục tiêu, hòa thì theo roles.order. */
export function pickRole(current: Record<Role, number>, b: Balance): Role {
  const n = ROLES.reduce((s, r) => s + current[r], 0) + 1;
  const target = roleTargets(n, b);
  let best = b.roles.order[0]!;
  for (const r of b.roles.order) if (target[r] - current[r] > target[best] - current[best]) best = r;
  return best;
}
