import { balance } from '../../engine/balance';
import type { Role, Vec } from '../../engine/types';
import { badgeIcon, setText, threadIcon } from '../common/icons';
import { t, type StringKey } from '../common/strings.vi';
import './player.css';

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, parent?: HTMLElement) => {
  const e = document.createElement(tag);
  e.className = cls;
  parent?.append(e);
  return e;
};

const MAP_PX = 168;

/** HUD khi chơi (docs/06 mục 4.3). */
export class Hud {
  readonly root = el('div', 'hud');
  private thread: HTMLElement;
  private clock: HTMLElement;
  private bars = {} as Record<Role, { fill: HTMLElement; cap: HTMLElement }>;
  private map: HTMLCanvasElement;
  private hint: HTMLElement;
  private hintTimer = 0;

  constructor(
    private role: Role,
    name: string,
  ) {
    const me = el('div', 'hud-me panel-dark', this.root);
    me.style.setProperty('--role', `var(--role-${role.replace('_', '-')})`);
    me.append(badgeIcon(role, 'ico-badge hud-me-badge'));
    const text = el('div', 'hud-me-text', me);
    el('div', 'hud-me-role', text).textContent = t(`role.${role}` as StringKey);
    el('div', 'hud-me-name', text).textContent = name;
    this.thread = el('div', 'hud-thread', me);
    this.thread.append(threadIcon());

    this.clock = el('div', 'hud-clock panel-dark', this.root);

    const bars = el('div', 'hud-bars panel-dark', this.root);
    for (const r of balance.roles.order) {
      const col = el('div', 'hud-bar' + (r === role ? ' mine' : ''), bars);
      col.style.setProperty('--role', `var(--role-${r.replace('_', '-')})`);
      const track = el('div', 'hud-bar-track', col);
      this.bars[r] = { fill: el('div', 'hud-bar-fill', track), cap: el('div', 'hud-bar-cap', track) };
      col.append(badgeIcon(r, 'ico-badge hud-bar-badge'));
    }

    this.map = el('canvas', 'hud-map', this.root);
    this.hint = el('div', 'hud-hint panel-dark', this.root);
    this.hint.hidden = true;
  }

  setCarrying(on: boolean) {
    this.thread.classList.toggle('on', on);
  }

  setClock(sec: number) {
    const s = Math.max(0, Math.ceil(sec));
    this.clock.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  }

  setPillars(h: Record<Role, number>, caps: Record<Role, number>) {
    for (const r of balance.roles.order) {
      this.bars[r].fill.style.height = `${h[r]}%`;
      this.bars[r].cap.style.bottom = `${caps[r]}%`;
      this.bars[r].cap.hidden = r === 'dan_toc' || caps[r] >= 100;
    }
  }

  /** Gợi ý một dòng, tự ẩn sau 3 s; pin = giữ nguyên (chế độ xem thử). */
  showHint(key: StringKey, params: Record<string, string | number> = {}, pin = false) {
    setText(this.hint, t(key, params));
    this.hint.hidden = false;
    clearTimeout(this.hintTimer);
    if (!pin) this.hintTimer = window.setTimeout(() => (this.hint.hidden = true), 3000);
  }
  hideHint() {
    this.hint.hidden = true;
  }

  /** Bản đồ nhỏ: chấm mình, trụ, đèn sáng (đèn chung + đèn vai mình). */
  drawMap(me: Vec, lit: (pool: string) => boolean) {
    const dpr = devicePixelRatio,
      c = this.map,
      px = Math.round(MAP_PX * dpr);
    if (c.width !== px) c.width = c.height = px;
    const g = c.getContext('2d')!,
      R = balance.map.boundsRadius + 2,
      k = px / 2 / R;
    const X = (x: number) => px / 2 + x * k,
      Z = (z: number) => px / 2 + z * k;
    const css = getComputedStyle(this.root);
    g.clearRect(0, 0, px, px);
    g.fillStyle = 'rgba(20,18,26,0.88)';
    g.beginPath();
    g.arc(px / 2, px / 2, px / 2, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = 'rgba(226,200,146,0.22)';
    g.beginPath();
    g.arc(px / 2, px / 2, balance.map.boundsRadius * k, 0, Math.PI * 2);
    g.fill();
    for (const r of balance.roles.order) {
      const p = balance.map.pillars[r];
      g.fillStyle = css.getPropertyValue(`--role-${r.replace('_', '-')}`);
      g.beginPath();
      g.arc(X(p.x), Z(p.z), balance.map.pillarBodyRadius * k * 1.6, 0, Math.PI * 2);
      g.fill();
      if (r === this.role) {
        g.strokeStyle = '#fff';
        g.lineWidth = 2 * dpr;
        g.stroke();
      }
    }
    for (const l of balance.map.lamps) {
      if (!lit(l.pool)) continue;
      g.fillStyle =
        l.pool === 'shared' ? '#FFE7A3' : css.getPropertyValue(`--role-${l.pool.replace('_', '-')}`);
      g.beginPath();
      g.arc(X(l.x), Z(l.z), 2.6 * dpr, 0, Math.PI * 2);
      g.fill();
    }
    g.fillStyle = '#fff';
    g.strokeStyle = 'rgba(20,18,26,1)';
    g.lineWidth = 1.5 * dpr;
    g.beginPath();
    g.arc(X(me.x), Z(me.z), 4.5 * dpr, 0, Math.PI * 2);
    g.fill();
    g.stroke();
  }
}
