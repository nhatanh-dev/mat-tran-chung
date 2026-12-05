import { expect, it } from 'vitest';
import { balance as b } from '../src/engine/balance';
import { byRole } from '../src/engine/pillars';
import { capReached, forecastTarget } from '../src/ui/common/notices';

const p = (h: [number, number, number, number]) =>
  byRole((r) => ({ h: h[b.roles.order.indexOf(r)]!, pending: 0 }));

it('dự báo mục tiêu chỉ trong forecastSec trước warnAt của đợt "lowest", theo trụ thấp nhất hiện tại', () => {
  const w = b.waves[0]!,
    pillars = p([40, 30, 10, 20]);
  const lowest = b.roles.order[2]!;
  expect(forecastTarget(w.warnAt - b.timing.forecastSec - 0.1, pillars, b)).toBeNull();
  expect(forecastTarget(w.warnAt - b.timing.forecastSec, pillars, b)).toBe(lowest);
  expect(forecastTarget(w.warnAt - 0.1, pillars, b)).toBe(lowest);
  expect(forecastTarget(w.warnAt, pillars, b)).toBeNull();
  // Đợt "all" không dự báo.
  expect(forecastTarget(b.waves[2]!.warnAt - 1, pillars, b)).toBeNull();
});

it('"Trụ Dân tộc cần lên!" khi một trụ quốc tế chạm trần dưới 100%', () => {
  const h = byRole(() => 30),
    caps = byRole(() => 100);
  expect(capReached(h, caps)).toBe(false);
  caps.a_phi = 30;
  expect(capReached(h, caps)).toBe(true);
  h.a_phi = 29;
  expect(capReached(h, caps)).toBe(false);
});
