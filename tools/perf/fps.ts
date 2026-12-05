// Đo fps cảnh xem thử trên GPU thật của máy này, bỏ giới hạn vsync để thấy dư địa.
// Cần `npm run dev` đang chạy ở cổng 5173. Dùng: npm run perf
import { chromium } from '@playwright/test';

const browser = await chromium.launch({
  args: [
    '--use-angle=d3d11',
    '--enable-gpu',
    '--ignore-gpu-blocklist',
    '--disable-gpu-vsync',
    '--disable-frame-rate-limit',
  ],
});
const rows = [];
for (const [w, h] of [
  [1366, 768],
  [1920, 1080],
] as const)
  for (const view of ['play', 'overview'])
    for (const low of ['0', '1']) {
      // dpr 1,25 giống màn laptop đo (1920×1080, tỉ lệ 125%).
      const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1.25 });
      // tsx (esbuild keepNames) chèn __name vào hàm gửi sang trang.
      await ctx.addInitScript({ content: 'window.__name = (f) => f;' });
      const page = await ctx.newPage();
      await page.goto(`http://localhost:5173/?dev=1&view=${view}&low=${low}`);
      await page.waitForFunction(() => window.__mtc?.ready);
      await page.waitForTimeout(3000);
      const r = await page.evaluate(
        () =>
          new Promise<{ fps: number; p95: number; gpu: string; low: boolean }>((done) => {
            const gl = document.querySelector('canvas')!.getContext('webgl2')!;
            const ext = gl.getExtension('WEBGL_debug_renderer_info')!;
            const gpu = String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL));
            const times: number[] = [];
            let last = performance.now();
            const end = last + 6000;
            const tick = (now: number) => {
              times.push(now - last);
              last = now;
              if (now < end) return requestAnimationFrame(tick);
              times.sort((a, b) => a - b);
              done({
                fps: (1000 * times.length) / times.reduce((a, b) => a + b, 0),
                p95: times[Math.floor(times.length * 0.95)]!,
                gpu,
                low: window.__mtc!.low(),
              });
            };
            requestAnimationFrame(tick);
          }),
      );
      rows.push({
        size: `${w}x${h}`,
        view,
        mode: r.low ? 'nhẹ' : 'thường',
        fps: r.fps.toFixed(0),
        p95ms: r.p95.toFixed(1),
        gpu: r.gpu.replace(/^ANGLE \(/, '').slice(0, 36),
      });
      await ctx.close();
    }
console.table(rows);
await browser.close();
