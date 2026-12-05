import type { Action } from '../engine/types';
import { Loopback } from './loopback';
import type { HostBatch, HostTransport, PosMsg } from './types';

/** Bot dùng mạng trong bộ nhớ; chỉ MC phát vị trí ra Firebase, không tạo phiên Auth. */
export class HostBots implements HostTransport {
  readonly local: Loopback;
  private positions: Record<string, PosMsg> = {};

  constructor(private upstream: HostTransport) {
    this.local = new Loopback(() => upstream.serverNow());
    this.local.host.onPos((uid, pos) => (this.positions[uid] = pos));
  }

  serverNow() {
    return this.upstream.serverNow();
  }
  onRoster(cb: (uid: string, name: string) => void) {
    this.upstream.onRoster(cb);
    this.local.host.onRoster(cb);
  }
  onPos(cb: (uid: string, pos: PosMsg) => void) {
    this.upstream.onPos(cb);
    this.local.host.onPos(cb);
  }
  onAction(cb: (uid: string, seq: number, action: Action) => void) {
    this.upstream.onAction(cb);
    this.local.host.onAction(cb);
  }
  commit(batch: HostBatch) {
    this.local.host.commit(batch);
    // Chỉ phát bot đã được reducer nhận (A03); bot xem muộn không có vai nên không gửi pos.
    const botPos = Object.fromEntries(
      Object.entries(this.positions).filter(([uid]) => this.local.last.state && this.accepted.has(uid)),
    );
    this.positions = {};
    this.upstream.commit({ ...batch, botPos });
  }

  private accepted = new Set<string>();

  client(uid: string) {
    const net = this.local.client(uid);
    net.onPState((ps) => {
      if (ps.role && !ps.rejected) this.accepted.add(uid);
      else this.accepted.delete(uid);
    });
    return net;
  }
}

/** Tham số thử nghiệm, mặc định không bot; số không hợp lệ không tạo bot. */
export function onlineBotCount(value: string | null, maxPlayers: number) {
  const n = Number(value);
  return Number.isSafeInteger(n) && n > 0 ? Math.min(n, maxPlayers) : 0;
}
