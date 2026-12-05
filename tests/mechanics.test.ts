import { expect, it } from 'vitest';
import { balance as b } from '../src/engine/balance';
import { lampCheck, cardKey } from '../src/engine/client';
import {
  createQueue,
  nextQuestion,
  onAnswered,
  onClosed,
  optionOrder,
  questionBank as bank,
  queueSeed,
} from '../src/engine/questions';
import { build, byRole, cap, delta, initialPillars } from '../src/engine/pillars';
import { applyImpact, requiredFor, ringOf, selectTargets, distance } from '../src/engine/waves';

const p = { role: 'a_phi', carrying: false, lockUntil: 0, allDone: false } as const,
  lamp = { pool: 'shared' } as const;
const queue = () => createQueue(bank, p.role, queueSeed('1234', 1, 'abc'));
it('B01 cầm chỉ không mở thẻ', () => expect(lampCheck({ ...p, carrying: true }, lamp, 0)).toBe('carryFirst'));
it('B02 khóa hết đúng mốc', () => {
  expect(lampCheck({ ...p, lockUntil: 1 }, lamp, 0)).toBe('locked');
  expect(lampCheck({ ...p, lockUntil: 1 }, lamp, 1)).toBe('open');
});
it('B03 đèn vai khác ưu tiên kiểm trước', () =>
  expect(lampCheck({ ...p, carrying: true }, { pool: 'dan_toc' }, 0)).toBe('otherLamp'));
it('B04 hết câu mới phát lại câu sai, kể cả khi vào lại', () => {
  const q = queue(),
    ids = [...q.order];
  for (const id of ids) onAnswered(q, id, id !== ids[0]);
  expect(q).toEqual({ order: [ids[0]], wrong: [], review: true });
  expect(
    createQueue(bank, p.role, 'again', Object.fromEntries(ids.map((id) => [id, Number(id !== ids[0])]))),
  ).toEqual(q);
});
it('B05 hết câu đúng không mở thẻ', () => {
  const q = queue();
  for (const id of [...q.order]) onAnswered(q, id, true);
  expect(nextQuestion(q, bank, null)).toBeNull();
  expect(lampCheck({ ...p, allDone: true }, lamp, 0)).toBe('allDone');
});
it('B07 Escape chuyển câu về cuối', () => {
  const q = queue(),
    id = q.order[0]!;
  expect(cardKey(true, 'Escape', 3)).toEqual({ type: 'close' });
  onClosed(q, id);
  expect(q.order.at(-1)).toBe(id);
  expect(q.wrong).toEqual([]);
});
it('B08 phím số chỉ chọn đáp án khi thẻ mở', () => {
  expect(cardKey(false, '1', 3)).toBeNull();
  expect(cardKey(true, '3', 2)).toBeNull();
  expect(cardKey(true, '2', 2)).toEqual({ type: 'choose', index: 1 });
});
it('B10 báo động ưu tiên câu tiếp theo và giữ câu đang mở', () => {
  const q = queue(),
    open = nextQuestion(q, bank, null)!,
    before = [...q.order];
  const next = nextQuestion(q, bank, 'forces');
  expect(next?.id).toBe(q.order.find((id) => bank.questions.find((a) => a.id === id)?.topic === 'forces'));
  expect(open.id).toBe(before[0]);
  expect(q.order).toEqual(before);
});
it('Queue cùng phòng, vòng và uid cho cùng câu và đáp án', () => {
  expect(queue()).toEqual(queue());
  expect(new Set(queue().order).size).toEqual(queue().order.length);
  for (const q of bank.questions) {
    const order = optionOrder(q, 'abc');
    expect(optionOrder(q, 'abc')).toEqual(order);
    if (q.type !== 'single') expect(order).toEqual(q.type === 'forces' ? [0, 1, 2] : [0, 1]);
    else expect([...order].sort()).toEqual(q.options.map((_, i) => i));
  }
});
const members = byRole(() => 4),
  none = byRole<string[]>(() => []),
  support = byRole(() => 0),
  wave = b.waves[0]!;
const r = 'dong_duong',
  dt = 'dan_toc',
  d = delta(members[r], b);
it('C01 giao còn chỗ cộng đúng delta', () => {
  const p = initialPillars();
  expect(build(p, r, members, b)).toBe('h');
  expect(p[r].h).toBe(b.pillars.initial + d);
});
it('C02 trụ quốc tế chạm trần thì chờ', () => {
  const p = initialPillars();
  p[r].h = cap(p, r, b);
  expect(build(p, r, members, b)).toBe('pending');
  expect(p[r].pending).toBe(1);
});
it('C03 phần dư khi chạm trần không giữ', () => {
  const p = initialPillars();
  p[r].h = cap(p, r, b) - d / 2;
  build(p, r, members, b);
  expect(p[r]).toEqual({ h: cap(p, r, b), pending: 0 });
});
it('C04 nội lực tăng thì áp hàng chờ ngay', () => {
  const p = initialPillars();
  p[r] = { h: cap(p, r, b), pending: 2 };
  build(p, dt, members, b);
  expect(p[r]).toEqual({ h: cap(p, r, b), pending: 1 });
});
it('C05 trụ Dân tộc tụt không kéo trụ khác xuống', () => {
  const p = initialPillars();
  p[dt].h = b.pillars.max;
  p[r].h = b.pillars.max;
  applyImpact(p, [dt], wave, 2, none, support, members, b);
  expect(p[r].h).toBe(b.pillars.max);
  expect(build(p, r, members, b)).toBe('pending');
});
it('C06 trụ đầy dự trữ, sau đòn tự bù', () => {
  const p = initialPillars();
  p[dt].h = b.pillars.max;
  build(p, dt, members, b);
  applyImpact(p, [dt], wave, 2, none, support, members, b);
  expect(p[dt]).toEqual({ h: b.pillars.max - wave.damage + d, pending: 0 });
});
it('C07 hàng chờ đầy không cộng thêm', () => {
  const p = initialPillars();
  p[r] = { h: cap(p, r, b), pending: b.pillars.pendingMax };
  expect(build(p, r, members, b)).toBe('none');
  expect(p[r].pending).toBe(b.pillars.pendingMax);
});
it('C13 sĩ số ít dùng sàn delta', () => {
  for (const m of [1, 2]) expect(delta(m, b)).toBe(delta(b.pillars.minEffectiveMembers, b));
});
it('D01 trụ bằng nhau phá hòa theo cấu hình', () =>
  expect(selectTargets(initialPillars(), wave, b)).toEqual([b.targetTieBreakOrder[0]]));
it('D02 trụ Dân tộc thấp nhất được nhắm và nhận cả hai nguồn lá chắn', () => {
  const p = initialPillars();
  for (const r of b.roles.order) if (r !== dt) p[r].h++;
  expect(selectTargets(p, wave, b)).toEqual([dt]);
  const hit = applyImpact(
    p,
    [dt],
    wave,
    2,
    { ...none, dan_toc: ['a'] },
    { ...support, dan_toc: 1 },
    members,
    b,
  );
  expect(hit.dan_toc!.shield).toBe(b.shield.defenderWeight + b.shield.supportThreadWeight);
});
it('D04 cả hai mép vòng đều thuộc vòng', () => {
  for (const x of [b.map.ringInner, b.map.ringOuter]) expect(ringOf({ x, z: 0 }, b)).toBe(dt);
  expect(ringOf({ x: 0, z: 0 }, b)).toBeNull();
});
it('D06 lá chắn thừa giữ nguyên độ cao', () => {
  const p = initialPillars();
  p[dt].h = b.pillars.max;
  expect(applyImpact(p, [dt], wave, 2, none, { ...support, dan_toc: 10 }, members, b).dan_toc!.dmg).toBe(0);
  expect(p[dt].h).toBe(b.pillars.max);
});
it('D07 số người cần có sàn, có trần 0,9 × N và tránh sai số ceil', () => {
  const wave3 = b.waves[2]!;
  expect(requiredFor(6, wave, 1, b)).toBe(5); // ceil(0,8 × 6) = 5 ≤ floor(0,9 × 6) = 5
  expect(requiredFor(2, wave3, 4, b)).toBe(1); // tối thiểu 1 mỗi trụ dù tổng vượt trần
  expect(requiredFor(30, { ...wave, requiredFrac: 0.1 + Number.EPSILON }, 1, b)).toBe(3);
});
// docs/02 mục 4.3: đợt 1 (0,8; 1 trụ) và đợt 3 (0,2; 4 trụ), trần tổng floor(0,9 × N).
it.each([
  [3, 2, 1], // đợt 1: ceil(2,4) = 3 > trần 2 → 2; đợt 3: 4 × 1 > trần 2 → chia đều, tối thiểu 1
  [5, 4, 1],
  [20, 16, 4],
  [30, 24, 6],
  [40, 32, 8],
])('D07 required N = %i: đợt 1 = %i, đợt 3 = %i mỗi trụ', (n, w1, w3) => {
  expect(b.waves[0]!.requiredFrac).toBe(0.8);
  expect(b.waves[2]!.requiredFrac).toBe(0.2);
  expect(requiredFor(n, b.waves[0]!, 1, b)).toBe(w1);
  expect(requiredFor(n, b.waves[2]!, 4, b)).toBe(w3);
  expect(w1).toBeLessThanOrEqual(Math.floor(0.9 * n));
});
it('D08 vòng chồng nhau chọn tâm gần hơn', () => {
  const config = structuredClone(b);
  config.map.pillars[r] = { x: 8, z: 0 };
  expect(ringOf({ x: 4.5, z: 0 }, config)).toBe(r);
});
it('T-MOVE-01 đèn xa nhất tới mép ngoài vòng trong 8 giây', () => {
  const longest = Math.max(
    ...b.map.lamps.flatMap((l) => Object.values(b.map.pillars).map((c) => distance(l, c) - b.map.ringOuter)),
  );
  expect(longest / b.movement.speed).toBeLessThanOrEqual(8);
});
