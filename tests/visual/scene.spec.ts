import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';

// M2b: vòng chơi một máy (loopback + 29 bot) ở 4 độ phân giải (docs/06 mục 10).
const SIZES = [
  [1280, 720],
  [1366, 768],
  [1536, 864],
  [1920, 1080],
] as const;
type Q = { id: string; pool: string; type: string; prompt: string; options?: string[] };
const bank = JSON.parse(readFileSync('content/questions.json', 'utf8')) as { questions: Q[] };
const shared = bank.questions.filter((q) => q.pool === 'shared');
const by = (score: (q: Q) => number) => [...shared].sort((a, b) => score(b) - score(a))[0]!.id;
const LONGEST_PROMPT = by((q) => q.prompt.length);
const LONGEST_OPTION = by((q) => Math.max(...(q.options ?? ['']).map((o) => o.length)));
const FORCES = by((q) => (q.type === 'forces' ? q.prompt.length : 0));
const PILLARS = (
  JSON.parse(readFileSync('config/balance.json', 'utf8')) as { map: { pillars: Record<string, { x: number; z: number }> } }
).map.pillars;
// Đứng ngoài trụ Á – Phi, xa trụ bị nhắm: thấy dẫn đường (vệt, mũi tên mép màn hình, cột sáng).
const FAR = { x: String(PILLARS.a_phi!.x), z: String(PILLARS.a_phi!.z + 9) };

type Api = NonNullable<Window['__mtc']>;
/** Mỗi view: tham số URL + bước dựng cảnh chạy trong trang (tua giờ máy chủ bằng skip). */
const VIEWS: [string, string, (api: Api, arg: Record<string, string>) => void, Record<string, string>?][] = [
  ['role', '', () => {}],
  ['rules', 'auto=0', (m) => m.command('startRules')],
  ['play', 'auto=0', (m) => (m.command('startRules'), m.command('startPlay'), m.skip(40))],
  ['overview', 'auto=0', (m) => (m.command('startRules'), m.command('startPlay'), m.skip(40), m.overview(true))],
  [
    'card',
    'auto=0',
    (m, a) => (m.command('startRules'), m.command('startPlay'), m.skip(20), m.openCard(a.q!)),
    { q: LONGEST_PROMPT },
  ],
  [
    'card-long',
    'auto=0',
    (m, a) => (m.command('startRules'), m.command('startPlay'), m.skip(20), m.openCard(a.q!)),
    { q: LONGEST_OPTION },
  ],
  ['card-forces', 'auto=0', (m, a) => (m.command('startRules'), m.command('startPlay'), m.skip(20), m.openCard(a.q!)), { q: FORCES }],
  ['alarm', 'auto=0', (m) => (m.command('startRules'), m.command('startPlay'), m.skip(3 + 40.1))],
  // M7 (chỉ 1366×768): thẻ đòn giữa màn laptop; đợt 3 đã dồn đòn; cảnh kết.
  ['wave-card', 'auto=0', (m) => (m.command('startRules'), m.command('startPlay'), m.skip(3 + 40.1))],
  [
    'pairs',
    'auto=0',
    // Đứng vào vòng trụ bị nhắm (giữa các bot): thấy sợi chỉ đỏ nối các cặp khác vai.
    (m, a) => {
      m.command('startRules');
      m.command('startPlay');
      m.skip(3 + 118);
      const p = (JSON.parse(a.p!) as Record<string, { x: number; z: number }>)[m.state()!.wave!.targets[0]!]!;
      setTimeout(() => m.teleport(p.x + 4, p.z), 200);
    },
    { p: JSON.stringify(PILLARS) },
  ],
  ['surge', 'auto=0', (m) => (m.command('startRules'), m.command('startPlay'), m.skip(3 + 188))],
  ['end', 'auto=0', (m) => (m.command('startRules'), m.command('startPlay'), m.skip(3 + 198))],
  [
    'alarm-guide',
    'auto=0',
    // Dời sau một khung hình: khung đầu của PLAY đặt lại vị trí xuất phát.
    (m, a) => (m.command('startRules'), m.command('startPlay'), m.skip(3 + 40.1), setTimeout(() => m.teleport(+a.x!, +a.z!), 200)),
    FAR,
  ],
  // Đang cầm sợi chỉ (sợi chỉ lơ lửng trên đầu, docs/06 mục 4.7).
  ['carry', 'auto=0', (m, a) => (m.command('startRules'), m.command('startPlay'), m.skip(20), m.answer(a.q!, true)), { q: FORCES }],
  ['pause', 'auto=0', (m) => (m.command('startRules'), m.command('startPlay'), m.skip(30), m.pause())],
  [
    'summary',
    'auto=0',
    (m, a) => {
      m.command('startRules');
      m.command('startPlay');
      m.skip(20);
      m.answer(a.q1!, false);
      m.answer(a.q2!, false);
      m.answer(a.q3!, true);
      m.skip(60);
      m.command('endEarly');
      m.skip(1);
    },
    { q1: LONGEST_PROMPT, q2: LONGEST_OPTION, q3: FORCES },
  ],
  ['nogl', 'auto=0&nogl=1', (m) => (m.command('startRules'), m.command('startPlay'), m.skip(20))],
];
const HUD = [
  '.hud-me',
  '.hud-clock',
  '.hud-bars',
  '.hud-map',
  '.hud-hint',
  '.hud-top',
  '.hud-mute',
  '.hud-defending',
  '.card',
];

async function check(page: Page, name: string, width: number, height: number) {
  const overflow = await page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>('body *')]
      // Phần tử chữ (docs/06 mục 10): có nút chữ trực tiếp. Vạch trần trên thanh trụ cố ý nhô ra.
      .filter(
        (el) =>
          el.offsetParent !== null &&
          !el.closest('.wrong-list') && // danh sách câu sai cuộn được (docs/06 mục 4.6)
          [...el.childNodes].some((n) => n.nodeType === Node.TEXT_NODE && n.textContent!.trim()),
      )
      .filter((el) => el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1)
      .map((el) => el.outerHTML.slice(0, 80)),
  );
  expect(overflow).toEqual([]);
  // HUD và thẻ không đè nhau, không ra ngoài màn hình.
  const boxes = await page.evaluate(
    (sel) =>
      sel.flatMap((s) => {
        const el = document.querySelector<HTMLElement>(s);
        if (!el || el.offsetParent === null || el.closest('[hidden]')) return [];
        const r = el.getBoundingClientRect();
        return [{ s, l: r.left, t: r.top, r: r.right, b: r.bottom }];
      }),
    HUD,
  );
  for (const a of boxes) {
    expect(a.l >= 0 && a.t >= 0 && a.r <= width && a.b <= height, a.s).toBe(true);
    for (const b of boxes)
      if (a.s < b.s)
        expect(a.r <= b.l || b.r <= a.l || a.b <= b.t || b.b <= a.t, `${a.s} đè ${b.s}`).toBe(true);
  }
  // Lớp phủ nằm gọn trong màn hình.
  const panels = await page.evaluate(() =>
    [...document.querySelectorAll('.overlay:not([hidden]) .overlay-panel')].map((e) => {
      const r = e.getBoundingClientRect();
      return { t: r.top, b: r.bottom };
    }),
  );
  for (const p of panels) expect(p.t >= 0 && p.b <= height + 1, 'overlay-panel').toBe(true);
  if (name.startsWith('card')) {
    const lines = await page.evaluate(() => {
      const el = document.querySelector<HTMLElement>('.card-q')!;
      return el.clientHeight / parseFloat(getComputedStyle(el).lineHeight);
    });
    expect(lines).toBeLessThanOrEqual(3.05);
    const btn = await page.locator('.card-opt').first().boundingBox();
    expect(btn!.height).toBeGreaterThanOrEqual(64);
  }
}

const M7 = new Set(['wave-card', 'pairs', 'surge', 'end']);
const WAIT: Record<string, number> = { role: 0, alarm: 2400, 'alarm-guide': 2400, 'wave-card': 800, pairs: 1200, surge: 800, end: 3000 };
for (const [name, query, setup, arg] of VIEWS)
  for (const [width, height] of M7.has(name) ? ([[1366, 768]] as const) : SIZES)
    test(`scene ${name} ${width}x${height}`, async ({ page }) => {
      const external: string[] = [],
        errors: string[] = [];
      page.on('request', (r) => {
        if (!r.url().startsWith('http://localhost')) external.push(r.url());
      });
      page.on('pageerror', (e) => errors.push(e.message));
      page.on('console', (m) => {
        if (m.type() === 'error') errors.push(m.text());
      });
      await page.setViewportSize({ width, height });
      await page.goto(`/?dev=1&${query}`);
      await page.waitForFunction(() => window.__mtc?.ready && window.__mtc.role());
      await page.waitForTimeout(name === 'role' ? 1200 : 4800); // thẻ vai 4 s
      await page.evaluate(`(${setup.toString()})(window.__mtc, ${JSON.stringify(arg ?? {})})`);
      // Báo động: chụp sau thẻ đòn 2 s (banner + dẫn đường).
      await page.waitForTimeout(WAIT[name] ?? 1500);
      await check(page, name, width, height);
      await page.screenshot({ path: `tests/visual/__screens__/scene-${name}-${width}x${height}.png` });
      expect(external).toEqual([]);
      expect(errors).toEqual([]);
    });
