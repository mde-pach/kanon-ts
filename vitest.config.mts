import { kanon } from '@kanon/vitest';
import { defineConfig } from 'vitest/config';

// The scenarios beside each package's entry point, with the steps beside them:
//   bun run vitest run
/** @internal */
export default defineConfig({
  plugins: [kanon()],
  test: { testTimeout: 60_000 },
});
