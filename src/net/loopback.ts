import type { Action } from '../engine/types';
import type { ClientTransport, HostTransport, PosMsg, PState, PublicState, Results, Snapshot } from './types';

type Fn<A extends unknown[]> = (...a: A) => void;

/**
 * Mạng giả trong bộ nhớ (docs/05 mục 2): một máy MC + nhiều người chơi trên cùng trang.
 * Dùng cho bản chơi một máy với bot (M2), chế độ một máy (M5) và test. Giao tin đồng bộ.
 * `clock` thay được để test chạy nhanh; `skip` dời giờ máy chủ (chỉ dùng ở chế độ xem thử).
 */
export class Loopback {
  private offset = 0;
  private roster: Fn<[string, string]>[] = [];
  private posHost: Fn<[string, PosMsg]>[] = [];
  private actions: Fn<[string, number, Action]>[] = [];
  private states: Fn<[PublicState]>[] = [];
  private results: Fn<[Results | null]>[] = [];
  private pstate = new Map<string, Fn<[PState]>[]>();
  private posClient: { uid: string; cb: Fn<[string, PosMsg, string]> }[] = [];
  private names = new Map<string, string>();
  last: { state: PublicState | null; results: Results | null; snapshot: Snapshot | null } = {
    state: null,
    results: null,
    snapshot: null,
  };

  constructor(private clock: () => number = () => performance.timeOrigin + performance.now()) {}

  serverNow = () => this.clock() + this.offset;
  skip(ms: number) {
    this.offset += ms;
  }

  readonly host: HostTransport = {
    serverNow: this.serverNow,
    onRoster: (cb) => this.roster.push(cb),
    onPos: (cb) => this.posHost.push(cb),
    onAction: (cb) => this.actions.push(cb),
    commit: (batch) => {
      if (batch.state) {
        const st = batch.state;
        this.last.state = st;
        this.states.forEach((cb) => cb(st));
      }
      for (const [uid, name] of Object.entries(batch.names ?? {})) this.names.set(uid, name);
      for (const [uid, p] of Object.entries(batch.pstate ?? {})) {
        this.pstate.get(uid)?.forEach((cb) => cb(p));
      }
      if (batch.results !== undefined) {
        const r = batch.results;
        this.last.results = r;
        this.results.forEach((cb) => cb(r));
      }
      if (batch.snapshot) this.last.snapshot = batch.snapshot;
    },
  };

  client(uid: string): ClientTransport {
    return {
      uid,
      serverNow: this.serverNow,
      join: (name) => this.roster.forEach((cb) => cb(uid, name)),
      sendPos: (pos) => {
        this.posHost.forEach((cb) => cb(uid, pos));
        for (const c of this.posClient) if (c.uid !== uid) c.cb(uid, pos, this.names.get(uid) ?? '');
      },
      sendAction: (seq, a) => this.actions.forEach((cb) => cb(uid, seq, a)),
      onState: (cb) => {
        this.states.push(cb);
        if (this.last.state) cb(this.last.state);
      },
      onPState: (cb) => this.pstate.set(uid, [...(this.pstate.get(uid) ?? []), cb]),
      onPos: (cb) => this.posClient.push({ uid, cb }),
      onResults: (cb) => {
        this.results.push(cb);
        if (this.last.results) cb(this.last.results);
      },
    };
  }
}
