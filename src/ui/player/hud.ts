import { balance } from '../../engine/balance';
import type { Role, Vec } from '../../engine/types';
import { badgeIcon, setText, threadIcon } from '../common/icons';
import { t, type StringKey } from '../common/strings.vi';
import { waveStatusText } from '../common/wave';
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
  private nameEl: HTMLElement;
  private sending: HTMLElement;
  private clock: HTMLElement;
  private bars = {} as Record<Role, { fill: HTMLElement; cap: HTMLElement }>;
  private map: HTMLCanvasElement;
  private hint: HTMLElement;
  private hintTimer = 0;
  private wave: HTMLElement;
  private waveTitle: HTMLElement;
  private waveCount: HTMLElement;
  private waveStatus: HTMLElement;
  private defending: HTMLElement;
  private vignette: HTMLElement;
  private pause: HTMLElement;
  // Giá trị đã vẽ: HUD được gọi mỗi khung hình, chỉ ghi DOM khi đổi (tránh tính lại style/layout).
  private memo = new Map<string, string>();
  private changed(k: string, v: unknown) {
    const s = JSON.stringify(v);
    if (this.memo.get(k) === s) return false;
    this.memo.set(k, s);
    return true;
  }

  /** docs/05 mục 7: hành động quá 2 s chưa được máy MC xác nhận. */
  setSending(on: boolean) {
    this.sending.hidden = !on;
  }
  setName(name: string) {
    this.nameEl.textContent = name;
  }

  constructor(
    private role: Role,
    name: string,
  ) {
    const me = el('div', 'hud-me panel-dark', this.root);
    me.style.setProperty('--role', `var(--role-${role.replace('_', '-')})`);
    me.append(badgeIcon(role, 'ico-badge hud-me-badge'));
    const text = el('div', 'hud-me-text', me);
    el('div', 'hud-me-role', text).textContent = t(`role.${role}` as StringKey);
    this.nameEl = el('div', 'hud-me-name', text);
    this.nameEl.textContent = name;
    this.thread = el('div', 'hud-thread', me);
    this.thread.append(threadIcon());
    this.sending = el('div', 'hud-sending', me);
    this.sending.textContent = t('net.sending');
    this.sending.hidden = true;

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

    // Báo động (docs/06 mục 4.5): viền tím than nhấp nháy, banner dưới đồng hồ.
    this.vignette = el('div', 'alarm-vignette', this.root);
    this.wave = el('div', 'hud-wave panel-dark', this.root);
    const head = el('div', 'hud-wave-head', this.wave);
    this.waveTitle = el('div', 'hud-wave-title', head);
    this.waveCount = el('div', 'hud-wave-count', head);
    this.waveStatus = el('div', 'hud-wave-status', this.wave);
    this.defending = el('div', 'hud-defending', this.root);
    this.defending.textContent = t('wave.defending');
    this.pause = el('div', 'hud-pause panel-dark', this.root);
    this.setWave(null);
    this.setPause(null);
  }

  /** null = không báo động. focus = trụ người chơi nên tới (trụ gần nhất trong mục tiêu). */
  setWave(
    w: {
      n: number;
      name: string;
      targets: Role[];
      left: number;
      focus: { target: Role; inRing: number; shield: number; required: number; need: number };
      defending: boolean;
    } | null,
  ) {
    if (!this.changed('wave', w && { ...w, left: Math.max(0, Math.ceil(w.left)) })) return;
    this.wave.hidden = this.vignette.hidden = !w;
    this.defending.hidden = !w?.defending;
    if (!w) return;
    const X = t(`role.${w.targets[0]!}` as StringKey);
    setText(
      this.waveTitle,
      w.targets.length > 1 ? t('wave.bannerAll') : t('wave.banner', { n: w.n, name: w.name, X }),
    );
    this.waveCount.textContent = String(Math.max(0, Math.ceil(w.left)));
    const f = w.focus;
    setText(this.waveStatus, waveStatusText(f));
    this.waveStatus.classList.toggle('closed', f.need <= 0);
  }

  /** Tạm dừng / chờ máy MC (null = ẩn). */
  setPause(key: StringKey | null) {
    if (!this.changed('pause', key)) return;
    this.pause.hidden = !key;
    if (key) this.pause.textContent = t(key);
  }

  setMapVisible(v: boolean) {
    this.map.hidden = !v;
  }

  setCarrying(on: boolean) {
    if (!this.changed('carry', on)) return;
    this.thread.classList.toggle('on', on);
  }

  setClock(sec: number) {
    const s = Math.max(0, Math.ceil(sec));
    if (!this.changed('clock', s)) return;
    this.clock.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  }

  setPillars(h: Record<Role, number>, caps: Record<Role, number>) {
    if (!this.changed('pillars', [h, caps])) return;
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
