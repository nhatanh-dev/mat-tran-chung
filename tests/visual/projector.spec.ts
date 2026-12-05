import { expect, test, type Page } from '@playwright/test';

// Màn máy chiếu (docs/06 mục 5, 6, 10): host.html?local=1 = máy MC + bot trên mạng giả, không Firebase.
const SIZES = [
  [1280, 720],
  [1366, 768],
  [1536, 864],
  [1920, 1080],
] as const;
type Api = NonNullable<Window['__host']>;
/** Mỗi view: dựng cảnh trong trang (tua giờ máy chủ bằng skip); hàm được chép sang trang nên chỉ dùng
 *  tham số. countdownSec = 3, cảnh báo đợt 1 ở t = 40, PLAY dài 210 s; n = số lần bấm "Tiếp". */
const toResults = (m: Api, n: number) => {
  m.startRules();
  m.startPlay();
  m.skip!(3 + 210.5);
  for (let i = 0; i < n; i++) m.next();
};
const VIEWS: [string, (m: Api, n: number) => void, number?][] = [
  ['lobby', () => {}],
  ['rules', (m) => m.startRules()],
  ['play', (m) => (m.startRules(), m.startPlay(), m.skip!(3 + 30))],
  ['alarm', (m) => (m.startRules(), m.startPlay(), m.skip!(3 + 45))],
  ['alarm-all', (m) => (m.startRules(), m.startPlay(), m.skip!(3 + 165))],
  ['results-1', toResults, 0],
  ['results-2', toResults, 1],
  ['results-3', toResults, 2],
  ['results-4', toResults, 3],
  ['debrief', toResults, 4],
];
// Khối không được đè nhau và phải nằm trong màn.
const BOXES = ['.p-bar', '.p-clock', '.p-bars', '.p-top', '.p-ticker', '.p-empty', '.p-res', '.p-suggest'];

async function check(page: Page, width: number, height: number) {
  const overflow = await page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>('.proj *')]
      .filter(
        (el) =>
          el.offsetParent !== null &&
          [...el.childNodes].some((n) => n.nodeType === Node.TEXT_NODE && n.textContent!.trim()),
      )
      .filter((el) => el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1)
      .map((el) => el.outerHTML.slice(0, 80)),
  );
  expect(overflow).toEqual([]);
  const boxes = await page.evaluate(
    (sel) =>
      sel.flatMap((s) =>
        [...document.querySelectorAll<HTMLElement>(s)]
          .filter((el) => el.offsetParent !== null && !el.closest('[hidden]'))
          .map((el) => {
            const r = el.getBoundingClientRect();
            return { s, l: r.left, t: r.top, r: r.right, b: r.bottom };
          }),
      ),
    BOXES,
  );
  for (const a of boxes) {
    expect(a.l >= -1 && a.t >= -1 && a.r <= width + 1 && a.b <= height + 1, a.s).toBe(true);
    for (const b of boxes)
      if (a.s < b.s)
        expect(a.r <= b.l || b.r <= a.l || a.b <= b.t || b.b <= a.t, `${a.s} đè ${b.s}`).toBe(true);
  }
}

for (const [name, setup, n] of VIEWS)
  for (const [width, height] of SIZES)
    test(`projector ${name} ${width}x${height}`, async ({ page }) => {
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
      await page.goto('/host.html?local=1&bots=32');
      await page.waitForFunction(() => !!window.__host && document.body.classList.contains('fonts-ready'));
      await page.waitForTimeout(1500); // bot vào phòng, chạy quanh quảng trường
      await page.evaluate(`(${setup.toString()})(window.__host, ${n ?? 0})`);
      // Tổng kết bước 1: chờ nhân vật chạy về vòng tay.
      await page.waitForTimeout(name === 'results-1' ? 4000 : name === 'alarm' ? 300 : 1500);
      await check(page, width, height);
      await page.screenshot({ path: `tests/visual/__screens__/projector-${name}-${width}x${height}.png` });
      expect(external).toEqual([]);
      expect(errors).toEqual([]);
    });
