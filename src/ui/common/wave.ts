import { t } from './strings.vi';

/**
 * Dòng trạng thái một trụ bị nhắm (docs/02 mục 4): "Đang bảo vệ: X người · Lá chắn S/R · Cần thêm K",
 * X = số người đang trong vòng; đủ lá chắn thì "Vòng tay khép kín!". Dùng chung laptop và máy chiếu.
 */
export const waveStatusText = (s: { inRing: number; shield: number; required: number; need: number }) =>
  s.need <= 0 ? t('wave.closed') : t('wave.status', { x: s.inRing, s: s.shield, r: s.required, k: s.need });
