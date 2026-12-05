import type { Balance } from '../../engine/balance';
import { INTERNATIONAL, type Pillars, type Role } from '../../engine/types';
import { selectTargets } from '../../engine/waves';

/*
 * Thông báo cấp "Quan trọng" dùng chung laptop và máy chiếu (docs/06 mục 4.7). Chỉ để hiển thị:
 * mục tiêu thật vẫn do máy MC chốt tại warnAt.
 */

/** Dự báo: trong forecastSec giây trước warnAt của đợt nhắm trụ thấp nhất → trụ thấp nhất hiện tại. */
export function forecastTarget(t: number, p: Pillars, b: Balance): Role | null {
  const w = b.waves.find((w) => w.target === 'lowest' && t >= w.warnAt - b.timing.forecastSec && t < w.warnAt);
  return w ? selectTargets(p, w, b)[0]! : null;
}

/** Có trụ quốc tế đã chạm trần nội lực (trần < 100%) → "Trụ Dân tộc cần lên!". */
export const capReached = (h: Record<Role, number>, caps: Record<Role, number>) =>
  INTERNATIONAL.some((r) => caps[r] < 100 && h[r] >= caps[r] - 1e-6);
