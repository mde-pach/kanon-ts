import { kanon } from '@kanon/vitest';
import { defineConfig } from 'vitest/config';

// Runs the core's shared features, from the core submodule, against the TypeScript packages:
//   bun run vitest run --config tests/vitest.config.mts
/** @internal */
export default defineConfig({
  plugins: [
    kanon({
      include: ['core/compatibility/features/*.feature'],
      steps: ['tests/steps.ts'],
      skip: ['@python'],
    }),
  ],
  test: { testTimeout: 60_000, exclude: ['core/compatibility/features/*-python.feature'] },
});
