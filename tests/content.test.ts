import { describe, expect, it } from 'vitest';
import raw from '../content/questions.json';
import { balance } from '../src/engine/balance';
import { parseQuestionBank, questionBank } from '../src/engine/questions';
import { graphemeLength } from '../src/engine/text';

describe('content/questions.json (docs/07 mục 2)', () => {
  const qs = questionBank.questions;

  it('đúng schema, id không trùng, answer hợp lệ, độ dài trong giới hạn', () => {
    expect(() => parseQuestionBank(raw)).not.toThrow();
  });

  it('đủ 16 câu chung và 8 câu mỗi vai', () => {
    const count = (pool: string) => qs.filter((q) => q.pool === pool).length;
    expect(count('shared')).toBe(16);
    for (const role of balance.roles.order) expect(count(role), role).toBe(8);
  });

  it('mỗi đợt (trừ mixed) có ít nhất 3 câu cùng topic trong pool shared', () => {
    for (const w of balance.waves) {
      if (w.topic === 'mixed') continue;
      const n = qs.filter((q) => q.pool === 'shared' && q.topic === w.topic).length;
      expect(n, `đợt ${w.id} (${w.topic})`).toBeGreaterThanOrEqual(3);
    }
  });

  it('schema bắt được id trùng, answer sai, câu quá dài, lệch "Giả định:" <=> hypothetical (cả hai chiều)', () => {
    const good = structuredClone(raw);
    const first = good.questions[0]!;
    const broken = [
      { ...good, questions: [...good.questions, first] },
      { ...good, questions: [{ ...first, answer: 3 }] },
      { ...good, questions: [{ ...first, prompt: 'Giả định: ' + 'a'.repeat(160) }] },
      { ...good, questions: [{ ...first, hypothetical: false }] }, // có tiền tố, hypothetical false
      { ...good, questions: [{ ...first, prompt: 'Không có tiền tố' }] }, // hypothetical true, thiếu tiền tố
    ];
    for (const b of broken) expect(() => parseQuestionBank(b)).toThrow();
  });

  it('đếm độ dài theo grapheme (dấu tổ hợp tính là một ký tự)', () => {
    expect(graphemeLength('Phượng')).toBe(6);
    expect(graphemeLength('Phu\u031Bo\u031B\u0323ng')).toBe(6); // dạng NFD
  });
});
