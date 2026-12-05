import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';

// M2a: cảnh 3D, HUD, thẻ câu hỏi ở 4 độ phân giải (docs/06 mục 10).
const SIZES = [
  [1280, 720],
  [1366, 768],
  [1536, 864],
  [1920, 1080],
] as const;
type Q = { id: string; type: string; prompt: string; options?: string[] };
const bank = JSON.parse(readFileSync('content/questions.json', 'utf8')) as { questions: Q[] };
const by = (score: (q: Q) => number) => [...bank.questions].sort((a, b) => score(b) - score(a))[0]!.id;
const VIEWS: [string, string][] = [
  ['play', 'hint=hint.wrongPillar'],
  ['overview', 'view=overview'],
  ['closeup', 'view=closeup'],
  ['card', 'card=1'], // câu có prompt dài nhất
  ['card-options', 'q=' + by((q) => Math.max(...(q.options ?? ['']).map((o) => o.length)))],
  ['card-forces', 'q=' + by((q) => (q.type === 'forces' ? q.prompt.length : 0))],
];
const HUD = ['.hud-me', '.hud-clock', '.hud-bars', '.hud-map', '.hud-hint', '.card'];

for (const [name, query] of VIEWS)
  for (const [width, height] of SIZES)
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
      await page.waitForFunction(() => window.__mtc?.ready);
      await page.waitForTimeout(1500);

      const overflow = await page.evaluate(() =>
        [...document.querySelectorAll<HTMLElement>('body *')]
          // Phần tử chữ (docs/06 mục 10): có nút chữ trực tiếp. Vạch trần trên thanh trụ cố ý nhô ra.
          .filter(
            (el) =>
              el.offsetParent !== null &&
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
      if (name.startsWith('card')) {
        const lines = await page.evaluate(() => {
          const el = document.querySelector<HTMLElement>('.card-q')!;
          return el.clientHeight / parseFloat(getComputedStyle(el).lineHeight);
        });
        expect(lines).toBeLessThanOrEqual(3.05);
        const btn = await page.locator('.card-opt').first().boundingBox();
        expect(btn!.height).toBeGreaterThanOrEqual(64);
      }
      await page.screenshot({ path: `tests/visual/__screens__/scene-${name}-${width}x${height}.png` });
      expect(external).toEqual([]);
      expect(errors).toEqual([]);
    });
