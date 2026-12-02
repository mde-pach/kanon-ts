/**
 * The entry point: {@link kanon}, which returns the site's VitePress configuration.
 * @packageDocumentation
 */
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, posix } from 'node:path';
import type {
  ApiModule,
  Block,
  Entry,
  FixtureLine,
  Generated,
  Inline,
  NavItem,
  Page,
  Site,
  StepArgument,
  StepLine,
  Target,
} from '@kanon/core/model';
import { load } from '@kanon/core/project';
import type { TypeDocOptions } from 'typedoc';
import type { PluginOptions } from 'typedoc-plugin-markdown';
import type { DefaultTheme, HeadConfig, UserConfig } from 'vitepress';

/** A VitePress configuration with the default theme. */
export type Config = UserConfig<DefaultTheme.Config>;

/** Options of {@link kanon}: VitePress's own, which pass through, and the project's folder. */
export interface Options extends Config {
  /** The project's folder. Defaults to the current folder. */
  root?: string;
}

const FORMAT = 2;

const STYLESHEET = `
.vp-doc .kanon-cards ul { list-style: none; padding: 0; display: grid; grid-template-columns: repeat(auto-fit, minmax(14em, 1fr)); gap: 12px; }
.vp-doc .kanon-cards li { margin: 0; background: var(--vp-c-bg-soft); border-radius: 12px; padding: 14px 18px; }
.VPNavBarMenu .VPNavBarMenuLink:last-child { margin-left: 8px; padding-left: 16px; border-left: 1px solid var(--vp-c-divider); }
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

/** Escapes the characters Markdown would read as syntax. */
function escape(text: string): string {
  return text.replace(/[\\`*_[\]<>#|{}]/g, '\\$&');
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

function withAnchor(path: string, anchor: string | null | undefined): string {
  return anchor ? `${path}#${anchor}` : path;
}

function markdownLink(pageId: string, target: Target): string {
  switch (target.type) {
    case 'url':
      return target.url;
    case 'anchor':
      return `#${target.anchor}`;
    case 'page':
      return withAnchor(`${posix.relative(posix.dirname(pageId), target.page)}.md`, target.anchor);
  }
}

function htmlLink(pageId: string, target: Target): string {
  switch (target.type) {
    case 'url':
      return target.url;
    case 'anchor':
      return `#${target.anchor}`;
    case 'page': {
      const here = url(pageId);
      const from = posix.dirname(here.endsWith('/') ? `${here}x` : here);
      const to = url(target.page);
      let path = posix.relative(from, to) || '.';
      if (to.endsWith('/') && !path.endsWith('/')) path += '/';
      return withAnchor(path, target.anchor);
    }
  }
}

/** A placeholder, with its angle brackets as in the Outline and in doc strings. */
function placeholder(name: string): string {
  return `<span class="kanon-placeholder">&lt;${escapeHtml(name)}&gt;</span>`;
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
          return placeholder(item.name);
        case 'link': {
          const text = inlines(pageId, item.text, true);
          return inLink ? text : `[${text}](${markdownLink(pageId, item.target)})`;
        }
      }
    })
    .join('');
}

function htmlInlines(pageId: string, items: Inline[]): string {
  return items
    .map((item) => {
      switch (item.type) {
        case 'text':
          return escapeHtml(item.text);
        case 'code':
          return `<code>${escapeHtml(item.text)}</code>`;
        case 'value':
          return `<strong>${escapeHtml(item.text)}</strong>`;
        case 'placeholder':
          return placeholder(item.name);
        case 'link':
          return `<a href="${escapeHtml(htmlLink(pageId, item.target))}">${htmlInlines(pageId, item.text)}</a>`;
      }
    })
    .join('');
}

function plain(items: Inline[]): string {
  return items.map((item) => (item.type === 'link' ? plain(item.text) : item.type === 'placeholder' ? `<${item.name}>` : item.text)).join('');
}

/**
 * A heading with its anchor. Written as HTML so that the id is exactly the model's; `outline`
 * false leaves it out of the page's outline, as VitePress does for `ignore-header`.
 */
function heading(level: number, id: string, html: string, title: string, outline: boolean): string {
  const attributes = outline ? '' : ' class="ignore-header"';
  const anchor = `<a class="header-anchor" href="#${id}" aria-label="${escapeHtml(`Permalink to "${title}"`)}">&#8203;</a>`;
  return `<h${level} id="${id}"${attributes}>${html} ${anchor}</h${level}>\n\n`;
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

function argument(value: StepArgument | null | undefined): string {
  if (!value) return '';
  let body: string;
  if (value.type === 'doc_string') {
    // An empty doc string is shown as an empty block, so the step does not look cut short.
    body = `\`\`\`${value.media_type ?? 'text'}\n${value.content}\n\`\`\``;
  } else {
    const columns = value.rows[0]?.length ?? 0;
    const widths = Array.from({ length: columns }, (_, column) => Math.max(...value.rows.map((row) => row[column]?.length ?? 0)));
    const lines = value.rows.map((row) => `| ${row.map((cell, column) => cell.padEnd(widths[column] ?? 0)).join(' | ')} |`);
    body = `\`\`\`gherkin\n${lines.join('\n')}\n\`\`\``;
  }
  return `\n${indent(body, 4)}\n`;
}

/** Every item is followed by a blank line, so every step list is spaced alike. */
function steps(pageId: string, lines: StepLine[]): string {
  return lines
    .map((step) => {
      let text = inlines(pageId, step.text);
      if (step.definition) text = `[${text}](${markdownLink(pageId, step.definition)})`;
      return `- **${escape(step.keyword)}** ${text}\n${argument(step.argument)}\n`;
    })
    .join('');
}

const README_LINK = /\]\(([^)#\s]+)(#[^)\s]*)?\)/g;

/** Points links to a README at the page it opens: Home, or its folder's area page. */
function readmeLinks(page: Page, text: string, ids: Set<string>): string {
  const base = posix.dirname(page.source ?? page.id);
  const here = posix.dirname(page.id);
  return text.replace(README_LINK, (match, target: string, anchor: string | undefined) => {
    if (target.includes('://') || !target.endsWith('README.md')) return match;
    const folder = posix.dirname(posix.normalize(posix.join(base, target)));
    const candidates = folder === '.' ? ['index'] : [`how-its-built/${folder}/index`, `what-it-does/${folder}/index`, `${folder}/index`];
    const found = candidates.find((candidate) => ids.has(candidate));
    if (!found) return match;
    return `](${posix.relative(here, found)}.md${anchor ?? ''})`;
  });
}

function entries(pageId: string, items: Entry[]): string {
  return `${items.map((item) => `- **${inlines(pageId, item.title)}**${item.summary ? `  \n  ${item.summary}` : ''}\n`).join('')}\n`;
}

function fixtureList(pageId: string, items: FixtureLine[], depth = 0): string {
  return items
    .map((item) => {
      const name = code(item.name);
      let text = item.target ? `[${name}](${markdownLink(pageId, item.target)})` : name;
      if (item.library) text += ` (${escape(item.library)})`;
      if (item.summary) text += `: ${item.summary}`;
      return `${'  '.repeat(depth)}- ${text}\n${fixtureList(pageId, item.children, depth + 1)}`;
    })
    .join('');
}

function table(header: string[], rows: string[][]): string {
  // A cell may hold a line break (Gherkin's \n): it stays inside its cell.
  const row = (cells: string[]) => `| ${cells.map((cell) => escape(cell).replace(/\n/g, '<br>')).join(' | ')} |\n`;
  return `${row(header)}| ${header.map(() => '---').join(' | ')} |\n${rows.map(row).join('')}`;
}

function provenance(page: Page, generated: Generated): string {
  const parts = [`Generated on ${generated.date}${generated.commit ? ` from commit ${code(generated.commit)}` : ''}`];
  if (page.source) parts.push(`source ${code(page.source)}`);
  return `\n---\n\n${classed('kanon-meta', parts.join(' · '))}`;
}

function definitionHeading(id: string, keyword: string, html: string, title: string): string {
  return heading(3, id, `<span class="kanon-keyword">${escapeHtml(keyword)}</span> ${html}`, `${keyword} ${title}`, false);
}

function block(page: Page, item: Block, ids: Set<string>, api: Map<string, string>): string {
  const pageId = page.id;
  switch (item.type) {
    case 'heading':
      return heading(item.level, item.id, htmlInlines(pageId, item.text), plain(item.text), item.toc);
    case 'meta':
      return meta(pageId, item.items);
    case 'markdown':
      return `${readmeLinks(page, item.text.trim(), ids)}\n\n`;
    case 'label':
      return classed('kanon-label', escape(item.text));
    case 'steps':
      return steps(pageId, item.steps);
    case 'paragraph':
      return `${inlines(pageId, item.text)}\n\n`;
    case 'implementation': {
      // Collapsed, as mkdocstrings shows source code; Shiki highlights it.
      const fence = '`'.repeat(Math.max(3, ...(item.code.match(/`+/g) ?? []).map((run) => run.length + 1)));
      const language = item.language === 'python' ? 'py' : 'ts';
      return `::: details Implementation\n\n${fence}${language}\n${item.code}\n${fence}\n\n:::\n\n`;
    }
    case 'examples':
      return `${classed('kanon-label', escape(item.title))}${table(item.header, item.rows)}\n`;
    case 'entries':
      return entries(pageId, item.items);
    case 'cards':
      return `<div class="kanon-cards">\n\n${entries(pageId, item.items)}</div>\n\n`;
    case 'fixtures':
      return `${fixtureList(pageId, item.items)}\n`;
    case 'definition':
      return (
        definitionHeading(item.id, item.keyword, `<code>${escapeHtml(item.expression)}</code>`, item.expression) +
        (item.meta.length ? meta(pageId, item.meta) : '') +
        (item.doc ? `${item.doc.trim()}\n\n` : '')
      );
    case 'api':
      return item.modules
        .filter((module: ApiModule) => module.language === 'typescript' && api.has(module.path))
        .map((module) => {
          const id = `api-${module.path.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}`;
          return `${heading(3, id, `<code>${escapeHtml(module.path)}</code>`, module.path, true)}${api.get(module.path) ?? ''}\n\n`;
        })
        .join('');
    case 'decision': {
      const section =
        heading(2, item.id, htmlInlines(pageId, item.title), plain(item.title), true) +
        meta(pageId, item.meta) +
        (item.summary ? `${item.summary}\n\n` : '');
      return item.superseded ? classed('kanon-superseded', section.trim()) : section;
    }
    case 'links':
      return `${item.items.map((entry) => `- ${inlines(pageId, entry)}\n`).join('')}\n`;
  }
}

/**
 * Renders one page of the model as VitePress Markdown.
 * @param page - The page, as in `pages.json`.
 * @param ids - Every page id of the site, to point README links at their pages.
 * @param api - The TypeDoc Markdown of each TypeScript module, by file.
 * @param generated - When and from which commit the site was generated, for the page's last line.
 * @returns The page's Markdown.
 * @internal
 */
export function render(page: Page, ids: Set<string>, api: Map<string, string>, generated: Generated): string {
  const title = page.kind === 'home' || page.kind === 'document' ? '' : `# ${escape(page.title)}\n\n`;
  const body = page.blocks
    .map((item, index) => {
      const next = page.blocks[index + 1];
      // An API section with nothing TypeDoc could document is left out with its heading.
      const emptyApi = next?.type === 'api' && !block(page, next, ids, api);
      if (item.type === 'heading' && item.id === 'api' && emptyApi) return '';
      return block(page, item, ids, api);
    })
    .join('') + provenance(page, generated);
  // Generated text may hold `{{`, which Vue would read as an expression.
  return `---\ntitle: ${JSON.stringify(page.title)}\n---\n\n:::: v-pre\n\n${title}${body}\n::::\n`;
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
    const options: Partial<TypeDocOptions & PluginOptions> = {
      entryPoints: paths.map((path) => join(root, path)),
      tsconfig,
      plugin: ['typedoc-plugin-markdown'],
      out: join(work, 'out'),
      readme: 'none',
      router: 'module',
      hidePageTitle: true,
      hidePageHeader: true,
      hideBreadcrumbs: true,
      disableSources: true,
      skipErrorChecking: true,
      excludeExternals: true,
      excludePrivate: true,
      // What a module marks `@internal` is not its API.
      excludeInternal: true,
      // Group headings ("Functions", "Classes") add a level a reader does not need.
      hideGroupHeadings: true,
      // An anchor for every symbol, so TypeDoc's links between symbols resolve on the page.
      useHTMLAnchors: true,
      parametersFormat: 'list',
      interfacePropertiesFormat: 'list',
      classPropertiesFormat: 'list',
      typeDeclarationFormat: 'list',
      enumMembersFormat: 'list',
      propertyMembersFormat: 'list',
      logLevel: 'Error',
    };
    const app = await Application.bootstrapWithPlugins(options);
    const project = await app.convert();
    if (!project) return api;
    await app.generateOutputs(project);
    // With one entry point the project is the module, written to README.md; with several,
    // each module has its own file, named after its path.
    const files: [string, string][] =
      paths.length === 1 && paths[0]
        ? [[paths[0], join(work, 'out', 'README.md')]]
        : (project.children ?? []).flatMap((module): [string, string][] => {
            // TypeDoc names a module after its path, and an index file after its folder.
            const source = paths.find((path) => {
              const stem = path.replace(/(\.d)?\.[cm]?[jt]sx?$/, '');
              return [stem, stem.replace(/\/index$/, '')].some((name) => name === module.name || name.endsWith(`/${module.name}`));
            });
            // A module with nothing public left is not part of the API.
            const empty = (module.children ?? []).length === 0;
            return source && !empty ? [[source, join(work, 'out', `${module.name}.md`)]] : [];
          });
    for (const [source, file] of files) {
      if (!existsSync(file)) continue;
      const markdown = readFileSync(file, 'utf8')
        // Links between TypeDoc's own files lead nowhere once the modules are embedded.
        .replace(/\[([^\]]+)\]\((?!https?:)[^)]*\.md[^)]*\)/g, '$1')
        // The module sits under the page's API heading; its symbols are at level 4 and below,
        // outside the page's outline.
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

function sidebar(items: NavItem[]): DefaultTheme.SidebarItem[] {
  return items.map((item) => ({
    text: item.title + (item.muted ? ' (superseded)' : ''),
    ...(item.page ? { link: link(item.page) } : {}),
    ...(item.children.length ? { items: sidebar(item.children), collapsed: false } : {}),
  }));
}

function pagesOf(item: NavItem): string[] {
  return [...(item.page ? [item.page] : []), ...item.children.flatMap(pagesOf)];
}

/** The folder every page of a section sits in, such as `/how-its-built/`: its sidebar's key. */
function sectionFolder(item: NavItem): string | null {
  const folders = pagesOf(item).map((id) => id.split('/').slice(0, -1));
  const [first, ...others] = folders;
  if (!first) return null;
  let length = first.length;
  for (const folder of others) {
    let shared = 0;
    while (shared < length && folder[shared] === first[shared]) shared++;
    length = shared;
  }
  return length ? `/${first.slice(0, length).join('/')}/` : null;
}

/** One sidebar per section, as VitePress keys them by path: a section's pages show its own. */
function sidebars(sections: NavItem[]): DefaultTheme.SidebarMulti {
  const out: DefaultTheme.SidebarMulti = {};
  for (const item of sections) {
    const folder = sectionFolder(item);
    if (!folder || item.children.length === 0) continue;
    out[folder] = item.page ? [{ text: item.title, link: link(item.page), items: sidebar(item.children) }] : sidebar(item.children);
  }
  return out;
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
export async function kanon(options: Options = {}): Promise<Config> {
  const { root: rootOption, ...rest } = options;
  const project = load(rootOption ?? process.cwd());
  if (!project) throw new Error('kanon: no kanon.toml found for this site');
  const output = join(project.root, project.output);
  const model = join(output, 'pages.json');
  if (!existsSync(model)) throw new Error(`kanon: ${model} does not exist: run the tests with KANON_PAGES=1 first`);
  const site = JSON.parse(readFileSync(model, 'utf8')) as Site;
  if (site.format !== FORMAT) throw new Error(`kanon: ${model} is in a format this package does not read`);
  const sourceFolder = join(output, 'site');
  rmSync(sourceFolder, { recursive: true, force: true });
  const ids = new Set(site.pages.map((page) => page.id));
  const modules = site.pages.flatMap((page) =>
    page.blocks.flatMap((item) => (item.type === 'api' ? item.modules.filter((module) => module.language === 'typescript').map((module) => module.path) : [])),
  );
  const api = await typedoc(project.root, [...new Set(modules)]);
  for (const page of site.pages) {
    const file = join(sourceFolder, `${page.id}.md`);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, render(page, ids, api, site.generated));
  }
  const sections = site.nav.filter((item) => item.page !== 'index');
  const head: HeadConfig[] = [...(rest.head ?? []), ['style', {}, STYLESHEET]];
  return {
    ...rest,
    srcDir: sourceFolder,
    head,
    themeConfig: {
      search: { provider: 'local' },
      outline: [2, 3],
      nav: sections.flatMap((item) => {
        const page = firstPage(item);
        return page ? [{ text: item.title, link: link(page) }] : [];
      }),
      sidebar: sidebars(sections),
      ...rest.themeConfig,
    },
  };
}
