import { cardKey } from '../../engine/client';
import { optionOrder, questionBank, type Question } from '../../engine/questions';
import { forceIcon, setText } from '../common/icons';
import { t, type StringKey } from '../common/strings.vi';

/** Thẻ câu hỏi (docs/06 mục 4.4). onChoose nhận chỉ số đáp án trong mảng gốc. */
export class QuestionCard {
  readonly root = document.createElement('div');
  private q: Question | null = null;
  private order: number[] = [];
  private buttons: HTMLButtonElement[] = [];
  private explain = document.createElement('p');
  private done = false;
  onChoose: (q: Question, choice: number) => void = () => {};
  onClose: (q: Question) => void = () => {};

  constructor() {
    this.root.className = 'card panel-dark';
    this.root.setAttribute('role', 'dialog');
    this.root.hidden = true;
    addEventListener('keydown', (e) => {
      const k = cardKey(!!this.q, e.key, this.buttons.length);
      if (!k || !this.q) return;
      e.preventDefault();
      if (k.type === 'close') this.close();
      else this.choose(k.index);
    });
  }

  get open() {
    return !!this.q;
  }

  show(q: Question, seed: string) {
    this.q = q;
    this.done = false;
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
    opts.className = 'card-opts';
    this.buttons = this.order.map((orig, i) => {
      const b = document.createElement('button');
      b.className = 'card-opt';
      const kbd = document.createElement('kbd');
      kbd.textContent = String(i + 1);
      const label = document.createElement('span');
      label.className = 'card-opt-text';
      if (q.type === 'forces') {
        b.classList.add('force');
        b.append(kbd, forceIcon(questionBank.forceIcons[orig]!), label);
        label.textContent = questionBank.forceShort[orig]!;
        b.title = questionBank.forceOptions[orig]!;
      } else {
        b.append(kbd, label);
        setText(label, q.type === 'truefalse' ? t(orig ? 'card.false' : 'card.true') : q.options[orig]!);
      }
      b.addEventListener('click', () => this.choose(i));
      opts.append(b);
      return b;
    });
    this.explain.className = 'card-explain';
    this.explain.hidden = true;
    r.append(tags, prompt, opts, this.explain);
    r.hidden = false;
  }

  /** Chọn theo vị trí hiển thị; nút đúng xanh, nút chọn sai đỏ, hiện giải thích. */
  choose(i: number) {
    const q = this.q;
    if (!q || this.done) return;
    this.done = true;
    const pick = this.order[i]!;
    this.buttons.forEach((b, j) => {
      b.disabled = true;
      if (this.order[j] === q.answer) b.classList.add('ok');
      else if (j === i) b.classList.add('bad');
    });
    setText(this.explain, q.explain);
    this.explain.hidden = false;
    this.onChoose(q, pick);
  }

  close() {
    if (!this.q) return;
    const q = this.q;
    this.q = null;
    this.root.hidden = true;
    this.onClose(q);
  }
}
