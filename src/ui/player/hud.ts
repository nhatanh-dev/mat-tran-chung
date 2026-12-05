import { balance } from '../../engine/balance';
import type { Role, Vec } from '../../engine/types';
import { isMuted, setMuted } from '../common/audio';
import { arrowIcon, badgeIcon, setText, threadIcon } from '../common/icons';
import { t, type StringKey } from '../common/strings.vi';
import { WaveCard, WaveMeter, type WaveRow, type WaveRule } from '../common/wave';
import './player.css';

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, parent?: HTMLElement) => {
  const e = document.createElement(tag);
  e.className = cls;
  parent?.append(e);
  return e;
};

const MAP_PX = 168;
const URGENT_MS = 1500; // docs/06 mục 4.7: thông báo khẩn giữa màn 1,5 s rồi thu lên banner
const ENEMY_CSS = '#9B7BE0';

/** Thông báo cấp Quan trọng (docs/06 mục 4.7): surge = đòn dồn (kèm mũi tên), mine, forecast, cap. */
export type Important = { kind: 'surge' | 'mine' | 'forecast' | 'cap'; text: string } | null;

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
  private hintText: HTMLElement;
  private hintTimer = 0;
  private wave: HTMLElement;
  private waveTitle: HTMLElement;
  private waveCount: HTMLElement;
  private meter = new WaveMeter();
  private card = new WaveCard('wc-laptop');
  private end: HTMLElement;
  private important: HTMLElement;
  private urgentEl: HTMLElement;
  private urgentTimer = 0;
  private edge: HTMLElement;
  private edgeText: HTMLElement;
  private mute: HTMLButtonElement;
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
    // Gợi ý (cấp thấp nhất): thanh dưới, có icon.
    this.hint = el('div', 'hud-hint panel-dark', this.root);
    el('span', 'hud-hint-ico', this.hint).textContent = 'i';
    this.hintText = el('span', '', this.hint);
    this.hint.hidden = true;
    this.mute = el('button', 'hud-mute panel-dark', this.root);
    this.mute.addEventListener('click', () => this.toggleMute());
    this.syncMute();

    // Báo động (docs/06 mục 4.5): viền tím than nhấp nháy, banner dưới đồng hồ.
    this.vignette = el('div', 'alarm-vignette', this.root);
    // Cột giữa trên (dưới đồng hồ): banner báo động, rồi banner Quan trọng.
    const top = el('div', 'hud-top', this.root);
    this.wave = el('div', 'hud-wave panel-dark', top);
    const head = el('div', 'hud-wave-head', this.wave);
    this.waveTitle = el('div', 'hud-wave-title', head);
    this.waveCount = el('div', 'hud-wave-count', head);
    this.wave.append(this.meter.root);
    this.important = el('div', 'hud-important', top);
    this.important.hidden = true;
    this.urgentEl = el('div', 'hud-urgent', this.root);
    this.urgentEl.hidden = true;
    // Mũi tên mép màn hình khi trụ mục tiêu nằm ngoài khung nhìn (docs/06 mục 4.7).
    this.edge = el('div', 'hud-edge', this.root);
    this.edge.append(arrowIcon());
    this.edgeText = el('span', '', this.edge);
    this.edge.hidden = true;
    this.root.append(this.card.root);
    // Cảnh kết sau đòn cuối (docs/06 mục 4.8).
    this.end = el('div', 'hud-end', this.root);
    this.end.textContent = t('end.stand');
    this.end.hidden = true;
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
      rule: WaveRule;
      focus: WaveRow & { target: Role };
      /** Trụ đang hiện là trụ bị dồn đòn (đợt 3). */
      surge: boolean;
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
    this.meter.set(w.focus.target, w.focus, w.rule, w.surge);
  }

  /** Thẻ đòn giữa màn (waveCardLaptopSec) rồi thu lên banner. */
  showWaveCard(rule: WaveRule, n: number, name: string, sec: number) {
    this.card.show(rule, n, name, sec);
  }

  /** Cảnh kết: "Mặt trận đứng vững!" (không có màn thua). */
  setEnd(on: boolean) {
    if (!this.changed('end', on)) return;
    this.end.hidden = !on;
    this.clock.hidden = on;
  }

  /** Khẩn: chữ lớn giữa màn 1,5 s + viền nhấp nháy, rồi thu lên phía banner (CSS). */
  urgent(text: string, tone: 'enemy' | 'good' | 'bad') {
    setText(this.urgentEl, text);
    this.urgentEl.className = 'hud-urgent ' + tone;
    this.urgentEl.hidden = false;
    // Chạy lại hoạt ảnh khi hai thông báo khẩn liền nhau.
    this.urgentEl.style.animation = 'none';
    void this.urgentEl.offsetWidth;
    this.urgentEl.style.animation = '';
    clearTimeout(this.urgentTimer);
    this.urgentTimer = window.setTimeout(() => (this.urgentEl.hidden = true), URGENT_MS);
  }

  /** Quan trọng: banner màu + icon, giữ tới khi hết tình huống (null = ẩn). */
  setImportant(n: Important) {
    if (!this.changed('important', n)) return;
    this.important.hidden = !n;
    if (!n) return;
    this.important.className = 'hud-important ' + n.kind;
    this.important.textContent = '';
    if (n.kind === 'surge') this.important.append(arrowIcon());
    else el('span', 'hud-important-ico', this.important).textContent = '!';
    setText(el('span', '', this.important), n.text);
  }

  /** Mũi tên mép màn hình: x, y (px) trên mép, angle (rad, 0 = sang phải), d mét; null = ẩn. */
  setEdge(e: { x: number; y: number; angle: number; d: number } | null) {
    this.edge.hidden = !e;
    if (!e) return;
    this.edge.style.transform = `translate(${e.x}px, ${e.y}px) translate(-50%, -50%)`;
    (this.edge.firstElementChild as SVGElement).style.transform = `rotate(${e.angle}rad)`;
    const d = Math.round(e.d);
    if (this.changed('edge', d)) this.edgeText.textContent = t('guide.distance', { d });
  }

  toggleMute() {
    setMuted(!isMuted());
    this.syncMute();
  }
  private syncMute() {
    const m = isMuted();
    this.mute.textContent = t(m ? 'sound.unmute' : 'sound.mute');
    this.mute.classList.toggle('off', m);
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
    setText(this.hintText, t(key, params));
    this.hint.hidden = false;
    clearTimeout(this.hintTimer);
    if (!pin) this.hintTimer = window.setTimeout(() => (this.hint.hidden = true), 3000);
  }
  hideHint() {
    this.hint.hidden = true;
  }

  /** Bản đồ nhỏ: chấm mình, trụ, đèn sáng (đèn chung + đèn vai mình); trụ mục tiêu nhấp nháy tím. */
  drawMap(me: Vec, lit: (pool: string) => boolean, targets: readonly Role[], time: number) {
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
      if (targets.includes(r) && Math.sin(time * 8) > -0.3) {
        g.strokeStyle = ENEMY_CSS;
        g.lineWidth = 3 * dpr;
        g.beginPath();
        g.arc(X(p.x), Z(p.z), balance.map.ringOuter * k, 0, Math.PI * 2);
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
