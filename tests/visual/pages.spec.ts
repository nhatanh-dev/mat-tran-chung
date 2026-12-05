import { expect, test } from '@playwright/test';

// docs/06 mục 10: 4 độ phân giải, font đúng, không tràn chữ, không tải tài nguyên ngoài.
const SIZES = [
  [1280, 720],
  [1366, 768],
  [1536, 864],
  [1920, 1080],
] as const;
const PAGES = [
  ['player', '/'],
  ['host', '/host.html'],
] as const;

for (const [name, path] of PAGES) {
  for (const [width, height] of SIZES) {
    test(`${name} ${width}x${height}`, async ({ page }) => {
      const external: string[] = [];
      page.on('request', (r) => {
        if (!r.url().startsWith('http://localhost')) external.push(r.url());
      });
      const errors: string[] = [];
      page.on('pageerror', (e) => errors.push(e.message));

      await page.setViewportSize({ width, height });
      await page.goto(path);
      await page.waitForSelector('body.fonts-ready h1'); // màn vào phòng / MC dựng sau boot()

      const font = await page.evaluate(() => ({
        check: document.fonts.check('16px "Be Vietnam Pro"', 'Mặt Trận Chung · Phượng → ≠'),
        faces: [...document.fonts]
          .filter((f) => f.family.replace(/"/g, '') === 'Be Vietnam Pro')
          .map((f) => f.status),
        computed: getComputedStyle(document.querySelector('h1')!).fontFamily,
      }));
      expect(font.check).toBe(true);
      expect(font.faces).toHaveLength(6);
      expect(font.faces.every((s) => s === 'loaded')).toBe(true);
      expect(font.computed).toContain('Be Vietnam Pro');

      const overflow = await page.evaluate(() =>
        [...document.querySelectorAll<HTMLElement>('body *')]
          .filter((el) => el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1)
          .map((el) => el.outerHTML.slice(0, 80)),
      );
      expect(overflow).toEqual([]);
      expect(await page.locator('h1').textContent()).toBe('Mặt Trận Chung');

      await page.screenshot({ path: `tests/visual/__screens__/${name}-${width}x${height}.png` });
      expect(external).toEqual([]);
      expect(errors).toEqual([]);
    });
  }
}
