import { questionBank } from '../../engine/questions';
import type { Role } from '../../engine/types';
import type { Results } from '../../net/types';
import { badgeIcon, ruleIcon, setText, starIcon } from '../common/icons';
import { t, type StringKey } from '../common/strings.vi';
import { answerText } from './card';

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', parent?: HTMLElement, text?: string) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) setText(e, text);
  parent?.append(e);
  return e;
};
const roleName = (r: Role) => t(`role.${r}` as StringKey);
const roleVar = (r: Role) => `var(--role-${r.replace('_', '-')})`;

/** Lớp phủ toàn màn; show(build) thay nội dung, hide() ẩn. */
export class Overlay {
  readonly root = el('div', 'overlay');
  private kind = '';
  constructor(cls: string) {
    this.root.classList.add(cls);
    this.root.hidden = true;
    document.body.append(this.root);
  }
  /** Dựng lại chỉ khi khóa nội dung đổi (tránh dựng DOM mỗi khung hình). */
  show(kind: string, build: (panel: HTMLElement) => void) {
    this.root.hidden = false;
    if (kind === this.kind) return;
    this.kind = kind;
    this.root.textContent = '';
    build(el('div', 'overlay-panel', this.root));
  }
  hide() {
    this.root.hidden = true;
    this.kind = '';
  }
}

/** Thẻ vai (docs/06 mục 4.2): huy hiệu lớn + tên trụ + câu nhiệm vụ + 3 biểu tượng luật. */
export function roleCard(panel: HTMLElement, role: Role) {
  panel.style.setProperty('--role', roleVar(role));
  panel.append(badgeIcon(role));
  el('h2', '', panel, roleName(role));
  el('p', '', panel, t(`mission.${role}` as StringKey));
  const row = el('div', 'rule-row', panel);
  (['rules.icon.1', 'rules.icon.2', 'rules.icon.3'] as const).forEach((k, i) => {
    const cell = el('div', 'rule-cell', row);
    cell.append(ruleIcon(i));
    el('span', '', cell, t(k));
  });
}

/** Màn luật trong RULES (cùng nội dung máy chiếu) + đếm ngược 3-2-1. */
export function rulesScreen(panel: HTMLElement, countdown: number | null) {
  if (countdown !== null) {
    el('div', 'countdown', panel, String(countdown));
    return;
  }
  panel.classList.add('rules-panel');
  const list = el('ul', 'rules-list', panel);
  (['rules.1', 'rules.2', 'rules.3'] as const).forEach((k, i) => {
    const li = el('li', '', list);
    li.append(ruleIcon(i));
    el('span', '', li, t(k));
  });
  el('p', 'rules-note', panel, t('rules.note'));
}

/** Tổng kết cá nhân (docs/06 mục 4.6). */
export function summary(panel: HTMLElement, r: Results, uid: string) {
  const me = r.people[uid];
  const stars = el('div', 'stars', panel);
  for (let i = 1; i <= 3; i++) {
    const s = starIcon('ico-star' + (i <= r.real.stars ? ' on' : ''));
    stars.append(s);
  }
  el('h2', '', panel, t(r.real.key as StringKey, { X: roleName(r.real.lowest) }));
  el(
    'p',
    'summary-sub',
    panel,
    t('end.sub', { X: roleName(r.real.lowest), h: Math.round(r.real.lowestH) }) +
      (r.endedEarly ? ' · ' + t('end.early') : ''),
  );
  if (!me) return;
  const tiles = el('div', 'tiles', panel);
  const tile = (n: string, key: StringKey) => {
    const d = el('div', 'tile', tiles);
    el('b', '', d, n);
    el('span', '', d, t(key));
  };
  tile(String(me.builds), 'summary.builds');
  tile(String(me.supports), 'summary.supports');
  tile(String(me.defenses), 'summary.defenses');
  tile(`${me.correct}/${me.attempts}`, 'summary.accuracy');
  if (me.carryingAtEnd) el('p', 'summary-sub', panel, t('summary.carrying'));
  if (!me.wrong.length) return;
  const list = el('div', 'wrong-list', panel);
  el('h3', '', list, t('summary.wrong'));
  for (const qid of me.wrong) {
    const q = questionBank.questions.find((x) => x.id === qid);
    if (!q) continue;
    const item = el('div', 'wrong-item', list);
    el('p', 'q', item, q.prompt);
    el('p', 'a', item, t('summary.answer', { a: answerText(q) }));
    el('p', 'e', item, q.explain);
  }
}

export function debrief(panel: HTMLElement) {
  el('h2', '', panel, t('debrief.look'));
  const list = el('ul', 'debrief-lines', panel);
  for (const k of ['debrief.1', 'debrief.2', 'debrief.3', 'debrief.4'] as const) el('li', '', list, t(k));
}

/** Chế độ thẻ khi máy không có WebGL (E12): đèn thành nút, giao sợi chỉ bằng nút. */
export function noGl(
  panel: HTMLElement,
  actions: { key: StringKey; params?: Record<string, string>; enabled: boolean; run: () => void }[],
) {
  el('h2', '', panel, t('nogl.title'));
  el('p', 'summary-sub', panel, t('nogl.tip'));
  const row = el('div', 'nogl-actions', panel);
  for (const a of actions) {
    const b = el('button', 'btn', row, t(a.key, a.params));
    b.disabled = !a.enabled;
    b.addEventListener('click', a.run);
  }
}
