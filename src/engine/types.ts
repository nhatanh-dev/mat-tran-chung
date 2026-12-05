export const ROLES = ['dan_toc', 'dong_duong', 'a_phi', 'the_gioi'] as const;
export type Role = (typeof ROLES)[number];
export const INTERNATIONAL = ['dong_duong', 'a_phi', 'the_gioi'] as const satisfies readonly Role[];

export const PHASES = ['LOBBY', 'RULES', 'PLAY', 'RESULTS', 'DEBRIEF'] as const;
export type Phase = (typeof PHASES)[number];

export type Vec = { x: number; z: number };
export type PillarState = { h: number; pending: number };
export type Pillars = Record<Role, PillarState>;
export type Applied = 'h' | 'pending' | 'none';

/** Khóa chữ trong src/ui/common/strings.vi.ts mà engine trả về (test kiểm khóa tồn tại). */
export type HintKey =
  'hint.closer' | 'hint.onlyDanToc' | 'hint.wrongPillar' | 'hint.atCap' | 'hint.full' | 'hint.pendingFull';

export type Action =
  | { type: 'answer'; round: number; qid: string; choice: number }
  | { type: 'deliver'; round: number; pillar: Role }
  | { type: 'close_card'; round: number };

/** Mọi input mang `now` = giờ máy chủ (ms). Engine không tự đọc giờ. */
export type Input =
  | { type: 'join'; uid: string; name: string; now: number }
  | { type: 'pos'; uid: string; x: number; z: number; ts: number; now: number }
  | { type: 'action'; uid: string; seq: number; action: Action; now: number }
  | { type: 'tick'; now: number }
  | { type: 'startRules'; now: number; force?: boolean }
  /** RULES: MC bấm "Bắt đầu" → đếm ngược countdownSec rồi sang PLAY. */
  | { type: 'startPlay'; now: number }
  | { type: 'endEarly'; now: number }
  /** RESULTS: bước kế (sau bước cuối → DEBRIEF) / xem lại bước trước. */
  | { type: 'next'; now: number }
  | { type: 'prev'; now: number }
  /** A08: MC đổi tên một người (UI truyền "Người chơi {n}"). */
  | { type: 'rename'; uid: string; name: string; now: number }
  | { type: 'hideNames'; on: boolean; now: number }
  /** docs/02 mục 4.5: chuyển người vào muộn nhất của trụ đông nhất sang trụ `to`. */
  | { type: 'moveOne'; to: Role; now: number }
  | { type: 'newRound'; now: number }
  | { type: 'pause'; now: number; reason: 'mc' | 'host_offline' }
  | { type: 'resume'; now: number };

/**
 * defenders = người được tính vào lá chắn; unity = hệ số đoàn kết đợt "Chia để trị" (1 ở đợt khác);
 * missing = vai chưa đủ người trong vòng lúc đòn tới (chỉ đợt "Chia để trị").
 */
export type ImpactHit = {
  shield: number;
  required: number;
  dmg: number;
  defenders: string[];
  unity?: number;
  missing?: Role[];
};

export type EventBody =
  | { type: 'join'; uid: string; role: Role }
  | { type: 'active' | 'inactive'; uid: string; role: Role }
  | { type: 'move'; uid: string; from: Role; to: Role }
  | {
      type: 'answer';
      uid: string;
      qid: string;
      choiceOriginalIndex: number;
      correct: boolean;
      firstCorrect: boolean;
    }
  | { type: 'deliver'; uid: string; role: Role; pillar: Role; kind: 'build' | 'support'; applied: Applied }
  | { type: 'ring_enter' | 'ring_exit'; uid: string; pillar: Role }
  | { type: 'wave_warn'; wave: number; targets: Role[]; required: Partial<Record<Role, number>>; N: number }
  /** Đợt "Tổng tấn công": surgeBeforeSec giây trước đòn, đòn dồn vào `focus`. */
  | { type: 'wave_surge'; wave: number; focus: Role; required: Partial<Record<Role, number>> }
  | { type: 'wave_impact'; wave: number; hits: Partial<Record<Role, ImpactHit>> }
  | { type: 'pillars'; h: Record<Role, number>; pending: Record<Role, number> }
  | { type: 'pause'; reason: 'mc' | 'host_offline' }
  | { type: 'resume'; reason?: 'mc' | 'host_offline' };

/** Event log append-only (docs/02 mục 7.1). `t` = thời gian game (giây). */
export type GameEvent = EventBody & { seq: number; t: number };
export type EventOf<T extends GameEvent['type']> = Extract<GameEvent, { type: T }>;
