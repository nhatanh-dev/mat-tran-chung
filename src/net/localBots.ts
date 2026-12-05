import type { Balance } from '../engine/balance';
import { lampCheck, spawnPoint } from '../engine/client';
import {
  createQueue,
  nextQuestion,
  onAnswered,
  queueSeed,
  type Question,
  type QuestionBank,
  type Queue,
} from '../engine/questions';
import { rngFrom } from '../engine/rng';
import type { Role, Vec } from '../engine/types';
import { distance, pickGuardTarget } from '../engine/waves';
import { stateTime } from './hostLoop';
import type { ClientTransport, PosMsg, PState, PublicState } from './types';

// Tên mẫu cho bot (dữ liệu người chơi giả, không phải chữ giao diện).
export const BOT_NAMES =
  'Lan Minh Hùng Thảo Quân Mai Tuấn Hà Phúc Ngọc Khoa Linh Duy Trang Bảo Vy Nam Hương Long Yến Đạt My Sơn Châu Hiếu Nhi Toàn Uyên Khánh Vân Tâm Hòa Thư Kiên Lộc An Hải Diệp Quyên Tín'.split(
    ' ',
  );

type Bot = {
  net: ClientTransport;
  rand: () => number;
  pos: Vec & { ry: number };
  a: PosMsg['a'];
  ps: PState | null;
  queue: Queue | null;
  queueKey: string;
  card: Question | null;
  readyAt: number;
  idleUntil: number;
  deliverAt: number;
  seq: number;
  guard: Role | null;
  sent: { x: number; z: number; a: number; at: number };
  spawned: string;
  /** Lệch riêng quanh tâm đèn để bot không chồng lên nhau. */
  jitter: Vec;
};

/**
 * Bot cục bộ cho bản chơi một máy (M2): mỗi bot là một client của mạng giả, chỉ biết đúng những gì
 * máy người chơi biết (state công khai + pstate của mình). Chiến lược gần "balanced" của tools/sim.
 */
export class LocalBots {
  readonly bots: Bot[] = [];
  private st: PublicState | null = null;
  private waveSeen = -1;

  constructor(
    private make: (uid: string) => ClientTransport,
    private b: Balance,
    private bank: QuestionBank,
    private room: string,
    private accuracy = 0.7,
  ) {}

  add(count: number) {
    for (let i = 0; i < count; i++) {
      const uid = `bot${String(this.bots.length + 1).padStart(2, '0')}`;
      const net = this.make(uid);
      const bot: Bot = {
        net,
        rand: rngFrom(uid),
        pos: { x: 0, z: 0, ry: 0 },
        a: 0,
        ps: null,
        queue: null,
        queueKey: '',
        card: null,
        readyAt: 0,
        idleUntil: 0,
        deliverAt: 0,
        seq: 0,
        guard: null,
        sent: { x: NaN, z: 0, a: 0, at: -Infinity },
        spawned: '',
        jitter: { x: 0, z: 0 },
      };
      const a = bot.rand() * Math.PI * 2,
        r = bot.rand() * this.b.map.lampRadius * 0.6;
      bot.jitter = { x: Math.cos(a) * r, z: Math.sin(a) * r };
      if (!this.bots.length) net.onState((s) => (this.st = s));
      net.onPState((p) => (bot.ps = p));
      this.bots.push(bot);
      net.join(BOT_NAMES[this.bots.length - 1] ?? uid);
    }
  }

  /** Gọi đều đặn (vd. 20 Hz). dt tính bằng giây. */
  step(dt: number) {
    const st = this.st,
      b = this.b;
    if (!st) return;
    const now = this.bots[0]?.net.serverNow() ?? 0,
      t = stateTime(st, now);
    if ((st.wave?.index ?? -1) !== this.waveSeen) this.assignGuards(st);
    for (const bot of this.bots) {
      const ps = bot.ps,
        role = ps?.role;
      if (!ps || !role) continue;
      const key = `${st.round}:${st.phase === 'LOBBY' ? 'L' : 'P'}`;
      if (bot.spawned !== key) {
        bot.spawned = key;
        Object.assign(bot.pos, spawnPoint(role, bot.net.uid, st.round, b));
        bot.card = null;
      }
      let dest: Vec | null = null;
      bot.a = 0;
      if (st.phase === 'PLAY' && st.pausedAt === null) dest = this.think(bot, ps, role, st, t);
      if (dest) {
        const d = distance(bot.pos, dest),
          s = Math.min(d, b.movement.speed * dt);
        if (d > 0.05) {
          bot.pos.x += ((dest.x - bot.pos.x) / d) * s;
          bot.pos.z += ((dest.z - bot.pos.z) / d) * s;
          bot.pos.ry = Math.atan2(dest.x - bot.pos.x, dest.z - bot.pos.z);
          if (bot.a === 0) bot.a = 1;
        }
      }
      if (ps.carrying) bot.a = 3;
      this.send(bot, now);
    }
  }

  /** Bot "balanced" (tools/sim): khoảng alarmGuardShare số người ra vòng, chia đều theo required. */
  private assignGuards(st: PublicState) {
    this.waveSeen = st.wave?.index ?? -1;
    for (const bot of this.bots) bot.guard = null;
    const wave = st.wave;
    if (!wave) return;
    const count = new Map<Role, number>(),
      share = this.b.botTargets.humanModel.alarmGuardShare;
    for (const bot of this.bots) {
      if (!bot.ps?.role || bot.rand() >= share) continue;
      bot.guard = pickGuardTarget(bot.pos, wave.targets, wave.required, count, this.b);
      count.set(bot.guard, (count.get(bot.guard) ?? 0) + 1);
    }
  }

  private think(bot: Bot, ps: PState, role: Role, st: PublicState, t: number): Vec | null {
    const b = this.b,
      m = b.map;
    const qkey = `${st.round}:${role}`;
    if (bot.queueKey !== qkey) {
      bot.queueKey = qkey;
      bot.queue = createQueue(this.bank, role, queueSeed(this.room, st.round, bot.net.uid), ps.answered);
    }
    // Đang mở thẻ thì trả lời xong mới đi; cầm chỉ thì chi viện trụ mình bảo vệ (nếu không phải trụ mình).
    if (bot.guard && !bot.card && !(ps.carrying && bot.guard !== role)) {
      const c = m.pillars[bot.guard],
        d = distance(bot.pos, c),
        r = (m.ringInner + m.ringOuter) / 2;
      if (Math.abs(d - r) < 0.6) {
        bot.pos.ry = Math.atan2(c.x - bot.pos.x, c.z - bot.pos.z);
        return null;
      }
      return { x: c.x + ((bot.pos.x - c.x) / (d || 1)) * r, z: c.z + ((bot.pos.z - c.z) / (d || 1)) * r };
    }
    if (ps.carrying) {
      bot.card = null;
      let to: Role = bot.guard ?? role;
      const other = st.wave?.targets.filter((r) => r !== role) ?? [];
      if (!bot.guard)
        for (const r of other) if (distance(bot.pos, m.pillars[r]) < distance(bot.pos, m.pillars[to])) to = r;
      const c = m.pillars[to];
      if (distance(bot.pos, c) <= m.deliverRadius - 0.3) {
        if (t >= bot.deliverAt) {
          bot.deliverAt = t + 1;
          bot.net.sendAction(++bot.seq, { type: 'deliver', round: st.round, pillar: to });
        }
        return null;
      }
      return c;
    }
    if (t < ps.lockUntil || t < bot.idleUntil) return null;
    const queue = bot.queue!;
    const lamps = m.lamps.filter((l) => l.pool === 'shared' || l.pool === role);
    const lamp = lamps.reduce((x, y) => (distance(bot.pos, y) < distance(bot.pos, x) ? y : x));
    if (distance(bot.pos, lamp) > m.lampRadius * 0.8)
      return { x: lamp.x + bot.jitter.x, z: lamp.z + bot.jitter.z };
    const allDone = !queue.order.length;
    if (lampCheck({ role, carrying: false, lockUntil: ps.lockUntil, allDone }, lamp, t) !== 'open') {
      return allDone ? m.pillars[role] : null;
    }
    if (!bot.card) {
      const wave = st.wave && b.answers.warningTopicPreference ? b.waves[st.wave.index]!.topic : null;
      bot.card = nextQuestion(queue, this.bank, wave);
      const hm = b.botTargets.humanModel;
      bot.readyAt = t + hm.answerSecMin + bot.rand() * (hm.answerSecMax - hm.answerSecMin);
    }
    bot.a = 2;
    if (t >= bot.readyAt && bot.card) {
      const q = bot.card,
        correct = bot.rand() < this.accuracy;
      const count = q.type === 'forces' ? 3 : q.type === 'single' ? q.options.length : 2;
      const choice = correct ? q.answer : (q.answer + 1 + Math.floor(bot.rand() * (count - 1))) % count;
      bot.net.sendAction(++bot.seq, { type: 'answer', round: st.round, qid: q.id, choice });
      onAnswered(queue, q.id, correct);
      bot.card = null;
      const hm = b.botTargets.humanModel;
      if (!correct && bot.rand() < hm.idleChancePerCycle)
        bot.idleUntil = t + b.answers.wrongLockMs / 1000 + hm.idleSec;
    }
    return null;
  }

  private send(bot: Bot, now: number) {
    const n = this.b.network,
      moved = Math.hypot(bot.pos.x - bot.sent.x, bot.pos.z - bot.sent.z);
    const due = now - bot.sent.at >= 1000 / n.posHz && (moved >= n.posMinMove || bot.a !== bot.sent.a);
    if (!due && now - bot.sent.at < n.heartbeatSec * 1000) return;
    const q = (v: number) => Math.round(v / n.posQuantize) * n.posQuantize;
    bot.net.sendPos({
      x: q(bot.pos.x),
      z: q(bot.pos.z),
      ry: bot.pos.ry,
      a: bot.a,
      ts: now,
      r: bot.ps?.role ?? undefined,
    });
    bot.sent = { x: bot.pos.x, z: bot.pos.z, a: bot.a, at: now };
  }
}
