/**
 * Step definitions for the core's shared features, for TypeScript.
 *
 * Sample projects are written inside this package, so that they resolve `@kanon/vitest`.
 * `kanon` runs in this process; the sample project's own tests run in a separate vitest process.
 * @packageDocumentation
 */
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { main } from '@kanon/core/cli';
import type { Block, FixtureLine, Inline, Page, Site, StepLine } from '@kanon/core/model';
import { createBdd } from '@kanon/vitest';
import { test } from 'vitest';

const here = dirname(fileURLToPath(import.meta.url));
const samples = join(here, '..', '.samples');
const modules = join(here, '..', 'node_modules');
// The runner the sample projects use: `KANON_RUNNER=jest` runs them with @kanon/jest.
const jest = process.env.KANON_RUNNER === 'jest';
const extension = jest ? 'mjs' : 'ts';

interface Sample {
  root: string;
  log: string;
  code: number;
  output: string;
  report: { numPassedTests: number; numFailedTests: number } | null;
  stepFiles: number;
  write(path: string, text: string): void;
}

const it = test.extend<{ sample: Sample }>({
  /** An empty sample project folder, removed after the scenario. */
  // vitest reads a fixture's dependencies from its first parameter, which must be destructured.
  // eslint-disable-next-line no-empty-pattern
  sample: async ({}, use) => {
    mkdirSync(samples, { recursive: true });
    const parent = mkdtempSync(join(samples, 'sample-'));
    const root = join(parent, 'project');
    mkdirSync(root);
    const sample: Sample = {
      root,
      log: join(parent, 'steps.log'),
      code: 0,
      output: '',
      report: null,
      stepFiles: 0,
      write(path, text) {
        mkdirSync(dirname(join(root, path)), { recursive: true });
        writeFileSync(join(root, path), text);
      },
    };
    await use(sample);
    rmSync(parent, { recursive: true, force: true });
  },
});

const { Given, When, Then } = createBdd(it);

Given('a project', ({ sample }) => {
  sample.write('kanon.toml', '');
});

Given('the file {string}:', ({ sample }, path: string, content: string) => {
  sample.write(path, `${content}\n`);
});

Given('an empty file {string}', ({ sample }, path: string) => {
  sample.write(path, '');
});

Given('the file {string} is removed', ({ sample }, path: string) => {
  rmSync(join(sample.root, path));
});

async function run(sample: Sample, command: string) {
  const [program, ...argv] = command.split(' ');
  if (program !== 'kanon') throw new Error(`not a kanon command: ${command}`);
  const outcome = await main(argv, sample.root);
  sample.code = outcome.code;
  sample.output = outcome.stdout + outcome.stderr;
}

Given('I ran {string}', ({ sample }, command: string) => run(sample, command));
When('I run {string}', ({ sample }, command: string) => run(sample, command));

function equal(actual: string, expected: string) {
  if (actual.replace(/\n+$/, '') !== expected.replace(/\n+$/, '')) {
    throw new Error(`Expected:\n${expected}\n\nActual:\n${actual}`);
  }
}

Then('the output is:', ({ sample }, expected: string) => equal(sample.output, expected));
Then('the output is empty', ({ sample }) => equal(sample.output, ''));
Then('it exits with code {int}', ({ sample }, code: number) => equal(String(sample.code), String(code)));
Then('the file {string} is:', ({ sample }, path: string, expected: string) =>
  equal(readFileSync(join(sample.root, path), 'utf8'), expected),
);

// Running the sample project's own tests.

function stepsFile(sample: Sample, folder: string): string {
  sample.stepFiles += 1;
  return `${folder}/steps_${sample.stepFiles}.${extension}`;
}

function from(sample: Sample, folder: string, target: string): string {
  const path = relative(join(sample.root, folder), join(sample.root, target)).split('\\').join('/');
  // Jest runs plain JavaScript modules, imported with their extension.
  const module = jest ? `${path}.mjs` : path;
  return module.startsWith('.') ? module : `./${module}`;
}

/** For Jest, generated code becomes plain JavaScript that imports @kanon/jest. */
function code(text: string): string {
  if (!jest) return text;
  return text
    .replace(/'@kanon\/vitest'/g, "'@kanon/jest'")
    .replace(/: (?:unknown\[\]|unknown|string|number)(?=[,)=\s])/g, '')
    .replace(/ as net\.AddressInfo/g, '')
    .replace(/process\.env\.KANON_STEP_LOG!/g, 'process.env.KANON_STEP_LOG');
}

const LOGGING = `import { appendFileSync } from 'node:fs';
import { Given, When, Then } from '@kanon/vitest';

const log = (keyword: string, expression: string, values: unknown[]) =>
  appendFileSync(process.env.KANON_STEP_LOG!, \`\${keyword} \${expression} \${JSON.stringify(values)}\\n\`);
`;

Given('step definitions in {string}:', ({ sample }, folder: string, table: string[][]) => {
  const lines = [LOGGING];
  for (const [keyword, expression] of table.slice(1)) {
    lines.push(
      `\n${keyword}(${JSON.stringify(expression)}, (_: unknown, ...values: unknown[]) => log(${JSON.stringify(keyword)}, ${JSON.stringify(expression)}, values));\n`,
    );
  }
  sample.write(stepsFile(sample, folder), code(lines.join('')));
});

Given('a fixture {string} in {string} documented {string}', ({ sample }, name: string, folder: string, doc: string) => {
  sample.write(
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
});

Given(
  'a step definition {string} in {string} that uses the fixture {string}',
  ({ sample }, expression: string, folder: string, fixture: string) => {
    sample.write(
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
  },
);

Given(
  'a step definition {string} in {string} that connects to {string}',
  ({ sample }, expression: string, folder: string, host: string) => {
    sample.write(
      stepsFile(sample, folder),
      code(`import net from 'node:net';
import { When } from '@kanon/vitest';

When(${JSON.stringify(expression)}, () => new Promise((resolve, reject) => {
  const socket = net.connect({ host: ${JSON.stringify(host)}, port: 80 });
  socket.setTimeout(1000, () => { socket.destroy(); reject(new Error('timeout')); });
  socket.on('connect', () => { socket.end(); resolve(undefined); });
  socket.on('error', reject);
}));
`),
    );
  },
);

Given(
  'a step definition {string} in {string} that connects to a local server',
  ({ sample }, expression: string, folder: string) => {
    sample.write(
      stepsFile(sample, folder),
      code(`import net from 'node:net';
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
  },
);

Given('code in {string} that calls code in {string}', ({ sample }, caller: string, callee: string) => {
  const returns = jest ? '' : ': number';
  sample.write(`${callee}/rates.${extension}`, `export function rate()${returns} {\n  return 2;\n}\n`);
  sample.write(
    `${caller}/cart.${extension}`,
    `import { rate } from ${JSON.stringify(from(sample, caller, `${callee}/rates`))};\n\nexport function price(count${returns})${returns} {\n  return count * rate();\n}\n`,
  );
});

Given(
  'a step definition {string} in {string} that calls the code in {string}',
  ({ sample }, expression: string, folder: string, target: string) => {
    sample.write(
      stepsFile(sample, folder),
      code(`import { When } from '@kanon/vitest';
import { price } from ${JSON.stringify(from(sample, folder, `${target}/cart`))};

When(${JSON.stringify(expression)}, () => {
  if (price(2) !== 4) throw new Error('wrong price');
});
`),
    );
  },
);

Given(
  'a step definition {string} in {string} that calls the code in {string} with {string} replaced',
  ({ sample }, expression: string, folder: string, target: string, replaced: string) => {
    const cart = JSON.stringify(from(sample, folder, `${target}/cart`));
    const rates = JSON.stringify(from(sample, folder, `${replaced}/rates`));
    sample.write(
      stepsFile(sample, folder),
      jest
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
  },
);

function testRun(sample: Sample, pages: boolean, only?: string, saveReport?: string) {
  writeFileSync(sample.log, '');
  if (jest) sample.write('jest.config.mjs', "export default { preset: '@kanon/jest' };\n");
  else sample.write('vitest.config.mjs', "import { kanon } from '@kanon/vitest';\nexport default { plugins: [kanon()] };\n");
  const report = join(dirname(sample.root), 'report.json');
  // The sample's run starts clean of this run's own test variables.
  const inherited = Object.entries(process.env).filter(
    ([key]) => !key.startsWith('VITEST') && !['KANON_REPORT_DIR', 'NODE_ENV', 'TEST'].includes(key),
  );
  const environment: Record<string, string | undefined> = { ...Object.fromEntries(inherited), KANON_STEP_LOG: sample.log };
  if (pages) environment.KANON_PAGES = '1';
  else delete environment.KANON_PAGES;
  if (saveReport) environment.KANON_REPORT = join(sample.root, saveReport);
  else delete environment.KANON_REPORT;
  const command = jest
    ? [join(modules, 'jest', 'bin', 'jest.js'), '--json', `--outputFile=${report}`]
    : [join(modules, 'vitest', 'vitest.mjs'), 'run', '--reporter=default', '--reporter=json', `--outputFile.json=${report}`];
  if (only) command.push(only);
  if (jest) environment.NODE_OPTIONS = '--experimental-vm-modules';
  const completed = spawnSync(process.execPath, command, { cwd: sample.root, env: environment, encoding: 'utf8' });
  sample.code = completed.status ?? 1;
  sample.output = `${completed.stdout}${completed.stderr}`;
  sample.report = existsSync(report) ? (JSON.parse(readFileSync(report, 'utf8')) as Sample['report']) : null;
}

When('the tests run', ({ sample }) => testRun(sample, false));
When('the tests run and pages are written', ({ sample }) => testRun(sample, true));

function counts(sample: Sample) {
  return { passed: sample.report?.numPassedTests ?? 0, failed: sample.report?.numFailedTests ?? 0 };
}

function check(condition: boolean, sample: Sample) {
  if (!condition) throw new Error(`Unexpected run:\n${sample.output}`);
}

Then('{int} scenario(s) pass(es)', ({ sample }, count: number) => {
  const { passed, failed } = counts(sample);
  check(passed === count && failed === 0, sample);
});

Then('{int} scenario(s) fail(s)', ({ sample }, count: number) => check(counts(sample).failed === count, sample));

Then('{int} scenario(s) fail(s) because an outgoing connection was blocked', ({ sample }, count: number) => {
  check(counts(sample).failed === count && sample.output.includes('ConnectionBlockedError'), sample);
});

Then('{int} scenario(s) fail(s) because it ran code from {string}', ({ sample }, count: number, folder: string) => {
  check(
    counts(sample).failed === count && sample.output.includes(`A unit scenario ran code from another folder: ${folder}/`),
    sample,
  );
});

Then('the steps ran:', ({ sample }, expected: string) => equal(readFileSync(sample.log, 'utf8'), expected));

function model(sample: Sample): Site {
  return JSON.parse(readFileSync(join(sample.root, '.kanon', 'pages.json'), 'utf8')) as Site;
}

function modelPage(sample: Sample, title: string): Page {
  const pages = model(sample).pages.filter((page) => page.title === title);
  const [only] = pages;
  if (pages.length !== 1 || !only) throw new Error(`no single page ${title} in ${model(sample).pages.map((page) => page.title).join(', ')}`);
  return only;
}

function plain(inlines: Inline[]): string {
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

function fixtureLines(items: FixtureLine[], depth = 0): string[] {
  return items.flatMap((item) => {
    const name = item.library ? `${item.name} (${item.library})` : item.name;
    const line = `${'  '.repeat(depth)}- ${name}${item.summary ? `: ${item.summary}` : ''}`;
    return [line, ...fixtureLines(item.children, depth + 1)];
  });
}

function isHeading(block: Block | undefined, text: string): boolean {
  return block?.type === 'heading' && plain(block.text) === text;
}

Then('the page {string} shows the scenario {string}:', ({ sample }, title: string, name: string, expected: string) => {
  const blocks = modelPage(sample, title).blocks;
  const index = blocks.findIndex((block) => isHeading(block, name));
  if (index === -1) throw new Error(`no scenario ${name} on ${title}`);
  const steps = blocks.slice(index + 1).find((block) => block.type === 'steps');
  equal(stepLines(steps?.type === 'steps' ? steps.steps : []).join('\n'), expected);
});

Then('the page {string} shows the text {string}', ({ sample }, title: string, text: string) => {
  const blocks = modelPage(sample, title).blocks;
  if (!blocks.some((block) => block.type === 'markdown' && block.text.includes(text))) {
    throw new Error(`no text ${text} on ${title}`);
  }
});

/** What a page lists: its entries and cards, and its linked headings with the summary under them. */
function listed(sample: Sample, title: string): [string, string | null][] {
  const blocks = modelPage(sample, title).blocks;
  return blocks.flatMap((block, index): [string, string | null][] => {
    if (block.type === 'entries' || block.type === 'cards') return block.items.map((item) => [plain(item.title), item.summary ?? null]);
    if (block.type === 'heading' && block.level === 2 && block.text[0]?.type === 'link') {
      const summary = blocks.slice(index + 1, index + 3).find((next) => next.type === 'markdown');
      return [[plain(block.text), summary?.type === 'markdown' ? summary.text : null]];
    }
    return [];
  });
}

Then('the page {string} lists {string}', ({ sample }, title: string, name: string) => {
  const items = listed(sample, title);
  if (!items.some(([entry]) => entry === name)) throw new Error(`${title} lists ${JSON.stringify(items)}`);
});

Then('the page {string} lists {string}: {string}', ({ sample }, title: string, name: string, summary: string) => {
  const items = listed(sample, title);
  if (!items.some(([entry, text]) => entry === name && text === summary)) throw new Error(`${title} lists ${JSON.stringify(items)}`);
});

Then('the page {string} says how it is tested:', ({ sample }, title: string, expected: string) => {
  const blocks = modelPage(sample, title).blocks;
  const index = blocks.findIndex((block) => block.type === 'heading' && block.id === 'how-it-s-tested');
  const paragraph = blocks[index + 1];
  if (index === -1 || paragraph?.type !== 'paragraph') throw new Error(`${title} does not say how it is tested`);
  const fixtures = blocks[index + 2];
  equal([plain(paragraph.text), ...(fixtures?.type === 'fixtures' ? fixtureLines(fixtures.items) : [])].join('\n'), expected);
});

function implementationAfter(blocks: Block[], index: number): string {
  const next = blocks[index + 1];
  if (next?.type !== 'implementation') throw new Error(`no implementation: ${JSON.stringify(next)}`);
  return next.code;
}

Then('the step definition {string} shows its code, without its doc comment', ({ sample }, expression: string) => {
  for (const page of model(sample).pages) {
    const index = page.blocks.findIndex((block) => block.type === 'definition' && block.expression === expression);
    const block = page.blocks[index];
    if (block?.type !== 'definition') continue;
    const code = implementationAfter(page.blocks, index);
    if (!block.doc) throw new Error('the step definition has no doc comment');
    if (!code.includes(expression) || code.includes(block.doc)) throw new Error(code);
    return;
  }
  throw new Error(`no step definition ${expression}`);
});

Then('the page {string} shows its code, without its doc comment', ({ sample }, title: string) => {
  const blocks = modelPage(sample, title).blocks;
  const doc = blocks.find((block) => block.type === 'markdown');
  const code = blocks.find((block) => block.type === 'implementation');
  if (doc?.type !== 'markdown' || code?.type !== 'implementation') throw new Error(JSON.stringify(blocks));
  if (!code.code.includes(title) || code.code.includes(doc.text)) throw new Error(code.code);
});

Then('the decision list shows:', ({ sample }, expected: string) => {
  const lines = modelPage(sample, 'Decisions').blocks.flatMap((block) => {
    if (block.type !== 'decision') return [];
    const line = [plain(block.title), ...block.meta.map((item) => plain(item))].join(' · ');
    return block.summary ? [line, block.summary] : [line];
  });
  equal(lines.join('\n'), expected);
});

Then('the page {string} lists the scenario {string} from {string}', ({ sample }, title: string, name: string, source: string) => {
  const blocks = modelPage(sample, title).blocks;
  const index = blocks.findIndex((block) => isHeading(block, source));
  const links = blocks[index + 1];
  if (links?.type !== 'links' || !links.items.some((item) => plain(item) === name)) {
    throw new Error(`no scenario ${name} from ${source} on ${title}`);
  }
});

When('the documentation site is built', ({ sample }) => {
  sample.write('.vitepress/config.mjs', "import { defineConfig } from 'vitepress';\nimport { kanon } from '@kanon/vitepress';\nexport default defineConfig(await kanon({ title: 'Shop' }));\n");
  const completed = spawnSync(process.execPath, [join(modules, 'vitepress', 'bin', 'vitepress.js'), 'build'], {
    cwd: sample.root,
    encoding: 'utf8',
  });
  if (completed.status !== 0) throw new Error(`${completed.stdout}${completed.stderr}`);
});

Then("the site's page {string} reads {string}", ({ sample }, title: string, text: string) => {
  const id = modelPage(sample, title).id;
  const file = id.endsWith('/index') ? `${id.slice(0, -'index'.length)}index.html` : `${id}.html`;
  const html = readFileSync(join(sample.root, '.vitepress', 'dist', file), 'utf8').replace(/<[^>]+>/g, ' ');
  if (!html.includes(text)) throw new Error(`${file} does not read ${text}`);
});

When('the tests of {string} run and save their report as {string}', ({ sample }, path: string, name: string) =>
  testRun(sample, false, path, name),
);

Then('no pages are written', ({ sample }) => check(!existsSync(join(sample.root, '.kanon', 'pages.json')), sample));
