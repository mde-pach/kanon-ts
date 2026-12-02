/**
 * Renders Kanon's documentation model for VitePress.
 *
 * ```ts
 * // .vitepress/config.mts
 * import { defineConfig } from 'vitepress';
 * import { kanon } from '@kanon/vitepress';
 *
 * export default defineConfig(await kanon({ title: 'My project' }));
 * ```
 *
 * After a passing run (`KANON_PAGES=1`), `kanon()` reads `.kanon/pages.json`, writes each page
 * of the model as VitePress Markdown, and returns the site's configuration: its source folder,
 * navigation, sidebar and search. TypeScript API sections are rendered by TypeDoc.
 * @packageDocumentation
 */
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, posix } from 'node:path';
import { load } from '@kanon/core/project';

/** Options of {@link kanon}. Every other VitePress option passes through unchanged. */
export interface Options {
  /** The project's folder. Defaults to the current folder. */
  root?: string;
  /** VitePress options, merged with Kanon's. */
  [option: string]: unknown;
}

type Inline =
  | { type: 'text' | 'code' | 'value'; text: string }
  | { type: 'placeholder'; name: string }
  | { type: 'link'; text: Inline[]; target: Target };
type Target = { type: 'page'; page: string; anchor?: string | null } | { type: 'anchor'; anchor: string } | { type: 'url'; url: string };
interface StepLine {
  keyword: string;
  text: Inline[];
  definition?: string | null;
  argument?: { type: 'doc_string'; content: string; media_type?: string | null } | { type: 'data_table'; rows: string[][] } | null;
}
interface ApiModule {
  language: string;
  name: string;
  path: string;
}
type Block = Record<string, any> & { type: string };
interface Page {
  id: string;
  title: string;
  kind: string;
  blocks: Block[];
}
interface NavItem {
  title: string;
  page?: string | null;
  children: NavItem[];
  muted: boolean;
}
interface Site {
  format: number;
  pages: Page[];
  nav: NavItem[];
}

const STYLESHEET = `
.vp-doc .kanon-meta { font-size: 0.85em; color: var(--vp-c-text-2); margin-top: -0.6em; }
.vp-doc .kanon-meta p { margin: 0 0 1em; }
.vp-doc .kanon-label { font-size: 0.85em; font-weight: 700; color: var(--vp-c-text-2); }
.vp-doc .kanon-label p { margin: 0.2em 0; }
.vp-doc .kanon-keyword { font-size: 0.7em; font-weight: 700; color: var(--vp-c-white); background: var(--vp-c-brand-1);
  border-radius: 4px; padding: 1px 6px; margin-right: 8px; vertical-align: middle; }
.vp-doc .kanon-placeholder { font-family: var(--vp-font-family-mono); font-size: 0.85em; color: var(--vp-c-brand-1);
  background: var(--vp-code-bg); padding: 1px 4px; border-radius: 3px; }
.vp-doc .kanon-superseded, .vp-doc .kanon-superseded a { color: var(--vp-c-text-3); }
`;

const SPECIAL = '\\`*_[]<>#|{}';

function escape(text: string): string {
  return [...text].map((char) => (SPECIAL.includes(char) ? `\\${char}` : char)).join('');
}

function escapeHtml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function code(text: string): string {
  const longest = Math.max(0, ...(text.match(/`+/g) ?? []).map((run) => run.length));
  const fence = '`'.repeat(longest + 1);
  return text.includes('`') ? `${fence} ${text} ${fence}` : `${fence}${text}${fence}`;
}

/** The URL path VitePress serves a page at. */
function url(id: string): string {
  if (id === 'index') return '/';
  if (id.endsWith('/index')) return `/${id.slice(0, -'/index'.length)}/`;
  return `/${id}.html`;
}

function markdownLink(pageId: string, target: Target): string {
  if (target.type === 'url') return target.url;
  if (target.type === 'anchor') return `#${target.anchor}`;
  const path = posix.relative(posix.dirname(pageId), target.page) + '.md';
  return path + (target.anchor ? `#${target.anchor}` : '');
}

function htmlLink(pageId: string, target: Target): string {
  if (target.type === 'url') return target.url;
  if (target.type === 'anchor') return `#${target.anchor}`;
  const from = posix.dirname(url(pageId) + (url(pageId).endsWith('/') ? 'x' : ''));
  const to = url(target.page);
  let path = posix.relative(from, to) || '.';
  if (to.endsWith('/') && !path.endsWith('/')) path += '/';
  return path + (target.anchor ? `#${target.anchor}` : '');
}

function inlines(pageId: string, items: Inline[], inLink = false): string {
  return items
    .map((item) => {
      switch (item.type) {
        case 'text':
          return escape(item.text);
        case 'code':
          return code(item.text);
        case 'value':
          return `**${escape(item.text)}**`;
        case 'placeholder':
          return `<span class="kanon-placeholder">${escapeHtml(item.name)}</span>`;
        case 'link':
          return inLink ? inlines(pageId, item.text, true) : `[${inlines(pageId, item.text, true)}](${markdownLink(pageId, item.target)})`;
      }
    })
    .join('');
}

function htmlInlines(pageId: string, items: Inline[]): string {
  return items
    .map((item) => {
      switch (item.type) {
        case 'code':
          return `<code>${escapeHtml(item.text)}</code>`;
        case 'link':
          return `<a href="${escapeHtml(htmlLink(pageId, item.target))}">${htmlInlines(pageId, item.text)}</a>`;
        case 'placeholder':
          return `<span class="kanon-placeholder">${escapeHtml(item.name)}</span>`;
        case 'value':
          return `<strong>${escapeHtml(item.text)}</strong>`;
        default:
          return escapeHtml(item.text);
      }
    })
    .join('');
}

/** A Markdown paragraph in a classed block: VitePress renders Markdown between blank lines. */
function classed(className: string, markdown: string): string {
  return `<div class="${className}">\n\n${markdown}\n\n</div>\n\n`;
}

function meta(pageId: string, items: Inline[][]): string {
  return classed('kanon-meta', items.map((item) => inlines(pageId, item)).join(' · '));
}

function indent(text: string, spaces: number): string {
  const pad = ' '.repeat(spaces);
  return text
    .split('\n')
    .map((line) => (line ? pad + line : line))
    .join('\n');
}

function argument(step: StepLine): string {
  const value = step.argument;
  if (!value) return '';
  let body: string;
  if (value.type === 'doc_string' && !value.content) return '';
  if (value.type === 'doc_string') {
    body = `\`\`\`${value.media_type ?? 'text'}\n${value.content}\n\`\`\``;
  } else {
    const widths = value.rows[0]?.map((_, column) => Math.max(...value.rows.map((row) => row[column].length))) ?? [];
    const lines = value.rows.map((row) => `| ${row.map((cell, column) => cell.padEnd(widths[column])).join(' | ')} |`);
    body = '```gherkin\n' + lines.join('\n') + '\n```';
  }
  return `\n${indent(body, 4)}\n`;
}

function steps(pageId: string, lines: StepLine[]): string {
  return (
    lines
      .map((step) => {
        let text = inlines(pageId, step.text);
        if (step.definition) text = `[${text}](#${step.definition})`;
        return `- **${escape(step.keyword)}** ${text}\n${argument(step)}`;
      })
      .join('') + '\n'
  );
}

const README_LINK = /\]\(([^)#\s]+)(#[^)\s]*)?\)/g;

/** Points links to a README at the page it gives a title to: Home, or its folder's page. */
function readmeLinks(pageId: string, text: string, ids: Set<string>): string {
  return text.replace(README_LINK, (match, target: string, anchor = '') => {
    if (target.includes('://') || !target.endsWith('README.md')) return match;
    const here = posix.dirname(pageId);
    const resolved = posix.normalize(posix.join(here, target));
    const folder = posix.dirname(resolved);
    const page = folder === '.' ? 'index' : `${folder}/index`;
    if (!ids.has(page)) return match;
    return `](${posix.relative(here, page)}.md${anchor})`;
  });
}

function block(pageId: string, item: Block, ids: Set<string>, api: Map<string, string>): string {
  switch (item.type) {
    case 'heading':
      return item.toc
        ? `${'#'.repeat(item.level)} ${inlines(pageId, item.text)} {#${item.id}}\n\n`
        : // HTML, so the page's outline leaves it out.
          `<h${item.level} id="${item.id}">${htmlInlines(pageId, item.text)}</h${item.level}>\n\n`;
    case 'meta':
      return meta(pageId, item.items);
    case 'markdown':
      return `${readmeLinks(pageId, String(item.text).trim(), ids)}\n\n`;
    case 'label':
      return classed('kanon-label', escape(item.text));
    case 'steps':
      return steps(pageId, item.steps);
    case 'examples':
      return `::: details ${item.title}\n\n${(item.rows as StepLine[][]).map((row) => steps(pageId, row)).join('\n')}:::\n\n`;
    case 'definition':
      return (
        `<h3 id="${item.id}"><span class="kanon-keyword">${escapeHtml(item.keyword)}</span> <code>${escapeHtml(item.expression)}</code></h3>\n\n` +
        (item.meta.length ? meta(pageId, item.meta) : '') +
        (item.doc ? `${String(item.doc).trim()}\n\n` : '')
      );
    case 'fixture': {
      let out = `<h3 id="${item.id}"><span class="kanon-keyword">fixture</span> ${escapeHtml(item.name)}</h3>\n\n`;
      if (item.meta.length) out += meta(pageId, item.meta);
      if (item.doc) out += `${String(item.doc).trim()}\n\n`;
      if (item.used_by.length) {
        const joined: Inline[] = [{ type: 'text', text: 'Used by ' }];
        (item.used_by as Inline[][]).forEach((entry, index) => {
          if (index) joined.push({ type: 'text', text: ', ' });
          joined.push(...entry);
        });
        out += meta(pageId, [joined]);
      }
      return out;
    }
    case 'api':
      return (item.modules as ApiModule[])
        .filter((module) => module.language === 'typescript' && api.has(module.path))
        .map((module) => `<h3 id="api-${module.path.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}"><code>${escapeHtml(module.path)}</code></h3>\n\n${api.get(module.path)}\n\n`)
        .join('');
    case 'decision': {
      const section = `## ${inlines(pageId, item.title)} {#${item.id}}\n\n${meta(pageId, item.meta)}${item.summary ? `${item.summary}\n\n` : ''}`;
      return item.superseded ? classed('kanon-superseded', section.trim()) : section;
    }
    case 'links':
      return (item.items as Inline[][]).map((entry) => `- ${inlines(pageId, entry)}\n`).join('') + '\n';
    default:
      return '';
  }
}

/**
 * Renders one page of the model as VitePress Markdown.
 * @param page - The page, as in `pages.json`.
 * @param ids - Every page id of the site, to point README links at their pages.
 * @param api - The TypeDoc Markdown of each TypeScript module, by file.
 * @returns The page's Markdown.
 */
export function render(page: Page, ids: Set<string> = new Set(), api: Map<string, string> = new Map()): string {
  const title = page.kind === 'home' || page.kind === 'document' ? '' : `# ${escape(page.title)}\n\n`;
  // An API section with nothing TypeDoc could document is left out with its heading.
  const body =
    title +
    page.blocks
      .map((item, index) => {
        const next = page.blocks[index + 1];
        if (item.type === 'heading' && item.id === 'api' && next?.type === 'api' && !block(page.id, next, ids, api)) return '';
        return block(page.id, item, ids, api);
      })
      .join('');
  // Generated text may hold `{{`, which Vue would read as an expression.
  return `---\ntitle: ${JSON.stringify(page.title)}\n---\n\n:::: v-pre\n\n${body}\n::::\n`;
}

/** Each TypeScript module's API as Markdown, from TypeDoc and typedoc-plugin-markdown. */
async function typedoc(root: string, modules: string[]): Promise<Map<string, string>> {
  const api = new Map<string, string>();
  // A JavaScript file's documented types are in its declaration file, as napi-rs and tsc
  // write them; a JavaScript file without one is left out.
  const sources = new Map<string, string>();
  for (const module of modules) {
    if (/\.[cm]?jsx?$/.test(module)) {
      const declaration = module.replace(/\.([cm]?)jsx?$/, '.d.$1ts');
      if (existsSync(join(root, declaration))) sources.set(declaration, module);
    } else {
      sources.set(module, module);
    }
  }
  const paths = [...sources.keys()];
  if (paths.length === 0) return api;
  const { Application } = await import('typedoc');
  const work = mkdtempSync(join(tmpdir(), 'kanon-typedoc-'));
  try {
    const tsconfig = join(work, 'tsconfig.json');
    writeFileSync(
      tsconfig,
      JSON.stringify({
        compilerOptions: { target: 'ES2023', module: 'NodeNext', moduleResolution: 'NodeNext', skipLibCheck: true, strict: true, allowJs: true },
        files: paths.map((path) => join(root, path)),
      }),
    );
    const app = await Application.bootstrapWithPlugins({
      entryPoints: paths.map((path) => join(root, path)),
      tsconfig,
      plugin: ['typedoc-plugin-markdown'],
      out: join(work, 'out'),
      readme: 'none',
      outputFileStrategy: 'modules',
      hidePageTitle: true,
      hidePageHeader: true,
      hideBreadcrumbs: true,
      disableSources: true,
      skipErrorChecking: true,
      excludeExternals: true,
      excludePrivate: true,
      parametersFormat: 'list',
      interfacePropertiesFormat: 'list',
      classPropertiesFormat: 'list',
      typeDeclarationFormat: 'list',
      enumMembersFormat: 'list',
      propertyMembersFormat: 'list',
      logLevel: 'Error',
    } as never);
    const project = await app.convert();
    if (!project) return api;
    await app.generateOutputs(project);
    // With one entry point the project is the module, written to README.md; with several,
    // each module has its own file, named after its path.
    const files: [string, string][] =
      paths.length === 1
        ? [[paths[0], join(work, 'out', 'README.md')]]
        : (project.children ?? []).flatMap((module) => {
            // TypeDoc names a module after its path, and an index file after its folder.
            const source = paths.find((path) => {
              const stem = path.replace(/(\.d)?\.[cm]?[jt]sx?$/, '');
              return [stem, stem.replace(/\/index$/, '')].some((name) => name === module.name || name.endsWith(`/${module.name}`));
            });
            return source ? [[source, join(work, 'out', `${module.name}.md`)] as [string, string]] : [];
          });
    for (const [source, file] of files) {
      if (!existsSync(file)) continue;
      const markdown = readFileSync(file, 'utf8')
        // Links between TypeDoc's own files lead nowhere once the modules are embedded.
        .replace(/\[([^\]]+)\]\((?!https?:)[^)]*\.md[^)]*\)/g, '$1')
        // The module sits under the page's API heading.
        .replace(/^(#{1,6}) /gm, (_, hashes: string) => `${'#'.repeat(Math.min(6, hashes.length + 2))} `);
      api.set(sources.get(source) ?? source, markdown.trim());
    }
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
  return api;
}

function link(id: string): string {
  return url(id).replace(/\.html$/, '');
}

function sidebar(items: NavItem[]): Record<string, unknown>[] {
  return items.map((item) => ({
    text: item.title + (item.muted ? ' (superseded)' : ''),
    ...(item.page ? { link: link(item.page) } : {}),
    ...(item.children.length ? { items: sidebar(item.children), collapsed: false } : {}),
  }));
}

function firstPage(item: NavItem): string | null {
  if (item.page) return item.page;
  for (const child of item.children) {
    const found = firstPage(child);
    if (found) return found;
  }
  return null;
}

/**
 * Writes the pages of the model where VitePress reads them, and returns the site's
 * configuration: source folder, navigation, sidebar, local search and Kanon's styles.
 * @param options - VitePress options to merge, and the project's folder.
 * @returns The configuration for `defineConfig`.
 */
export async function kanon(options: Options = {}): Promise<Record<string, any>> {
  const { root: rootOption, ...rest } = options;
  const project = load(rootOption ?? process.cwd());
  if (!project) throw new Error('kanon: no kanon.toml found for this site');
  const output = join(project.root, project.output);
  const model = join(output, 'pages.json');
  if (!existsSync(model)) throw new Error(`kanon: ${model} does not exist: run the tests with KANON_PAGES=1 first`);
  const site = JSON.parse(readFileSync(model, 'utf8')) as Site;
  if (site.format !== 1) throw new Error(`kanon: ${model} is in a format this package does not read`);
  const sourceFolder = join(output, 'site');
  rmSync(sourceFolder, { recursive: true, force: true });
  const ids = new Set(site.pages.map((page) => page.id));
  const modules = site.pages.flatMap((page) =>
    page.blocks.filter((item) => item.type === 'api').flatMap((item) => (item.modules as ApiModule[]).filter((module) => module.language === 'typescript').map((module) => module.path)),
  );
  const api = await typedoc(project.root, [...new Set(modules)]);
  for (const page of site.pages) {
    const file = join(sourceFolder, `${page.id}.md`);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, render(page, ids, api));
  }
  const sections = site.nav.filter((item) => item.page !== 'index');
  const themeConfig = (rest.themeConfig ?? {}) as Record<string, unknown>;
  return {
    ...rest,
    srcDir: sourceFolder,
    head: [...((rest.head as unknown[]) ?? []), ['style', {}, STYLESHEET]],
    themeConfig: {
      search: { provider: 'local' },
      outline: [2, 3],
      nav: sections.flatMap((item) => {
        const page = firstPage(item);
        return page ? [{ text: item.title, link: link(page) }] : [];
      }),
      sidebar: sidebar(sections),
      ...themeConfig,
    },
  };
}
