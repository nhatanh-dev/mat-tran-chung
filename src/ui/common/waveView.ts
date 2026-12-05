import { lastImpactAt, type Balance } from '../../engine/balance';
import type { Phase, Role, Vec } from '../../engine/types';
import { pairLinks, ringOf } from '../../engine/waves';
import type { PublicState } from '../../net/types';
import type { FxView } from '../../render/waveFx';

type Person = Vec & { role: Role | null; visible: boolean };

/**
 * Trạng thái hiệu ứng đòn cho cảnh 3D, dùng chung laptop và máy chiếu (docs/06 mục 4.8). Chỉ hiển
 * thị: cặp ở đợt 2 tính lại từ vị trí đang thấy, máy MC vẫn quyết lá chắn.
 * blocked = số trụ chặn được ở đòn cuối (cảnh kết càng ít càng tối).
 */
export function waveView(
  b: Balance,
  wave: PublicState['wave'],
  phase: Phase,
  t: number,
  people: readonly Person[],
  blocked: number,
): FxView & { red: number; dark: number } {
  const play = phase === 'PLAY',
    cfg = play && wave ? b.waves[wave.index]! : null,
    rule = cfg?.rule ?? null,
    since = cfg ? t - cfg.warnAt : 0,
    last = lastImpactAt(b);
  const end = play && t >= last ? Math.min(1, (t - last) / b.timing.endSceneSec) : null;
  let roles: FxView['roles'] = null;
  const pairs: [Vec, Vec][] = [];
  if (wave && rule === 'divide')
    roles = Object.fromEntries(Object.entries(wave.status[0]?.roles ?? {}).map(([r, v]) => [r, v[0] >= v[1]]));
  if (wave && rule === 'pairs') {
    const guards = [];
    for (const [i, p] of people.entries()) {
      const ring = p.visible && p.role ? ringOf(p, b) : null;
      if (ring && p.role && wave.targets.includes(ring)) guards.push({ uid: String(i), role: p.role, pos: p, ring });
    }
    for (const [x, y] of pairLinks(guards, b)) pairs.push([x.pos, y.pos]);
  }
  const ramp = end === null ? 0 : Math.min(1, end * 3),
    n = b.roles.order.length;
  return {
    rule,
    targets: wave?.targets ?? [],
    focus: wave?.focus ?? null,
    since,
    roles,
    pairs,
    end,
    // Trời đỏ thẫm trong đợt 3, nhạt dần ở cảnh kết; cảnh kết tối theo số trụ bị trúng.
    red: rule === 'surge' ? Math.min(1, since / 1.5) : end !== null ? 1 - ramp : 0,
    dark: ramp * (0.1 + (0.6 * (n - Math.min(n, blocked))) / n),
  };
}
