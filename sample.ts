/**
 * The sample project every scenario of these packages works on, shared by every tests folder.
 *
 * A scenario writes a small project, runs what the packages offer on it (the `kanon` command, the
 * project's tests with vitest or Jest, VitePress with the plugin) and reads what came out. Sample
 * projects are written inside this repository, so that they resolve the packages.
 * @packageDocumentation
 */
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { main } from '@kanon/core/command';
import type { Block, Inline, NavItem, Page, Site, StepLine } from '@kanon/core/model';
import { test } from 'vitest';

const here = dirname(fileURLToPath(import.meta.url));
const samples = join(here, '.samples');
const modules = join(here, 'node_modules');

/** The test runner a sample project's own tests run with. */
export type Runner = 'vitest' | 'jest';

/** The steps a sample project's step definitions log, so a scenario can check what ran. */
const LOGGING = `import { appendFileSync } from 'node:fs';
import { Given, When, Then } from '@kanon/vitest';

const log = (keyword: string, expression: string, values: unknown[]) =>
  appendFileSync(process.env.KANON_STEP_LOG!, \`\${keyword} \${expression} \${JSON.stringify(values)}\\n\`);
`;

/** A line of the model as text: matched values in brackets, Outline columns in angle brackets. */
export function plain(inlines: Inline[]): string {
  return inlines
    .map((inline) => {
      switch (inline.type) {
        case 'value':
          return `[${inline.text}]`;
        case 'placeholder':
          return `<${inline.name}>`;
        case 'link':
          return plain(inline.text);
        default:
          return inline.text;
      }
    })
    .join('');
}

function stepLines(steps: StepLine[]): string[] {
  return steps.flatMap((step) => {
    const lines = [`${step.keyword} ${plain(step.text)}`];
    const argument = step.argument;
    if (argument?.type === 'doc_string') lines.push(...argument.content.split('\n').map((line) => `    ${line}`));
    else if (argument) lines.push(...argument.rows.map((row) => `    | ${row.join(' | ')} |`));
    return lines;
  });
}

/** Fails with both texts when they differ, ignoring trailing line breaks. */
export function equal(actual: string, expected: string): void {
  if (actual.replace(/\n+$/, '') !== expected.replace(/\n+$/, '')) {
    throw new Error(`Expected:\n${expected}\n\nActual:\n${actual}`);
  }
}

/** A sample project, and what was last run in it. */
export class Sample {
  code = 0;
  output = '';
  report: { numPassedTests: number; numFailedTests: number } | null = null;
  private stepFiles = 0;

  /**
   * @param root - The project's folder.
   * @param log - Where its step definitions log what ran.
   * @param runner - The runner its own tests run with.
   */
  constructor(
    readonly root: string,
    readonly log: string,
    readonly runner: Runner,
  ) {}

  private get extension(): string {
    // Jest runs plain JavaScript modules.
    return this.runner === 'jest' ? 'mjs' : 'ts';
  }

  // Writing the project.

  /** Writes a file of the project, creating its folders. */
  write(path: string, text: string): void {
    mkdirSync(dirname(join(this.root, path)), { recursive: true });
    writeFileSync(join(this.root, path), text);
  }

  /** Removes a file of the project. */
  remove(path: string): void {
    rmSync(join(this.root, path));
  }

  private stepsFile(folder: string): string {
    this.stepFiles += 1;
    return `${folder}/steps_${this.stepFiles}.${this.extension}`;
  }

  /** A module path from one folder to a file of another, as the runner imports it. */
  private from(folder: string, target: string): string {
    const path = relative(join(this.root, folder), join(this.root, target)).split('\\').join('/');
    const module = this.runner === 'jest' ? `${path}.mjs` : path;
    return module.startsWith('.') ? module : `./${module}`;
  }

  /** For Jest, generated code becomes plain JavaScript that imports @kanon/jest. */
  private forRunner(text: string): string {
    if (this.runner !== 'jest') return text;
    return text
      .replace(/'@kanon\/vitest'/g, "'@kanon/jest'")
      .replace(/: (?:unknown\[\]|unknown|string|number)(?=[,)=\s])/g, '')
      .replace(/ as net\.AddressInfo/g, '')
      .replace(/process\.env\.KANON_STEP_LOG!/g, 'process.env.KANON_STEP_LOG');
  }

  /** Writes step definitions, one per row (keyword, expression), that log the values they receive. */
  addSteps(folder: string, rows: string[][]): void {
    const lines = [LOGGING];
    for (const [keyword, expression] of rows) {
      lines.push(
        `\n${keyword}(${JSON.stringify(expression)}, (_: unknown, ...values: unknown[]) => log(${JSON.stringify(keyword)}, ${JSON.stringify(expression)}, values));\n`,
      );
    }
    this.write(this.stepsFile(folder), this.forRunner(lines.join('')));
  }

  /** Writes a fixture holding an empty list, documented with `doc`. */
  addFixture(name: string, folder: string, doc: string): void {
    this.write(
      `${folder}/fixtures_${name}.ts`,
      `import { test } from 'vitest';

export const it = test.extend<{ ${name}: string[] }>({
  /** ${doc} */
  // eslint-disable-next-line no-empty-pattern
  ${name}: async ({}, use) => {
    await use([]);
  },
});
`,
    );
  }

  /** Writes a documented step definition that receives a fixture. */
  addStepUsingFixture(expression: string, folder: string, fixture: string): void {
    this.write(
      `${folder}/steps_${fixture}.ts`,
      `import { createBdd } from '@kanon/vitest';
import { it } from './fixtures_${fixture}';

const { Given } = createBdd(it);

/** Starts from the ${fixture}, still empty. */
Given(${JSON.stringify(expression)}, ({ ${fixture} }) => {
  if (${fixture}.length !== 0) throw new Error('not empty');
});
`,
    );
  }

  /** Writes a step definition that opens a connection to a host. */
  addStepConnectingTo(expression: string, folder: string, host: string): void {
    this.write(
      this.stepsFile(folder),
      this.forRunner(`import net from 'node:net';
import { When } from '@kanon/vitest';

When(${JSON.stringify(expression)}, () => new Promise((resolve, reject) => {
  const socket = net.connect({ host: ${JSON.stringify(host)}, port: 80 });
  socket.setTimeout(1000, () => { socket.destroy(); reject(new Error('timeout')); });
  socket.on('connect', () => { socket.end(); resolve(undefined); });
  socket.on('error', reject);
}));
`),
    );
  }

  /** Writes a step definition that starts a local server and connects to it. */
  addStepConnectingLocally(expression: string, folder: string): void {
    this.write(
      this.stepsFile(folder),
      this.forRunner(`import net from 'node:net';
import { When } from '@kanon/vitest';

When(${JSON.stringify(expression)}, async () => {
  const server = net.createServer();
  await new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(undefined)));
  const { port } = server.address() as net.AddressInfo;
  await new Promise((resolve, reject) => {
    const socket = net.connect({ host: '127.0.0.1', port }, () => { socket.end(); resolve(undefined); });
    socket.on('error', reject);
  });
  server.close();
});
`),
    );
  }

  /** Writes a cart in one folder whose price uses a rate from another. */
  addCodeCalling(caller: string, callee: string): void {
    const returns = this.runner === 'jest' ? '' : ': number';
    this.write(`${callee}/rates.${this.extension}`, `export function rate()${returns} {\n  return 2;\n}\n`);
    this.write(
      `${caller}/cart.${this.extension}`,
      `import { rate } from ${JSON.stringify(this.from(caller, `${callee}/rates`))};\n\nexport function price(count${returns})${returns} {\n  return count * rate();\n}\n`,
    );
  }

  /** Writes a step definition that prices a cart with the folder's real code. */
  addStepCalling(expression: string, folder: string, target: string): void {
    this.write(
      this.stepsFile(folder),
      this.forRunner(`import { When } from '@kanon/vitest';
import { price } from ${JSON.stringify(this.from(folder, `${target}/cart`))};

When(${JSON.stringify(expression)}, () => {
  if (price(2) !== 4) throw new Error('wrong price');
});
`),
    );
  }

  /** Writes a step definition that prices a cart with the other folder's rate replaced. */
  addStepCallingWithReplacement(expression: string, folder: string, target: string, replaced: string): void {
    const cart = JSON.stringify(this.from(folder, `${target}/cart`));
    const rates = JSON.stringify(this.from(folder, `${replaced}/rates`));
    this.write(
      this.stepsFile(folder),
      this.runner === 'jest'
        ? `import { jest } from '@jest/globals';
import { When } from '@kanon/jest';

jest.unstable_mockModule(${rates}, () => ({ rate: () => 3 }));
const { price } = await import(${cart});

When(${JSON.stringify(expression)}, () => {
  if (price(2) !== 6) throw new Error('wrong price');
});
`
        : `import { vi } from 'vitest';
import { When } from '@kanon/vitest';
import { price } from ${cart};

vi.mock(${rates}, () => ({ rate: () => 3 }));

When(${JSON.stringify(expression)}, () => {
  if (price(2) !== 6) throw new Error('wrong price');
});
`,
    );
  }

  // Running what the packages offer.

  /** Runs the `kanon` command in the project, in this process. */
  async run(command: string): Promise<void> {
    const [program, ...argv] = command.split(' ');
    if (program !== 'kanon') throw new Error(`not a kanon command: ${command}`);
    const outcome = await main(argv, this.root);
    this.code = outcome.code;
    this.output = outcome.stdout + outcome.stderr;
  }

  /**
   * Runs the project's tests with its runner, in a process of their own.
   * @param options - Whether to write the pages, which feature file to run, where to save the report.
   */
  runTests(options: { pages?: boolean; only?: string; saveReport?: string } = {}): void {
    writeFileSync(this.log, '');
    const jest = this.runner === 'jest';
    if (jest) this.write('jest.config.mjs', "export default { preset: '@kanon/jest' };\n");
    else this.write('vitest.config.mjs', "import { kanon } from '@kanon/vitest';\nexport default { plugins: [kanon()] };\n");
    const report = join(dirname(this.root), 'report.json');
    // The sample's run starts clean of this run's own test variables.
    const inherited = Object.entries(process.env).filter(
      ([key]) => !key.startsWith('VITEST') && !['KANON_REPORT_DIR', 'KANON_PAGES', 'KANON_REPORT', 'NODE_ENV', 'TEST'].includes(key),
    );
    const environment: Record<string, string | undefined> = { ...Object.fromEntries(inherited), KANON_STEP_LOG: this.log };
    if (options.pages) environment.KANON_PAGES = '1';
    if (options.saveReport) environment.KANON_REPORT = join(this.root, options.saveReport);
    const command = jest
      ? [join(modules, 'jest', 'bin', 'jest.js'), '--json', `--outputFile=${report}`]
      : [join(modules, 'vitest', 'vitest.mjs'), 'run', '--reporter=default', '--reporter=json', `--outputFile.json=${report}`];
    if (options.only) command.push(options.only);
    if (jest) environment.NODE_OPTIONS = '--experimental-vm-modules';
    const completed = spawnSync(process.execPath, command, { cwd: this.root, env: environment, encoding: 'utf8' });
    this.code = completed.status ?? 1;
    this.output = `${completed.stdout}${completed.stderr}`;
    this.report = existsSync(report) ? (JSON.parse(readFileSync(report, 'utf8')) as Sample['report']) : null;
  }

  /** How many tests the last run passed and failed. */
  counts(): { passed: number; failed: number } {
    return { passed: this.report?.numPassedTests ?? 0, failed: this.report?.numFailedTests ?? 0 };
  }

  /** Fails with the run's output when the condition does not hold. */
  check(condition: boolean): void {
    if (!condition) throw new Error(`Unexpected run:\n${this.output}`);
  }

  /** What the sample's step definitions logged. */
  stepsRan(): string {
    return readFileSync(this.log, 'utf8');
  }

  /** Builds the project's site with VitePress and the plugin. */
  buildSite(): void {
    this.write(
      '.vitepress/config.mjs',
      "import { defineConfig } from 'vitepress';\nimport { kanon } from '@kanon/vitepress';\nexport default defineConfig(await kanon({ title: 'Shop' }));\n",
    );
    const completed = spawnSync(process.execPath, [join(modules, 'vitepress', 'bin', 'vitepress.js'), 'build'], {
      cwd: this.root,
      encoding: 'utf8',
    });
    if (completed.status !== 0) throw new Error(`${completed.stdout}${completed.stderr}`);
  }

  /** The text of a page of the built site. */
  sitePage(title: string): string {
    const id = this.page(title).id;
    const file = id.endsWith('/index') ? `${id.slice(0, -'index'.length)}index.html` : `${id}.html`;
    return readFileSync(join(this.root, '.vitepress', 'dist', file), 'utf8').replace(/<[^>]+>/g, ' ');
  }

  // Reading the documentation model.

  /** Whether the run wrote the documentation model. */
  hasPages(): boolean {
    return existsSync(join(this.root, '.kanon', 'pages.json'));
  }

  /** The documentation model the run wrote. */
  model(): Site {
    return JSON.parse(readFileSync(join(this.root, '.kanon', 'pages.json'), 'utf8')) as Site;
  }

  /** The one page with this title. */
  page(title: string): Page {
    const pages = this.model().pages.filter((page) => page.title === title);
    const [only] = pages;
    if (pages.length !== 1 || !only) throw new Error(`no single page ${title} in ${this.model().pages.map((page) => page.title).join(', ')}`);
    return only;
  }

  /** The section of the site's navigation with this title. */
  navSection(title: string): NavItem {
    const sections = this.model().nav.filter((item) => item.title === title);
    const [only] = sections;
    if (sections.length !== 1 || !only) throw new Error(`no single section ${title} in ${this.model().nav.map((item) => item.title).join(', ')}`);
    return only;
  }

  /** Navigation items, one title per line, each indented under its section. */
  navOutline(items: NavItem[], depth = 0): string {
    return items.flatMap((item) => ['  '.repeat(depth) + item.title, this.navOutline(item.children, depth + 1)]).filter(Boolean).join('\n');
  }

  /** A scenario's steps on a page, one per line, with their doc strings and data tables. */
  scenarioLines(title: string, name: string): string {
    const blocks = this.page(title).blocks;
    const index = blocks.findIndex((block) => block.type === 'heading' && plain(block.text) === name);
    if (index === -1) throw new Error(`no scenario ${name} on ${title}`);
    const steps = blocks.slice(index + 1).find((block) => block.type === 'steps');
    return stepLines(steps?.type === 'steps' ? steps.steps : []).join('\n');
  }

  /** The hand-written Markdown of a page. */
  texts(title: string): string[] {
    return this.page(title).blocks.flatMap((block) => (block.type === 'markdown' ? [block.text] : []));
  }

  /** What a page lists, with each entry's summary. */
  entries(title: string): [string, string | null][] {
    return this.page(title).blocks.flatMap((block): [string, string | null][] =>
      block.type === 'entries' ? block.items.map((item) => [plain(item.title), item.summary ?? null]) : [],
    );
  }

  /** The step of a page whose text is the expression, with the step definition it opens on. */
  openedStep(title: string, expression: string): StepLine {
    for (const block of this.page(title).blocks) {
      if (block.type !== 'steps') continue;
      const step = block.steps.find((candidate) => plain(candidate.text) === expression && candidate.detail);
      if (step) return step;
    }
    throw new Error(`no step ${expression} with its step definition on ${title}`);
  }

  /** The blocks of a fixture at the end of a page: its heading's, up to the next heading. */
  fixtureSection(title: string, name: string): Block[] {
    const blocks = this.page(title).blocks;
    const start = blocks.findIndex((block) => block.type === 'heading' && block.id === 'fixtures');
    const index = blocks.findIndex((block, at) => at > start && block.type === 'heading' && plain(block.text.slice(0, 1)) === name);
    if (start === -1 || index === -1) throw new Error(`no fixture ${name} at the end of ${title}`);
    const end = blocks.findIndex((block, at) => at > index && block.type === 'heading');
    return blocks.slice(index, end === -1 ? blocks.length : end);
  }

  /** The decision list: each record's title and status line, then its chosen option. */
  decisionLines(): string {
    return this.page('Decisions')
      .blocks.flatMap((block) => {
        if (block.type !== 'decision') return [];
        const line = [plain(block.title), ...block.meta.map((item) => plain(item))].join(' · ');
        return block.summary ? [line, block.summary] : [line];
      })
      .join('\n');
  }

  /** The scenarios a decision's page lists from one Feature. */
  scenariosShownBy(title: string, source: string): string[] {
    const blocks = this.page(title).blocks;
    const index = blocks.findIndex((block) => block.type === 'heading' && plain(block.text) === source);
    const links = blocks[index + 1];
    if (links?.type !== 'links') throw new Error(`no scenarios from ${source} on ${title}`);
    return links.items.map((item) => plain(item));
  }
}

/**
 * vitest's `test`, with an empty sample project as the `sample` fixture.
 * @param runner - The runner the sample project's own tests run with.
 * @returns The extended `test`, for `createBdd`.
 */
export function withSample(runner: Runner) {
  return test.extend<{ sample: Sample }>({
    /** An empty sample project, in a folder of its own removed after the scenario. */
    // vitest reads a fixture's dependencies from its first parameter, which must be destructured.
    // eslint-disable-next-line no-empty-pattern
    sample: async ({}, use) => {
      mkdirSync(samples, { recursive: true });
      const parent = mkdtempSync(join(samples, 'sample-'));
      const root = join(parent, 'project');
      mkdirSync(root);
      await use(new Sample(root, join(parent, 'steps.log'), runner));
      rmSync(parent, { recursive: true, force: true });
    },
  });
}
