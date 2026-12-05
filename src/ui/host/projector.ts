import { renderSVG } from 'uqr';
import { balance as b, lastImpactAt } from '../../engine/balance';
import { byRole, cap } from '../../engine/pillars';
import { questionBank } from '../../engine/questions';
import { gameTime, membersByRole, type GameState } from '../../engine/reducer';
import { ROLES, type Role } from '../../engine/types';
import { waveRows, type HostLoop } from '../../net/hostLoop';
import type { PublicState } from '../../net/types';
import * as sound from '../common/audio';
import { arrowIcon, badgeIcon, ruleIcon, setText, starIcon } from '../common/icons';
import { capReached, forecastTarget } from '../common/notices';
import { t, type StringKey } from '../common/strings.vi';
import { WaveCard, WaveMeter } from '../common/wave';
import { answerText } from '../player/card';
import { ProjectorScene } from './scene3d';

/*
 * Màn máy chiếu + nút MC (docs/03 mục 4, docs/06 mục 5, 6). Khung thiết kế 1920×1080, co giãn
 * theo cửa sổ. Đọc thẳng trạng thái máy MC (loop.s); mọi thay đổi đi qua loop.command.
 */

const W = 1920,
  H = 1080;
const LINK_KEY = 'mtc_short_link';
const URGENT_MS = 1500; // thông báo khẩn giữa màn (docs/06 mục 4.7)

type Results = NonNullable<GameState['results']>;
export type ProjectorOpts = {
  loop: HostLoop;
  now: () => number;
  code: string;
  /** Chế độ thử (?dev=1): "Hiện luật" không cần đủ người. */
  dev: boolean;
  /** false = không dựng cảnh 3D (?nogl=1: E2E chạy nhiều trang WebGL phần mềm cùng lúc). */
  gl: boolean;
  close: () => void;
};

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', parent?: HTMLElement, text?: string) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) setText(e, text);
  parent?.append(e);
  return e;
};
const roleName = (r: Role) => t(`role.${r}` as StringKey);
const roleVar = (r: Role) => `var(--role-${r.replace('_', '-')})`;
/** Gán chữ chỉ khi đổi (gọi mỗi khung hình). */
const put = (e: HTMLElement, text: string) => {
  if (e.dataset.t === text) return;
  e.dataset.t = text;
  setText(e, text);
};
const clock = (sec: number) => {
  const s = Math.max(0, Math.ceil(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};
const stars = (n: number, parent: HTMLElement, cls = 'p-stars') => {
  const row = el('div', cls, parent);
  for (let i = 1; i <= 3; i++) row.append(starIcon('ico-star' + (i <= n ? ' on' : '')));
  return row;
};

export class Projector {
  private frameEl = el('div', 'proj');
  private view = el('div', 'p-view', this.frameEl);
  private bar = el('div', 'p-bar', this.frameEl);
  private alert = el('button', 'p-alert', this.frameEl, t('host.hidden'));
  private modal = el('div', 'p-modal', this.frameEl);
  private urgentEl = el('div', 'p-urgent', this.frameEl);
  private urgentTimer = 0;
  private card = new WaveCard('wc-proj');
  /** Số trụ chặn được ở đòn gần nhất (cảnh kết tối theo số này). */
  private blocked = 0;
  // Âm thanh theo diễn biến (docs/06 mục 8).
  private cdSeen = 0;
  private waveSeen = -1;
  private tickSeen = 0;
  private starsSeen = 0;
  private scene: ProjectorScene | null = null;
  private key = '';
  private refresh: (() => void) | null = null;
  private ticker: { text: string; at: number }[] = [];
  private tickerHidden = false;
  private logSeen = 0;
  private round = 0;
  private emptySince = byRole<number | null>(() => null);
  private stepKey = '';
  private stepStart = 0;
  private confirmUntil = 0;
  private buttons: Record<string, HTMLButtonElement> = {};

  constructor(private o: ProjectorOpts) {
    const canvas = el('canvas', 'proj-canvas');
    document.body.append(canvas, this.frameEl);
    try {
      if (o.gl) this.scene = new ProjectorScene(canvas, b);
      else canvas.remove();
    } catch {
      canvas.remove(); // không có WebGL: máy chiếu vẫn chạy phần chữ
    }
    this.alert.hidden = true;
    this.modal.hidden = true;
    this.urgentEl.hidden = true;
    this.frameEl.append(this.card.root);
    addEventListener('keydown', (e) => {
      if ((e.key === 'm' || e.key === 'M') && !(e.target instanceof HTMLInputElement))
        sound.setMuted(!sound.isMuted());
    });
    this.alert.addEventListener('click', () => (this.alert.hidden = true));
    // docs/05 mục 5: tab MC bị ẩn thì setInterval chậm lại → báo trên tiêu đề tab và khi quay lại.
    const title = document.title;
    document.addEventListener('visibilitychange', () => {
      document.title = document.hidden ? t('host.hidden') : title;
      if (document.hidden) this.alert.hidden = false;
    });
    this.buildBar();
    const fit = () =>
      this.frameEl.style.setProperty('--k', String(Math.min(innerWidth / W, innerHeight / H)));
    addEventListener('resize', fit);
    fit();
    requestAnimationFrame((n) => this.frame(n));
  }

  private get s() {
    return this.o.loop.s;
  }

  private frame(now: number) {
    requestAnimationFrame((n) => this.frame(n));
    const s = this.s,
      t0 = gameTime(s, this.o.now());
    this.trackLog(s, t0);
    this.cues(s, t0);
    const key = this.viewKey(s);
    if (key !== this.key) {
      this.key = key;
      this.view.textContent = '';
      this.refresh = null;
      document.body.dataset.phase = s.phase;
      this.build(s);
      this.scene?.stage.resize();
    }
    this.refresh?.();
    this.updateBar(s);
    this.frameEl.classList.toggle('alarm', s.phase === 'PLAY' && !!s.wave);
    this.frameEl.dataset.rule = s.wave ? b.waves[s.wave.index]!.rule : '';
    if (this.scene)
      this.scene.frame(now, s, this.o.loop.seen, s.phase !== 'LOBBY', this.wave(s), this.blocked, t0);
  }

  private wave(s: GameState): PublicState['wave'] {
    return (
      s.wave && { index: s.wave.index, targets: s.wave.targets, focus: s.wave.focus, status: waveRows(s, b) }
    );
  }

  /** Khóa dựng lại DOM: chỉ dựng khi pha / bước / ván đổi. */
  private viewKey(s: GameState) {
    return `${s.round}:${s.phase}:${s.phase === 'RESULTS' ? s.step : ''}`;
  }

  private build(s: GameState) {
    const v = this.view;
    if (s.phase === 'LOBBY') this.lobby(v);
    else if (s.phase === 'RULES') this.rules(v);
    else if (s.phase === 'PLAY') this.play(v);
    else if (s.phase === 'RESULTS' && s.results) this.results(v, s.results, s.step);
    else if (s.phase === 'DEBRIEF' && s.results) this.debrief(v, s.results);
  }

  // ---------- LOBBY ----------
  private lobby(v: HTMLElement) {
    const left = el('div', 'p-join', v);
    el('div', 'p-label', left, t('mc.link'));
    const link = el('input', 'p-link', left);
    const base = new URL('./', location.href);
    link.value = localStorage.getItem(LINK_KEY) ?? base.host + base.pathname;
    link.placeholder = t('mc.linkEdit');
    link.setAttribute('aria-label', t('mc.linkEdit'));
    link.addEventListener('change', () => localStorage.setItem(LINK_KEY, link.value.trim()));
    el('div', 'p-label', left, t('mc.code'));
    el('div', 'p-code', left, this.o.code);
    const qr = el('div', 'p-qr', left);
    qr.innerHTML = renderSVG(new URL(`./?room=${this.o.code}`, location.href).href, { border: 1 });
    const count = el('div', 'p-count', left);

    const cols = el('div', 'p-names', v);
    const lists = byRole((r) => {
      const col = el('div', 'p-col', cols);
      col.style.setProperty('--role', roleVar(r));
      const head = el('div', 'p-col-head', col);
      head.append(badgeIcon(r));
      el('span', '', head, roleName(r));
      return { n: el('b', '', head), list: el('ul', '', col) };
    });
    let sig = '';
    this.refresh = () => {
      const s = this.s,
        people = Object.values(s.players)
          .filter((p) => p.role)
          .sort((a, c) => a.joinOrder - c.joinOrder);
      const next = people.map((p) => `${p.uid}:${p.role}:${p.name}:${+p.active}`).join('|') + s.hideNames;
      if (next === sig) return;
      sig = next;
      const active = people.filter((p) => p.active);
      setText(count, t('mc.players', { n: active.length }));
      for (const r of ROLES) {
        const mine = active.filter((p) => p.role === r);
        lists[r].n.textContent = String(mine.length);
        lists[r].list.textContent = '';
        lists[r].list.classList.toggle('dense', mine.length > 12);
        for (const p of mine) {
          const li = el('li', '', lists[r].list, s.hideNames ? '•••' : p.name);
          li.addEventListener('click', () => this.rename(p.uid, p.name, p.joinOrder));
        }
      }
    };
  }

  /** A08: bấm tên → "Đổi thành Người chơi {n}". */
  private rename(uid: string, name: string, n: number) {
    const m = this.modal;
    m.textContent = '';
    m.hidden = false;
    const box = el('div', 'p-modal-box', m);
    el('div', 'p-modal-name', box, name);
    const ok = el('button', 'p-btn', box, t('mc.rename', { n }));
    const no = el('button', 'p-btn ghost', box, t('mc.cancel'));
    ok.addEventListener('click', () => {
      this.o.loop.command({ type: 'rename', uid, name: t('mc.renamed', { n }) });
      m.hidden = true;
    });
    no.addEventListener('click', () => (m.hidden = true));
  }

  // ---------- RULES ----------
  private rules(v: HTMLElement) {
    const box = el('div', 'p-rules', v);
    const list = el('ul', '', box);
    (['rules.1', 'rules.2', 'rules.3'] as const).forEach((k, i) => {
      const li = el('li', '', list);
      li.append(ruleIcon(i));
      el('span', '', li, t(k));
    });
    el('p', 'p-note', box, t('rules.note'));
    const cd = el('div', 'p-countdown', v);
    const hint = el('div', 'p-suggest', v);
    this.refresh = () => {
      const s = this.s,
        now = gameTime(s, this.o.now());
      cd.hidden = s.countdownT === null;
      if (s.countdownT !== null)
        put(cd, String(Math.max(1, Math.ceil(s.countdownT + b.timing.countdownSec - now))));
      box.hidden = s.countdownT !== null;
      put(hint, t('mc.suggest', { a: clock(now), b: clock(b.timing.rulesSec) }));
    };
  }

  // ---------- PLAY ----------
  private play(v: HTMLElement) {
    const clockEl = el('div', 'p-clock', v);
    const bars = el('div', 'p-bars', v);
    const bar = byRole((r) => {
      const col = el('div', 'p-pillar', bars);
      col.style.setProperty('--role', roleVar(r));
      const pct = el('div', 'p-pct', col);
      const tube = el('div', 'p-tube', col);
      const fill = el('div', 'p-fill', tube);
      const capLine = el('div', 'p-cap', tube);
      const foot = el('div', 'p-foot-role', col);
      foot.append(badgeIcon(r));
      const members = el('div', 'p-members', col);
      return { pct, fill, capLine, members };
    });
    // Cột giữa trên: bảng báo động (một khối mỗi trụ bị nhắm) + thông báo Quan trọng.
    const top = el('div', 'p-top', v);
    const wave = el('div', 'p-wave', top);
    const head = el('div', 'p-wave-head', wave);
    const waveTitle = el('div', 'p-wave-title', head);
    const waveLeft = el('div', 'p-wave-left', head);
    const rowsEl = el('div', 'p-wave-rows', wave);
    const meters = byRole(() => new WaveMeter());
    const notice = el('div', 'p-notice', top);
    // Mũi tên lớn chỉ vào trụ mục tiêu + số người còn thiếu (docs/06 mục 5).
    const marks = byRole(() => {
      const m = el('div', 'p-mark', v);
      m.append(arrowIcon());
      return { m, text: el('div', '', m) };
    });
    const endEl = el('div', 'p-end', v, t('end.stand'));
    const ticker = el('ul', 'p-ticker', v);
    const empty = el('div', 'p-empty', v);
    const emptyText = el('div', '', empty);
    const move = el('button', 'p-btn', empty);
    let moveTo: Role | null = null;
    move.addEventListener('click', () => moveTo && this.o.loop.command({ type: 'moveOne', to: moveTo }));
    const pause = el('div', 'p-pause', v, t('pause.title'));
    let tickSig = '';
    this.refresh = () => {
      const s = this.s,
        now = gameTime(s, this.o.now()),
        members = membersByRole(s);
      // Đồng hồ đếm tới đòn cuối; sau đó là cảnh kết "Mặt trận đứng vững!".
      const last = lastImpactAt(b),
        ending = now >= last;
      put(clockEl, clock(last - now));
      clockEl.classList.toggle('last', last - now <= 10);
      clockEl.hidden = ending;
      endEl.hidden = !ending;
      for (const r of ROLES) {
        const h = s.pillars[r].h,
          c = cap(s.pillars, r, b);
        put(bar[r].pct, `${Math.round(h)}%`);
        bar[r].fill.style.height = `${h}%`;
        bar[r].capLine.style.bottom = `${c}%`;
        bar[r].capLine.hidden = r === 'dan_toc' || c >= 100;
        put(bar[r].members, t('mc.players', { n: members[r] }));
      }
      // Báo động: tên đợt + giây tới đòn + dòng trạng thái từng trụ (docs/02 mục 4).
      wave.hidden = !s.wave;
      if (s.wave) {
        const w = b.waves[s.wave.index]!,
          one = s.wave.targets[0]!;
        put(
          waveTitle,
          s.wave.targets.length > 1
            ? t('wave.bannerAll')
            : t('wave.banner', { n: s.wave.index + 1, name: w.name, X: roleName(one) }),
        );
        put(waveLeft, t('wave.impactIn', { s: Math.max(0, Math.ceil(w.impactAt - now)) }));
        const rows = waveRows(s, b);
        rowsEl.classList.toggle('many', rows.length > 1);
        if (rowsEl.childElementCount !== rows.length)
          rowsEl.replaceChildren(...rows.map((x) => meters[x.target].root));
        for (const x of rows) meters[x.target].set(x.target, x, w.rule, s.wave.focus === x.target);
      }
      const status = s.wave ? waveRows(s, b) : [];
      // Canvas phủ cả cửa sổ; khung chữ 1920×1080 co theo --k và căn giữa.
      const k = Math.min(innerWidth / W, innerHeight / H),
        ox = (innerWidth - W * k) / 2,
        oy = (innerHeight - H * k) / 2;
      // Vùng HUD (toạ độ khung 1920×1080) mà chip trên đầu trụ phải tránh.
      const hud = status.length
        ? [top, bars].map((e) => {
            const q = e.getBoundingClientRect();
            return {
              l: (q.left - ox) / k,
              t: (q.top - oy) / k,
              r: (q.right - ox) / k,
              b: (q.bottom - oy) / k,
            };
          })
        : [];
      const surgeWave = !!s.wave && b.waves[s.wave.index]!.rule === 'surge';
      for (const r of ROLES) {
        const x = status.find((y) => y.target === r),
          // Đợt 3: bảng đã đủ 4 dòng, chỉ trụ bị dồn giữ mũi tên (không chip).
          show = surgeWave ? s.wave?.focus === r : !!x && !x.closed,
          at = x && show ? this.scene?.screen(r) : null,
          m = marks[r].m;
        marks[r].text.hidden = surgeWave;
        m.hidden = !at;
        if (!at || !x) continue;
        put(marks[r].text, x.need > 0 ? t('wave.need', { k: x.need }) : t('wave.needRoles'));
        m.classList.toggle('focus', s.wave?.focus === r);
        // Chip neo đáy trên đỉnh trụ; chạm vùng HUD thì dời xuống dưới chân trụ (mũi tên chỉ lên).
        const fx = (at.x - ox) / k,
          fy = (at.y - oy) / k,
          w = m.offsetWidth / 2,
          h = m.offsetHeight,
          hits = fy - h < 8 || hud.some((q) => fx + w > q.l && fx - w < q.r && fy > q.t && fy - h < q.b),
          low = hits ? this.scene?.screen(r, true) : null;
        m.classList.toggle('below', !!low);
        m.style.transform = low
          ? `translate(${(low.x - ox) / k}px, ${(low.y - oy) / k}px) translate(-50%, 0)`
          : `translate(${fx}px, ${Math.max(h + 8, fy)}px) translate(-50%, -100%)`;
      }
      // Quan trọng: đòn dồn (đợt 3), dự báo mục tiêu (trước báo động) hoặc "Trụ Dân tộc cần lên!".
      const surge = s.wave?.focus ?? null,
        f = s.wave ? null : forecastTarget(now, s.pillars, b),
        capOn =
          !ending &&
          capReached(
            byRole((r) => s.pillars[r].h),
            byRole((r) => cap(s.pillars, r, b)),
          );
      notice.hidden = !surge && !f && !capOn;
      notice.classList.toggle('forecast', !!f && !surge);
      notice.classList.toggle('surge', !!surge);
      if (surge) put(notice, t('wave.surge', { X: roleName(surge) }));
      else if (f) put(notice, t('forecast.lowest', { X: roleName(f) }));
      else if (capOn) put(notice, t('cap.needDanToc'));
      const sig = this.ticker.map((l) => l.text).join('\n');
      if (sig !== tickSig) {
        tickSig = sig;
        ticker.textContent = '';
        for (const l of this.ticker) el('li', '', ticker, l.text);
      }
      // docs/02 mục 4.5: trụ trống quá emptyPillarWarnSec → cảnh báo + nút chuyển 1 người.
      moveTo =
        ROLES.find((r) => {
          const since = this.emptySince[r];
          return since !== null && now - since >= b.timing.emptyPillarWarnSec;
        }) ?? null;
      const donor = ROLES.some((r) => members[r] >= 2);
      empty.hidden = !moveTo || !donor;
      if (moveTo) {
        put(emptyText, t('mc.empty', { X: roleName(moveTo) }));
        put(move, t('mc.move', { X: roleName(moveTo) }));
      }
      pause.hidden = s.pausedAt === null;
    };
  }

  /** Dải sự kiện + theo dõi trụ trống, từ log của máy MC. */
  private trackLog(s: GameState, now: number) {
    if (s.round !== this.round) {
      this.round = s.round;
      this.logSeen = 0;
      this.ticker = [];
      this.emptySince = byRole(() => null);
    }
    if (s.hideNames !== this.tickerHidden) {
      this.tickerHidden = s.hideNames;
      this.ticker = [];
    }
    const at = performance.now(),
      name = (uid: string) => (s.hideNames ? '•••' : (s.players[uid]?.name ?? ''));
    for (; this.logSeen < s.log.length; this.logSeen++) {
      const e = s.log[this.logSeen]!;
      let text = '';
      if (e.type === 'deliver' && e.kind === 'build')
        text = t('ticker.build', { name: name(e.uid), X: roleName(e.pillar) });
      if (e.type === 'deliver' && e.kind === 'support')
        text = t('ticker.support', { name: name(e.uid), X: roleName(e.pillar) });
      if (e.type === 'move') text = t('ticker.move', { name: name(e.uid), X: roleName(e.to) });
      if (text) this.ticker.push({ text, at });
      // Hiệu ứng / âm chỉ cho sự kiện vừa xảy ra (không phát lại log cũ khi mở lại trang).
      if (e.t < now - 1 || s.phase !== 'PLAY') continue;
      const from = e.type === 'deliver' ? s.players[e.uid]?.pos : null;
      if (e.type === 'deliver' && e.applied !== 'none' && from) this.scene?.fly(from, e.pillar);
      if (e.type === 'wave_impact') {
        const worst = Object.entries(e.hits).sort((x, y) => (y[1]?.dmg ?? 0) - (x[1]?.dmg ?? 0))[0];
        const d = worst?.[1]?.dmg ?? 0,
          cfg = b.waves.find((w) => w.id === e.wave)!;
        this.scene?.impact(
          cfg.rule,
          Object.fromEntries(Object.entries(e.hits).map(([r, h]) => [r, h.dmg])),
          Object.fromEntries(Object.entries(e.hits).flatMap(([r, h]) => (h.missing ? [[r, h.missing]] : []))),
        );
        this.blocked = Object.values(e.hits).filter((h) => h.dmg < 0.5).length;
        if (d < 0.5) {
          this.urgent(t('wave.blockedName', { name: cfg.name }), 'good');
          sound.blocked();
        } else {
          this.urgent(t('wave.hit', { X: roleName(worst![0] as Role), d: Math.round(d) }), 'bad');
          sound.hit();
        }
      }
    }
    this.ticker = this.ticker.filter((l) => at - l.at < b.timing.tickerLineSec * 1000).slice(-3);
    if (s.phase !== 'PLAY') return;
    const members = membersByRole(s);
    for (const r of ROLES) this.emptySince[r] = members[r] > 0 ? null : (this.emptySince[r] ?? now);
  }

  /** Khẩn: chữ lớn giữa màn 1,5 s. */
  private urgent(text: string, tone: 'enemy' | 'good' | 'bad') {
    const u = this.urgentEl;
    setText(u, text);
    u.className = 'p-urgent ' + tone;
    u.hidden = false;
    u.style.animation = 'none';
    void u.offsetWidth;
    u.style.animation = '';
    clearTimeout(this.urgentTimer);
    this.urgentTimer = window.setTimeout(() => (u.hidden = true), URGENT_MS);
  }

  /** Nhạc nền, đếm ngược, báo động, tích tắc 5 s cuối, sao tổng kết (docs/06 mục 8). */
  private cues(s: GameState, now: number) {
    sound.music((s.phase === 'LOBBY' || s.phase === 'PLAY') && s.pausedAt === null);
    const cd =
      s.phase === 'RULES' && s.countdownT !== null
        ? Math.max(1, Math.ceil(s.countdownT + b.timing.countdownSec - now))
        : 0;
    if (cd !== this.cdSeen) {
      if (cd) sound.countdown(false);
      else if (this.cdSeen && s.phase === 'PLAY') sound.countdown(true);
    }
    this.cdSeen = cd;
    const w = s.phase === 'PLAY' ? s.wave : null;
    if (w && w.index !== this.waveSeen) {
      const cfg = b.waves[w.index]!;
      if (now - cfg.warnAt < 2) {
        // Thẻ đòn dải ngang + camera lướt tới trụ mục tiêu (đợt 3: trụ đầu tiên thấp nhất).
        sound.waveAlarm(cfg.rule, true);
        this.card.show(cfg.rule, w.index + 1, cfg.name, b.timing.waveCardSec);
        if (w.targets.length === 1) this.scene?.focusOn(w.targets[0]!, b.timing.waveCardSec);
      }
      this.waveSeen = w.index;
    }
    if (!w && s.phase !== 'PLAY') this.waveSeen = -1;
    const left = w ? Math.ceil(b.waves[w.index]!.impactAt - now) : 0;
    if (left >= 1 && left <= 5 && left !== this.tickSeen && s.pausedAt === null) sound.tick(left, true);
    this.tickSeen = left;
    if (s.phase === 'RESULTS' && s.step === 0 && s.results && this.starsSeen !== s.round) {
      this.starsSeen = s.round;
      sound.stars(s.results.real.stars);
    }
  }

  // ---------- RESULTS ----------
  private results(v: HTMLElement, r: Results, step: number) {
    const s = this.s;
    if (step === 0) {
      const box = el('div', 'p-res p-res0', v);
      stars(r.real.stars, box);
      el('h2', '', box, t(r.real.key as StringKey, { X: roleName(r.real.lowest) }));
      el(
        'p',
        '',
        box,
        t('end.sub', { X: roleName(r.real.lowest), h: Math.round(r.real.lowestH) }) +
          (r.endedEarly ? ' · ' + t('end.early') : ''),
      );
    } else if (step === 1) {
      const box = el('div', 'p-res p-res1', v);
      // Bớt chữ (M5-6): tiêu đề, biểu đồ, chú thích + sao, một câu nhận xét; giả định MC nói (docs/09).
      el('h2', '', box, t('cf.title'));
      this.chart(box, r);
      // Hai đường phản thực là mô phỏng: nhãn "Giả định" ngắn trên biểu đồ (MC nói giả định, docs/09).
      el('div', 'p-assume', box.querySelector('.p-chart') as HTMLElement, t('cf.assume'));
      const k1 = r.comments.k1;
      el('p', 'p-comment', box, t(k1.key as StringKey, { d: 'd' in k1 ? (k1.d ?? 0) : 0 }));
    } else if (step === 2) {
      const box = el('div', 'p-res p-res2', v);
      el('h2', '', box, t(r.mostWrong.key as StringKey));
      const cards = el('div', 'p-cards', box);
      for (const row of r.mostWrong.rows) {
        const q = questionBank.questions.find((x) => x.id === row.qid);
        if (!q) continue;
        const c = el('div', 'p-card', cards);
        el('div', 'p-rate', c, t('wrong.rate', { p: Math.round(row.rate * 100) }));
        el('p', 'p-q', c, q.prompt);
        el('p', 'p-a', c, t('summary.answer', { a: answerText(q) }));
      }
    } else {
      const box = el('div', 'p-res p-res3', v);
      el('h2', '', box, t('titles.title'));
      const cards = el('div', 'p-cards', box);
      for (const a of r.titles) {
        const p = s.players[a.uid],
          role = p?.role;
        const c = el('div', 'p-card p-title', cards);
        if (role) {
          c.style.setProperty('--role', roleVar(role));
          c.append(badgeIcon(role));
        }
        el('div', 'p-title-name', c, t(a.key as StringKey));
        el('div', 'p-person', c, s.hideNames ? '•••' : (p?.name ?? ''));
        if (role) el('div', 'p-role', c, roleName(role));
        el('p', 'p-e', c, t(`${a.key}.why` as StringKey));
      }
    }
    const foot = el('div', 'p-suggest', v);
    this.refresh = () => {
      const st = this.s,
        now = gameTime(st, this.o.now()),
        key = `${st.round}:${st.step}`;
      if (key !== this.stepKey) {
        this.stepKey = key;
        this.stepStart = now;
      }
      put(
        foot,
        t('mc.step', { n: st.step + 1, m: b.timing.resultsStepSec.length }) +
          ' · ' +
          t('mc.suggest', { a: clock(now - this.stepStart), b: clock(b.timing.resultsStepSec[st.step]!) }),
      );
    };
  }

  /** Biểu đồ phản thực: avg(h) theo thời gian, 3 đường (docs/02 mục 7.3). */
  private chart(box: HTMLElement, r: Results) {
    const w = 1200,
      h = 440,
      pad = 48;
    const end = Math.max(1, r.real.samples.at(-1)?.t ?? b.timing.playSec);
    const avg = (x: Record<Role, number>) => ROLES.reduce((a, k) => a + x[k], 0) / ROLES.length;
    const pts = (samples: { t: number; h: Record<Role, number> }[]) =>
      samples
        .map((e) => `${pad + (e.t / end) * (w - 2 * pad)},${h - pad - (avg(e.h) / 100) * (h - 2 * pad)}`)
        .join(' ');
    const lines = [
      { cls: 'real', key: 'cf.real', samples: r.real.samples, stars: r.real.stars },
      { cls: 'k1', key: 'cf.k1', samples: r.k1.samples, stars: r.k1.stars },
      { cls: 'k2', key: 'cf.k2', samples: r.k2.samples, stars: r.k2.stars },
    ] as const;
    const grid = [0, 25, 50, 75, 100]
      .map((y) => {
        const Y = h - pad - (y / 100) * (h - 2 * pad);
        return `<line class="g" x1="${pad}" x2="${w - pad}" y1="${Y}" y2="${Y}"/><text x="${pad - 10}" y="${Y + 8}">${y}</text>`;
      })
      .join('');
    const wrap = el('div', 'p-chart', box);
    wrap.innerHTML = `<svg viewBox="0 0 ${w} ${h}">${grid}${lines
      .map((l) => `<polyline class="${l.cls}" points="${pts(l.samples)}"/>`)
      .join('')}</svg>`;
    const legend = el('div', 'p-legend', box);
    for (const l of lines) {
      const item = el('div', 'p-legend-item ' + l.cls, legend);
      el('i', '', item);
      el('span', '', item, t(l.key));
      stars(l.stars, item, 'p-stars small');
    }
  }

  // ---------- DEBRIEF ----------
  private debrief(v: HTMLElement, r: Results) {
    stars(r.real.stars, v, 'p-stars corner');
    const box = el('div', 'p-debrief', v);
    const list = el('ul', 'p-lines', box);
    for (const k of ['debrief.1', 'debrief.2', 'debrief.3', 'debrief.4'] as const) el('li', '', list, t(k));
    el('h3', '', box, t('debrief.discuss'));
    const qs = el('ol', 'p-questions', box);
    for (const k of ['debrief.q1', 'debrief.q2'] as const) el('li', '', qs, t(k));
  }

  // ---------- Nút MC ----------
  private buildBar() {
    const add = (id: string, key: StringKey, run: () => void, cls = '') => {
      const btn = el('button', 'p-btn ' + cls, this.bar, t(key));
      btn.addEventListener('click', run);
      this.buttons[id] = btn;
    };
    add('rules', 'mc.start', () => this.o.loop.command({ type: 'startRules', force: this.o.dev }));
    add('play', 'mc.play', () => this.o.loop.command({ type: 'startPlay' }));
    add('prev', 'mc.prev', () => this.o.loop.command({ type: 'prev' }), 'ghost');
    add('next', 'mc.next', () => this.o.loop.command({ type: 'next' }));
    add('pause', 'mc.pause', () =>
      this.s.pausedAt === null
        ? this.o.loop.command({ type: 'pause', reason: 'mc' })
        : this.o.loop.command({ type: 'resume' }),
    );
    add(
      'names',
      'mc.hideNames',
      () => this.o.loop.command({ type: 'hideNames', on: !this.s.hideNames }),
      'ghost',
    );
    add(
      'end',
      'mc.endEarly',
      () => {
        // Kết thúc sớm 2 bước: lần đầu chỉ đổi nút, bấm lần hai trong endConfirmSec mới kết thúc.
        const at = performance.now();
        if (at < this.confirmUntil) {
          this.confirmUntil = 0;
          this.o.loop.command({ type: 'endEarly' });
        } else this.confirmUntil = at + b.timing.endConfirmSec * 1000;
      },
      'danger',
    );
    add('newRound', 'mc.newRound', () => this.o.loop.command({ type: 'newRound' }));
    add('close', 'mc.close', () => this.o.close(), 'ghost');
  }

  private updateBar(s: GameState) {
    const B = this.buttons,
      ph = s.phase,
      n = Object.values(s.players).filter((p) => p.active && p.role).length,
      min = b.roles.minPlayersToStart;
    const show = (id: string, on: boolean) => (B[id]!.hidden = !on);
    show('rules', ph === 'LOBBY');
    B.rules!.disabled = n < min && !this.o.dev;
    B.rules!.title = B.rules!.disabled ? t('mc.needPlayers', { n: min }) : '';
    show('play', ph === 'RULES' && s.countdownT === null);
    B.play!.disabled = s.pausedAt !== null;
    show('prev', ph === 'RESULTS');
    B.prev!.disabled = s.step === 0;
    show('next', ph === 'RESULTS');
    show('pause', ph === 'RULES' || ph === 'PLAY' || ph === 'RESULTS');
    put(B.pause!, t(s.pausedAt === null ? 'mc.pause' : 'mc.resume'));
    show('names', ph === 'LOBBY' || ph === 'PLAY');
    put(B.names!, t(s.hideNames ? 'mc.showNames' : 'mc.hideNames'));
    show('end', ph === 'PLAY');
    const confirming = performance.now() < this.confirmUntil;
    put(B.end!, t(confirming ? 'mc.endConfirm' : 'mc.endEarly'));
    B.end!.classList.toggle('confirm', confirming);
    show('newRound', ph === 'DEBRIEF');
    show('close', ph === 'LOBBY' || ph === 'DEBRIEF');
  }
}
