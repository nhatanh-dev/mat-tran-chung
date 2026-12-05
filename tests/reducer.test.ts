import { expect, it } from 'vitest';
import { balance as b } from '../src/engine/balance';
import { questionBank as bank } from '../src/engine/questions';
import { createGame, hostReduce, membersByRole, waveStatus, gameTime } from '../src/engine/reducer';
import { roleTargets } from '../src/engine/roles';
import type { Input, Role } from '../src/engine/types';

const ctx = { b, bank, blocked: ['cấm'] },
  start = b.timing.rulesSec * 1000;
function room(n = 4, play = true) {
  const s = createGame('1234', 0);
  const send = (i: Input) => hostReduce(s, i, ctx);
  const join = (uid: string, now = 0, name = uid) => send({ type: 'join', uid, name, now });
  for (let i = 0; i < n; i++) join(String(i));
  const pos = (uid: string, r: Role, offset = 0, now = start) =>
    send({ type: 'pos', uid, now, ts: now, x: b.map.pillars[r].x + offset, z: b.map.pillars[r].z });
  const tick = (now: number) => send({ type: 'tick', now });
  if (play) {
    send({ type: 'startRules', now: 0, force: true });
    for (const p of Object.values(s.players)) pos(p.uid, p.role!);
    tick(start);
  }
  function answer(uid = '0', seq = 1, now = start, correct = true, qid = 'S01') {
    const q = bank.questions.find((q) => q.id === qid)!;
    return send({
      type: 'action',
      uid,
      seq,
      now,
      action: { type: 'answer', round: s.round, qid, choice: correct ? q.answer : (q.answer + 1) % 2 },
    });
  }
  const deliver = (uid: string, r: Role, seq = 2, now = start) =>
    send({ type: 'action', uid, seq, now, action: { type: 'deliver', round: s.round, pillar: r } });
  const end = (now = start) => send({ type: 'endEarly', now });
  return { s, send, join, pos, tick, answer, deliver, end, p: s.players['0']! };
}
const warn = start + b.waves[0]!.warnAt * 1000,
  impact = start + b.waves[0]!.impactAt * 1000;
it('A06 host cấp hậu tố cho tên trùng', () => {
  const g = room(0, false);
  g.join('a', 0, 'Lan');
  g.join('b', 0, 'lan');
  expect(g.s.players.b!.name).toBe('lan 2');
});
it('A07 host từ chối tên bị chặn và cho nhập lại', () => {
  const g = room(0, false);
  g.join('a', 0, 'CẤM');
  expect(g.s.rejected.a).toBe('name');
  g.join('a');
  expect(g.s.rejected.a).toBeUndefined();
});
it('A09 phân vai 1…60 người theo thứ tự nhận', () => {
  const g = room(0, false);
  for (let n = 1; n <= b.roles.maxPlayers; n++) {
    g.join(String(n));
    const m = membersByRole(g.s),
      target = roleTargets(n, b);
    for (const r of b.roles.order) expect(Math.abs(m[r] - target[r])).toBeLessThanOrEqual(1);
  }
  g.join('extra');
  expect(g.s.rejected.extra).toBe('full');
});
it('A10 xóa người vắng quá hạn ở lobby', () => {
  const g = room(1, false);
  g.tick(b.network.playerGhostRemoveSec * 1000 + 1);
  expect(g.s.players['0']).toBeUndefined();
  g.join('new');
  expect(g.s.players.new!.role).toBe(g.p.role);
});
it('A14 cần đủ người để chốt luật', () => {
  const g = room(b.roles.minPlayersToStart - 1, false);
  g.send({ type: 'startRules', now: 0 });
  expect(g.s.phase).toBe('LOBBY');
  g.join('extra');
  g.send({ type: 'startRules', now: 0 });
  expect(g.s.phase).toBe('RULES');
});
it('A15 vào trước mốc chốt có vai và sự kiện join', () => {
  const g = room();
  g.join('late', start + b.timing.lateJoinCutoffSec * 1000 - 1);
  expect(g.s.log.at(-1)).toMatchObject({ type: 'join', uid: 'late', role: g.s.players.late!.role });
});
it('A16 từ mốc chốt chỉ xem, ván mới phân vai lại', () => {
  const g = room();
  const now = start + b.timing.lateJoinCutoffSec * 1000;
  g.join('late', now);
  expect(g.s.players.late!.role).toBeNull();
  g.end(now);
  g.send({ type: 'next', now });
  g.send({ type: 'newRound', now });
  expect(g.s.round).toBe(2);
  expect(g.s.players.late!.role).toBeTruthy();
});
it('B06 trả lời đúng lại vẫn ghi lượt nhưng không tạo chỉ', () => {
  const g = room();
  g.answer();
  g.deliver('0', g.p.role!);
  g.answer('0', 3);
  expect(g.s.log.at(-1)).toMatchObject({ type: 'answer', correct: true, firstCorrect: false });
  expect(g.p.carrying).toBe(false);
});
it('B09 double click chỉ tính một lần', () => {
  const g = room();
  g.answer();
  expect(g.answer()).toEqual([]);
  expect(g.p.lastSeq).toBe(1);
});
it('B11 gửi bù sau khi kết nối lại xử lý một lần', () => {
  const g = room();
  g.tick(start + 8000);
  g.join('0', start + 9000);
  g.answer('0', 1, start + 9000);
  g.answer('0', 1, start + 9001);
  expect(g.s.log.filter((e) => e.type === 'answer')).toHaveLength(1);
  expect(g.p.active).toBe(true);
});
it('B12 tới hạn PLAY không tính câu trả lời', () => {
  const g = room();
  g.answer('0', 1, start + b.timing.playSec * 1000);
  expect(g.s.results!.people['0']!.attempts).toBe(0);
});
it('B13 ghi chỉ chưa giao khi kết thúc', () => {
  const g = room();
  g.answer();
  g.end();
  expect(g.s.results!.people['0']).toMatchObject({ carryingAtEnd: true, builds: 0, supports: 0 });
});
it('C08 trụ Dân tộc chỉ tự xây ngoài cảnh báo', () => {
  const g = room();
  g.answer();
  g.pos('0', 'dan_toc', 0, start + 1);
  g.deliver('0', 'dan_toc', 2, start + 1);
  expect(g.p.toast?.key).toBe('hint.onlyDanToc');
  expect(g.p.carrying).toBe(true);
});
it('C09 từ chối giao cho trụ quốc tế khác ngoài cảnh báo', () => {
  const g = room();
  g.answer();
  g.pos('0', 'a_phi', 0, start + 1);
  g.deliver('0', 'a_phi', 2, start + 1);
  expect(g.p.toast?.key).toBe('hint.wrongPillar');
  expect(g.p.carrying).toBe(true);
});
it('C10 chi viện chỉ tăng lá chắn', () => {
  const g = room();
  g.tick(warn);
  const r = g.s.wave!.targets[0]!,
    p = Object.values(g.s.players).find((p) => p.role !== r)!;
  g.join(p.uid, warn);
  g.pos(p.uid, r, 0, warn);
  g.answer(p.uid, 1, warn);
  g.deliver(p.uid, r, 2, warn);
  expect(waveStatus(g.s, b)[0]).toMatchObject({ target: r, shield: b.shield.supportThreadWeight });
  expect(g.s.pillars[r].h).toBe(b.pillars.initial);
});
it('C11 giao trụ mình khi bị nhắm vẫn xây', () => {
  const g = room();
  g.tick(warn);
  const r = g.s.wave!.targets[0]!,
    p = Object.values(g.s.players).find((p) => p.role === r)!;
  g.join(p.uid, warn);
  g.pos(p.uid, r, 0, warn);
  g.answer(p.uid, 1, warn);
  g.deliver(p.uid, r, 2, warn);
  expect(g.s.log.at(-1)).toMatchObject({ kind: 'build', pillar: r });
  expect(g.s.wave!.support[r]).toBe(0);
});
it('C12 biên khoảng cách giao dùng vị trí mới nhất của MC', () => {
  const g = room(),
    r = g.p.role!,
    d = b.map.deliverRadius + b.network.deliverDistanceTolerance;
  g.answer();
  g.pos('0', r, d + 1, start + 2);
  g.pos('0', r, 0, start + 1);
  g.deliver('0', r, 2, start + 2);
  expect(g.p.toast?.key).toBe('hint.closer');
  expect(g.p.carrying).toBe(true);
  g.pos('0', r, d, start + 3);
  g.deliver('0', r, 3, start + 3);
  expect(g.p.carrying).toBe(false);
});
it('D03 giữ nguyên mục tiêu khi độ cao đổi', () => {
  const g = room();
  g.tick(warn);
  const before = [...g.s.wave!.targets];
  g.s.pillars[before[0]!].h = b.pillars.max;
  g.tick(warn + 1);
  expect(g.s.wave!.targets).toEqual(before);
});
it('D05 mất kết nối thoát vòng trước inactive, không góp lá chắn', () => {
  const g = room();
  g.pos('0', g.p.role!, b.map.ringOuter, warn);
  g.tick(warn);
  expect(g.p.ring).toBe(g.p.role);
  g.tick(impact);
  const events = g.s.log.filter((e) => 'uid' in e && e.uid === '0');
  expect(events.slice(-2).map((e) => e.type)).toEqual(['ring_exit', 'inactive']);
  const hit = g.s.log.find((e) => e.type === 'wave_impact');
  expect(hit?.type === 'wave_impact' && hit.hits[g.p.role!]?.defenders).toEqual([]);
});
it('D09 host_offline dời đòn tới sau khi tiếp tục', () => {
  const g = room();
  g.tick(warn);
  g.send({ type: 'pause', reason: 'host_offline', now: warn });
  g.tick(impact);
  expect(g.s.log.some((e) => e.type === 'wave_impact')).toBe(false);
  g.send({ type: 'resume', now: impact });
  g.tick(impact + impact - warn);
  expect(g.s.log.filter((e) => e.type === 'wave_impact')).toHaveLength(1);
});
it('D10 tạm dừng giữ vị trí và thời gian game; hành động gửi trước lúc dừng vẫn được tính', () => {
  const g = room();
  g.tick(warn);
  g.send({ type: 'pause', reason: 'mc', now: warn });
  const pos = g.p.pos;
  g.pos('0', 'a_phi', 0, impact);
  g.answer('0', 1, impact);
  expect(g.p.pos).toEqual(pos);
  expect(g.p.carrying).toBe(true);
  expect(g.s.log.at(-1)).toMatchObject({ type: 'answer', t: b.waves[0]!.warnAt });
  expect(gameTime(g.s, impact)).toBe(b.waves[0]!.warnAt);
  g.send({ type: 'resume', now: impact });
  expect(gameTime(g.s, impact)).toBe(b.waves[0]!.warnAt);
});
it('F07 mẫu và phản thực dừng cùng thời điểm kết thúc sớm', () => {
  const g = room();
  g.end(start + 1234);
  expect(g.s.results!.endedEarly).toBe(true);
  for (const line of [g.s.results!.real, g.s.results!.k1, g.s.results!.k2])
    expect(line.samples.at(-1)!.t).toBe(1.234);
});
it('F08 người vào muộn chỉ tính lượt riêng', () => {
  const g = room();
  g.join('late', start + 3000);
  g.answer('late', 1, start + 3100);
  g.end(start + 4000);
  expect(g.s.results!.people.late).toMatchObject({ correct: 1, attempts: 1, accuracy: 1 });
});
it('E09 sai pool, sai vòng và seq cũ không tạo chỉ', () => {
  const g = room();
  g.answer('0', 1, start, true, 'D01');
  g.send({
    type: 'action',
    uid: '0',
    seq: 2,
    now: start,
    action: { type: 'answer', round: 0, qid: 'S01', choice: 0 },
  });
  g.answer('0', 2);
  expect(g.s.log.filter((e) => e.type === 'answer')).toEqual([]);
  expect(g.p.lastSeq).toBe(2);
});

it('đòn, mẫu và kết thúc xử lý theo thời gian khi một tick vượt cả ván', () => {
  const g = room();
  g.tick(start + (b.timing.playSec + b.timing.resultsSec) * 1000);
  expect(g.s.phase).toBe('DEBRIEF');
  expect(g.s.log.map((e) => e.t)).toEqual(g.s.log.map((e) => e.t).sort((a, b) => a - b));
  expect(g.s.log.filter((e) => e.type === 'wave_impact').map((e) => e.t)).toEqual(
    b.waves.map((w) => w.impactAt),
  );
  expect(g.s.results!.real.samples.at(-1)?.t).toBe(b.timing.playSec);
});
it('giao khi đầy vẫn mất chỉ, mỗi lần có toast mới', () => {
  const g = room();
  const r = g.p.role!;
  g.s.pillars.dan_toc.h = b.pillars.max;
  g.s.pillars[r].h = b.pillars.max;
  g.answer();
  g.deliver('0', r);
  expect(g.p.toast).toEqual({ key: 'hint.full', n: 1 });
  g.s.pillars[r].pending = b.pillars.pendingMax;
  g.answer('0', 3, start, true, 'S02');
  g.deliver('0', r, 4);
  expect(g.p.toast).toEqual({ key: 'hint.pendingFull', n: 2 });
  expect(g.p.carrying).toBe(false);
});
it('kết thúc trong lúc dừng lấy thời gian game đóng băng và đủ thời lượng RESULTS', () => {
  const g = room();
  g.send({ type: 'pause', reason: 'mc', now: start + 1000 });
  const finish = start + b.timing.playSec * 1000;
  g.end(finish);
  g.tick(finish);
  expect(g.s.phase).toBe('RESULTS');
  expect(g.s.results!.real.samples.at(-1)?.t).toBe(1);
  g.tick(finish + b.timing.resultsSec * 1000);
  expect(g.s.phase).toBe('DEBRIEF');
});
it('ván mới giữ seq xuyên ván và bỏ trạng thái cá nhân cũ', () => {
  const g = room();
  g.answer('0', 7);
  g.end();
  g.send({ type: 'next', now: start });
  g.send({ type: 'newRound', now: start });
  expect(g.s.players['0']).toMatchObject({ lastSeq: 7, carrying: false, answered: {} });
});
