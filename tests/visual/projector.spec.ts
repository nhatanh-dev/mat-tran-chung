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
 *  tham số. countdownSec = 3, đợt 40/60, 105/125, 175/195 (dồn đòn 187), PLAY dài 203 s;
 *  n = số lần bấm "Tiếp". */
const toResults = (m: Api, n: number) => {
  m.startRules();
  m.startPlay();
  m.skip!(3 + 203.5);
  for (let i = 0; i < n; i++) m.next();
};
const VIEWS: [string, (m: Api, n: number) => void, number?][] = [
  ['lobby', () => {}],
  ['rules', (m) => m.startRules()],
  ['play', (m) => (m.startRules(), m.startPlay(), m.skip!(3 + 30))],
  ['alarm', (m) => (m.startRules(), m.startPlay(), m.skip!(3 + 45))],
  ['alarm-all', (m) => (m.startRules(), m.startPlay(), m.skip!(3 + 180))],
  // M7 (chỉ 1366×768): thẻ đòn, chặn được / bị trúng, cặp đợt 2, dồn đòn, cảnh kết.
  ['card-1', (m) => (m.startRules(), m.startPlay(), m.skip!(3 + 40.4))],
  ['card-2', (m) => (m.startRules(), m.startPlay(), m.skip!(3 + 105.4))],
  ['card-3', (m) => (m.startRules(), m.startPlay(), m.skip!(3 + 175.4))],
  ['blocked', (m) => (m.startRules(), m.startPlay(), m.skip!(3 + 60.2))],
  // Nhảy thẳng tới đòn (advance không chạy bot): chưa ai kịp ra vòng → bị trúng.
  ['hit', (m) => (m.startRules(), m.startPlay(), m.skip!(3 + 40.2), m.advance(19.9))],
  ['pairs', (m) => (m.startRules(), m.startPlay(), m.skip!(3 + 120))],
  ['surge', (m) => (m.startRules(), m.startPlay(), m.skip!(3 + 188))],
  ['end', (m) => (m.startRules(), m.startPlay(), m.skip!(3 + 198))],
  ['results-1', toResults, 0],
  ['results-2', toResults, 1],
  ['results-3', toResults, 2],
  ['results-4', toResults, 3],
  ['debrief', toResults, 4],
];
const M7 = new Set(['card-1', 'card-2', 'card-3', 'blocked', 'hit', 'pairs', 'surge', 'end']);
// Chờ sau khi dựng (ms): thẻ đòn hiện đủ ở 0,25–1,8 s; kết quả đòn sau mũi đâm 0,25 s; cảnh kết camera kéo lên.
const WAIT: Record<string, number> = {
  'results-1': 4000,
  alarm: 300,
  'card-1': 900,
  'card-2': 900,
  'card-3': 900,
  blocked: 650,
  hit: 900,
  pairs: 2500,
  surge: 600,
  end: 3000,
};
// Khối không được đè nhau và phải nằm trong màn.
const BOXES = [
  '.p-bar',
  '.p-clock',
  '.p-bars',
  '.p-top',
  '.p-ticker',
  '.p-empty',
  '.p-res',
  '.p-suggest',
  '.p-end',
];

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
  for (const [width, height] of M7.has(name) ? ([[1366, 768]] as const) : SIZES)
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
      await page.waitForTimeout(WAIT[name] ?? 1500);
      await page.screenshot({ path: `tests/visual/__screens__/projector-${name}-${width}x${height}.png` });
      await check(page, width, height);
      expect(external).toEqual([]);
      expect(errors).toEqual([]);
    });
