/**
 * The entry point: {@link kanon}, which returns the site's VitePress configuration.
 * @packageDocumentation
 */
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, posix } from 'node:path';
import type {
  ApiModule,
  Block,
  Entry,
  Generated,
  Inline,
  NavItem,
  Page,
  Site,
  StepArgument,
  StepDetail,
  StepLine,
  Target,
} from '@kanon/core/model';
import { createHighlight, type Highlight, Reference, sourceHtml } from './code.js';
import { load } from '@kanon/core/project';
import type { DefaultTheme, HeadConfig, UserConfig } from 'vitepress';

/** A VitePress configuration with the default theme. */
export type Config = UserConfig<DefaultTheme.Config>;

/** Options of {@link kanon}: VitePress's own, which pass through, and the project's folder. */
export interface Options extends Config {
  /** The project's folder. Defaults to the current folder. */
  root?: string;
}

const FORMAT = 3;

const STYLESHEET = `
.VPNavBarMenu .VPNavBarMenuLink:last-child { margin-left: 8px; padding-left: 16px; border-left: 1px solid var(--vp-c-divider); }
.vp-doc .kanon-meta { font-size: 0.85em; color: var(--vp-c-text-2); margin-top: -0.6em; }
.vp-doc .kanon-meta p { margin: 0 0 1em; }
.vp-doc .kanon-label { font-size: 0.85em; font-weight: 700; color: var(--vp-c-text-2); }
.vp-doc .kanon-label p { margin: 0.2em 0; }
.vp-doc .kanon-keyword { font-size: 0.7em; font-weight: 700; color: var(--vp-c-white); background: var(--vp-c-brand-1);
  border-radius: 4px; padding: 1px 6px; margin-right: 8px; vertical-align: middle; }
.vp-doc .kanon-value { color: var(--vp-c-green-1); font-weight: 600; }
.vp-doc .kanon-placeholder { font-family: var(--vp-font-family-mono); font-size: 0.85em; color: var(--vp-c-brand-1);
  background: var(--vp-code-bg); padding: 1px 4px; border-radius: 3px; }
.vp-doc .kanon-superseded, .vp-doc .kanon-superseded a { color: var(--vp-c-text-3); }

/* A step opens on the step definition that ran it. */
.vp-doc details.kanon-step, .vp-doc details.kanon-step:not([open]) { margin: 0; }
.vp-doc details.kanon-step > summary { margin: 0; line-height: 28px; }
.vp-doc details.kanon-step > summary { list-style: none; cursor: pointer; padding: 2px 0 2px 22px; position: relative; }
.vp-doc details.kanon-step > summary::-webkit-details-marker { display: none; }
.vp-doc details.kanon-step > summary::before { content: ''; position: absolute; left: 4px; top: 0.62em; width: 6px; height: 6px;
  border-right: 1.5px solid var(--vp-c-text-3); border-bottom: 1.5px solid var(--vp-c-text-3); transform: rotate(-45deg); transition: transform 0.15s; }
.vp-doc details.kanon-step[open] > summary::before { transform: rotate(45deg); }
.vp-doc details.kanon-step > summary:hover::before { border-color: var(--vp-c-brand-1); }
.vp-doc details.kanon-step[open] { margin: 6px 0 16px; }
.vp-doc details.kanon-step[open] > :not(summary) { margin-left: 22px; }
.vp-doc details.kanon-step > p { margin: 8px 0 8px 22px; }
.vp-doc .kanon-step-argument > div[class*='language-'] { margin: 4px 0 12px; }
.vp-doc details.kanon-step div[class*='language-'], .vp-doc .kanon-tab div[class*='language-'] { margin: 8px 0 4px; }
.vp-doc details.kanon-step.kanon-target .kanon-defines { outline: 1px solid var(--kanon-fixture); }
.vp-doc .kanon-source { margin: 0 0 8px; font-size: 12px; color: var(--vp-c-text-2); }
.vp-doc details.kanon-step > .kanon-source { margin-left: 22px; }
.vp-doc .kanon-source code { font-size: 12px; background: none; padding: 0; color: var(--vp-c-text-2); }

/* Names in code that lead elsewhere: fixtures and support code in one colour, Kanon's names in another, types underlined. */
:root { --kanon-fixture: #b45309; --kanon-concept: #0f766e; }
.dark { --kanon-fixture: #fbbf24; --kanon-concept: #2dd4bf; }
.vp-doc .vp-code a.kanon-fixture, .vp-doc .vp-code a.kanon-support { color: var(--kanon-fixture) !important; text-decoration: underline; text-underline-offset: 3px; }
.vp-doc .vp-code a.kanon-concept { color: var(--kanon-concept) !important; text-decoration: underline dotted; text-underline-offset: 3px; }
.vp-doc .vp-code a.kanon-type { color: inherit; text-decoration: underline dotted; text-underline-offset: 3px; }
.vp-doc .vp-code a:hover { text-decoration-thickness: 2px; }

/* The code reference: the signature heads each name and folds it; under it, Definition and Source. */
.vp-doc details.kanon-object { margin: 28px 0 0; }
.vp-doc .kanon-members details.kanon-object { margin: 10px 0 0; }
.vp-doc .kanon-members details.kanon-object[open] { margin-bottom: 24px; }
.vp-doc details.kanon-object > summary { list-style: none; cursor: pointer; position: relative; }
.vp-doc details.kanon-object > summary::-webkit-details-marker { display: none; }
.vp-doc details.kanon-object > summary > .kanon-heading { position: absolute; top: 0; height: 1px; margin: 0; padding: 0; border: 0; overflow: hidden; opacity: 0; }
.vp-doc details.kanon-object > summary > div.kanon-signature { margin: 0; border-left: 3px solid var(--vp-c-brand-1); border-radius: 0 6px 6px 0; }
.vp-doc details.kanon-object > summary > div.kanon-signature .lang { display: none; }
.vp-doc details.kanon-object > summary > div.kanon-signature pre { padding: 12px 64px 12px 18px; }
.vp-doc details.kanon-object > summary::after { content: ''; position: absolute; right: 18px; top: 19px; width: 7px; height: 7px;
  border-right: 1.5px solid var(--vp-c-text-3); border-bottom: 1.5px solid var(--vp-c-text-3); transform: rotate(-45deg); transition: transform 0.15s; }
.vp-doc details.kanon-object[open] > summary::after { transform: rotate(45deg); top: 16px; }
.vp-doc details.kanon-object > summary > .header-anchor { position: absolute; right: 38px; top: 11px; opacity: 0; font-size: 14px; }
.vp-doc details.kanon-object > summary > .header-anchor::before { content: '#'; }
.vp-doc details.kanon-object > summary:hover > .header-anchor { opacity: 1; }
.vp-doc details.kanon-object > :not(summary) { margin-left: 3px; padding-left: 20px; border-left: 1px solid var(--vp-c-divider); }
.vp-doc .kanon-members { padding-top: 4px; padding-bottom: 2px; }
.vp-doc .kanon-plain { padding-top: 10px; padding-bottom: 2px; }
.vp-doc .kanon-plain > p:first-child { margin-top: 0; }
.vp-doc .kanon-tabs { padding-top: 2px; }
.vp-doc .kanon-tabs > input { position: absolute; opacity: 0; pointer-events: none; }
.vp-doc .kanon-tabs > label { display: inline-block; padding: 6px 12px 5px; font-size: 13px; font-weight: 500; color: var(--vp-c-text-2);
  border-bottom: 2px solid transparent; cursor: pointer; }
.vp-doc .kanon-tabs > input:checked + label { color: var(--vp-c-text-1); border-bottom-color: var(--vp-c-brand-1); }
.vp-doc .kanon-tabs > .kanon-tab { display: none; border-top: 1px solid var(--vp-c-divider); padding-top: 4px; }
.vp-doc .kanon-tabs > input:nth-of-type(1):checked ~ .kanon-tab-definition,
.vp-doc .kanon-tabs > input:nth-of-type(2):checked ~ .kanon-tab-source { display: block; }
.vp-doc .kanon-section-title { font-weight: 600; margin: 14px 0 6px; }
.vp-doc ul.kanon-doc-list { list-style: none; padding: 0; margin: 0 0 8px; }
.vp-doc ul.kanon-doc-list > li { display: grid; grid-template-columns: max-content 1fr; column-gap: 12px; margin: 4px 0; }
.vp-doc .kanon-doc-line .kanon-section-title { margin-right: 6px; }
`;

/** Opens what a link leads to: a folded name, or a step, and what holds it. */
const SCRIPT = `
function kanonOpen() {
  const target = location.hash && document.getElementById(decodeURIComponent(location.hash.slice(1)));
  for (const other of document.querySelectorAll('details.kanon-target')) other.classList.remove('kanon-target');
  if (!target) return;
  for (let fold = target.closest('details'); fold; fold = fold.parentElement && fold.parentElement.closest('details')) fold.open = true;
  const step = target.closest('details.kanon-step');
  if (step) step.classList.add('kanon-target');
  target.scrollIntoView({ block: 'start' });
}
window.addEventListener('hashchange', kanonOpen);
window.addEventListener('load', kanonOpen);
document.addEventListener('click', (event) => {
  const link = event.target instanceof Element && event.target.closest('a[href*="#"]');
  if (link) setTimeout(kanonOpen, 50);
});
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
          return `<span class="kanon-value">${escapeHtml(item.text)}</span>`;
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
          return `<span class="kanon-value">${escapeHtml(item.text)}</span>`;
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

/** Set by {@link kanon} before the pages are rendered. */
let highlight: Highlight | null = null;
let reference: Reference | null = null;

/** A step's doc string or data table, under the step, as the scenario has it. */
function stepArgument(value: StepArgument | null | undefined): string {
  if (!value) return '';
  const body = argument(value).replace(/^\n|\n$/g, '').replace(/^ {4}/gm, '');
  return `<div class="kanon-step-argument">\n\n${body}\n\n</div>\n\n`;
}

/** The step stays one line; opening it shows the step definition that ran it. */
function stepDetail(pageId: string, step: StepLine, detail: StepDetail, paint: Highlight): string {
  const summary = `<strong>${escapeHtml(step.keyword)}</strong> ${htmlInlines(pageId, step.text)}`;
  const id = step.id ? ` id="${step.id}"` : '';
  const doc = detail.doc ? `\n\n${detail.doc.trim()}\n\n` : '\n';
  return `<details class="kanon-step"${id}>\n<summary>${summary}</summary>\n${doc}${sourceHtml(pageId, detail.code, paint, htmlLink)}\n</details>\n\n${stepArgument(step.argument)}`;
}

/** Every item is followed by a blank line, so every step list is spaced alike. */
function steps(pageId: string, lines: StepLine[]): string {
  const paint = highlight;
  if (paint && lines.every((step) => step.detail)) {
    return lines.map((step) => (step.detail ? stepDetail(pageId, step, step.detail, paint) : '')).join('');
  }
  return lines
    .map((step) => {
      return `- **${escape(step.keyword)}** ${inlines(pageId, step.text)}\n${argument(step.argument)}\n`;
    })
    .join('');
}

function entries(pageId: string, items: Entry[]): string {
  return `${items.map((item) => `- **${inlines(pageId, item.title)}**${item.summary ? `  \n  ${item.summary}` : ''}\n`).join('')}\n`;
}

function provenance(page: Page, generated: Generated): string {
  const parts = [`Generated on ${generated.date}${generated.commit ? ` from commit ${code(generated.commit)}` : ''}`];
  if (page.source) parts.push(`source ${code(page.source)}`);
  return `\n---\n\n${classed('kanon-meta', parts.join(' · '))}`;
}

/** An Outline's Examples, as a list like a step's data table: the header names the columns. */
function examples(title: string, header: string[], rows: string[][]): string {
  const names = header.map((cell) => escape(cell)).join(' · ');
  const items = rows.map((row) => `- ${row.map((cell) => code(cell)).join(' · ')}\n`).join('');
  return `${classed('kanon-label', `${escape(title)} (${names})`)}${items}\n`;
}

function block(page: Page, item: Block): string {
  const pageId = page.id;
  switch (item.type) {
    case 'heading': {
      // A link inside a heading names its page: VitePress's search takes a heading's first "#" link as its id.
      const own = url(pageId).endsWith('/') ? './' : posix.basename(url(pageId));
      const html = htmlInlines(pageId, item.text).replace(/href="#/g, `href="${own}#`);
      return heading(item.level, item.id, html, plain(item.text), item.toc);
    }
    case 'meta':
      return meta(pageId, item.items);
    case 'markdown':
      return `${item.text.trim()}\n\n`;
    case 'label':
      return classed('kanon-label', escape(item.text));
    case 'steps':
      return steps(pageId, item.steps);
    case 'paragraph':
      return `${inlines(pageId, item.text)}\n\n`;
    case 'examples':
      return examples(item.title, item.header, item.rows);
    case 'entries':
      return entries(pageId, item.items);
    case 'api': {
      const known = reference;
      if (!known) return '';
      return item.modules
        .filter((module: ApiModule) => module.language === 'typescript')
        .map((module) => known.module(pageId, module.path))
        .filter(Boolean)
        .map((html) => `${html}\n\n`)
        .join('');
    }
    case 'decision': {
      const section =
        heading(2, item.id, htmlInlines(pageId, item.title), plain(item.title), true) +
        meta(pageId, item.meta) +
        (item.summary ? `${item.summary}\n\n` : '');
      return item.superseded ? classed('kanon-superseded', section.trim()) : section;
    }
    case 'links':
      return `${item.items.map((entry) => `- ${inlines(pageId, entry)}\n`).join('')}\n`;
    case 'code':
      return highlight ? `${sourceHtml(pageId, item.code, highlight, htmlLink)}\n\n` : `\`\`\`ts\n${item.code.code}\n\`\`\`\n\n`;
  }
}

/**
 * Renders one page of the model as VitePress Markdown.
 * @param page - The page, as in `pages.json`.
 * @param generated - When and from which commit the site was generated, for the page's last line.
 * @returns The page's Markdown.
 * @internal
 */
export function render(page: Page, generated: Generated): string {
  const title = page.kind === 'home' || page.kind === 'document' ? '' : `# ${escape(page.title)}\n\n`;
  const body = page.blocks
    .map((item, index) => {
      const next = page.blocks[index + 1];
      // A Code section with nothing TypeDoc could document is left out with its heading.
      const emptyApi = next?.type === 'api' && !block(page, next);
      if (item.type === 'heading' && emptyApi) return '';
      return block(page, item);
    })
    .join('') + provenance(page, generated);
  // A link that leaves the site opens in a new tab, as VitePress opens Markdown links to other sites.
  const linked = body.replace(/<a (?![^>]*\btarget=)([^>]*\bhref="https?:\/\/)/g, '<a target="_blank" rel="noreferrer" $1');
  // Generated text may hold `{{`, which Vue would read as an expression.
  return `---\ntitle: ${JSON.stringify(page.title)}\n---\n\n:::: v-pre\n\n${title}${linked}\n::::\n`;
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

/** The folder every page of a section sits in, such as `/internals/`: its sidebar's key. */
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
  // Each TypeScript module, and the page whose Code section documents it.
  const modulePages = new Map<string, string>();
  for (const page of site.pages) {
    for (const item of page.blocks) {
      if (item.type !== 'api') continue;
      for (const module of item.modules) {
        if (module.language === 'typescript' && existsSync(join(project.root, module.path))) modulePages.set(module.path, page.id);
      }
    }
  }
  highlight = await createHighlight();
  reference = await Reference.read(project.root, modulePages, highlight, htmlLink);
  for (const page of site.pages) {
    const file = join(sourceFolder, `${page.id}.md`);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, render(page, site.generated));
  }
  const sections = site.nav.filter((item) => item.page !== 'index');
  const head: HeadConfig[] = [...(rest.head ?? []), ['style', {}, STYLESHEET], ['script', {}, SCRIPT]];
  return {
    ...rest,
    srcDir: sourceFolder,
    head,
    themeConfig: {
      search: { provider: 'local' },
      outline: [2, 4],
      nav: sections.flatMap((item) => {
        const page = firstPage(item);
        return page ? [{ text: item.title, link: link(page) }] : [];
      }),
      sidebar: sidebars(sections),
      ...rest.themeConfig,
    },
  };
}
