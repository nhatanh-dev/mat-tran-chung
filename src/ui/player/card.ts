import { balance } from '../../engine/balance';
import { cardKey } from '../../engine/client';
import { optionOrder, questionBank, type Question } from '../../engine/questions';
import { forceIcon, setText } from '../common/icons';
import { t, type StringKey } from '../common/strings.vi';

/** Đáp án dài hơn ngưỡng này (ký tự) thì xếp dọc thành hàng rộng. */
const VERTICAL_OVER = 24;

export const optionText = (q: Question, orig: number) =>
  q.type === 'forces'
    ? questionBank.forceShort[orig]!
    : q.type === 'truefalse'
      ? t(orig ? 'card.false' : 'card.true')
      : q.options[orig]!;

/** Đáp án đúng ở dạng đầy đủ (dùng ở tổng kết). */
export const answerText = (q: Question) =>
  q.type === 'forces' ? questionBank.forceOptions[q.answer]! : optionText(q, q.answer);

/**
 * Thẻ câu hỏi (docs/06 mục 4.4, docs/02 mục 3.3). onChoose nhận chỉ số đáp án trong mảng gốc.
 * Đúng: "Đúng!" rồi tự đóng; sai: tô đáp án đúng, hiện giải thích trong wrongRevealMs rồi đóng.
 */
export class QuestionCard {
  readonly root = document.createElement('div');
  q: Question | null = null;
  /** Thứ tự hiển thị → chỉ số đáp án gốc. */
  order: number[] = [];
  private buttons: HTMLButtonElement[] = [];
  private explain = document.createElement('p');
  private done = false;
  private locked = false;
  private timer = 0;
  onChoose: (q: Question, choice: number) => void = () => {};
  onClose: (q: Question, answered: boolean) => void = () => {};

  constructor() {
    this.root.className = 'card panel-dark';
    this.root.setAttribute('role', 'dialog');
    this.root.hidden = true;
    addEventListener('keydown', (e) => {
      const k = cardKey(!!this.q && !this.locked, e.key, this.buttons.length);
      if (!k || !this.q) return;
      e.preventDefault();
      if (k.type === 'close') {
        if (!this.done) this.close(false);
      } else this.choose(k.index);
    });
  }

  get open() {
    return !!this.q;
  }

  /** Khóa thẻ khi tạm dừng (D10): không chọn, không đóng. */
  setLocked(locked: boolean) {
    if (locked === this.locked) return;
    this.locked = locked;
    this.root.classList.toggle('locked', locked);
    for (const b of this.buttons) b.disabled = locked || this.done;
  }

  show(q: Question, seed: string) {
    this.q = q;
    this.done = false;
    clearTimeout(this.timer);
    this.order = optionOrder(q, seed);
    const r = this.root;
    r.textContent = '';
    const tags = document.createElement('div');
    tags.className = 'card-tags';
    const tag = (key: StringKey, cls: string) => {
      const s = document.createElement('span');
      s.className = 'card-tag ' + cls;
      s.textContent = t(key);
      tags.append(s);
    };
    tag(`card.kind.${q.kind}` as StringKey, '');
    if (q.hypothetical) tag('card.hypothetical', 'hypo');
    const prompt = document.createElement('p');
    prompt.className = 'card-q';
    setText(prompt, q.prompt);
    const opts = document.createElement('div');
    const longest = Math.max(...this.order.map((o) => [...optionText(q, o)].length));
    opts.className = 'card-opts' + (longest > VERTICAL_OVER ? ' vertical' : '');
    this.buttons = this.order.map((orig, i) => {
      const b = document.createElement('button');
      b.className = 'card-opt';
      const kbd = document.createElement('kbd');
      kbd.textContent = String(i + 1);
      const label = document.createElement('span');
      label.className = 'card-opt-text';
      setText(label, optionText(q, orig));
      if (q.type === 'forces') {
        b.classList.add('force');
        b.append(kbd, forceIcon(questionBank.forceIcons[orig]!), label);
        b.title = questionBank.forceOptions[orig]!;
      } else b.append(kbd, label);
      b.disabled = this.locked;
      b.addEventListener('click', () => this.choose(i));
      opts.append(b);
      return b;
    });
    this.explain.className = 'card-explain';
    this.explain.hidden = true;
    r.append(tags, prompt, opts, this.explain);
    r.hidden = false;
  }

  /** Chọn theo vị trí hiển thị. */
  choose(i: number) {
    const q = this.q;
    if (!q || this.done || this.locked) return;
    this.done = true;
    const pick = this.order[i]!,
      correct = pick === q.answer;
    this.buttons.forEach((b, j) => {
      b.disabled = true;
      if (this.order[j] === q.answer) b.classList.add('ok');
      else if (j === i) b.classList.add('bad');
    });
    this.explain.classList.toggle('ok', correct);
    setText(this.explain, correct ? t('card.correct') : q.explain);
    this.explain.hidden = false;
    this.onChoose(q, pick);
    // docs/02 mục 3.3: "Đúng!" 0,6 s; sai thì giữ giải thích wrongRevealMs.
    this.timer = window.setTimeout(() => this.close(true), correct ? 600 : balance.answers.wrongRevealMs);
  }

  close(answered: boolean) {
    if (!this.q) return;
    clearTimeout(this.timer);
    const q = this.q;
    this.q = null;
    this.root.hidden = true;
    this.onClose(q, answered);
  }
}
