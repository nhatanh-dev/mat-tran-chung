import { balance, lastImpactAt, type Balance } from './balance';
import type { QuestionBank } from './questions';
import { byRole, build, initialPillars, EPS, type Counts } from './pillars';
import { pickRole } from './roles';
import { computeResults } from './results';
import { dedupeName, isBlockedName, normalizeName } from './text';
import type { Action, EventBody, GameEvent, HintKey, Input, Phase, Role, Vec } from './types';
import {
  applyImpact,
  distance,
  divideCheck,
  pairLinks,
  requiredFor,
  ringOf,
  selectTargets,
  shieldValue,
  surgeNeed,
  uniformNeed,
  type Guard,
  type Need,
} from './waves';

type Player = {
  uid: string;
  name: string;
  role: Role | null;
  joinOrder: number;
  active: boolean;
  lastSeenAt: number;
  pos: Vec | null;
  posTs: number | null;
  carrying: boolean;
  lastSeq: number;
  lockUntil: number;
  answered: Record<string, number>;
  ring: Role | null;
  toast: { key: HintKey; n: number } | null;
};
export type Context = { b: Balance; bank: QuestionBank; blocked: readonly string[] };
export function createGame(roomCode: string, now: number, b = balance) {
  return {
    roomCode,
    round: 1,
    phase: 'LOBBY' as Phase,
    phaseStartAt: now,
    pausedAt: null as number | null,
    pauseReason: null as 'mc' | 'host_offline' | null,
    pausedTotal: 0,
    players: Object.create(null) as Record<string, Player>,
    rejected: Object.create(null) as Record<string, 'full' | 'name'>,
    joinCount: 0,
    pillars: initialPillars(b),
    wave: null as {
      index: number;
      targets: Role[];
      required: Need;
      support: Counts;
      /** N tại warnAt. */
      N: number;
      /** Đợt "Tổng tấn công": trụ bị dồn đòn (null = chưa dồn). */
      focus: Role | null;
    } | null,
    waveIndex: 0,
    nextSample: 0,
    log: [] as GameEvent[],
    endedEarly: false,
    /** Giờ game RULES lúc MC bấm "Bắt đầu" (null = chưa bấm). */
    countdownT: null as number | null,
    /** Bước màn tổng kết trên máy chiếu (docs/06 mục 6), 0..resultsStepSec.length-1. */
    step: 0,
    hideNames: false,
    results: null as ReturnType<typeof computeResults> | null,
  };
}
export type GameState = ReturnType<typeof createGame>;
export const gameTime = (s: GameState, now: number) =>
  Math.max(0, ((s.pausedAt ?? now) - s.phaseStartAt - s.pausedTotal) / 1000);
export function membersByRole(s: GameState) {
  const counts = byRole(() => 0);
  for (const p of Object.values(s.players)) if (p.active && p.role) counts[p.role]++;
  return counts;
}
const total = (counts: Counts) => Object.values(counts).reduce((a, b) => a + b, 0);
function record(s: GameState, t: number, event: EventBody) {
  s.log.push({ ...event, t, seq: s.log.length + 1 });
}
function sample(s: GameState, t: number) {
  record(s, t, {
    type: 'pillars',
    h: byRole((r) => s.pillars[r].h),
    pending: byRole((r) => s.pillars[r].pending),
  });
}
function setRing(s: GameState, p: Player, r: Role | null, t: number) {
  if (r === p.ring) return;
  if (p.ring) record(s, t, { type: 'ring_exit', uid: p.uid, pillar: p.ring });
  if (r) record(s, t, { type: 'ring_enter', uid: p.uid, pillar: r });
  p.ring = r;
}
function refreshRings(s: GameState, b: Balance, t: number) {
  for (const p of Object.values(s.players))
    setRing(s, p, s.wave && p.active && p.role ? ringOf(p.pos, b) : null, t);
}
function guards(s: GameState): Guard[] {
  const out: Guard[] = [];
  for (const p of Object.values(s.players))
    if (p.ring && p.active && p.role && p.pos)
      out.push({ uid: p.uid, role: p.role, pos: p.pos, ring: p.ring });
  return out;
}
/** Người được tính vào lá chắn từng trụ: mọi người trong vòng, riêng đợt "pairs" chỉ người có cặp. */
function counted(s: GameState, b: Balance) {
  const ids = byRole<string[]>(() => []),
    list = guards(s);
  const rule = s.wave ? b.waves[s.wave.index]!.rule : null;
  const ok =
    rule === 'pairs'
      ? new Set(
          pairLinks(list, b)
            .flat()
            .map((g) => g.uid),
        )
      : null;
  for (const g of list) if (!ok || ok.has(g.uid)) ids[g.ring].push(g.uid);
  return { ids, list };
}
export function waveStatus(s: GameState, b: Balance) {
  const wave = s.wave;
  if (!wave) return [];
  const { ids, list } = counted(s, b),
    rule = b.waves[wave.index]!.rule,
    members = membersByRole(s);
  return wave.targets.map((target) => {
    const required = wave.required[target] ?? 1,
      shield = shieldValue(ids[target].length, wave.support[target], b),
      need = Math.max(0, required - shield);
    const div =
      rule === 'divide'
        ? divideCheck(
            list.filter((g) => g.ring === target).map((g) => g.role),
            members,
            b,
          )
        : null;
    return {
      target,
      inRing: list.filter((g) => g.ring === target).length,
      counted: ids[target].length,
      support: wave.support[target],
      shield,
      required,
      need,
      unity: div?.unity ?? 1,
      roles: div?.roles ?? null,
      closed: need <= 0 && (div?.unity ?? 1) >= 1,
    };
  });
}
function setActive(s: GameState, p: Player, active: boolean, t: number) {
  if (active === p.active) return;
  p.active = active;
  if (s.phase === 'PLAY' && p.role) {
    if (!active) setRing(s, p, null, t);
    record(s, t, { type: active ? 'active' : 'inactive', uid: p.uid, role: p.role });
  }
}
function presence(s: GameState, now: number, t: number, b: Balance) {
  for (const p of Object.values(s.players)) {
    const age = now - p.lastSeenAt;
    setActive(s, p, age <= b.network.playerStaleSec * 1000, t);
    if (s.phase === 'LOBBY' && age > b.network.playerGhostRemoveSec * 1000) delete s.players[p.uid];
  }
}
function phase(s: GameState, next: Phase, now: number) {
  s.phase = next;
  s.phaseStartAt = now;
  s.pausedAt = null;
  s.pauseReason = null;
  s.pausedTotal = 0;
  s.countdownT = null;
  s.step = 0;
}
function finish(
  s: GameState,
  t: number,
  early: boolean,
  b: Balance,
  now = s.phaseStartAt + s.pausedTotal + t * 1000,
) {
  s.wave = null;
  refreshRings(s, b, t);
  if (s.log.at(-1)?.type !== 'pillars' || s.log.at(-1)?.t !== t) sample(s, t);
  s.endedEarly = early;
  s.results = computeResults(s.log, s.players, early, b);
  phase(s, 'RESULTS', now);
}
function milestone(s: GameState, b: Balance) {
  const wave = b.waves[s.waveIndex];
  const next = !wave
    ? Infinity
    : !s.wave
      ? wave.warnAt
      : wave.rule === 'surge' && !s.wave.focus
        ? wave.impactAt - b.waveRules.surgeBeforeSec
        : wave.impactAt;
  return Math.min(s.nextSample, next, b.timing.playSec);
}
function step(s: GameState, t: number, b: Balance) {
  const wave = b.waves[s.waveIndex];
  if (wave && !s.wave && wave.warnAt === t) {
    const N = total(membersByRole(s));
    const targets = selectTargets(s.pillars, wave, b),
      required = uniformNeed(targets, requiredFor(N, wave, targets.length, b));
    s.wave = { index: s.waveIndex, targets, required, support: byRole(() => 0), N, focus: null };
    record(s, t, { type: 'wave_warn', wave: wave.id, N, targets, required });
    refreshRings(s, b, t);
  }
  if (
    wave &&
    s.wave &&
    wave.rule === 'surge' &&
    !s.wave.focus &&
    wave.impactAt - b.waveRules.surgeBeforeSec === t
  ) {
    const ratio = Object.fromEntries(waveStatus(s, b).map((w) => [w.target, w.shield / w.required]));
    const { focus, required } = surgeNeed(s.wave.targets, ratio, s.wave.N, b);
    s.wave.focus = focus;
    s.wave.required = required;
    record(s, t, { type: 'wave_surge', wave: wave.id, focus, required });
  }
  if (wave && s.wave && wave.impactAt === t) {
    const status = waveStatus(s, b);
    const hits = applyImpact(
      s.pillars,
      s.wave.targets,
      wave,
      s.wave.required,
      counted(s, b).ids,
      s.wave.support,
      membersByRole(s),
      b,
      Object.fromEntries(status.map((w) => [w.target, w.unity])),
    );
    for (const w of status) {
      const miss = Object.entries(w.roles ?? {}).flatMap(([r, v]) => (v.in < v.need ? [r as Role] : []));
      if (miss.length && hits[w.target]) hits[w.target]!.missing = miss;
    }
    record(s, t, { type: 'wave_impact', wave: wave.id, hits });
    s.wave = null;
    s.waveIndex++;
    refreshRings(s, b, t);
  }
  if (s.nextSample === t) {
    sample(s, t);
    s.nextSample += b.results.counterfactualSampleEverySec;
  }
  if (t === b.timing.playSec) finish(s, t, false, b);
}
function advance(s: GameState, now: number, b: Balance) {
  const t = Math.min(gameTime(s, now), b.timing.playSec);
  let due = milestone(s, b);
  while (s.phase === 'PLAY' && due <= t) {
    const at = s.phaseStartAt + s.pausedTotal + due * 1000;
    presence(s, at, due, b);
    if (s.wave) refreshRings(s, b, due);
    step(s, due, b);
    due = milestone(s, b);
  }
  if (s.phase === 'PLAY') {
    presence(s, now, t, b);
    if (s.wave) refreshRings(s, b, t);
  }
}
function join(s: GameState, i: Extract<Input, { type: 'join' }>, ctx: Context) {
  const existing = s.players[i.uid],
    t = gameTime(s, i.now);
  if (existing) {
    existing.lastSeenAt = Math.max(existing.lastSeenAt, i.now);
    setActive(s, existing, true, t);
    return;
  }
  const players = Object.values(s.players),
    { b } = ctx;
  const { maxPlayers, nameMaxGraphemes: g, nameMaxCodeUnits: u } = b.roles;
  if (players.length >= maxPlayers) {
    s.rejected[i.uid] = 'full';
    return;
  }
  const name = normalizeName(i.name, g, u);
  if (!name || isBlockedName(name, ctx.blocked)) {
    s.rejected[i.uid] = 'name';
    return;
  }
  delete s.rejected[i.uid];
  const eligible =
    s.phase === 'LOBBY' || s.phase === 'RULES' || (s.phase === 'PLAY' && t < b.timing.lateJoinCutoffSec);
  const role = eligible ? pickRole(membersByRole(s), b) : null;
  s.players[i.uid] = {
    uid: i.uid,
    name: dedupeName(
      name,
      players.map((p) => p.name),
      g,
      u,
    ),
    role,
    joinOrder: ++s.joinCount,
    active: true,
    lastSeenAt: i.now,
    pos: null,
    posTs: null,
    carrying: false,
    lastSeq: 0,
    lockUntil: 0,
    answered: {},
    ring: null,
    toast: null,
  };
  if (role && s.phase === 'PLAY') record(s, t, { type: 'join', uid: i.uid, role });
}
function toast(p: Player, key: HintKey) {
  p.toast = { key, n: (p.toast?.n ?? 0) + 1 };
}
function action(s: GameState, p: Player, a: Action, t: number, ctx: Context) {
  const role = p.role,
    { b } = ctx;
  // Không chặn khi tạm dừng: hành động gửi ngay trước lúc dừng vẫn phải được tính (seq đã tiêu).
  // Khóa thẻ câu hỏi lúc tạm dừng là việc của máy người chơi (D10).
  if (!role || s.phase !== 'PLAY' || a.round !== s.round || t >= lastImpactAt(b)) return;
  if (a.type === 'answer') {
    const q = ctx.bank.questions.find((q) => q.id === a.qid);
    if (!q || (q.pool !== 'shared' && q.pool !== role)) return;
    const correct = a.choice === q.answer,
      firstCorrect = correct && p.answered[q.id] !== 1;
    if (correct && (firstCorrect || !b.answers.threadOnlyOnFirstCorrectPerQuestion)) p.carrying = true;
    if (!correct) p.lockUntil = t + b.answers.wrongLockMs / 1000;
    p.answered[q.id] = correct || p.answered[q.id] === 1 ? 1 : 0;
    record(s, t, {
      type: 'answer',
      uid: p.uid,
      qid: q.id,
      choiceOriginalIndex: a.choice,
      correct,
      firstCorrect,
    });
  }
  if (a.type !== 'deliver' || !p.carrying) return;
  const r = a.pillar;
  if (!p.pos || distance(p.pos, b.map.pillars[r]) > b.map.deliverRadius + b.network.deliverDistanceTolerance)
    return toast(p, 'hint.closer');
  if (role === r) {
    const applied = build(s.pillars, r, membersByRole(s), b);
    if (applied === 'pending') toast(p, s.pillars[r].h >= b.pillars.max - EPS ? 'hint.full' : 'hint.atCap');
    if (applied === 'none') toast(p, 'hint.pendingFull');
    record(s, t, { type: 'deliver', uid: p.uid, role, pillar: r, kind: 'build', applied });
  } else if (s.wave?.targets.includes(r)) {
    s.wave.support[r]++;
    record(s, t, { type: 'deliver', uid: p.uid, role, pillar: r, kind: 'support', applied: 'none' });
  } else return toast(p, r === 'dan_toc' ? 'hint.onlyDanToc' : 'hint.wrongPillar');
  p.carrying = false;
}
function moveOne(s: GameState, to: Role, t: number) {
  const members = membersByRole(s);
  const from = (Object.keys(members) as Role[])
    .filter((r) => r !== to && members[r] > 0)
    .sort((a, b) => members[b] - members[a])[0];
  if (!from) return;
  const p = Object.values(s.players)
    .filter((p) => p.active && p.role === from)
    .sort((a, b) => b.joinOrder - a.joinOrder)[0]!;
  setRing(s, p, null, t);
  p.role = to;
  record(s, t, { type: 'move', uid: p.uid, from, to });
}
export function hostReduce(s: GameState, i: Input, ctx: Context): GameEvent[] {
  const start = s.log.length,
    { b } = ctx,
    now = i.now;
  if (i.type === 'pos') {
    const p = s.players[i.uid];
    if (p && (p.posTs === null || i.ts > p.posTs)) {
      p.lastSeenAt = Math.max(p.lastSeenAt, i.ts);
      p.posTs = i.ts;
      if (s.pausedAt === null) p.pos = { x: i.x, z: i.z };
    }
    return [];
  }
  if (s.phase === 'PLAY' && s.pausedAt === null && (i.type === 'tick' || milestone(s, b) <= gameTime(s, now)))
    advance(s, now, b);
  const t = gameTime(s, now);
  switch (i.type) {
    case 'join':
      join(s, i, ctx);
      break;
    case 'action': {
      const p = s.players[i.uid];
      if (p && i.seq > p.lastSeq) {
        p.lastSeq = i.seq;
        action(s, p, i.action, t, ctx);
      }
      break;
    }
    case 'pause':
      if (s.pausedAt === null && ['RULES', 'PLAY', 'RESULTS'].includes(s.phase)) {
        s.pausedAt = now;
        s.pauseReason = i.reason;
        if (s.phase === 'PLAY') record(s, t, { type: 'pause', reason: i.reason });
      }
      break;
    case 'resume':
      if (s.pausedAt !== null) {
        const reason = s.pauseReason!;
        s.pausedTotal += now - s.pausedAt;
        s.pausedAt = null;
        s.pauseReason = null;
        if (s.phase === 'PLAY') record(s, t, { type: 'resume', reason });
      }
      break;
    case 'startRules':
      if (s.phase === 'LOBBY') presence(s, now, t, b);
      if (s.phase === 'LOBBY' && (i.force || total(membersByRole(s)) >= b.roles.minPlayersToStart))
        phase(s, 'RULES', now);
      break;
    case 'startPlay':
      if (s.phase === 'RULES' && s.countdownT === null && s.pausedAt === null) s.countdownT = t;
      break;
    case 'tick':
      if (s.pausedAt !== null) break;
      if (s.phase === 'RULES' && s.countdownT !== null && t >= s.countdownT + b.timing.countdownSec) {
        const at = s.countdownT + b.timing.countdownSec,
          start = s.phaseStartAt + s.pausedTotal + at * 1000;
        presence(s, start, at, b);
        phase(s, 'PLAY', start);
        s.pillars = initialPillars(b);
        for (const p of Object.values(s.players))
          if (p.role) {
            record(s, 0, { type: 'join', uid: p.uid, role: p.role });
            if (!p.active) record(s, 0, { type: 'inactive', uid: p.uid, role: p.role });
          }
        advance(s, now, b);
      } else if (s.phase !== 'PLAY') presence(s, now, t, b);
      break;
    case 'endEarly':
      if (s.phase === 'PLAY') finish(s, t, true, b, now);
      break;
    case 'next':
      if (s.phase === 'RESULTS') {
        if (s.step < b.timing.resultsStepSec.length - 1) s.step++;
        else phase(s, 'DEBRIEF', now);
      }
      break;
    case 'prev':
      if (s.phase === 'RESULTS' && s.step > 0) s.step--;
      break;
    case 'rename': {
      const p = s.players[i.uid],
        { nameMaxGraphemes: g, nameMaxCodeUnits: u } = b.roles,
        name = normalizeName(i.name, g, u);
      if (p && name) {
        const others = Object.values(s.players)
          .filter((o) => o !== p)
          .map((o) => o.name);
        p.name = dedupeName(name, others, g, u);
      }
      break;
    }
    case 'hideNames':
      s.hideNames = i.on;
      break;
    case 'moveOne':
      if (s.phase === 'PLAY') moveOne(s, i.to, t);
      break;
    case 'newRound':
      if (s.phase === 'DEBRIEF') {
        presence(s, now, t, b);
        const remaining = Object.values(s.players)
          .filter((p) => p.active)
          .sort((a, b) => a.joinOrder - b.joinOrder);
        Object.assign(s, createGame(s.roomCode, now, b), { round: s.round + 1, hideNames: s.hideNames });
        for (const p of remaining) {
          join(s, { type: 'join', uid: p.uid, name: p.name, now }, ctx);
          s.players[p.uid]!.lastSeq = p.lastSeq;
          s.players[p.uid]!.lastSeenAt = p.lastSeenAt;
        }
      }
      break;
  }
  return s.log.slice(start);
}
