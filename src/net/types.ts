import type { GameState } from '../engine/reducer';
import type { Action, HintKey, Phase, Role } from '../engine/types';

/** Trạng thái công khai máy MC phát cho mọi máy (docs/05 mục 3, nhánh `state`). */
export type PublicState = {
  phase: Phase;
  round: number;
  phaseStartAt: number;
  pausedAt: number | null;
  pauseReason: 'mc' | 'host_offline' | null;
  pausedTotal: number;
  hostBeat: number;
  pillars: Record<Role, { h: number; pending: number; cap: number; members: number }>;
  wave: {
    index: number;
    targets: Role[];
    required: number;
    status: { target: Role; inRing: number; shield: number; need: number }[];
  } | null;
  /** Đòn gần nhất, để máy người chơi báo "Đã chặn đứng" / "Trụ X bị đánh tụt". */
  lastImpact: { wave: number; t: number; dmg: Partial<Record<Role, number>> } | null;
  N: number;
  endedEarly: boolean;
};

/** Trạng thái riêng từng người (nhánh `pstate/{uid}`). */
export type PState = {
  name: string;
  role: Role | null;
  carrying: boolean;
  answered: Record<string, number>;
  lockUntil: number;
  lastSeq: number;
  toast: { key: HintKey; n: number } | null;
};

/** Gói vị trí (nhánh `pos/{uid}`): a = 0 đứng, 1 chạy, 2 trả lời, 3 cầm chỉ. */
// r = vai (để máy khác tô màu áo; chỉ là hình, máy MC không dùng). Bổ sung so với docs/05 (ADR-15).
export type PosMsg = { x: number; z: number; ry: number; a: 0 | 1 | 2 | 3; ts: number; r?: Role };

export type Results = NonNullable<GameState['results']>;

/** Phía máy MC của một phòng. Loopback (M2) và Firebase (M3) cùng cài interface này. */
export interface HostTransport {
  serverNow(): number;
  onRoster(cb: (uid: string, name: string) => void): void;
  onPos(cb: (uid: string, pos: PosMsg) => void): void;
  onAction(cb: (uid: string, seq: number, action: Action) => void): void;
  publishState(state: PublicState): void;
  publishPState(uid: string, p: PState): void;
  publishResults(results: Results | null): void;
}

/** Phía máy người chơi. */
export interface ClientTransport {
  readonly uid: string;
  serverNow(): number;
  join(name: string): void;
  sendPos(pos: PosMsg): void;
  sendAction(seq: number, action: Action): void;
  onState(cb: (s: PublicState) => void): void;
  onPState(cb: (p: PState) => void): void;
  /** Vị trí của mọi người khác. */
  onPos(cb: (uid: string, pos: PosMsg, name: string) => void): void;
  onResults(cb: (r: Results | null) => void): void;
}
