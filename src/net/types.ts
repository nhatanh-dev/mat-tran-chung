import type { GameState } from '../engine/reducer';
import type { Action, GameEvent, HintKey, Phase, Role } from '../engine/types';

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
    /** Đợt "Tổng tấn công": trụ bị dồn đòn, null = chưa dồn. */
    focus: Role | null;
    status: WaveRowState[];
  } | null;
  /** Đòn gần nhất, để máy người chơi báo "Đã chặn đứng" / "Trụ X bị đánh tụt". */
  /** miss = vai thiếu ở trụ trúng một phần (đợt "Chia để trị"). */
  lastImpact: {
    wave: number;
    t: number;
    dmg: Partial<Record<Role, number>>;
    miss: Partial<Record<Role, Role[]>>;
  } | null;
  N: number;
  endedEarly: boolean;
  /** RULES: giờ game lúc MC bấm "Bắt đầu" (đếm ngược countdownSec), null = chưa bấm. */
  countdownT: number | null;
  /** RESULTS: bước đang chiếu (0..3). */
  step: number;
  /** MC bật "Ẩn tên": ẩn bảng tên trên mọi máy. */
  hideNames: boolean;
};

/**
 * Một trụ mục tiêu. closed = chặn hoàn toàn nếu đòn đánh lúc này. roles = ô từng vai của đợt
 * "Chia để trị" (vai có người: [số trong vòng, số cần]), null ở đợt khác.
 */
export type WaveRowState = {
  target: Role;
  inRing: number;
  /** Người được tính vào lá chắn (đợt "Gieo thù hằn": chỉ người có cặp). */
  counted: number;
  /** Sợi chỉ chi viện đã giao cho trụ trong đợt này. */
  support: number;
  shield: number;
  required: number;
  need: number;
  closed: boolean;
  roles: Partial<Record<Role, [number, number]>> | null;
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
  /** Máy MC không nhận người này (A03 phòng đầy, A07 tên bị chặn). */
  rejected?: 'full' | 'name';
};

/** Gói vị trí (nhánh `pos/{uid}`): a = 0 đứng, 1 chạy, 2 trả lời, 3 cầm chỉ. */
// r = vai (để máy khác tô màu áo; chỉ là hình, máy MC không dùng). Bổ sung so với docs/05 (ADR-15).
export type PosMsg = { x: number; z: number; ry: number; a: 0 | 1 | 2 | 3; ts: number; r?: Role };

export type Results = NonNullable<GameState['results']>;

/** Trạng thái nội bộ máy MC để khôi phục (docs/05 mục 6); log lưu riêng ở nhánh `log`. */
export type Snapshot = { json: string; savedAt: number; logLen: number };

/** Những gì máy MC ghi sau một bước; Firebase ghi cả lô bằng một update() nguyên tử. */
export type HostBatch = {
  /** Vị trí bot do MC điều khiển; ghi vào pos/{uid} bằng quyền host sẵn có. */
  botPos?: Record<string, PosMsg>;
  state?: PublicState;
  pstate?: Record<string, PState>;
  /** Sự kiện mới (khóa theo `seq`); clearLog = ván mới, xóa log ván trước. */
  log?: GameEvent[];
  clearLog?: boolean;
  results?: Results | null;
  snapshot?: Snapshot;
  /** Tên hiển thị của mọi người (đã khử trùng, MC có thể đổi): nhánh `names`, ghi khi đổi. */
  names?: Record<string, string>;
};

/** Phía máy MC của một phòng. Loopback (M2) và Firebase (M3) cùng cài interface này. */
export interface HostTransport {
  serverNow(): number;
  onRoster(cb: (uid: string, name: string) => void): void;
  onPos(cb: (uid: string, pos: PosMsg) => void): void;
  onAction(cb: (uid: string, seq: number, action: Action) => void): void;
  commit(batch: HostBatch): void;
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
  /** Tab khác của cùng người chơi đã vào (A12): tab này phải ngừng. */
  onTabTaken?(cb: () => void): void;
}
