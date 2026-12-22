import { defineConfig } from 'vitest/config';

export default defineConfig({
  // store.tsx is real JSX; the Expo tsconfig leaves it for Metro to compile.
  esbuild: { jsx: 'automatic' },
  test: { include: ['src/**/*.test.{ts,tsx}'] },
});
