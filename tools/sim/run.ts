import { writeFileSync, readFileSync, existsSync } from 'node:fs';
import { balance } from '../../src/engine/balance';
import { botGame, strategies } from './bots';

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
      for (let i = 0; i < games; i++) {
        try {
          const s = botGame(strategy, n, acc, [n, acc, i].join(':'));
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
      }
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
rows.push(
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
