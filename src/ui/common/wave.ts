import { balance } from '../../engine/balance';
import { ROLES, type Role } from '../../engine/types';
import type { WaveRowState } from '../../net/types';
import { badgeIcon, setText } from './icons';
import { t, type StringKey } from './strings.vi';

export type WaveRule = 'divide' | 'pairs' | 'surge';
export type WaveRow = Pick<WaveRowState, 'inRing' | 'shield' | 'required' | 'need'> &
  Partial<Pick<WaveRowState, 'closed' | 'roles' | 'counted' | 'support'>>;

/**
 * Dòng chính banner báo động (docs/06 mục 4.5): "Cần thêm {k} người"; đạt thì chữ theo đợt
 * ("Đủ 4 vai!" / "Vòng tay khép kín!" / "Đã giữ!").
 */
export const waveNeedText = (s: WaveRow, rule: WaveRule = 'pairs') =>
  (s.closed ?? s.need <= 0)
    ? t(`wave.closed.${rule}`)
    : s.need > 0
      ? t('wave.need', { k: s.need })
      : t('wave.needRoles');
/** Thanh lá chắn: không vượt mẫu (chi viện có thể đưa lá chắn quá required), đủ thì "{r}/{r} ✓". */
export const shieldText = (s: Pick<WaveRow, 'shield' | 'required'>) =>
  s.shield >= s.required
    ? t('wave.shieldFull', { r: s.required })
    : t('wave.shield', { s: s.shield, r: s.required });

/** Tỉ lệ thanh: người trước, phần lá chắn còn lại từ chi viện; tổng không vượt 1. */
export const shieldSplit = (s: Pick<WaveRow, 'counted' | 'shield' | 'required'>) => {
  if (s.required <= 0) return { people: 0, support: 0 };
  const people = Math.min((s.counted ?? 0) * balance.shield.defenderWeight, s.required) / s.required;
  const total = Math.min(s.shield, s.required) / s.required;
  return { people, support: Math.max(0, total - people) };
};

const svg = (body: string, cls: string) => {
  const e = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  e.setAttribute('viewBox', '0 0 24 24');
  e.setAttribute('class', cls);
  e.setAttribute('aria-hidden', 'true');
  e.innerHTML = body;
  return e;
};
// Icon nhận diện đòn (docs/06 mục 4.8): mũi đâm + vòng vỡ 4 mảnh · đám khói · vụ nổ 8 cánh.
const WAVE_ICONS: Record<WaveRule, string> = {
  divide:
    '<circle cx="12" cy="14.5" r="7.2" fill="none" stroke="currentColor" stroke-width="2.6" stroke-dasharray="8.9 2.4" transform="rotate(-50 12 14.5)"/><path d="M9.2 1.2h5.6L12 11z" fill="currentColor"/>',
  pairs:
    '<path d="M6.5 18.5a4.2 4.2 0 0 1-.7-8.35A5.8 5.8 0 0 1 17 8.6a4.7 4.7 0 0 1 .6 9.9z" fill="currentColor"/><path d="M4 21.5c2-1.3 3.5 1.3 5.5 0s3.5 1.3 5.5 0 3.5 1.3 5.5 0" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>',
  surge:
    '<path d="M12 .8l2.1 6.4 5.8-3.4-3 6 6.3 2.2-6.3 2.2 3 6-5.8-3.4L12 23.2l-2.1-6.4-5.8 3.4 3-6L.8 12l6.3-2.2-3-6 5.8 3.4z" fill="currentColor"/>',
};
export const waveIcon = (rule: WaveRule, cls = 'ico-wave') => svg(WAVE_ICONS[rule], cls);

/**
 * Thẻ giới thiệu đòn (docs/06 mục 4.8): icon lớn, tên, một dòng ≤ 8 từ; hiện `sec` giây rồi thu
 * về phía banner (CSS). Laptop: giữa màn; máy chiếu: dải ngang cả màn (class do nơi dùng đặt).
 */
export class WaveCard {
  readonly root = document.createElement('div');
  private timer = 0;

  constructor(cls: string) {
    this.root.className = 'wave-card ' + cls;
    this.root.hidden = true;
  }

  show(rule: WaveRule, n: number, name: string, sec: number) {
    const r = this.root;
    r.textContent = '';
    r.dataset.rule = rule;
    r.style.setProperty('--card-sec', `${sec}s`);
    r.append(waveIcon(rule, 'ico-wave wc-icon'));
    const text = document.createElement('div');
    text.className = 'wc-text';
    const title = document.createElement('div');
    title.className = 'wc-title';
    setText(title, t('wave.card', { n, name }));
    const tag = document.createElement('div');
    tag.className = 'wc-tag';
    setText(tag, t(`wave.tag.${rule}` as StringKey));
    text.append(title, tag);
    r.append(text);
    r.hidden = false;
    // Chạy lại hoạt ảnh khi hai thẻ liền nhau.
    r.style.animation = 'none';
    void r.offsetWidth;
    r.style.animation = '';
    clearTimeout(this.timer);
    this.timer = window.setTimeout(() => (r.hidden = true), sec * 1000);
  }
}

/**
 * Khối trạng thái một trụ bị nhắm, dùng chung laptop và máy chiếu: huy hiệu trụ (thay cho tên),
 * dòng chính lớn, thanh lá chắn {s}/{r}, dòng nhỏ. Đợt "Chia để trị" thêm 4 ô màu vai (sáng khi
 * vai đủ người); dòng nhỏ đếm người được tính và chỉ chi viện; trụ bị dồn đòn nhấp nháy.
 * Chỉ ghi DOM khi đổi.
 */
export class WaveMeter {
  readonly root = document.createElement('div');
  private badge: Role | null = null;
  private main = document.createElement('div');
  private fill = document.createElement('i');
  private supportFill = document.createElement('i');
  private nums = document.createElement('span');
  private small = document.createElement('div');
  private cells = document.createElement('div');
  private cell = {} as Record<Role, { box: HTMLElement; n: HTMLElement }>;
  private sig = '';

  constructor() {
    this.root.className = 'wave-meter';
    this.main.className = 'wm-main';
    const bar = document.createElement('div');
    bar.className = 'wm-bar';
    this.supportFill.className = 'wm-support';
    bar.append(this.fill, this.supportFill, this.nums);
    this.small.className = 'wm-small';
    this.cells.className = 'wm-roles';
    for (const r of ROLES) {
      const box = document.createElement('div');
      box.className = 'wm-role';
      box.style.setProperty('--role', `var(--role-${r.replace('_', '-')})`);
      box.append(badgeIcon(r, 'ico-badge wm-role-badge'));
      const n = document.createElement('b');
      box.append(n);
      this.cells.append(box);
      this.cell[r] = { box, n };
    }
    this.root.append(this.main, bar, this.cells, this.small);
  }

  set(target: Role, s: WaveRow, rule: WaveRule = 'divide', focus = false) {
    const sig = JSON.stringify([target, s, rule, focus]);
    if (sig === this.sig) return;
    this.sig = sig;
    if (target !== this.badge) {
      this.badge = target;
      this.root.querySelector(':scope > .ico-badge')?.remove();
      this.root.prepend(badgeIcon(target));
      this.root.style.setProperty('--role', `var(--role-${target.replace('_', '-')})`);
    }
    this.main.textContent = waveNeedText(s, rule);
    this.root.classList.toggle('closed', s.closed ?? s.need <= 0);
    this.root.classList.toggle('focus', focus);
    const split = shieldSplit(s);
    this.fill.style.width = `${split.people * 100}%`;
    this.supportFill.style.left = `${split.people * 100}%`;
    this.supportFill.style.width = `${split.support * 100}%`;
    this.nums.textContent = shieldText(s);
    this.small.textContent = t('wave.mix', { x: s.counted ?? 0, t: s.support ?? 0 });
    this.cells.hidden = !s.roles;
    for (const r of ROLES) {
      const v = s.roles?.[r],
        c = this.cell[r];
      c.box.hidden = !v;
      if (!v) continue;
      c.box.classList.toggle('ok', v[0] >= v[1]);
      c.n.textContent = `${v[0]}/${v[1]}`;
    }
  }
}
