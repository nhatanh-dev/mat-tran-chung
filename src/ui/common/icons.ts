import type { Role } from '../../engine/types';

// Hình huy hiệu vai (docs/06 mục 3): dùng chung cho SVG trên HUD và hình 3D trên ngực nhân vật.
// Tọa độ trong [-1, 1], trục y hướng lên.
export type Pt = [number, number];
export type BadgeShape = { outer: Pt[]; holes: Pt[][] };

function star(points: number, outer: number, inner: number, rot = Math.PI / 2): Pt[] {
  return Array.from({ length: points * 2 }, (_, i) => {
    const r = i % 2 ? inner : outer,
      a = rot + (i * Math.PI) / points;
    return [r * Math.cos(a), r * Math.sin(a)];
  });
}
function arc(r: number, a0: number, a1: number, n: number): Pt[] {
  return Array.from({ length: n + 1 }, (_, i) => {
    const a = a0 + ((a1 - a0) * i) / n;
    return [r * Math.cos(a), r * Math.sin(a)];
  });
}
// Địa cầu: hình tròn có xích đạo và kinh tuyến (4 lỗ hình quạt).
const globeHoles: Pt[][] = [0, 1, 2, 3].map((q) => {
  const a0 = (q * Math.PI) / 2,
    g = 0.2,
    sx = Math.cos(a0 + Math.PI / 4) > 0 ? 1 : -1,
    sy = Math.sin(a0 + Math.PI / 4) > 0 ? 1 : -1;
  return [[sx * 0.13, sy * 0.13] as Pt, ...arc(0.74, a0 + g, a0 + Math.PI / 2 - g, 6)];
});

export const BADGES: Record<Role, BadgeShape> = {
  dan_toc: { outer: star(5, 1, 0.42), holes: [] },
  dong_duong: {
    outer: [
      [-1, -0.62],
      [-0.42, 0.42],
      [-0.12, -0.02],
      [0.3, 0.78],
      [1, -0.62],
    ],
    holes: [],
  },
  a_phi: { outer: star(12, 1, 0.7, 0), holes: [] },
  the_gioi: { outer: arc(1, 0, Math.PI * 2, 24).slice(0, -1), holes: globeHoles },
};

const SVG = 'http://www.w3.org/2000/svg';
const pathOf = (pts: Pt[]) => 'M' + pts.map(([x, y]) => `${x.toFixed(3)} ${(-y).toFixed(3)}`).join('L') + 'Z';

function svg(viewBox: string, inner: string, cls: string): SVGSVGElement {
  const el = document.createElementNS(SVG, 'svg');
  el.setAttribute('viewBox', viewBox);
  el.setAttribute('class', cls);
  el.setAttribute('aria-hidden', 'true');
  el.innerHTML = inner;
  return el;
}

export function badgeIcon(role: Role, cls = 'ico-badge'): SVGSVGElement {
  const b = BADGES[role];
  return svg(
    '-1.1 -1.1 2.2 2.2',
    `<path fill="currentColor" fill-rule="evenodd" d="${[b.outer, ...b.holes].map(pathOf).join('')}"/>`,
    cls,
  );
}

// Mũi tên thay ký tự → (Be Vietnam Pro không có glyph này, docs/06 mục 7).
export const arrowIcon = () =>
  svg(
    '0 0 24 24',
    '<path d="M3 12h16M13 5.5 19.5 12 13 18.5" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>',
    'ico-arrow',
  );

export const threadIcon = () =>
  svg(
    '0 0 24 24',
    '<path d="M3 17c3-11 15-11 18 0" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/><path d="M6.5 17.5c2-6 9-6 11 0" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" opacity=".6"/>',
    'ico-thread',
  );

const gearPath = (() => {
  const pts: Pt[] = [];
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    for (const [da, r] of [
      [-0.3, 7.2],
      [-0.17, 10],
      [0.17, 10],
      [0.3, 7.2],
    ] as const)
      pts.push([12 + r * Math.cos(a + da), 12 + r * Math.sin(a + da)]);
  }
  return (
    'M' +
    pts.map(([x, y]) => `${x.toFixed(2)} ${y.toFixed(2)}`).join('L') +
    'ZM15 12a3 3 0 1 0-6 0 3 3 0 1 0 6 0Z'
  );
})();

// Biểu tượng 3 lực lượng (docs/06 mục 3): bánh răng, xiềng gãy, bồ câu; nền trung tính.
const FORCE_ICONS: Record<string, string> = {
  gear: `<path fill="currentColor" fill-rule="evenodd" d="${gearPath}"/>`,
  broken_chain:
    '<g fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><rect x="1.5" y="9" width="9" height="6" rx="3" transform="rotate(-35 6 12)"/><rect x="13.5" y="9" width="9" height="6" rx="3" transform="rotate(-35 18 12)"/><path d="M11 4.5 12 7M15.5 5.5 13.8 7.6M8.5 19.5l1.7-2.1M13 19.5 12 17"/></g>',
  dove: '<path fill="currentColor" d="M2.5 13.2c2.6.3 4.8-.2 6.6-1.7C8.2 8.6 8.6 5.6 10.4 3c.4 3 1.7 5.4 3.9 6.9 1.4-1.6 3.2-2.4 5.2-2.3l2 1.4-2.4.6c.2 3.9-2.2 7.4-6.4 8.4l1.6 3.4-2.6-1.6-1.6 1.6.2-3.1c-3.5-.4-6.3-2-7.8-5Z"/>',
};
export const forceIcon = (name: string) => svg('0 0 24 24', FORCE_ICONS[name] ?? '', 'ico-force');

/** Gán chữ, thay mỗi ký tự → bằng icon SVG cùng màu chữ. */
export function setText(el: Element, text: string): void {
  el.textContent = '';
  text.split('→').forEach((part, i) => {
    if (i) el.append(arrowIcon());
    el.append(part);
  });
}
