import { describe, expect, it } from 'vitest';
import { shieldText, waveNeedText } from '../src/ui/common/wave';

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
});
