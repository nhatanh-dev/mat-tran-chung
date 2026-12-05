import { byRole, cap } from '../engine/pillars';
import {
  createGame,
  hostReduce,
  membersByRole,
  waveStatus,
  type Context,
  type GameState,
} from '../engine/reducer';
import type { GameEvent, Input } from '../engine/types';
import type { Balance } from '../engine/balance';
import type { HostBatch, HostTransport, PosMsg, PState, PublicState, Snapshot, WaveRowState } from './types';

type Command = Extract<
  Input,
  {
    type:
      | 'startRules'
      | 'startPlay'
      | 'endEarly'
      | 'next'
      | 'prev'
      | 'newRound'
      | 'pause'
      | 'resume'
      | 'rename'
      | 'hideNames'
      | 'moveOne';
  }
>;
type Cmd<T extends Command['type']> = Omit<Extract<Command, { type: T }>, 'now'>;
const TIMED = ['RULES', 'PLAY', 'RESULTS'];

/**
 * Vòng lặp máy MC (docs/05 mục 5), không phụ thuộc kiểu mạng: gom vị trí, roster, hành động,
 * chạy hostReduce rồi ghi một lô: state (theo stateHz), pstate (khi đổi), log mới, kết quả,
 * snapshot (mỗi snapshotEverySec và luôn kèm khi pstate đổi, để lastSeq đã xác nhận không bao giờ
 * mới hơn snapshot, docs/05 mục 6.5).
 */
export class HostLoop {
  readonly s: GameState;
  private joins: Input[] = [];
  private actions: Extract<Input, { type: 'action' }>[] = [];
  private commands: Command[] = [];
  private pos = new Map<string, PosMsg>();
  /** Gói vị trí mới nhất của từng người (hướng, tư thế) cho cảnh 3D máy chiếu; không dùng cho luật. */
  readonly seen = new Map<string, PosMsg>();
  private sentP = new Map<string, string>();
  private lastState = -Infinity;
  private lastSnap = -Infinity;
  private lastPhase = '';
  private lastWave = '';
  private lastRound = 0;
  private namesSent = '';
  private logSent = 0;
  private resultsSent = false;
  private lastImpact: PublicState['lastImpact'] = null;

  constructor(
    private net: HostTransport,
    private ctx: Context,
    roomCode: string,
    restored?: GameState,
  ) {
    this.s = restored ?? createGame(roomCode, net.serverNow(), ctx.b);
    // Sau khôi phục: log đã có trên mạng tới logLen; phát lại toàn bộ pstate/state.
    this.logSent = this.s.log.length;
    this.lastRound = this.s.round;
    this.resultsSent = !!this.s.results;
    net.onRoster((uid, name) => this.joins.push({ type: 'join', uid, name, now: 0 }));
    net.onPos((uid, p) => {
      const old = this.pos.get(uid);
      if (!old || p.ts > old.ts) this.pos.set(uid, p);
      const last = this.seen.get(uid);
      if (!last || p.ts > last.ts) this.seen.set(uid, p);
    });
    net.onAction((uid, seq, action) => this.actions.push({ type: 'action', uid, seq, action, now: 0 }));
  }

  command<T extends Command['type']>(c: Cmd<T> & { type: T }) {
    this.commands.push({ ...c, now: 0 } as Command);
  }

  private run(i: Input) {
    for (const e of hostReduce(this.s, i, this.ctx))
      if (e.type === 'wave_impact')
        this.lastImpact = {
          wave: e.wave,
          t: e.t,
          dmg: Object.fromEntries(Object.entries(e.hits).map(([r, h]) => [r, h.dmg])),
          miss: Object.fromEntries(
            Object.entries(e.hits).flatMap(([r, h]) => (h.missing ? [[r, h.missing]] : [])),
          ),
        };
  }

  /**
   * Máy MC vắng mặt từ `since` tới giờ (tải lại trang E03, hoặc mất mạng E04): coi như đã tạm dừng
   * trong lúc đó (pause host_offline + resume), và dời mốc "thấy lần cuối" của người chơi đúng bằng
   * thời gian vắng để không ai bị coi là rời phòng chỉ vì máy MC không nghe được.
   */
  recoverFrom(since: number) {
    const now = this.net.serverNow(),
      s = this.s;
    if (s.pausedAt === null && TIMED.includes(s.phase)) {
      this.run({ type: 'pause', reason: 'host_offline', now: since });
      this.run({ type: 'resume', now });
    }
    for (const p of Object.values(s.players)) p.lastSeenAt += now - since;
  }

  /** Mất kết nối Firebase: tạm dừng ngầm (docs/03 mục 2). Không đè lên tạm dừng của MC. */
  offline() {
    if (this.s.pausedAt === null)
      this.run({ type: 'pause', reason: 'host_offline', now: this.net.serverNow() });
  }
  online() {
    const s = this.s;
    if (s.pausedAt === null || s.pauseReason !== 'host_offline') return;
    const gap = this.net.serverNow() - s.pausedAt;
    this.run({ type: 'resume', now: this.net.serverNow() });
    for (const p of Object.values(s.players)) p.lastSeenAt += gap;
  }

  step() {
    const now = this.net.serverNow();
    for (const [uid, p] of this.pos) this.run({ type: 'pos', uid, x: p.x, z: p.z, ts: p.ts, now });
    this.pos.clear();
    // Vào phòng theo thứ tự nhận (A09); hành động theo (uid, seq) (docs/05 mục 5).
    for (const i of this.joins.splice(0)) this.run({ ...i, now });
    for (const i of this.actions
      .splice(0)
      .sort((a, b) => (a.uid < b.uid ? -1 : a.uid > b.uid ? 1 : a.seq - b.seq)))
      this.run({ ...i, now });
    for (const i of this.commands.splice(0)) this.run({ ...i, now });
    this.run({ type: 'tick', now });
    this.publish(now);
  }

  private publish(now: number) {
    const { s, ctx } = this,
      batch: HostBatch = {};
    if (s.phase === 'LOBBY') this.lastImpact = null;
    const waveKey = s.wave ? `${s.wave.index}:${s.wave.focus}` : '';
    if (
      now - this.lastState >= 1000 / ctx.b.network.stateHz ||
      s.phase !== this.lastPhase ||
      waveKey !== this.lastWave
    ) {
      batch.state = publicState(s, ctx, now, this.lastImpact);
      this.lastState = now;
      this.lastWave = waveKey;
    }
    const pstate: Record<string, PState> = {};
    const put = (uid: string, ps: PState) => {
      const json = JSON.stringify(ps);
      if (this.sentP.get(uid) === json) return;
      this.sentP.set(uid, json);
      pstate[uid] = JSON.parse(json) as PState;
    };
    for (const p of Object.values(s.players))
      put(p.uid, {
        name: p.name,
        role: p.role,
        carrying: p.carrying,
        answered: p.answered,
        lockUntil: p.lockUntil,
        lastSeq: p.lastSeq,
        toast: p.toast,
      });
    for (const [uid, why] of Object.entries(s.rejected)) put(uid, { ...EMPTY_PSTATE, rejected: why });
    if (Object.keys(pstate).length) batch.pstate = pstate;
    if (s.round !== this.lastRound) {
      batch.clearLog = true;
      this.lastRound = s.round;
      this.logSent = 0;
    }
    const names = JSON.stringify(Object.fromEntries(Object.values(s.players).map((p) => [p.uid, p.name])));
    if (names !== this.namesSent) {
      this.namesSent = names;
      batch.names = JSON.parse(names) as Record<string, string>;
    }
    if (s.log.length > this.logSent) batch.log = s.log.slice(this.logSent);
    this.logSent = s.log.length;
    if (!!s.results !== this.resultsSent) {
      this.resultsSent = !!s.results;
      batch.results = s.results;
    }
    const phaseChanged = s.phase !== this.lastPhase;
    this.lastPhase = s.phase;
    if (
      batch.pstate ||
      batch.results !== undefined ||
      phaseChanged ||
      now - this.lastSnap >= ctx.b.network.snapshotEverySec * 1000
    ) {
      batch.snapshot = snapshotOf(s, now);
      this.lastSnap = now;
    }
    if (Object.keys(batch).length) this.net.commit(batch);
  }
}

const EMPTY_PSTATE: PState = {
  name: '',
  role: null,
  carrying: false,
  answered: {},
  lockUntil: 0,
  lastSeq: 0,
  toast: null,
};

export function snapshotOf(s: GameState, now: number): Snapshot {
  const rest: Partial<GameState> = { ...s };
  delete rest.log;
  return { json: JSON.stringify(rest), savedAt: now, logLen: s.log.length };
}

/** Dựng lại trạng thái máy MC từ snapshot + log (docs/05 mục 6.3). Log sau logLen bị bỏ (sẽ ghi đè). */
export function restoreState(snap: Snapshot, log: GameEvent[]): GameState {
  const s = JSON.parse(snap.json) as GameState;
  // Giữ đúng kiểu từ điển không prototype như createGame (uid làm khóa).
  s.players = Object.assign(Object.create(null) as GameState['players'], s.players);
  s.rejected = Object.assign(Object.create(null) as GameState['rejected'], s.rejected);
  s.log = [...log].sort((a, b) => a.seq - b.seq).slice(0, snap.logLen);
  // Snapshot ghi bởi bản trước M4 không có các trường này.
  s.countdownT ??= null;
  s.step ??= 0;
  s.hideNames ??= false;
  return s;
}

export function publicState(
  s: GameState,
  { b }: Context,
  now: number,
  lastImpact: PublicState['lastImpact'],
): PublicState {
  const members = membersByRole(s);
  return {
    phase: s.phase,
    round: s.round,
    phaseStartAt: s.phaseStartAt,
    pausedAt: s.pausedAt,
    pauseReason: s.pauseReason,
    pausedTotal: s.pausedTotal,
    hostBeat: now,
    pillars: byRole((r) => ({
      h: s.pillars[r].h,
      pending: s.pillars[r].pending,
      cap: cap(s.pillars, r, b),
      members: members[r],
    })),
    wave: s.wave && {
      index: s.wave.index,
      targets: [...s.wave.targets],
      focus: s.wave.focus,
      status: waveRows(s, b),
    },
    lastImpact,
    N: Object.values(members).reduce((a, c) => a + c, 0),
    endedEarly: s.endedEarly,
    countdownT: s.countdownT,
    step: s.step,
    hideNames: s.hideNames,
  };
}

/** Trạng thái từng trụ mục tiêu dạng công khai (máy chiếu dùng chung). */
export const waveRows = (s: GameState, b: Balance): WaveRowState[] =>
  waveStatus(s, b).map(({ target, inRing, counted, support, shield, required, need, closed, roles }) => ({
    target,
    inRing,
    counted,
    support,
    shield,
    required,
    need,
    closed,
    roles: roles && Object.fromEntries(Object.entries(roles).map(([r, v]) => [r, [v.in, v.need]])),
  }));

/** Thời gian game (giây) tính lại ở máy khách từ state công khai (docs/05 mục 4). */
export const stateTime = (st: PublicState, now: number) =>
  Math.max(0, ((st.pausedAt ?? now) - st.phaseStartAt - st.pausedTotal) / 1000);
