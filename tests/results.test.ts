import { expect, it } from 'vitest';
import { balance as b } from '../src/engine/balance';
import { byRole, delta } from '../src/engine/pillars';
import {
  computeResults,
  computeStars,
  counterfactualComments,
  mostWrong,
  personalSummary,
} from '../src/engine/results';
import { simulate } from '../src/engine/simulate';
import type { EventBody, GameEvent, HintKey } from '../src/engine/types';
import { STRINGS } from '../src/ui/common/strings.vi';
import { botGame } from '../tools/sim/bots';

function fixture() {
  const log: GameEvent[] = [];
  const add = (t: number, e: EventBody) => log.push({ ...e, t, seq: log.length + 1 });
  const sample = (t: number, national = b.pillars.initial) =>
    add(t, {
      type: 'pillars',
      h: byRole((r) => (r === 'dan_toc' ? national : b.pillars.initial)),
      pending: byRole(() => 0),
    });
  const join = () => {
    add(0, { type: 'join', uid: 'a', role: 'dan_toc' });
    add(0, { type: 'join', uid: 'b', role: 'dong_duong' });
    sample(0);
  };
  const answer = (uid: string, qid: string, correct: boolean) =>
    add(1, { type: 'answer', uid, qid, correct, firstCorrect: correct, choiceOriginalIndex: 0 });
  const warn = () =>
    add(40, { type: 'wave_warn', wave: 1, targets: ['dong_duong'], required: { dong_duong: 2 }, N: 2 });
  const impact = () =>
    add(55, {
      type: 'wave_impact',
      wave: 1,
      hits: { dong_duong: { shield: 2, required: 2, dmg: 0, defenders: ['a', 'b'] } },
    });
  const players = {
    a: { role: 'dan_toc', joinOrder: 1, carrying: false },
    b: { role: 'dong_duong', joinOrder: 2, carrying: false },
  };
  return { log, add, sample, join, answer, warn, impact, players };
}
it('F01 replay khớp từng mẫu trên 20 ván bot (ngẫu nhiên + balanced, đủ 3 luật đòn)', () => {
  for (let i = 0; i < 20; i++) {
    const s = botGame(i % 2 ? 'balanced' : 'random', [20, 30, 40][i % 3]!, [0.5, 0.65, 0.8][i % 3]!, 'F01:' + i);
    const replay = simulate(s.log, b, 'identity'),
      recorded = s.log.filter((e) => e.type === 'pillars');
    expect(replay.samples.map((e) => e.t)).toEqual(recorded.map((e) => e.t));
    // Mẫu mỗi counterfactualSampleEverySec từ 0, cộng mẫu chốt lúc hết giờ nếu lệch nhịp.
    const every = b.results.counterfactualSampleEverySec;
    expect(recorded.length).toBe(1 + Math.ceil(b.timing.playSec / every));
    for (const [j, e] of recorded.entries()) {
      expect(replay.samples[j]!.pending).toEqual(e.pending);
      for (const r of b.roles.order)
        expect(Math.abs(e.h[r] - replay.samples[j]!.h[r])).toBeLessThanOrEqual(0.01);
    }
  }
}, 60000);
it('F02 không chi viện bằng chỉ hoặc đứng vòng khác vai thì K1 trùng thực tế', () => {
  const g = fixture();
  g.join();
  g.add(1, { type: 'deliver', uid: 'a', role: 'dan_toc', pillar: 'dan_toc', kind: 'build', applied: 'h' });
  g.warn();
  g.add(41, { type: 'ring_enter', uid: 'b', pillar: 'dong_duong' });
  g.add(55, {
    type: 'wave_impact',
    wave: 1,
    hits: { dong_duong: { shield: 1, required: 2, dmg: 0, defenders: ['b'] } },
  });
  g.add(55, { type: 'ring_exit', uid: 'b', pillar: 'dong_duong' });
  g.sample(55, b.pillars.initial + delta(1, b));
  const res = computeResults(g.log, g.players, false, b);
  expect(res.k1.samples).toEqual(res.real.samples);
  expect(res.comments.k1.key).toBe('cf.k1.tie');
});
it('F03 chi viện dư đổi thành BUILD có thể cho K1 cao hơn', () => {
  const g = fixture();
  g.join();
  g.warn();
  for (let i = 0; i < 16; i++)
    g.add(41 + i / 2, {
      type: 'deliver',
      uid: 'a',
      role: 'dan_toc',
      pillar: 'dong_duong',
      kind: 'support',
      applied: 'none',
    });
  g.add(55, {
    type: 'wave_impact',
    wave: 1,
    hits: { dong_duong: { shield: 16 * b.shield.supportThreadWeight, required: 2, dmg: 0, defenders: [] } },
  });
  g.sample(55);
  const res = computeResults(g.log, g.players, false, b);
  expect(res.k1.avg - res.real.avg).toBeGreaterThanOrEqual(b.results.counterfactualTieBand);
  expect(res.comments.k1.key).toBe('cf.k1.worse');
});
it('F04 hạ ngưỡng số lượt và xử lý khi rỗng', () => {
  const g = fixture();
  g.answer('a', 'S01', false);
  expect(mostWrong(g.log, b).key).toBe('wrong.none');
  g.answer('b', 'S01', true);
  expect(mostWrong(g.log, b).rows).toEqual([{ qid: 'S01', attempts: 2, wrong: 1, rate: 0.5 }]);
});
it('F05 mỗi người chỉ nhận danh hiệu đầu tiên theo thứ tự', () => {
  const g = fixture();
  g.join();
  g.add(1, { type: 'deliver', uid: 'a', role: 'dan_toc', pillar: 'dan_toc', kind: 'build', applied: 'h' });
  g.warn();
  g.impact();
  g.sample(55);
  const res = computeResults(g.log, g.players, false, b);
  expect(res.titles).toEqual([
    { key: 'title.builder', uid: 'a' },
    { key: 'title.guard', uid: 'b' },
  ]);
  expect(personalSummary('a', res.people)?.defenses).toBe(1);
});
it('F06 ẩn mọi danh hiệu khi điểm xét bằng 0', () => {
  const g = fixture();
  g.join();
  expect(computeResults(g.log, g.players, true, b).titles).toEqual([]);
});
it('K1 cộng thời gian nhiều lượt trong vòng khác vai trước đòn', () => {
  const g = fixture();
  g.join();
  for (let i = 0; i < 12; i++) g.answer('a', 'S' + i, true);
  g.warn();
  g.add(40, { type: 'ring_enter', uid: 'a', pillar: 'dong_duong' });
  g.add(45, { type: 'ring_exit', uid: 'a', pillar: 'dong_duong' });
  g.add(48, { type: 'ring_enter', uid: 'a', pillar: 'a_phi' });
  g.impact();
  g.sample(55);
  const count = Math.floor((12 * 12) / (55 - 12));
  expect(simulate(g.log, b, 'k1').final.dan_toc).toBeCloseTo(
    b.pillars.initial + (count * 100) / (b.pillars.threadsPerMemberToFill * b.pillars.minEffectiveMembers),
  );
});
it('K2 giao ba lần lần lượt tới ba trụ quốc tế', () => {
  const g = fixture();
  g.join();
  for (let i = 0; i < 3; i++)
    g.add(i + 1, {
      type: 'deliver',
      uid: 'a',
      role: 'dan_toc',
      pillar: 'dan_toc',
      kind: 'build',
      applied: 'h',
    });
  g.sample(4);
  const h = simulate(g.log, b, 'k2').final;
  expect(h.dan_toc).toBe(b.pillars.initial);
  expect(h.a_phi).toBeGreaterThan(h.dan_toc);
  expect(h.a_phi).toBe(h.dong_duong);
  expect(h.a_phi).toBe(h.the_gioi);
});
it('mọi khóa chữ gợi ý, tổng kết và phản thực có trong STRINGS', () => {
  const hints = {
    'hint.closer': true,
    'hint.onlyDanToc': true,
    'hint.wrongPillar': true,
    'hint.atCap': true,
    'hint.full': true,
    'hint.pendingFull': true,
  } satisfies Record<HintKey, true>;
  const g = fixture();
  g.join();
  g.impact();
  const hit: GameEvent = {
    seq: 1,
    t: 1,
    type: 'wave_impact',
    wave: 1,
    hits: { a_phi: { shield: 0, required: 2, dmg: 1, defenders: [] } },
  };
  const keys = [
    ...Object.keys(hints),
    'wrong.none',
    'wrong.title',
    'title.builder',
    'title.guard',
    'title.ally',
    'end.early',
    'summary.carrying',
  ];
  for (const star of b.stars)
    keys.push(
      computeStars(
        byRole(() => star.minAvg),
        b,
      ).key,
    );
  for (const diff of [-10, 0, 10])
    for (const log of [g.log, [hit]]) {
      const { k1, k2 } = counterfactualComments(50, 50 + diff, 50 + diff, log, b);
      keys.push(k1.key, k2.key);
      if (k1.reason) keys.push(k1.reason);
    }
  for (const key of keys) expect(STRINGS).toHaveProperty([key]);
});
