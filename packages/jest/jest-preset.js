// The Jest preset: `{ "preset": "@kanon/jest" }`. Run Jest with NODE_OPTIONS=--experimental-vm-modules.
import { createRequire } from 'node:module';
import { load } from '@kanon/core/project';

const require = createRequire(import.meta.url);
// The folders that hold scenarios are named in kanon.toml (`tests`), `__tests__` by default.
const tests = load(process.cwd())?.tests ?? '__tests__';

export default {
  testMatch: [`**/${tests}/{unit,integration}/**/*.feature`],
  moduleFileExtensions: ['js', 'mjs', 'cjs', 'ts', 'tsx', 'json', 'feature'],
  extensionsToTreatAsEsm: ['.feature'],
  transform: { '\\.feature$': require.resolve('./dist/transform.js') },
  setupFiles: [require.resolve('./dist/setup.js')],
  reporters: ['default', require.resolve('./dist/reporter.js')],
};
