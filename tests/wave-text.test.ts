import { describe, expect, it } from 'vitest';
import { waveNeedText } from '../src/ui/common/wave';

describe('dòng chính banner báo động (docs/06 mục 4.5, wave.need)', () => {
  it('"Cần thêm {k} người", không có tiền tố tên trụ', () => {
    expect(waveNeedText({ inRing: 3, shield: 4, required: 8, need: 4 })).toBe('Cần thêm 4 người');
  });
  it('đủ lá chắn thì "Vòng tay khép kín!"', () => {
    expect(waveNeedText({ inRing: 8, shield: 8, required: 8, need: 0 })).toBe('Vòng tay khép kín!');
  });
});
