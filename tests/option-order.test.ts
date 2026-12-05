import { expect, it } from 'vitest';
import { balance as b } from '../src/engine/balance';
import { optionOrder, questionBank as bank, queueSeed } from '../src/engine/questions';
import { createGame, hostReduce } from '../src/engine/reducer';
import { answerText } from '../src/ui/player/card';

it('B09 thứ tự đáp án tái lập theo phòng/ván/uid/qid, không luôn là thứ tự gốc', () => {
  const seed = queueSeed('1234', 1, 'player');
  const singles = bank.questions.filter((q) => q.type === 'single');
  for (const q of singles) expect(optionOrder(q, seed)).toEqual(optionOrder(q, seed));
  expect(singles.some((q) => optionOrder(q, seed).some((orig, display) => orig !== display))).toBe(true);
  expect(
    singles.some(
      (q) => optionOrder(q, seed).join() !== optionOrder(q, queueSeed('1234', 2, 'player')).join(),
    ),
  ).toBe(true);
});

it('E09 đáp án hiển thị ánh xạ về chỉ số gốc được host chấm đúng; answerText không phụ thuộc thứ tự', () => {
  for (const q of bank.questions.filter((q) => q.pool === 'shared')) {
    const s = createGame('1234', 0, b);
    const ctx = { b, bank, blocked: [] };
    hostReduce(s, { type: 'join', uid: 'player', name: 'Lan', now: 0 }, ctx);
    hostReduce(s, { type: 'startRules', force: true, now: 0 }, ctx);
    hostReduce(s, { type: 'startPlay', now: 0 }, ctx);
    const now = b.timing.countdownSec * 1000;
    hostReduce(s, { type: 'tick', now }, ctx);
    const order = optionOrder(q, queueSeed('1234', s.round, 'player'));
    const displayed = order.indexOf(q.answer);
    hostReduce(
      s,
      {
        type: 'action',
        uid: 'player',
        seq: 1,
        now,
        action: { type: 'answer', round: s.round, qid: q.id, choice: order[displayed]! },
      },
      ctx,
    );
    expect(s.players.player!.carrying, q.id).toBe(true);
    expect(s.players.player!.answered[q.id], q.id).toBe(1);
    if (q.type === 'single') expect(answerText(q)).toBe(q.options[q.answer]);
    if (q.type === 'forces') {
      expect(order).toEqual([0, 1, 2]);
      expect(answerText(q)).toBe(bank.forceOptions[q.answer]);
    }
  }
});
