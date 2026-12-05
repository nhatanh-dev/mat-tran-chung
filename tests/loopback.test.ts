import { expect, it } from 'vitest';
import { balance as b } from '../src/engine/balance';
import { spawnPoint } from '../src/engine/client';
import { questionBank } from '../src/engine/questions';
import { distance } from '../src/engine/waves';
import { gameTime } from '../src/engine/reducer';
import { HostLoop, restoreState, snapshotOf, stateTime } from '../src/net/hostLoop';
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
  g.host.command({ type: 'startPlay' });
  g.run(b.timing.countdownSec + b.timing.playSec + b.timing.resultsSec + 1);
  expect(g.host.s.phase).toBe('RESULTS');
  for (let i = 0; i < b.timing.resultsStepSec.length; i++) g.host.command({ type: 'next' });
  g.run(0.1);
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
  g.host.command({ type: 'startPlay' });
  g.run(b.timing.countdownSec + 10);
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
  g.host.command({ type: 'startPlay' });
  g.run(b.timing.countdownSec + 1);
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

it('E03 snapshot + log dựng lại đúng trạng thái máy MC; thời gian vắng được tính như tạm dừng', () => {
  const g = room(20);
  g.run(1);
  g.host.command({ type: 'startRules', force: true });
  g.host.command({ type: 'startPlay' });
  g.run(b.timing.countdownSec + b.waves[0]!.warnAt + 5); // giữa cửa sổ báo động đợt 1
  expect(g.net.serverNow() - g.net.last.snapshot!.savedAt).toBeLessThanOrEqual(
    b.network.snapshotEverySec * 1000,
  );
  const snap = snapshotOf(g.host.s, g.net.serverNow());
  const log = [...g.host.s.log, ...g.host.s.log.slice(-3).map((e) => ({ ...e, seq: e.seq + 1000 }))];
  const restored = restoreState(snap, log);
  expect(restored).toEqual(g.host.s); // log thừa sau logLen bị bỏ
  // Máy MC mới (tải lại trang) sau 12 s vắng: t không nhảy, không ai bị coi là rời phòng.
  const tBefore = gameTime(restored, snap.savedAt);
  const net2 = new Loopback(() => snap.savedAt + 12_000);
  const host2 = new HostLoop(net2.host, { b, bank: questionBank, blocked: [] }, '1234', restored);
  host2.recoverFrom(snap.savedAt);
  expect(gameTime(host2.s, snap.savedAt + 12_000)).toBeCloseTo(tBefore, 6);
  expect(host2.s.wave?.index).toBe(0);
  host2.step();
  expect(Object.values(host2.s.players).every((p) => p.active)).toBe(true);
  expect(host2.s.log.slice(-2).map((e) => e.type)).toEqual(['pause', 'resume']);
});

it('E03 snapshot ghi bởi bản trước M4 (thiếu countdownT, step, hideNames) vẫn bấm "Bắt đầu" được', () => {
  const g = room(4);
  g.run(1);
  g.host.command({ type: 'startRules', force: true });
  g.run(0.1);
  const old = JSON.parse(snapshotOf(g.host.s, g.net.serverNow()).json) as Record<string, unknown>;
  delete old.countdownT;
  delete old.step;
  delete old.hideNames;
  const savedAt = g.net.serverNow(),
    s = restoreState({ json: JSON.stringify(old), savedAt, logLen: 0 }, []);
  expect([s.countdownT, s.step, s.hideNames]).toEqual([null, 0, false]);
  const net2 = new Loopback(() => savedAt + 1000);
  const host2 = new HostLoop(net2.host, { b, bank: questionBank, blocked: [] }, '1234', s);
  host2.recoverFrom(savedAt);
  host2.command({ type: 'startPlay' });
  host2.step();
  expect(host2.s.countdownT).not.toBeNull();
});

it('E04 mất kết nối: tạm dừng ngầm host_offline, không đè tạm dừng của MC', () => {
  const g = room(4);
  g.run(1);
  g.host.command({ type: 'startRules', force: true });
  g.host.command({ type: 'startPlay' });
  g.run(b.timing.countdownSec + 10);
  g.host.offline();
  expect(g.host.s.pauseReason).toBe('host_offline');
  g.run(20);
  g.host.online();
  expect(g.host.s.pausedAt).toBeNull();
  expect(g.host.s.pausedTotal).toBeGreaterThanOrEqual(20_000);
  // MC đang tạm dừng thì mất mạng rồi có lại vẫn giữ tạm dừng của MC.
  g.host.command({ type: 'pause', reason: 'mc' });
  g.run(0.1);
  g.host.offline();
  g.host.online();
  expect(g.host.s.pauseReason).toBe('mc');
});
