import { configDefaults, defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    setupFiles: ['./backend/tests/setup.ts'],
    testTimeout: 30_000,
    hookTimeout: 30_000,
    // .claude/skills/hallmark có test riêng chạy bằng node:test, không phải của dự án.
    exclude: [...configDefaults.exclude, '.claude/**'],
  },
});
