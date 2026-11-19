import { defineConfig } from 'vitest/config';
export default defineConfig({
  esbuild: { jsx: 'automatic' },
  // Real password hashing and SQLite fixtures contend when every file spawns a
  // worker. Keep file execution bounded; tests still exercise concurrent calls.
  test: { maxWorkers: 1, environment: 'node', include: ['server/tests/**/*.test.ts', 'shared/tests/**/*.test.ts', 'client/tests/**/*.test.tsx'] },
});
