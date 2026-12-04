import js from '@eslint/js';
import prettier from 'eslint-config-prettier';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  { ignores: ['dist', 'coverage', 'playwright-report', 'test-results', 'reference'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  prettier,
  {
    // Lõi luật phải thuần (AGENTS.md mục 3): không DOM, Three.js, Firebase, giờ thật, RNG thật.
    files: ['src/engine/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        { patterns: ['three', 'three/*', 'firebase', 'firebase/*', '**/net/**', '**/render/**', '**/ui/**'] },
      ],
      'no-restricted-properties': [
        'error',
        { object: 'Date', property: 'now', message: 'Truyền thời gian vào engine.' },
        { object: 'Math', property: 'random', message: 'Dùng engine/rng.ts có hạt giống.' },
      ],
      'no-restricted-globals': ['error', 'window', 'document', 'localStorage', 'performance'],
    },
  },
);
