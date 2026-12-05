import {
  get,
  goOffline,
  goOnline,
  onChildAdded,
  onChildChanged,
  onValue,
  ref,
  remove,
  runTransaction,
  update,
  type DataSnapshot,
} from 'firebase/database';
import type { Action, GameEvent } from '../engine/types';
import { logError, type Fb } from './firebase';
import { actionSchema, clean, posSchema, rosterSchema } from './schema';
import type { HostBatch, HostTransport, PosMsg, Snapshot } from './types';

const STORE = 'mtc_host_room'; // docs/05 mục 6.1
const VERSION = 1;
export const pad = (n: number, w: number) => String(n).padStart(w, '0');

type Listener<A extends unknown[]> = ((...a: A) => void) | null;

/**
 * Máy MC trên Firebase (docs/05 mục 3, 5, 6). Mỗi bước ghi một update() nhiều đường dẫn nên
 * pstate (lastSeq) không bao giờ đi trước snapshot + log.
 */
export class RoomHost implements HostTransport {
  private rosterCb: Listener<[string, string]> = null;
  private posCb: Listener<[string, PosMsg]> = null;
  private actionCb: Listener<[string, number, Action]> = null;
  private watched = new Set<string>();
  private unsub: (() => void)[] = [];
  /** Snapshot mới nhất máy chủ đã xác nhận ghi (E2E: tải lại trang chỉ khôi phục được tới đây). */
  acked: Snapshot | null = null;
  private closed = false;

  private constructor(
    private fb: Fb,
    readonly code: string,
  ) {}

  get path() {
    return `rooms/${this.code}`;
  }
  serverNow() {
    return this.fb.serverNow();
  }
  onRoster(cb: (uid: string, name: string) => void) {
    this.rosterCb = cb;
  }
  onPos(cb: (uid: string, pos: PosMsg) => void) {
    this.posCb = cb;
  }
  onAction(cb: (uid: string, seq: number, action: Action) => void) {
    this.actionCb = cb;
  }

  /** Tạo phòng với mã 4 số chưa dùng (meta chỉ ghi được khi chưa tồn tại). */
  static async create(fb: Fb): Promise<RoomHost> {
    for (let i = 0; i < 20; i++) {
      // Mã phòng không phải dữ liệu game: Math.random ở đây được phép (ngoài src/engine).
      const code = pad(Math.floor(Math.random() * 10_000), 4);
      const meta = { hostUid: fb.uid, createdAt: fb.serverNow(), version: VERSION };
      const r = await runTransaction(ref(fb.db, `rooms/${code}/meta`), (cur: unknown) =>
        cur === null ? meta : undefined,
      ).catch(() => null); // phòng của người khác: không đọc/ghi được meta → thử mã khác
      if (r?.committed) {
        localStorage.setItem(STORE, code);
        return new RoomHost(fb, code);
      }
    }
    throw new Error('Không tạo được mã phòng');
  }

  /** Mã phòng có thể tiếp tục: còn trong localStorage và meta.hostUid đúng uid này (docs/05 mục 6.2). */
  static async resumable(connect: () => Promise<Fb>): Promise<string | null> {
    const code = localStorage.getItem(STORE);
    if (!code) return null; // chưa từng tạo phòng: khỏi kết nối
    const fb = await connect();
    const host = await get(ref(fb.db, `rooms/${code}/meta/hostUid`)).catch(() => null);
    return host?.val() === fb.uid ? code : null;
  }

  /** Đọc snapshot + log để khôi phục (docs/05 mục 6.3). */
  static async resume(fb: Fb, code: string) {
    const [snap, log] = await Promise.all([
      get(ref(fb.db, `rooms/${code}/snapshot`)),
      get(ref(fb.db, `rooms/${code}/log`)),
    ]);
    const events: GameEvent[] = [];
    log.forEach((c) => {
      events.push(JSON.parse(String(c.val())) as GameEvent);
    });
    return { room: new RoomHost(fb, code), snapshot: (snap.val() as Snapshot | null) ?? null, log: events };
  }

  /** Bắt đầu nghe roster, vị trí, hành động. Gọi sau khi HostLoop đã đăng ký callback. */
  start(onConnection: (connected: boolean) => void) {
    const db = this.fb.db,
      p = this.path;
    const roster = (s: DataSnapshot) => {
      const r = rosterSchema.safeParse(s.val());
      if (!r.success || !s.key) return;
      this.rosterCb?.(s.key, r.data.name);
      this.watchActions(s.key);
    };
    const pos = (s: DataSnapshot) => {
      const r = posSchema.safeParse(s.val());
      if (r.success && s.key) this.posCb?.(s.key, r.data);
    };
    this.unsub.push(
      onChildAdded(ref(db, `${p}/roster`), roster),
      onChildChanged(ref(db, `${p}/roster`), roster),
      onChildAdded(ref(db, `${p}/pos`), pos),
      onChildChanged(ref(db, `${p}/pos`), pos),
      onValue(ref(db, '.info/connected'), (s) => onConnection(s.val() === true)),
    );
  }

  /** Hành động bất biến của một người; nghe lại từ đầu khi khôi phục, HostLoop bỏ seq ≤ lastSeq. */
  private watchActions(uid: string) {
    if (this.watched.has(uid)) return;
    this.watched.add(uid);
    this.unsub.push(
      onChildAdded(ref(this.fb.db, `${this.path}/actions/${uid}`), (s) => {
        const r = actionSchema.safeParse(s.val());
        const seq = Number(s.key);
        if (!r.success || !Number.isInteger(seq)) return;
        const { x, z, ts, ...action } = r.data;
        // Vị trí lúc hành động (docs/05 mục 3) để kiểm khoảng cách đúng thời điểm.
        if (x !== undefined && z !== undefined) this.posCb?.(uid, { x, z, ry: 0, a: 0, ts });
        this.actionCb?.(uid, seq, action as Action);
      }),
    );
  }

  commit(b: HostBatch) {
    // Sau "Kết thúc phiên" vòng luật có thể còn chạy vài bước trước khi trang tải lại: không ghi nữa.
    if (this.closed) return;
    const u: Record<string, unknown> = {};
    if (b.state) u.state = b.state;
    for (const [uid, pos] of Object.entries(b.botPos ?? {})) u[`pos/${uid}`] = pos;
    for (const [uid, ps] of Object.entries(b.pstate ?? {})) u[`pstate/${uid}`] = ps;
    if (b.clearLog) u.log = null;
    // Log, kết quả, snapshot lưu dạng chuỗi JSON: RTDB bỏ mất [], {} và null bên trong.
    for (const e of b.log ?? []) u[`log/${pad(e.seq, 6)}`] = JSON.stringify(e);
    if (b.results !== undefined) u.results = b.results && { json: JSON.stringify(b.results) };
    if (b.snapshot) u.snapshot = b.snapshot;
    if (b.names) u.names = b.names;
    if (b.clearLog && b.log?.length) {
      // Không thể vừa xóa "log" vừa ghi "log/x" trong một update: ghi log mới bằng đối tượng.
      u.log = Object.fromEntries(b.log.map((e) => [pad(e.seq, 6), JSON.stringify(e)]));
      for (const e of b.log) delete u[`log/${pad(e.seq, 6)}`];
    }
    const snap = b.snapshot;
    update(ref(this.fb.db, this.path), clean(u))
      .then(() => {
        if (snap && snap.savedAt > (this.acked?.savedAt ?? 0)) this.acked = snap;
      })
      .catch(logError('host commit'));
  }

  /** Kết thúc phiên: xóa phòng (chỉ máy MC có quyền), quên mã phòng. */
  async close() {
    this.closed = true;
    this.unsub.forEach((f) => f());
    localStorage.removeItem(STORE);
    await remove(ref(this.fb.db, this.path));
  }

  /** Test E2E-05: ngắt / nối lại kết nối Firebase của máy MC. */
  setOnline(on: boolean) {
    if (on) goOnline(this.fb.db);
    else goOffline(this.fb.db);
  }
}
