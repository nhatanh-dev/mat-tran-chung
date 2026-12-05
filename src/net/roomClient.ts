import {
  get,
  goOffline,
  goOnline,
  onChildAdded,
  onChildChanged,
  onValue,
  ref,
  set,
  type DataSnapshot,
} from 'firebase/database';
import type { Action } from '../engine/types';
import { logError, type Fb } from './firebase';
import { pad } from './roomHost';
import { clean, namesSchema, posSchema, pstateSchema, rosterSchema, stateSchema } from './schema';
import type { ClientTransport, PosMsg, PState, PublicState, Results } from './types';

/**
 * Máy người chơi trên Firebase (docs/05 mục 3, 7). Chỉ nghe state, pstate của mình, kết quả,
 * vị trí + roster (tên) của người khác; không nghe log/snapshot/pstate người khác (mục 8).
 */
export class RoomClient implements ClientTransport {
  readonly uid: string;
  /** Id riêng của tab này (A12: tab mới thắng). */
  private session = crypto.randomUUID();
  private names = new Map<string, string>();
  private last: { x: number; z: number } | null = null;
  private stopped = false;

  constructor(
    private fb: Fb,
    readonly code: string,
  ) {
    this.uid = fb.uid;
  }

  private ref(path: string) {
    return ref(this.fb.db, `rooms/${this.code}/${path}`);
  }
  serverNow() {
    return this.fb.serverNow();
  }

  /** A01: phòng có tồn tại không. */
  static async exists(fb: Fb, code: string) {
    if (!/^[0-9]{4}$/.test(code)) return false;
    const meta = await get(ref(fb.db, `rooms/${code}/meta/hostUid`)).catch(() => null);
    return !!meta?.exists();
  }

  /** Vị trí gần nhất của chính mình (E01: tải lại trang thì đứng lại chỗ cũ). */
  async lastPos(): Promise<PosMsg | null> {
    const r = posSchema.safeParse((await get(this.ref(`pos/${this.uid}`)).catch(() => null))?.val());
    return r.success ? r.data : null;
  }

  join(name: string) {
    set(this.ref(`roster/${this.uid}`), { name, joinedAt: this.serverNow(), session: this.session }).catch(
      logError('join'),
    );
  }

  sendPos(pos: PosMsg) {
    if (this.stopped) return;
    this.last = { x: pos.x, z: pos.z };
    set(this.ref(`pos/${this.uid}`), clean(pos)).catch(logError('pos'));
  }

  /** Hành động bất biến, khóa 9 chữ số (docs/05 mục 3); kèm vị trí và giờ lúc hành động. */
  sendAction(seq: number, a: Action) {
    if (this.stopped) return;
    const at = { ts: this.serverNow(), ...(this.last ?? {}) };
    set(this.ref(`actions/${this.uid}/${pad(seq, 9)}`), clean({ ...a, ...at })).catch(logError('action'));
  }

  onState(cb: (s: PublicState) => void) {
    onValue(this.ref('state'), (s) => {
      const r = stateSchema.safeParse(s.val());
      if (r.success) cb(r.data);
    });
  }

  onPState(cb: (p: PState) => void) {
    onValue(this.ref(`pstate/${this.uid}`), (s) => {
      if (!s.exists()) return;
      const r = pstateSchema.safeParse(s.val());
      if (r.success) cb(r.data);
      else logError('pstate')(r.error);
    });
  }

  onResults(cb: (r: Results | null) => void) {
    onValue(this.ref('results'), (s) => {
      const json = (s.val() as { json?: unknown } | null)?.json;
      cb(typeof json === 'string' ? (JSON.parse(json) as Results) : null);
    });
  }

  onPos(cb: (uid: string, pos: PosMsg, name: string) => void) {
    // Tên do máy MC phát (đã khử trùng, MC có thể đổi: A06, A08); roster chỉ dùng khi chưa có.
    const official = new Set<string>(),
      last = new Map<string, PosMsg>();
    const roster = (s: DataSnapshot) => {
      const r = rosterSchema.safeParse(s.val());
      if (r.success && s.key && !official.has(s.key)) this.names.set(s.key, r.data.name);
    };
    onChildAdded(this.ref('roster'), roster);
    onChildChanged(this.ref('roster'), roster);
    onValue(this.ref('names'), (s) => {
      const r = namesSchema.safeParse(s.val() ?? {});
      if (!r.success) return;
      for (const [uid, name] of Object.entries(r.data)) {
        official.add(uid);
        if (this.names.get(uid) === name) continue;
        this.names.set(uid, name);
        const p = last.get(uid);
        if (p) cb(uid, p, name);
      }
    });
    const pos = (s: DataSnapshot) => {
      const r = posSchema.safeParse(s.val());
      if (!r.success || !s.key || s.key === this.uid) return;
      last.set(s.key, r.data);
      cb(s.key, r.data, this.names.get(s.key) ?? '');
    };
    onChildAdded(this.ref('pos'), pos);
    onChildChanged(this.ref('pos'), pos);
  }

  /** A12: roster của mình mang session của tab khác → tab này ngừng gửi. */
  onTabTaken(cb: () => void) {
    // Chỉ tính khi đã thấy session của mình được ghi (tránh tab mới tự dừng vì đọc session cũ).
    let mine = false;
    onValue(this.ref(`roster/${this.uid}/session`), (s) => {
      if (s.val() === this.session) mine = true;
      else if (mine && !this.stopped) {
        this.stopped = true;
        cb();
      }
    });
  }

  /** Test E2E-03: ngắt / nối lại kết nối; ghi trong lúc ngắt được SDK giữ và gửi bù. */
  setOnline(on: boolean) {
    if (on) goOnline(this.fb.db);
    else goOffline(this.fb.db);
  }
}
