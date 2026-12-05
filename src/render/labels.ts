export type Label = { id: number; x: number; y: number; w: number; h: number; prio: number; depth: number };

/**
 * Xếp bảng tên trên màn hình: duyệt theo ưu tiên (cao trước), rồi gần camera trước;
 * bảng nào đè lên bảng đã đặt thì ẩn. x, y là tâm (px). Trả tập id được hiện.
 */
export function placeLabels(labels: readonly Label[], margin = 2): Set<number> {
  const shown: Label[] = [];
  const order = [...labels].sort((a, b) => b.prio - a.prio || a.depth - b.depth || a.id - b.id);
  for (const l of order) {
    const hit = shown.some(
      (s) =>
        Math.abs(s.x - l.x) * 2 < s.w + l.w + margin * 2 && Math.abs(s.y - l.y) * 2 < s.h + l.h + margin * 2,
    );
    if (!hit) shown.push(l);
  }
  return new Set(shown.map((l) => l.id));
}

/** Đoạn thẳng a→b (3D) có cắt thân trụ tròn tâm c, bán kính r, cao 0..top không. */
export function segmentHitsPillar(
  a: { x: number; y: number; z: number },
  b: { x: number; y: number; z: number },
  c: { x: number; z: number },
  r: number,
  top: number,
): boolean {
  const dx = b.x - a.x,
    dz = b.z - a.z,
    fx = a.x - c.x,
    fz = a.z - c.z;
  const A = dx * dx + dz * dz,
    B = 2 * (fx * dx + fz * dz),
    C = fx * fx + fz * fz - r * r;
  const disc = B * B - 4 * A * C;
  if (A === 0 || disc < 0) return false;
  const sq = Math.sqrt(disc);
  for (const t of [(-B - sq) / (2 * A), (-B + sq) / (2 * A)])
    if (t > 0 && t < 1 && a.y + (b.y - a.y) * t <= top) return true;
  return false;
}
