import { expect, it } from 'vitest';
import { balance as b } from '../src/engine/balance';
import { questionBank as bank } from '../src/engine/questions';
import { createGame, hostReduce, membersByRole, waveStatus, gameTime } from '../src/engine/reducer';
import { roleTargets } from '../src/engine/roles';
import { simulate } from '../src/engine/simulate';
import type { Input, Role } from '../src/engine/types';

const ctx = { b, bank, blocked: ['cấm'] },
  // MC bấm "Hiện luật" rồi "Bắt đầu" ngay tại 0 → PLAY sau countdownSec.
  start = b.timing.countdownSec * 1000;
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
    send({ type: 'startPlay', now: 0 });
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
  /** RESULTS → DEBRIEF: MC bấm "Tiếp" qua đủ các bước. */
  const toDebrief = (now = start) => {
    for (let i = 0; i < b.timing.resultsStepSec.length; i++) send({ type: 'next', now });
  };
  return { s, send, join, pos, tick, answer, deliver, end, toDebrief, p: s.players['0']! };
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
it('A14 cần đủ người để hiện luật', () => {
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
  g.toDebrief(now);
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
it('D13 đợt 3 ghi wave_surge đúng surgeBeforeSec trước đòn và đổi required', () => {
  const g = room(10);
  const w3 = b.waves.find((w) => w.rule === 'surge')!;
  // Giữ mọi người hoạt động tới warnAt đợt 3 (N = 10).
  for (let t = 5; t <= w3.warnAt; t += 5)
    for (const p of Object.values(g.s.players)) g.pos(p.uid, p.role!, 0, start + t * 1000);
  g.tick(start + (w3.impactAt - b.waveRules.surgeBeforeSec) * 1000 - 1);
  expect(g.s.wave!.N).toBe(10);
  expect(g.s.wave!.focus).toBeNull();
  g.tick(start + (w3.impactAt - b.waveRules.surgeBeforeSec) * 1000);
  const e = g.s.log.find((e) => e.type === 'wave_surge');
  expect(e).toMatchObject({ t: w3.impactAt - b.waveRules.surgeBeforeSec, focus: g.s.wave!.focus });
  // ceil(0,35 × 10) = 4, nhưng trần floor(0,9 × 10) = 9 − 3 trụ × ceil(0,15 × 10) = 3.
  expect(g.s.wave!.required[g.s.wave!.focus!]).toBe(3);
});
it('D14 sau đòn cuối không nhận hành động; RESULTS lúc đòn cuối + endSceneSec', () => {
  const g = room();
  const last = b.waves.at(-1)!.impactAt;
  expect(b.timing.playSec).toBe(last + b.timing.endSceneSec);
  g.tick(start + last * 1000);
  g.answer('0', 1, start + last * 1000 + 1);
  expect(g.p.carrying).toBe(false);
  expect(g.s.phase).toBe('PLAY');
  g.tick(start + b.timing.playSec * 1000);
  expect(g.s.phase).toBe('RESULTS');
});
it('D11 đợt 1 qua reducer: đủ người nhưng thiếu vai thì chưa khép kín', () => {
  const g = room(4);
  g.tick(warn);
  const target = g.s.wave!.targets[0]!;
  const ps = Object.values(g.s.players);
  // Mọi người trừ một vai đứng vào vòng.
  const skip = ps.find((p) => p.role !== target)!.role!;
  for (const p of ps)
    if (p.role !== skip) g.pos(p.uid, target, b.map.ringOuter - 0.1, warn + 1);
    else g.pos(p.uid, p.role!, 0, warn + 1);
  g.tick(warn + 1);
  const row = waveStatus(g.s, b)[0]!;
  expect(row.roles![skip]).toEqual({ in: 0, need: 1 });
  expect(row.closed).toBe(false);
  for (const p of ps) if (p.role === skip) g.pos(p.uid, target, -(b.map.ringOuter - 0.1), warn + 2);
  g.tick(warn + 2);
  expect(waveStatus(g.s, b)[0]!.unity).toBe(1);
});
it('D11 đòn trúng khi thiếu vai ghi lại vai thiếu (hiện "thiếu {vai}")', () => {
  const g = room(4);
  g.tick(warn);
  const target = g.s.wave!.targets[0]!;
  const ps = Object.values(g.s.players),
    skip = ps.find((p) => p.role !== target)!.role!;
  for (let t = warn + 1000; t <= impact; t += 5000)
    for (const p of ps)
      g.pos(p.uid, p.role === skip ? p.role : target, p.role === skip ? 0 : b.map.ringOuter - 0.1, t);
  g.tick(impact);
  const e = g.s.log.find((e) => e.type === 'wave_impact');
  expect(e?.type === 'wave_impact' && e.hits[target]?.missing).toEqual([skip]);
});
it('D12 lá chắn đợt 2 đếm số NGƯỜI có cặp, không đếm số cặp, không đếm trùng', () => {
  const g = room(4);
  const w2 = b.waves.find((w) => w.rule === 'pairs')!,
    at = start + w2.warnAt * 1000;
  for (let t = start + 5000; t < at; t += 5000)
    for (const p of Object.values(g.s.players)) g.pos(p.uid, p.role!, 0, t);
  g.tick(at);
  const target = g.s.wave!.targets[0]!;
  // 4 người 4 vai đứng sát nhau: 6 cặp nhưng chỉ 4 người.
  for (const p of Object.values(g.s.players)) g.pos(p.uid, target, b.map.ringOuter - 0.1, at + 1000);
  g.tick(at + 1000);
  const row = waveStatus(g.s, b)[0]!;
  expect(row).toMatchObject({ inRing: 4, counted: 4, shield: 4 });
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
  expect(g.s.phase).toBe('RESULTS');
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
  expect(g.s.phase).toBe('RESULTS');
});
it('ván mới giữ seq xuyên ván và bỏ trạng thái cá nhân cũ', () => {
  const g = room();
  g.answer('0', 7);
  g.end();
  g.toDebrief();
  g.send({ type: 'newRound', now: start });
  expect(g.s.players['0']).toMatchObject({ lastSeq: 7, carrying: false, answered: {} });
});

it('RULES không tự sang PLAY; "Bắt đầu" đếm ngược countdownSec, tạm dừng dời mốc', () => {
  const g = room(4, false);
  g.send({ type: 'startRules', now: 0, force: true });
  g.tick(b.timing.rulesSec * 10_000);
  expect(g.s.phase).toBe('RULES');
  const at = b.timing.rulesSec * 10_000;
  g.send({ type: 'startPlay', now: at });
  g.send({ type: 'pause', reason: 'mc', now: at + 1000 });
  g.send({ type: 'startPlay', now: at + 1500 });
  g.send({ type: 'resume', now: at + 3000 });
  g.tick(at + b.timing.countdownSec * 1000 + 1999);
  expect(g.s.phase).toBe('RULES');
  g.tick(at + b.timing.countdownSec * 1000 + 2000);
  expect(g.s.phase).toBe('PLAY');
  expect(g.s.phaseStartAt).toBe(at + b.timing.countdownSec * 1000 + 2000);
  expect(gameTime(g.s, g.s.phaseStartAt)).toBe(0);
});
it('RESULTS: "Tiếp" qua 4 bước rồi DEBRIEF, "Xem lại" lùi bước, không tự chuyển', () => {
  const g = room();
  g.end();
  g.tick(start + b.timing.resultsSec * 10_000);
  expect(g.s).toMatchObject({ phase: 'RESULTS', step: 0 });
  g.send({ type: 'prev', now: start });
  expect(g.s.step).toBe(0);
  g.send({ type: 'next', now: start });
  g.send({ type: 'next', now: start });
  g.send({ type: 'prev', now: start });
  expect(g.s.step).toBe(1);
  for (let i = 1; i < b.timing.resultsStepSec.length - 1; i++) g.send({ type: 'next', now: start });
  expect(g.s).toMatchObject({ phase: 'RESULTS', step: b.timing.resultsStepSec.length - 1 });
  g.send({ type: 'next', now: start });
  expect(g.s.phase).toBe('DEBRIEF');
});
it('A08 MC đổi tên: tên mới (khử trùng), giữ qua ván mới', () => {
  const g = room();
  g.join('x', start, 'Người chơi 2');
  g.send({ type: 'rename', uid: '1', name: 'Người chơi 2', now: start });
  expect(g.s.players['1']!.name).not.toBe(g.s.players.x!.name);
  g.send({ type: 'rename', uid: '0', name: 'Người chơi 1', now: start });
  g.send({ type: 'rename', uid: '0', name: '   ', now: start });
  expect(g.p.name).toBe('Người chơi 1');
  g.end();
  g.toDebrief();
  g.send({ type: 'hideNames', on: true, now: start });
  g.send({ type: 'newRound', now: start });
  expect(g.s.players['0']!.name).toBe('Người chơi 1');
  expect(g.s.hideNames).toBe(true);
});
it('chuyển 1 người: người vào muộn nhất của trụ đông nhất, mô phỏng theo kịp', () => {
  const g = room(9);
  const counts = membersByRole(g.s);
  const from = (Object.keys(counts) as Role[]).sort((a, b) => counts[b] - counts[a])[0]!;
  const to = (Object.keys(counts) as Role[]).find((r) => r !== from)!;
  const late = Object.values(g.s.players)
    .filter((p) => p.role === from)
    .sort((a, b) => b.joinOrder - a.joinOrder)[0]!;
  g.send({ type: 'moveOne', to, now: start + 1000 });
  expect(late.role).toBe(to);
  expect(g.s.log.at(-1)).toMatchObject({ type: 'move', uid: late.uid, from, to });
  expect(membersByRole(g.s)[to]).toBe(counts[to] + 1);
  g.pos(late.uid, to, 0, start + 2000);
  const q = bank.questions.find((q) => q.pool === 'shared')!.id;
  g.answer(late.uid, 1, start + 2000, true, q);
  g.deliver(late.uid, to, 2, start + 2000);
  expect(g.s.log.at(-1)).toMatchObject({ type: 'deliver', uid: late.uid, role: to, kind: 'build' });
  g.tick(start + b.timing.playSec * 1000);
  const sim = simulate(g.s.log, b, 'identity');
  for (const r of Object.keys(counts) as Role[]) expect(sim.final[r]).toBeCloseTo(g.s.pillars[r].h, 2);
});
