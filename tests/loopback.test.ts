import { expect, it } from 'vitest';
import { balance as b } from '../src/engine/balance';
import { spawnPoint } from '../src/engine/client';
import { questionBank } from '../src/engine/questions';
import { distance } from '../src/engine/waves';
import { HostLoop, stateTime } from '../src/net/hostLoop';
import { LocalBots } from '../src/net/localBots';
import { Loopback } from '../src/net/loopback';
import type { PState, PublicState, Results } from '../src/net/types';

function room(bots: number) {
  let clock = 1_000_000;
  const net = new Loopback(() => clock);
  const host = new HostLoop(net.host, { b, bank: questionBank, blocked: [] }, '1234');
  const crowd = new LocalBots((uid) => net.client(uid), b, questionBank, '1234');
  crowd.add(bots);
  const run = (sec: number) => {
    for (let ms = 0; ms < sec * 1000; ms += 50) {
      clock += 50;
      crowd.step(0.05);
      host.step();
    }
  };
  return { net, host, crowd, run };
}

it('M2 loopback: máy MC + 30 bot chơi trọn ván LOBBY → DEBRIEF', () => {
  const g = room(30);
  const states: PublicState[] = [];
  let results: Results | null = null;
  const watcher = g.net.client('watcher');
  watcher.onState((s) => states.push(s));
  watcher.onResults((r) => (results = r));
  g.run(1);
  expect(Object.values(g.host.s.players).every((p) => p.role)).toBe(true);
  g.host.command({ type: 'startRules' });
  g.run(b.timing.rulesSec + b.timing.playSec + b.timing.resultsSec + 1);
  expect(g.host.s.phase).toBe('DEBRIEF');
  expect(results).not.toBeNull();
  const log = g.host.s.log;
  expect(log.filter((e) => e.type === 'wave_impact')).toHaveLength(b.waves.length);
  expect(log.filter((e) => e.type === 'deliver' && e.kind === 'build').length).toBeGreaterThan(100);
  expect(log.some((e) => e.type === 'deliver' && e.kind === 'support')).toBe(true);
  expect(log.some((e) => e.type === 'ring_enter')).toBe(true);
  expect(results!.real.avg).toBeGreaterThan(b.pillars.initial);
  // State phát theo stateHz, có đủ các pha.
  expect(new Set(states.map((s) => s.phase))).toEqual(
    new Set(['LOBBY', 'RULES', 'PLAY', 'RESULTS', 'DEBRIEF']),
  );
  expect(states.some((s) => s.wave?.status.length)).toBe(true);
});

it('M2 pstate chỉ phát cho đúng người và khi đổi', () => {
  const g = room(0);
  const me = g.net.client('me');
  const got: PState[] = [];
  me.onPState((p) => got.push(p));
  me.join('Huỳnh Thị Phượng');
  g.run(1);
  expect(got).toHaveLength(1);
  expect(got[0]!.name).toBe('Huỳnh Thị Phượng');
  expect(got[0]!.role).not.toBeNull();
});

it('M2 thời gian game ở máy khách đóng băng khi tạm dừng', () => {
  const g = room(4);
  let st: PublicState | null = null;
  g.net.client('w').onState((s) => (st = s));
  g.host.command({ type: 'startRules', force: true });
  g.run(b.timing.rulesSec + 10);
  g.host.command({ type: 'pause', reason: 'mc' });
  g.run(1);
  const t0 = stateTime(st!, g.net.serverNow());
  g.run(5);
  expect(stateTime(st!, g.net.serverNow())).toBeCloseTo(t0, 3);
});

it('spawnPoint nằm trong bán kính quanh trụ mình, ngoài thân trụ, có hạt giống', () => {
  for (const r of b.roles.order)
    for (let i = 0; i < 50; i++) {
      const p = spawnPoint(r, 'u' + i, 1, b),
        d = distance(p, b.map.pillars[r]);
      expect(d).toBeLessThanOrEqual(b.map.spawnRadiusAroundOwnPillar + 1e-9);
      expect(d).toBeGreaterThan(b.map.pillarBodyRadius);
      expect(spawnPoint(r, 'u' + i, 1, b)).toEqual(p);
    }
});

it('ADR-15 máy MC chỉ dùng vai trong pstate (do máy MC gán); trường r của gói vị trí chỉ để hiển thị', () => {
  const g = room(7);
  const me = g.net.client('me');
  let ps: PState | null = null;
  me.onPState((p) => (ps = p));
  me.join('Lan');
  g.run(1);
  const role = ps!.role!;
  const fake = (['dan_toc', 'dong_duong', 'a_phi', 'the_gioi'] as const).find((r) => r !== role)!;
  g.host.command({ type: 'startRules', force: true });
  g.run(b.timing.rulesSec + 1);
  const home = spawnPoint(role, 'me', 1, b);
  me.sendPos({ ...home, a: 0, ts: g.net.serverNow(), r: role });
  g.run(0.5);
  const members = { ...g.net.last.state!.pillars };
  // Trả lời đúng một câu chung → cầm sợi chỉ.
  const q = questionBank.questions.find((x) => x.pool === 'shared')!;
  me.sendAction(1, { type: 'answer', round: 1, qid: q.id, choice: q.answer });
  g.run(0.1);
  expect(ps!.carrying).toBe(true);
  // Đứng ở trụ của vai giả, khai r = vai giả, giao cho trụ đó.
  const c = b.map.pillars[fake];
  const h0 = g.host.s.pillars[fake].h;
  me.sendPos({ x: c.x, z: c.z + 2, ry: 0, a: 3, ts: g.net.serverNow(), r: fake });
  me.sendAction(2, { type: 'deliver', round: 1, pillar: fake });
  g.run(0.1);
  expect(ps!.role).toBe(role);
  expect(g.host.s.players.me!.role).toBe(role);
  expect(g.host.s.pillars[fake].h).toBe(h0); // không xây được trụ không phải của mình
  expect(ps!.carrying).toBe(true);
  expect(ps!.toast?.key).toBe(fake === 'dan_toc' ? 'hint.onlyDanToc' : 'hint.wrongPillar');
  for (const r of ['dan_toc', 'dong_duong', 'a_phi', 'the_gioi'] as const)
    expect(g.net.last.state!.pillars[r].members).toBe(members[r].members);
});
