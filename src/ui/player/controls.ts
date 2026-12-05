import { balance } from '../../engine/balance';
import type { Vec } from '../../engine/types';

const KEYS: Record<string, [number, number]> = {
  KeyW: [0, 1],
  ArrowUp: [0, 1],
  KeyS: [0, -1],
  ArrowDown: [0, -1],
  KeyA: [-1, 0],
  ArrowLeft: [-1, 0],
  KeyD: [1, 0],
  ArrowRight: [1, 0],
};

/**
 * WASD/mũi tên, bấm chuột trái lên mặt đất để tự đi tới, giữ chuột phải kéo để xoay camera (docs/06 mục 9).
 * Hướng phím tính theo góc camera.
 */
export class Controls {
  private keys = new Set<string>();
  target: Vec | null = null;
  azimuth = 0;
  enabled = true;
  private dragX: number | null = null;

  constructor(el: HTMLElement, pick: (clientX: number, clientY: number) => Vec | null, maxAzimuth: number) {
    addEventListener('keydown', (e) => {
      if (!(e.code in KEYS)) return;
      e.preventDefault();
      this.keys.add(e.code);
      this.target = null;
    });
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    addEventListener('blur', () => this.keys.clear());
    el.addEventListener('contextmenu', (e) => e.preventDefault());
    el.addEventListener('pointerdown', (e) => {
      if (e.button === 2) this.dragX = e.clientX;
      else if (e.button === 0 && this.enabled) this.target = pick(e.clientX, e.clientY);
    });
    addEventListener('pointermove', (e) => {
      if (this.dragX === null) return;
      this.azimuth = Math.max(
        -maxAzimuth,
        Math.min(maxAzimuth, this.azimuth - (e.clientX - this.dragX) * 0.005),
      );
      this.dragX = e.clientX;
    });
    addEventListener('pointerup', (e) => {
      if (e.button === 2) this.dragX = null;
    });
  }

  /** Di chuyển pos theo input trong dt giây; trả true nếu có di chuyển. */
  step(pos: Vec & { ry: number }, dt: number): boolean {
    if (!this.enabled) return false;
    const { speed, clickToMoveArriveRadius } = balance.movement;
    let dx = 0,
      dz = 0;
    for (const k of this.keys) {
      const [right, fwd] = KEYS[k]!;
      dx += right * Math.cos(this.azimuth) - fwd * Math.sin(this.azimuth);
      dz += -right * Math.sin(this.azimuth) - fwd * Math.cos(this.azimuth);
    }
    if (!dx && !dz && this.target) {
      dx = this.target.x - pos.x;
      dz = this.target.z - pos.z;
      if (Math.hypot(dx, dz) <= clickToMoveArriveRadius) {
        this.target = null;
        return false;
      }
    }
    const len = Math.hypot(dx, dz);
    if (!len) return false;
    const step = Math.min(speed * dt, this.target && !this.keys.size ? len : Infinity);
    pos.x += (dx / len) * step;
    pos.z += (dz / len) * step;
    pos.ry = Math.atan2(dx, dz);
    collide(pos);
    return true;
  }
}

/** Giữ trong biên bản đồ và không đi xuyên thân trụ. */
export function collide(pos: Vec) {
  const m = balance.map;
  const d = Math.hypot(pos.x, pos.z);
  if (d > m.boundsRadius) {
    pos.x *= m.boundsRadius / d;
    pos.z *= m.boundsRadius / d;
  }
  for (const c of Object.values(m.pillars)) {
    const dx = pos.x - c.x,
      dz = pos.z - c.z,
      r = Math.hypot(dx, dz),
      min = m.pillarBodyRadius + 0.6;
    if (r < min) {
      pos.x = c.x + (r ? dx / r : 1) * min;
      pos.z = c.z + (r ? dz / r : 0) * min;
    }
  }
}
