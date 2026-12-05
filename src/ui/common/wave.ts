import type { Role } from '../../engine/types';
import { badgeIcon } from './icons';
import { t } from './strings.vi';

export type WaveRow = { inRing: number; shield: number; required: number; need: number };

/** Dòng chính banner báo động (docs/06 mục 4.5): "Cần thêm {k} người"; đủ lá chắn thì "Vòng tay khép kín!". */
export const waveNeedText = (s: WaveRow) => (s.need <= 0 ? t('wave.closed') : t('wave.need', { k: s.need }));

/**
 * Khối trạng thái một trụ bị nhắm, dùng chung laptop và máy chiếu: huy hiệu trụ (thay cho tên),
 * dòng chính lớn, thanh lá chắn {s}/{r}, dòng nhỏ "{x} người đang bảo vệ". Chỉ ghi DOM khi đổi.
 */
export class WaveMeter {
  readonly root = document.createElement('div');
  private badge: Role | null = null;
  private main = document.createElement('div');
  private fill = document.createElement('i');
  private nums = document.createElement('span');
  private small = document.createElement('div');
  private sig = '';

  constructor() {
    this.root.className = 'wave-meter';
    this.main.className = 'wm-main';
    const bar = document.createElement('div');
    bar.className = 'wm-bar';
    bar.append(this.fill, this.nums);
    this.small.className = 'wm-small';
    this.root.append(this.main, bar, this.small);
  }

  set(target: Role, s: WaveRow) {
    const sig = `${target}:${s.inRing}:${s.shield}:${s.required}:${s.need}`;
    if (sig === this.sig) return;
    this.sig = sig;
    if (target !== this.badge) {
      this.badge = target;
      this.root.querySelector('.ico-badge')?.remove();
      this.root.prepend(badgeIcon(target));
      this.root.style.setProperty('--role', `var(--role-${target.replace('_', '-')})`);
    }
    this.main.textContent = waveNeedText(s);
    this.root.classList.toggle('closed', s.need <= 0);
    this.fill.style.width = `${Math.min(100, (s.shield / Math.max(1, s.required)) * 100)}%`;
    this.nums.textContent = t('wave.shield', { s: s.shield, r: s.required });
    this.small.textContent = t('wave.guarding', { x: s.inRing });
  }
}
