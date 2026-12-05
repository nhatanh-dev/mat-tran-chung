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
/** Số người cần theo từng trụ mục tiêu. */
export type Need = Partial<Record<Role, number>>;
export const uniformNeed = (targets: Role[], n: number): Need => Object.fromEntries(targets.map((r) => [r, n]));

/**
 * Đợt "Chia để trị" (docs/02 mục 4.7): mỗi vai có người phải có ≥ divideRoleFrac số thành viên
 * (đang hoạt động) đứng trong vòng. Trả về số trong vòng/số cần của từng vai và hệ số đoàn kết
 * = số vai đạt / số vai có người (bỏ vai 0 người; không vai nào có người thì 1).
 */
export function divideCheck(inRing: Role[], members: Counts, b: Balance) {
  const roles: Partial<Record<Role, { in: number; need: number }>> = {};
  let have = 0,
    ok = 0;
  for (const r of b.roles.order) {
    if (members[r] <= 0) continue;
    const need = Math.ceil(b.waveRules.divideRoleFrac * members[r] - 1e-9),
      n = inRing.filter((x) => x === r).length;
    roles[r] = { in: n, need };
    have++;
    if (n >= need) ok++;
  }
  return { roles, unity: have ? ok / have : 1 };
}

export type Guard = { uid: string; role: Role; pos: Vec; ring: Role };
/**
 * Đợt "Gieo thù hằn": các cặp người khác vai cùng một vòng, cách nhau ≤ pairDist. Chỉ người có
 * ít nhất một cặp mới được tính vào lá chắn. ponytail: O(n²), n ≤ maxPlayers nên đủ nhanh.
 */
export function pairLinks<T extends Guard>(people: readonly T[], b: Balance): [T, T][] {
  const out: [T, T][] = [];
  for (let i = 0; i < people.length; i++)
    for (let j = i + 1; j < people.length; j++) {
      const a = people[i]!,
        c = people[j]!;
      if (a.ring === c.ring && a.role !== c.role && distance(a.pos, c.pos) <= b.waveRules.pairDist)
        out.push([a, c]);
    }
  return out;
}

/**
 * Đợt "Tổng tấn công": surgeBeforeSec giây trước đòn, trụ có tỉ lệ lá chắn thấp nhất (hòa theo
 * targetTieBreakOrder) cần surgeFrac × N, các trụ khác surgeRestFrac × N; tối thiểu 1 mỗi trụ,
 * trụ dồn đòn bị cắt để tổng không vượt floor(maxTotalRequiredFrac × N) nếu được.
 */
export function surgeNeed(targets: Role[], ratio: Partial<Record<Role, number>>, n: number, b: Balance) {
  const focus = b.targetTieBreakOrder
    .filter((r) => targets.includes(r))
    .reduce((best, r) => ((ratio[r] ?? 0) < (ratio[best] ?? 0) ? r : best));
  const w = b.waveRules,
    cap = Math.floor(b.shield.maxTotalRequiredFrac * n + 1e-9);
  const rest = Math.max(b.shield.minRequired, Math.ceil(w.surgeRestFrac * n - 1e-9));
  const main = Math.max(
    b.shield.minRequired,
    Math.min(Math.ceil(w.surgeFrac * n - 1e-9), cap - rest * (targets.length - 1)),
  );
  return { focus, required: Object.fromEntries(targets.map((r) => [r, r === focus ? main : rest])) as Need };
}

/**
 * Đòn đánh (docs/02 mục 4.5): ratio = min(1, shield / required) × unity; dmg = damage × (1 − ratio).
 * `counted` = người được tính (đợt "pairs" đã lọc), `unity` chỉ khác 1 ở đợt "divide".
 */
export function applyImpact(
  p: Pillars,
  targets: Role[],
  wave: Wave,
  required: Need,
  counted: Record<Role, string[]>,
  support: Counts,
  members: Counts,
  b: Balance,
  unity: Partial<Record<Role, number>> = {},
) {
  const hits: Partial<Record<Role, ImpactHit>> = {};
  for (const r of targets) {
    const shield = shieldValue(counted[r].length, support[r], b),
      need = required[r] ?? 1,
      u = unity[r] ?? 1;
    const before = p[r].h;
    p[r].h = Math.max(b.pillars.floor, before - wave.damage * (1 - Math.min(1, shield / need) * u));
    hits[r] = { shield, required: need, dmg: before - p[r].h, defenders: counted[r], unity: u };
    applyPending(p, r, delta(members[r], b), b);
  }
  return hits;
}

/**
 * Bot (không phải luật): trụ mục tiêu để một người ra bảo vệ. Ưu tiên trụ gần nhất còn thiếu
 * người so với required; đủ cả thì trụ gần nhất.
 */
export function pickGuardTarget(pos: Vec, targets: Role[], required: Need, assigned: Map<Role, number>, b: Balance) {
  const near = (list: Role[]) =>
    list.reduce((a, c) => (distance(pos, b.map.pillars[c]) < distance(pos, b.map.pillars[a]) ? c : a));
  const open = targets.filter((r) => (assigned.get(r) ?? 0) < (required[r] ?? 0));
  return near(open.length ? open : targets);
}
/**
 * Xếp chỗ đứng quanh vòng: mỗi trụ, người các vai xen kẽ nhau (đợt "Gieo thù hằn" chỉ tính người
 * đứng cạnh người vai khác). Bot (không phải luật), dùng chung tools/sim và bot cục bộ.
 */
export function interleaveSlots<T extends { role: Role; guard: Role | null; slot: number | null }>(
  list: T[],
  order: readonly Role[],
) {
  const byTarget = new Map<Role, T[]>();
  for (const x of list) if (x.guard) byTarget.set(x.guard, [...(byTarget.get(x.guard) ?? []), x]);
  for (const group of byTarget.values()) {
    const queues = order.map((r) => group.filter((x) => x.role === r)),
      seq: T[] = [];
    while (seq.length < group.length) for (const q of queues) if (q.length) seq.push(q.shift()!);
    seq.forEach((x, i) => (x.slot = (i / seq.length) * Math.PI * 2));
  }
}
/** Đợt dồn đòn: người thừa ở trụ khác chạy sang trụ bị dồn (balanced). */
export function shiftToFocus<T extends { guard: Role | null }>(list: T[], focus: Role, required: Partial<Record<Role, number>>) {
  const kept = new Map<Role, number>();
  for (const x of list) {
    if (!x.guard || x.guard === focus) continue;
    const k = (kept.get(x.guard) ?? 0) + 1;
    kept.set(x.guard, k);
    if (k > (required[x.guard] ?? 0)) x.guard = focus;
  }
}
/**
 * Bot (không phải luật): ai ra vòng khi báo động. Mỗi vai round(share × số người của vai) (≥ 1), chọn
 * ngẫu nhiên trong vai, để đợt "Chia để trị" vai nào cũng đủ người như lớp biết phối hợp.
 */
export function pickGuards<T extends { role: Role }>(list: readonly T[], share: number, rand: () => number) {
  const out = new Set<T>();
  for (const r of ['dan_toc', 'dong_duong', 'a_phi', 'the_gioi'] as const) {
    const mine = list.filter((x) => x.role === r).map((x) => [rand(), x] as const);
    mine.sort((a, c) => a[0] - c[0]);
    for (const [, x] of mine.slice(0, Math.max(1, Math.round(share * mine.length)))) out.add(x);
  }
  return out;
}
