import { expect, it } from 'vitest';
import { balance as b } from '../src/engine/balance';
import { questionBank as bank } from '../src/engine/questions';
import { HostBots, onlineBotCount } from '../src/net/hostBots';
import { HostLoop, restoreState, snapshotOf } from '../src/net/hostLoop';
import { LocalBots } from '../src/net/localBots';
import { Loopback } from '../src/net/loopback';
import type { HostBatch } from '../src/net/types';
import { t } from '../src/ui/common/strings.vi';

const ctx = { b, bank, blocked: [] };
function setup(restored?: ReturnType<typeof restoreState>, initialClock = 1_000_000) {
  let clock = initialClock;
  const remote = new Loopback(() => clock);
  const batches: HostBatch[] = [];
  const transport = new HostBots({
    ...remote.host,
    commit: (batch) => {
      batches.push(batch);
      remote.host.commit(batch);
    },
  });
  const host = new HostLoop(transport, ctx, '1234', restored);
  const bots = new LocalBots(
    (uid) => transport.client(uid),
    b,
    bank,
    '1234',
    undefined,
    (i) => t('mc.botName', { n: i + 1 }),
  );
  const run = (sec: number) => {
    for (let ms = 0; ms < sec * 1000; ms += 50) {
      clock += 50;
      host.step();
      bots.step(0.05);
    }
  };
  const play = () => {
    host.command({ type: 'startRules', force: true });
    host.command({ type: 'startPlay' });
    run(b.timing.countdownSec + 0.1);
  };
  return { remote, batches, host, bots, run, play, now: () => clock };
}

it('A03 bots=N mặc định 0, chặn dữ liệu sai và giới hạn số bot', () => {
  for (const raw of [null, '', '-1', '1.5', 'NaN', 'Infinity'])
    expect(onlineBotCount(raw, b.roles.maxPlayers)).toBe(0);
  expect(onlineBotCount('4', b.roles.maxPlayers)).toBe(4);
  expect(onlineBotCount('9999', b.roles.maxPlayers)).toBe(b.roles.maxPlayers);
});

it('A09 bot cùng người thật chơi qua vòng MC; phát tên và vị trí có vai ra mạng', () => {
  const g = setup();
  g.bots.add(4);
  g.remote.client('real').join('Lan');
  g.run(1);
  expect(Object.keys(g.host.s.players)).toHaveLength(5);
  expect(g.host.s.players.bot01!.name).toBe('Bot 1');
  expect(g.batches.some((batch) => batch.names?.bot01 === 'Bot 1')).toBe(true);
  expect(g.batches.some((batch) => batch.botPos?.bot01?.r)).toBe(true);
  g.play();
  g.run(35);
  expect(g.host.s.log.some((e) => e.type === 'answer' && e.uid.startsWith('bot'))).toBe(true);
  expect(g.host.s.log.some((e) => e.type === 'deliver' && e.uid.startsWith('bot'))).toBe(true);
});

it('A03 bot không vượt maxPlayers khi phòng đã có người thật', () => {
  const g = setup();
  g.remote.client('real').join('Lan');
  g.bots.add(b.roles.maxPlayers);
  g.run(1);
  expect(Object.keys(g.host.s.players)).toHaveLength(b.roles.maxPlayers);
  expect(g.host.s.rejected.bot60).toBe('full');
  expect(g.batches.every((batch) => !batch.botPos?.bot60)).toBe(true);
});

it('A15/A16 bot vào muộn qua reducer: trước cutoff có vai, sau cutoff chỉ xem', () => {
  const g = setup();
  g.play();
  g.bots.add(1);
  g.run(0.5);
  expect(g.host.s.players.bot01!.role).not.toBeNull();
  g.host.s.phaseStartAt -= b.timing.lateJoinCutoffSec * 1000;
  g.bots.add(1);
  g.run(0.5);
  expect(g.host.s.players.bot02!.role).toBeNull();
  expect(g.batches.every((batch) => !batch.botPos?.bot02)).toBe(true);
});

it('E03 bot tiếp seq đã xác nhận sau khi MC khôi phục snapshot', () => {
  const g = setup();
  g.bots.add(4);
  g.run(1);
  g.play();
  g.run(35);
  const snap = snapshotOf(g.host.s, g.now());
  const restored = restoreState(snap, g.host.s.log);
  const seq = restored.players.bot01!.lastSeq;
  expect(seq).toBeGreaterThan(0);
  const next = setup(restored, g.now());
  next.bots.add(4);
  next.run(50);
  expect(next.host.s.players.bot01!.lastSeq).toBeGreaterThan(seq);
});
