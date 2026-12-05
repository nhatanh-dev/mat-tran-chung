import { describe, expect, it } from 'vitest';
import { placeLabels, segmentHitsPillar, type Label } from '../src/render/labels';

const L = (id: number, x: number, y: number, prio = 1, depth = 10): Label => ({
  id,
  x,
  y,
  w: 80,
  h: 22,
  prio,
  depth,
});

describe('placeLabels (bảng tên không chồng nhau)', () => {
  it('giữ bảng ưu tiên cao khi chồng nhau, bất kể thứ tự vào', () => {
    expect([...placeLabels([L(1, 100, 100, 1), L(0, 110, 105, 4)])]).toEqual([0]);
  });
  it('cùng ưu tiên: bảng gần camera thắng', () => {
    expect([...placeLabels([L(1, 100, 100, 1, 30), L(2, 100, 110, 1, 5)])]).toEqual([2]);
  });
  it('không chồng thì hiện hết', () => {
    expect(placeLabels([L(1, 0, 0), L(2, 200, 0), L(3, 0, 100)]).size).toBe(3);
  });
});

describe('segmentHitsPillar (bảng bị trụ che)', () => {
  const c = { x: 0, z: 0 };
  it('tia đi xuyên thân trụ dưới đỉnh → bị che', () => {
    expect(segmentHitsPillar({ x: -10, y: 2, z: 0 }, { x: 10, y: 2, z: 0 }, c, 1.6, 5)).toBe(true);
  });
  it('tia đi trên đỉnh trụ → không che', () => {
    expect(segmentHitsPillar({ x: -10, y: 8, z: 0 }, { x: 10, y: 8, z: 0 }, c, 1.6, 5)).toBe(false);
  });
  it('trụ nằm sau bảng → không che', () => {
    expect(segmentHitsPillar({ x: -10, y: 2, z: 0 }, { x: -5, y: 2, z: 0 }, c, 1.6, 5)).toBe(false);
  });
  it('tia lệch khỏi trụ → không che', () => {
    expect(segmentHitsPillar({ x: -10, y: 2, z: 3 }, { x: 10, y: 2, z: 3 }, c, 1.6, 5)).toBe(false);
  });
});
