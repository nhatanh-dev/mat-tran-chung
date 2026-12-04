import { describe, expect, it } from 'vitest';
import raw from '../config/balance.json';
import { balance, parseBalance } from '../src/engine/balance';

describe('config/balance.json', () => {
  it('đúng schema', () => {
    expect(balance.timing.playSec).toBeGreaterThan(0);
    expect(Object.keys(balance.map.pillars).sort()).toEqual([...balance.roles.order].sort());
  });

  it('từ chối cấu hình sai (đợt đánh trước cảnh báo, thiếu khóa)', () => {
    const w0 = raw.waves[0]!;
    expect(() => parseBalance({ ...raw, waves: [{ ...w0, impactAt: w0.warnAt }] })).toThrow();
    expect(() => parseBalance({ ...raw, pillars: { ...raw.pillars, max: undefined } })).toThrow();
  });
});
