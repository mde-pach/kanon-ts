/**
 * The entry point: the {@link kanon} plugin, and the step keywords.
 * @packageDocumentation
 */
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { type Bdd, createBdd as bindSteps } from '@kanon/core/port';
import { load, type Project } from '@kanon/core/project';
import { featureData, featureModule } from '@kanon/core/scenario';
import type { Plugin } from 'vite';
import type { TestAPI, TestContext } from 'vitest';
import type {} from 'vitest/config';
import { KanonReporter } from './reporter.js';

/**
 * Step keywords for scenarios that run with `test`, so that each step receives its fixtures
 * first, then the values its Cucumber Expression matched.
 *
 * ```ts
 * const it = test.extend<{ cart: Cart }>({ cart: async ({}, use) => use(new Cart()) });
 * const { Given, Then } = createBdd(it);
 * Then('the cart holds {int} items', ({ cart }, count: number) => expect(cart.size).toBe(count));
 * ```
 * @typeParam Fixtures - The fixtures `test` adds.
 * @param test - vitest's `test`, extended with fixtures.
 * @returns `Given`, `When` and `Then`.
 */
export function createBdd<Fixtures extends object>(test: TestAPI<Fixtures>): Bdd<Fixtures & TestContext> {
  return bindSteps<Fixtures & TestContext>(test);
}

/** Step keywords for scenarios that run with vitest's own `test`, without added fixtures. */
export const { Given, When, Then } = bindSteps<TestContext>(null);

/** Options of {@link kanon}. */
export interface Options {
  /**
   * Write the documentation model after a run in which every scenario passed. Also set by
   * `KANON_PAGES=1`. `KANON_REPORT=path` saves the run's report for `kanon pages`.
   */
  pages?: boolean;
  /** Feature files to run, instead of every one in a tests folder's level subfolders. */
  include?: string[];
  /** Step definition files for `include`d features. */
  steps?: string[];
  /** Tags of scenarios to skip, such as `@python` for scenarios that only the Python package runs. */
  skip?: string[];
}

/**
 * The vitest plugin: collects every `.feature` file in a tests folder's `unit/` or
 * `integration/` subfolder, with no registration file, and blocks network.
 * @param options - See {@link Options}.
 * @returns The plugin.
 */
export function kanon(options: Options = {}): Plugin {
  let root = process.cwd();
  let project: Project | null = null;
  let reporter: KanonReporter | null = null;
  return {
    name: 'kanon',
    config(config) {
      root = resolve(config.root ?? process.cwd());
      project = load(root);
      const tests = project?.tests ?? '__tests__';
      if (options.pages) process.env.KANON_PAGES = '1';
      const pages = process.env.KANON_PAGES === '1' || Boolean(process.env.KANON_REPORT);
      const reportFolder = join(tmpdir(), `kanon-${createHash('sha1').update(root).digest('hex').slice(0, 12)}`);
      reporter = pages && project ? new KanonReporter(project.root, reportFolder) : null;
      return {
        test: {
          include: options.include ?? [`**/${tests}/unit/**/*.feature`, `**/${tests}/integration/**/*.feature`],
          setupFiles: [fileURLToPath(new URL('./setup.js', import.meta.url))],
          ...(reporter ? { env: { KANON_REPORT_DIR: reportFolder } } : {}),
        },
      };
    },
    // Added here rather than in `config`, so that `--reporter` on the command line keeps it.
    configureVitest({ vitest, defineCacheKeyGenerator }) {
      if (reporter) vitest.config.reporters.push(reporter);
      // A feature file's module depends on its step files and on these options, which Vitest's
      // file cache does not know about: it is transformed again on every run.
      defineCacheKeyGenerator(({ id }) => ((id.split('?')[0] ?? id).endsWith('.feature') ? false : undefined));
    },
    transform(_code, id) {
      const file = id.split('?')[0] ?? id;
      if (!file.endsWith('.feature')) return null;
      const data = featureData(file, project, root, options);
      return { code: featureModule(file, data, '@kanon/vitest/runtime'), map: null };
    },
  };
}
