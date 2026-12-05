import { describe, expect, it } from 'vitest';
import { balance } from '../src/engine/balance';
import { shieldSplit, shieldText, waveNeedText } from '../src/ui/common/wave';

describe('dòng chính banner báo động (docs/06 mục 4.5, wave.need)', () => {
  it('"Cần thêm {k} người", không có tiền tố tên trụ', () => {
    expect(waveNeedText({ inRing: 3, shield: 4, required: 8, need: 4 })).toBe('Cần thêm 4 người');
  });
  it('đợt 1: đủ người nhưng thiếu vai thì "Cần đủ mọi vai"', () => {
    expect(waveNeedText({ inRing: 8, shield: 8, required: 8, need: 0, closed: false })).toBe(
      'Cần đủ mọi vai',
    );
  });
  it('đạt thì chữ theo đợt', () => {
    const ok = { inRing: 8, shield: 8, required: 8, need: 0 };
    expect(waveNeedText(ok, 'divide')).toBe('Đủ 4 vai!');
    expect(waveNeedText(ok, 'pairs')).toBe('Vòng tay khép kín!');
    expect(waveNeedText(ok, 'surge')).toBe('Đã giữ!');
  });
  it('thanh lá chắn không vượt mẫu (chi viện đưa 43 > 26)', () => {
    expect(shieldText({ shield: 43, required: 26 })).toBe('26/26 ✓');
    expect(shieldText({ shield: 24, required: 26 })).toBe('24/26');
  });
  it('thanh chia người và chi viện, chặn tổng ở mẫu và ưu tiên phần người', () => {
    const required = 10 * balance.shield.defenderWeight;
    expect(shieldSplit({ counted: 4, shield: required * 0.7, required })).toEqual({
      people: 0.4,
      support: expect.closeTo(0.3),
    });
    expect(shieldSplit({ counted: 4, shield: required * 2, required })).toEqual({
      people: 0.4,
      support: 0.6,
    });
    expect(shieldSplit({ counted: 20, shield: required * 2, required })).toEqual({ people: 1, support: 0 });
    expect(shieldSplit({ counted: 0, shield: required, required })).toEqual({ people: 0, support: 1 });
    expect(shieldSplit({ counted: 4, shield: required, required: 0 })).toEqual({ people: 0, support: 0 });
  });
});
