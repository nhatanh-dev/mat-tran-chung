import { writeFileSync, readFileSync, existsSync, readdirSync } from 'node:fs';
import { balance } from '../../src/engine/balance';
import { simulate } from '../../src/engine/simulate';
import { distance } from '../../src/engine/waves';
import { botGame, strategies } from './bots';

const root = new URL('../../', import.meta.url);
const reachAvg = balance.stars.find((s) => s.stars === 3)!.minAvg;
// Nearest-rank; ván không chạm tính là vô cùng để p90 phản ánh đúng phần không tới.
function percentile(sorted: number[], p: number) {
  const v = sorted[Math.max(0, Math.ceil(p * sorted.length) - 1)]!;
  return Number.isFinite(v) ? v.toFixed(1) : 'không chạm';
}

const file = new URL('./report.md', import.meta.url);
const heading = '## Nhật ký chỉnh balance.json';
const history = existsSync(file) ? readFileSync(file, 'utf8').split(heading)[1]?.trim() : undefined;
const rows = [
  '# M1 · Mô phỏng cân bằng',
  '',
  '50 ván mỗi tổ hợp. Hạt giống gồm sĩ số, độ chính xác và số thứ tự ván.',
  '',
  '| Chiến lược | N | Chính xác | 0 sao | 1 sao | 2 sao | 3 sao | TB độ cao | TB trụ thấp nhất |',
  '|---|---:|---:|---:|---:|---:|---:|---:|---:|',
];
const pace = [
  `| Chiến lược | N | Chính xác | Số ván chạm | p10 (s) | Trung vị (s) | p90 (s) |`,
  '|---|---:|---:|---:|---:|---:|---:|',
];
const targets = [
  '| Mục tiêu | N | Chính xác | Tỉ lệ | Điều kiện | Kết quả |',
  '|---|---:|---:|---:|---|---|',
];
let errors = 0,
  failed = false;
for (const strategy of strategies)
  for (const n of [20, 30, 40])
    for (const acc of [0.5, 0.65, 0.8]) {
      const stars = [0, 0, 0, 0],
        games = 50;
      let avg = 0,
        low = 0;
      const reach: number[] = [];
      for (let i = 0; i < games; i++) {
        let at = Infinity;
        try {
          const s = botGame(strategy, n, acc, [n, acc, i].join(':'), balance, (t, g) => {
            const h =
              balance.roles.order.reduce((sum, r) => sum + g.pillars[r].h, 0) / balance.roles.order.length;
            if (at === Infinity && h >= reachAvg) at = t;
          });
          const result = s.results!.real;
          if (!Number.isFinite(result.avg) || !Number.isFinite(result.lowestH) || s.phase !== 'RESULTS')
            throw Error('Kết quả không hợp lệ');
          stars[result.stars] = stars[result.stars]! + 1;
          avg += result.avg;
          low += result.lowestH;
        } catch (err) {
          if (!errors) console.error(err);
          errors++;
        }
        reach.push(at);
      }
      reach.sort((a, c) => a - c);
      pace.push(
        `| ${strategy} | ${n} | ${acc} | ${reach.filter(Number.isFinite).length}/${games} | ${[0.1, 0.5, 0.9].map((p) => percentile(reach, p)).join(' | ')} |`,
      );
      rows.push(
        `| ${strategy} | ${n} | ${acc} | ${stars.join(' | ')} | ${(avg / games).toFixed(2)} | ${(low / games).toFixed(2)} |`,
      );
      function check(label: string, share: number, threshold: number, maximum = false) {
        const ok = maximum ? share <= threshold : share >= threshold;
        failed ||= !ok;
        targets.push(
          `| ${label} | ${n} | ${acc} | ${(share * 100).toFixed(0)}% | ${maximum ? '≤' : '≥'} ${threshold * 100}% | ${ok ? 'Đạt' : 'Không đạt'} |`,
        );
      }
      const config = balance.botTargets;
      if (strategy === 'balanced')
        check('balanced_any (0 sao)', stars[0]! / games, config.balanced_any.maxZeroStarShare!, true);
      const key =
        strategy === 'selfish' && acc === 0.5
          ? 'selfish_acc50'
          : strategy === 'balanced' && acc === 0.65
            ? 'balanced_acc65'
            : strategy === 'balanced' && acc === 0.8
              ? 'balanced_acc80'
              : strategy === 'noDanToc' && acc === 0.8
                ? 'noDanToc_acc80'
                : null;
      if (key) {
        const target = config[key];
        const count = stars.reduce(
          (sum, v, i) => sum + (i >= (target.minStars ?? 0) && i <= (target.maxStars ?? 3) ? v : 0),
          0,
        );
        check(key, count / games, target.minShare!);
      }
    }
// F01 chạy lại đúng 20 ván như tests/results.test.ts.
let f01 = 0,
  f01Times = true;
for (let i = 0; i < 20; i++) {
  const s = botGame('random', [20, 30, 40][i % 3]!, [0.5, 0.65, 0.8][i % 3]!, 'F01:' + i);
  const replay = simulate(s.log, balance, 'identity').samples,
    recorded = s.log.filter((e) => e.type === 'pillars');
  f01Times &&= replay.length === recorded.length && recorded.every((e, j) => replay[j]!.t === e.t);
  for (const [j, e] of recorded.entries())
    for (const r of balance.roles.order) f01 = Math.max(f01, Math.abs(e.h[r] - (replay[j]?.h[r] ?? NaN)));
}
const move = Math.max(
  ...balance.map.lamps.flatMap((l) =>
    Object.values(balance.map.pillars).map((c) => distance(l, c) - balance.map.ringOuter),
  ),
);
const summary = new URL('coverage/coverage-summary.json', root);
const coverage = existsSync(summary)
  ? `${(JSON.parse(readFileSync(summary, 'utf8')) as { total: { lines: { pct: number } } }).total.lines.pct}% dòng (lần chạy \`npm run test\` gần nhất; ngưỡng 90%)`
  : 'chưa có số đo, chạy `npm run test` trước';

// ID trong docs/04 (nhóm B, C, D, F) đối chiếu với tên test `it('<ID> ...`.
const testIds = new Set(
  readdirSync(new URL('tests/', root))
    .filter((f) => f.endsWith('.test.ts'))
    .flatMap((f) =>
      [...readFileSync(new URL('tests/' + f, root), 'utf8').matchAll(/\bit\('([A-Z]\d{2}) /g)].map(
        (m) => m[1],
      ),
    ),
);
const partial: Record<string, string> = {
  B11: 'Unit phần máy MC (dedupe theo seq). Hàng đợi gửi khi mất mạng là E2E ở M3.',
  D09: 'Unit phần máy MC (dời đòn khi tạm dừng). Mất kết nối thật là E2E ở M3–M4.',
  D10: 'Unit phần engine. Khóa thẻ và nhân vật đứng yên trên máy người chơi kiểm ở M2/E2E.',
};
const ids = [
  '| ID | Loại test (docs/04) | Có test | Ghi chú |',
  '|---|---|---|---|',
  ...[
    ...readFileSync(new URL('docs/04-edge-cases.md', root), 'utf8').matchAll(
      /^\| ([BCDF]\d{2}) \|.*\| ([^|]+) \|\s*$/gm,
    ),
  ].map(
    ([, id, kind]) =>
      `| ${id} | ${kind!.trim()} | ${testIds.has(id!) ? 'Có' : 'Chưa'} | ${partial[id!] ?? (testIds.has(id!) ? '' : 'Chưa viết')} |`,
  ),
];

rows.push(
  '',
  `## Nhịp độ: thời điểm trung bình 4 trụ chạm ${reachAvg}`,
  '',
  'Giây tính từ đầu PLAY, lấy mẫu mỗi 200 ms, lần chạm đầu tiên. Ván không chạm tính là vô cùng khi xếp hạng.',
  '',
  ...pace,
  '',
  '## Kiểm tra khác',
  '',
  `- T-MOVE-01: đèn xa nhất tới mép ngoài vòng mất ${(move / balance.movement.speed).toFixed(2)} s (cần ≤ 8 s): ${move / balance.movement.speed <= 8 ? 'Đạt' : 'Không đạt'}.`,
  `- F01 (20 ván bot random): mốc lấy mẫu ${f01Times ? 'khớp' : 'lệch'}, sai lệch độ cao lớn nhất ${f01.toExponential(1)} (cần ≤ 0,01): ${f01Times && f01 <= 0.01 ? 'Đạt' : 'Không đạt'}.`,
  `- Coverage \`src/engine/\`: ${coverage}.`,
  '',
  '## ID test nhóm B, C, D, F (docs/04)',
  '',
  ...ids,
  '',
  '## Đối chiếu mục tiêu',
  '',
  ...targets,
  '',
  `Số lỗi: ${errors}.`,
  '',
  heading,
  '',
  history ?? 'Chưa chỉnh.',
  '',
);
writeFileSync(file, rows.join('\n'));
console.log(targets.join('\n'), `\nSố lỗi: ${errors}`);
if (failed || errors) process.exitCode = 1;
