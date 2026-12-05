import { byRole, cap } from '../engine/pillars';
import {
  createGame,
  hostReduce,
  membersByRole,
  waveStatus,
  type Context,
  type GameState,
} from '../engine/reducer';
import type { Input } from '../engine/types';
import type { HostTransport, PosMsg, PState, PublicState } from './types';

type Command = Extract<Input, { type: 'startRules' | 'endEarly' | 'next' | 'newRound' | 'pause' | 'resume' }>;
type Cmd<T extends Command['type']> = Omit<Extract<Command, { type: T }>, 'now'>;

/**
 * Vòng lặp máy MC (docs/05 mục 5), không phụ thuộc kiểu mạng: gom vị trí, roster, hành động,
 * chạy hostReduce rồi phát state (theo stateHz), pstate (khi đổi) và kết quả (một lần mỗi ván).
 */
export class HostLoop {
  readonly s: GameState;
  private joins: Input[] = [];
  private actions: Extract<Input, { type: 'action' }>[] = [];
  private commands: Command[] = [];
  private pos = new Map<string, PosMsg>();
  private sentP = new Map<string, string>();
  private lastState = -Infinity;
  private lastPhase = '';
  private lastWave = -1;
  private resultsSent = false;
  private lastImpact: PublicState['lastImpact'] = null;

  constructor(
    private net: HostTransport,
    private ctx: Context,
    roomCode: string,
  ) {
    this.s = createGame(roomCode, net.serverNow(), ctx.b);
    net.onRoster((uid, name) => this.joins.push({ type: 'join', uid, name, now: 0 }));
    net.onPos((uid, p) => {
      const old = this.pos.get(uid);
      if (!old || p.ts > old.ts) this.pos.set(uid, p);
    });
    net.onAction((uid, seq, action) => this.actions.push({ type: 'action', uid, seq, action, now: 0 }));
  }

  command<T extends Command['type']>(c: Cmd<T> & { type: T }) {
    this.commands.push({ ...c, now: 0 } as Command);
  }

  step() {
    const now = this.net.serverNow(),
      { s, ctx } = this;
    const run = (i: Input) => {
      for (const e of hostReduce(s, { ...i, now }, ctx))
        if (e.type === 'wave_impact')
          this.lastImpact = {
            wave: e.wave,
            t: e.t,
            dmg: Object.fromEntries(Object.entries(e.hits).map(([r, h]) => [r, h.dmg])),
          };
    };
    for (const [uid, p] of this.pos) run({ type: 'pos', uid, x: p.x, z: p.z, ts: p.ts, now });
    this.pos.clear();
    // Vào phòng theo thứ tự nhận (A09); hành động theo (uid, seq) (docs/05 mục 5).
    this.joins.splice(0).forEach(run);
    this.actions
      .splice(0)
      .sort((a, b) => (a.uid < b.uid ? -1 : a.uid > b.uid ? 1 : a.seq - b.seq))
      .forEach(run);
    this.commands.splice(0).forEach(run);
    run({ type: 'tick', now });
    this.publish(now);
  }

  private publish(now: number) {
    const { s, ctx, net } = this;
    if (s.phase === 'LOBBY') this.lastImpact = null;
    const waveKey = s.wave?.index ?? -1;
    if (
      now - this.lastState >= 1000 / ctx.b.network.stateHz ||
      s.phase !== this.lastPhase ||
      waveKey !== this.lastWave
    ) {
      net.publishState(publicState(s, ctx, now, this.lastImpact));
      this.lastState = now;
      this.lastPhase = s.phase;
      this.lastWave = waveKey;
    }
    for (const p of Object.values(s.players)) {
      const ps: PState = {
        name: p.name,
        role: p.role,
        carrying: p.carrying,
        answered: p.answered,
        lockUntil: p.lockUntil,
        lastSeq: p.lastSeq,
        toast: p.toast,
      };
      const json = JSON.stringify(ps);
      if (this.sentP.get(p.uid) !== json) {
        this.sentP.set(p.uid, json);
        net.publishPState(p.uid, JSON.parse(json) as PState);
      }
    }
    if (!!s.results !== this.resultsSent) {
      this.resultsSent = !!s.results;
      net.publishResults(s.results);
    }
  }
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
      required: s.wave.required,
      status: waveStatus(s, b).map(({ target, inRing, shield, need }) => ({ target, inRing, shield, need })),
    },
    lastImpact,
    N: Object.values(members).reduce((a, c) => a + c, 0),
    endedEarly: s.endedEarly,
  };
}

/** Thời gian game (giây) tính lại ở máy khách từ state công khai (docs/05 mục 4). */
export const stateTime = (st: PublicState, now: number) =>
  Math.max(0, ((st.pausedAt ?? now) - st.phaseStartAt - st.pausedTotal) / 1000);
