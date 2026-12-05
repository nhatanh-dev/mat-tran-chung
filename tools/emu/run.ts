// Chạy một lệnh bên trong Firebase Emulator (auth + database) với project demo-mtc:
// project "demo-" không bao giờ chạm tới Firebase thật. Dùng: tsx tools/emu/run.ts "<lệnh>"
// Emulator cần Java 21+: tìm trong PATH, JAVA_HOME, rồi các chỗ cài phổ biến trên Windows.
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync } from 'node:fs';
import { delimiter, join } from 'node:path';

const exe = process.platform === 'win32' ? 'java.exe' : 'java';
/** Có java phiên bản ≥ 21 (máy có thể có cả JDK cũ trong PATH). */
const hasJava = (dir?: string) => {
  const r = spawnSync(dir ? join(dir, exe) : 'java', ['-version'], { encoding: 'utf8' });
  const v = /version "(\d+)/.exec(`${r.stderr ?? ''}${r.stdout ?? ''}`);
  return r.status === 0 && !!v && Number(v[1]) >= 21;
};

function javaBin(): string | null {
  if (hasJava()) return null; // có sẵn trong PATH
  const roots = [
    process.env.JAVA_HOME,
    'C:/Program Files/Android/Android Studio/jbr',
    ...['C:/Program Files/Eclipse Adoptium', 'C:/Program Files/Java', 'C:/Program Files/Microsoft'].flatMap(
      (base) => (existsSync(base) ? readdirSync(base).map((d) => join(base, d)) : []),
    ),
  ].filter((r): r is string => !!r);
  for (const r of roots) if (hasJava(join(r, 'bin'))) return join(r, 'bin');
  throw new Error('Không tìm thấy Java 21+. Cài Temurin JDK 21 (docs/11-setup.md mục 1).');
}

const cmd = process.argv.slice(2).join(' ');
const bin = javaBin();
const env = bin ? { ...process.env, PATH: bin + delimiter + process.env.PATH } : process.env;
const r = spawnSync(
  'firebase',
  ['emulators:exec', '--only', 'auth,database', '--project', 'demo-mtc', JSON.stringify(cmd)],
  { stdio: 'inherit', shell: true, env },
);
process.exit(r.status ?? 1);
