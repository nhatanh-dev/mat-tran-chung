import { balance } from '../../src/engine/balance';
import {
  createQueue,
  nextQuestion,
  onAnswered,
  onClosed,
  questionBank,
  queueSeed,
  type Queue,
  type Question,
} from '../../src/engine/questions';
import { createGame, hostReduce, type GameState } from '../../src/engine/reducer';
import { rngFrom } from '../../src/engine/rng';
import type { Action, Role, Vec } from '../../src/engine/types';
import { distance, interleaveSlots, pickGuards, pickGuardTarget, shiftToFocus } from '../../src/engine/waves';

export const strategies = ['selfish', 'balanced', 'allSupport', 'noDanToc', 'random'] as const;
export type Strategy = (typeof strategies)[number];
const stepMs = 200;
type Bot = {
  uid: string;
  role: Role;
  pos: Vec;
  queue: Queue;
  card: Question | null;
  ready: number;
  seq: number;
  guard: Role | null;
  /** Góc chỗ đứng trong vòng (balanced/noDanToc); null = đi thẳng vào mép vòng gần nhất. */
  slot: number | null;
  idleUntil: number;
};
function nearest<T extends Vec>(pos: Vec, options: T[]) {
  return options.reduce((a, b) => (distance(pos, b) < distance(pos, a) ? b : a));
}
function walk(bot: Bot, dest: Vec, radius: number, speed: number) {
  const d = distance(bot.pos, dest);
  if (d > radius) {
    const step = Math.min((speed * stepMs) / 1000, d) / d;
    bot.pos = { x: bot.pos.x + (dest.x - bot.pos.x) * step, z: bot.pos.z + (dest.z - bot.pos.z) * step };
  }
  return distance(bot.pos, dest) <= radius;
}
export function botGame(
  strategy: Strategy,
  n: number,
  accuracy: number,
  seed: string,
  b = balance,
  onTick?: (t: number, s: GameState) => void,
): GameState {
  const rand = rngFrom(seed),
    ctx = { b, bank: questionBank, blocked: [] };
  const s = createGame(seed, 0, b),
    bots: Bot[] = [];
  const centers = b.map.pillars,
    lamps = new Map(
      b.roles.order.map((r) => [r, b.map.lamps.filter((l) => l.pool === 'shared' || l.pool === r)]),
    );
  const start = b.timing.countdownSec * 1000;
  function position(bot: Bot, now: number) {
    hostReduce(s, { type: 'pos', uid: bot.uid, ...bot.pos, ts: now, now }, ctx);
  }
  for (let i = 0; i < n; i++) {
    const uid = String(i);
    hostReduce(s, { type: 'join', uid, name: 'Bot ' + uid, now: 0 }, ctx);
    const role = s.players[uid]!.role!,
      angle = rand() * Math.PI * 2;
    const bot: Bot = {
      uid,
      role,
      pos: {
        x: centers[role].x + Math.cos(angle) * b.map.spawnRadiusAroundOwnPillar,
        z: centers[role].z + Math.sin(angle) * b.map.spawnRadiusAroundOwnPillar,
      },
      card: null,
      seq: 0,
      ready: 0,
      guard: null,
      slot: null,
      idleUntil: 0,
      queue: createQueue(questionBank, role, queueSeed(seed, s.round, uid)),
    };
    bots.push(bot);
    position(bot, start);
  }
  hostReduce(s, { type: 'startRules', now: 0, force: true }, ctx);
  hostReduce(s, { type: 'startPlay', now: 0 }, ctx);
  hostReduce(s, { type: 'tick', now: start }, ctx);
  let priorWave = -1,
    priorFocus: Role | null = null;
  const model = b.botTargets.humanModel;
  for (let ms = stepMs; ms <= b.timing.playSec * 1000; ms += stepMs) {
    const now = start + ms,
      t = ms / 1000,
      wave = s.wave;
    const warning = wave;
    const actions: { uid: string; seq: number; action: Action }[] = [];
    const smart = strategy === 'balanced' || strategy === 'noDanToc';
    if (warning?.focus && warning.focus !== priorFocus && smart) {
      shiftToFocus(bots, warning.focus, warning.required);
      interleaveSlots(bots, b.roles.order);
    }
    priorFocus = warning?.focus ?? null;
    if (priorWave !== (warning?.index ?? -1)) {
      priorWave = warning?.index ?? -1;
      for (const bot of bots) {
        bot.guard = null;
        bot.slot = null;
      }
      if (warning) {
        if (strategy === 'balanced' || strategy === 'noDanToc') {
          // Khoảng alarmGuardShare số người ra vòng, chia theo required (pickGuardTarget).
          const assigned = new Map<Role, number>(),
            chosen = pickGuards(bots, model.alarmGuardShare, rand);
          for (const bot of bots) {
            if (!chosen.has(bot)) continue;
            bot.guard = pickGuardTarget(bot.pos, warning.targets, warning.required, assigned, b);
            assigned.set(bot.guard, (assigned.get(bot.guard) ?? 0) + 1);
          }
          interleaveSlots(bots, b.roles.order);
        } else if (strategy !== 'selfish')
          for (const bot of bots) {
            if (strategy === 'random' && rand() < 0.5) continue;
            bot.guard =
              strategy === 'random'
                ? warning.targets[Math.floor(rand() * warning.targets.length)]!
                : warning.targets.reduce((a, c) =>
                    distance(bot.pos, centers[c]) < distance(bot.pos, centers[a]) ? c : a,
                  );
          }
      }
    }
    for (const bot of bots) {
      const p = s.players[bot.uid]!;
      let act: Action | null = null;
      const home = centers[bot.role],
        neglect = strategy === 'noDanToc' && bot.role === 'dan_toc';
      const other =
        warning && t < b.waves[warning.index]!.impactAt ? warning.targets.filter((r) => r !== bot.role) : [];
      const closest = other.length
        ? other.reduce((a, c) => (distance(bot.pos, centers[c]) < distance(bot.pos, centers[a]) ? c : a))
        : null;
      let delivery: Role | null = p.carrying && !neglect ? bot.role : null;
      if (
        p.carrying &&
        closest &&
        strategy !== 'selfish' &&
        (neglect ||
          strategy === 'allSupport' ||
          (strategy === 'random'
            ? bot.guard === closest
            : distance(bot.pos, centers[closest]) < distance(bot.pos, home)))
      )
        delivery = closest;
      // Đợt dồn đòn: balanced chi viện trụ bị dồn trước (trừ khi đó là trụ của mình).
      if (
        p.carrying &&
        smart &&
        !neglect &&
        warning?.focus &&
        closest &&
        warning.focus !== bot.role &&
        (!bot.guard || bot.guard === warning.focus)
      )
        delivery = warning.focus;
      if (bot.guard && delivery === bot.role && strategy !== 'allSupport') delivery = null;
      // balanced/noDanToc: đang mở thẻ thì trả lời xong mới ra vòng; chiến lược khác bỏ thẻ ngay.
      const finishing = !!bot.guard && !!bot.card && (strategy === 'balanced' || strategy === 'noDanToc');
      if (bot.guard && bot.card && !finishing) {
        onClosed(bot.queue, bot.card.id);
        bot.card = null;
      }
      if (delivery) {
        if (walk(bot, centers[delivery], b.map.deliverRadius, b.movement.speed))
          act = { type: 'deliver', round: s.round, pillar: delivery };
      } else if (bot.guard && !finishing) {
        const c = centers[bot.guard],
          d = distance(bot.pos, c),
          mid = (b.map.ringInner + b.map.ringOuter) / 2;
        if (bot.slot !== null)
          walk(
            bot,
            { x: c.x + mid * Math.cos(bot.slot), z: c.z + mid * Math.sin(bot.slot) },
            0.2,
            b.movement.speed,
          );
        else if (d < b.map.ringInner || d > b.map.ringOuter) {
          const radius = (b.map.ringInner + b.map.ringOuter) / 2;
          const dest = {
            x: c.x + radius * (d ? (bot.pos.x - c.x) / d : 1),
            z: c.z + radius * (d ? (bot.pos.z - c.z) / d : 0),
          };
          walk(bot, dest, 0, b.movement.speed);
        }
      } else if (!p.carrying && t >= bot.idleUntil && t >= p.lockUntil) {
        if (bot.card) {
          if (t >= bot.ready) {
            const q = bot.card,
              correct = rand() < accuracy;
            const count =
              q.type === 'forces'
                ? questionBank.forceOptions.length
                : q.type === 'single'
                  ? q.options.length
                  : 2;
            const choice = correct ? q.answer : (q.answer + 1 + Math.floor(rand() * (count - 1))) % count;
            act = { type: 'answer', round: s.round, qid: q.id, choice };
            onAnswered(bot.queue, q.id, correct);
            bot.card = null;
            if (!correct && rand() < model.idleChancePerCycle)
              bot.idleUntil = t + b.answers.wrongLockMs / 1000 + model.idleSec;
          }
        } else {
          const lamp = nearest(bot.pos, lamps.get(bot.role)!);
          if (walk(bot, lamp, b.map.lampRadius, b.movement.speed)) {
            const topic = warning && b.answers.warningTopicPreference ? b.waves[warning.index]!.topic : null;
            bot.card = nextQuestion(bot.queue, questionBank, topic);
            bot.ready = t + model.answerSecMin + rand() * (model.answerSecMax - model.answerSecMin);
          }
        }
      }
      position(bot, now);
      if (act) actions.push({ uid: bot.uid, seq: ++bot.seq, action: act });
    }
    for (const action of actions) {
      hostReduce(s, { type: 'action', ...action, now }, ctx);
      if (
        action.action.type === 'deliver' &&
        !s.players[action.uid]!.carrying &&
        rand() < model.idleChancePerCycle
      ) {
        bots[Number(action.uid)]!.idleUntil = t + model.idleSec;
      }
    }
    hostReduce(s, { type: 'tick', now }, ctx);
    onTick?.(t, s);
  }
  return s;
}
