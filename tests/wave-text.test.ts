import { describe, expect, it } from 'vitest';
import { waveStatusText } from '../src/ui/common/wave';

describe('dòng trạng thái báo động (docs/02 mục 4, docs/06 wave.status)', () => {
  it('x là số người đang trong vòng, không phải tên trụ', () => {
    expect(waveStatusText({ inRing: 3, shield: 4, required: 8, need: 4 })).toBe(
      'Đang bảo vệ: 3 người · Lá chắn 4/8 · Cần thêm 4',
    );
  });
  it('đủ lá chắn thì "Vòng tay khép kín!"', () => {
    expect(waveStatusText({ inRing: 8, shield: 8, required: 8, need: 0 })).toBe('Vòng tay khép kín!');
  });
});
