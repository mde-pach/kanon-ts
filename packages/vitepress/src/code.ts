/**
 * Source code on the pages: highlighted as VitePress highlights it, with the names that lead elsewhere linked, and
 * the code reference of each folder, from TypeDoc's reading of its comments.
 * @packageDocumentation
 */
import { readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import type { SourceCode, Target } from '@kanon/core/model';
import type { Comment, CommentDisplayPart, DeclarationReflection, ProjectReflection, SignatureReflection } from 'typedoc';
import ts from 'typescript';

/** Highlights code as VitePress does: Shiki, a light and a dark theme, the language label and the copy button. */
export type Highlight = (code: string, language: string, options?: { copy?: boolean; className?: string }) => string;

/** The HTML link from a page to a target. */
export type LinkTo = (pageId: string, target: Target) => string;

function escapeHtml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/**
 * Shiki, with VitePress's themes and classes, so its styles apply to the code Kanon highlights itself.
 * @returns The highlighter.
 */
export async function createHighlight(): Promise<Highlight> {
  const { createHighlighter } = await import('shiki');
  const shiki = await createHighlighter({ themes: ['github-light', 'github-dark'], langs: ['ts', 'js', 'json', 'text', 'gherkin', 'sh'] });
  return (code, language, options = {}) => {
    const lang = language === 'typescript' ? 'ts' : language === 'python' ? 'ts' : language;
    const html = shiki.codeToHtml(code, {
      lang: shiki.getLoadedLanguages().includes(lang) ? lang : 'text',
      themes: { light: 'github-light', dark: 'github-dark' },
      defaultColor: false,
      transformers: [
        {
          pre(node) {
            this.addClassToHast(node, 'vp-code');
          },
        },
      ],
    });
    const copy = options.copy === false ? '' : '<button title="Copy Code" class="copy"></button>';
    return `<div class="language-${lang} vp-adaptive-theme${options.className ? ` ${options.className}` : ''}">${copy}<span class="lang">${lang}</span>${html}</div>`;
  };
}

/** Replaces whole-word `name` in the text of highlighted HTML, never inside a tag or a link already made. */
function linkWord(html: string, name: string, anchor: string): string {
  const word = new RegExp(`(?<![\\w$])${name.replace(/[$]/g, '\\$')}(?![\\w$])`, 'g');
  return html.replace(/(<a\b[^>]*>.*?<\/a>)|(<[^>]+>)|([^<]+)/gs, (match, link: string | undefined, tag: string | undefined, text: string | undefined) =>
    link ?? tag ?? (text ?? match).replace(word, anchor),
  );
}

/**
 * Highlighted code whose names lead where they are defined: in its first line only for fixtures and support code,
 * anywhere for Kanon's names. Its file and line follow it.
 * @param pageId - The page it is on.
 * @param source - The code, its file, and its links.
 * @param highlight - The highlighter.
 * @param linkTo - Builds a link's address.
 * @returns The HTML.
 */
export function sourceHtml(pageId: string, source: SourceCode, highlight: Highlight, linkTo: LinkTo): string {
  const html = highlight(source.code, source.language);
  // The first line, or the lines up to the one that opens the body, is the signature; the body follows.
  const lines = source.code.split('\n');
  const opening = lines.findIndex((line) => /(=>|\)|\w)\s*\{\s*$|=> \{$/.test(line));
  const head = Math.max(1, opening + 1);
  const parts = html.split(/(?=<span class="line">)/);
  const signature = parts.slice(0, 1 + head).join('');
  const body = parts.slice(1 + head).join('');
  let linkedHead = signature;
  let linkedBody = body;
  for (const link of source.links) {
    const anchor = `<a class="kanon-${link.kind}" href="${escapeHtml(linkTo(pageId, link.target))}">${link.name}</a>`;
    linkedHead = linkWord(linkedHead, link.name, anchor);
    if (!link.signature_only) linkedBody = linkWord(linkedBody, link.name, anchor);
  }
  const where = source.source ? `<p class="kanon-source"><code>${escapeHtml(source.source)}</code></p>` : '';
  return `${linkedHead}${linkedBody}${where}`;
}

// ----------------------------------------------------------------------------------------------- the code reference

/** A documented name, and where its documentation is. */
interface Symbol {
  pageId: string;
  anchor: string;
}

const GLOBALS: Record<string, string> = {
  Error: 'https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Error',
  Date: 'https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Date',
  Promise: 'https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Promise',
  Request: 'https://developer.mozilla.org/en-US/docs/Web/API/Request',
  Response: 'https://developer.mozilla.org/en-US/docs/Web/API/Response',
  RequestInit: 'https://developer.mozilla.org/en-US/docs/Web/API/RequestInit',
};

/** The declaration of a name, as TypeScript reads it from its file. */
interface Declaration {
  name: string;
  node: ts.Statement;
  members: { name: string; node: ts.ClassElement | ts.TypeElement }[];
}

function declarations(file: ts.SourceFile): Declaration[] {
  const out: Declaration[] = [];
  for (const statement of file.statements) {
    const exported = ts.canHaveModifiers(statement) && ts.getModifiers(statement)?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword);
    if (!exported) continue;
    let names: string[] = [];
    if (ts.isFunctionDeclaration(statement) || ts.isClassDeclaration(statement) || ts.isInterfaceDeclaration(statement) || ts.isTypeAliasDeclaration(statement)) {
      names = statement.name ? [statement.name.text] : [];
    } else if (ts.isVariableStatement(statement)) {
      const first = statement.declarationList.declarations[0];
      if (first && ts.isIdentifier(first.name)) names = [first.name.text];
      // `export const { Given, When, Then } = …` declares each name it destructures.
      if (first && ts.isObjectBindingPattern(first.name)) {
        names = first.name.elements.flatMap((element) => (ts.isIdentifier(element.name) ? [element.name.text] : []));
      }
    }
    const members: Declaration['members'] = [];
    if (ts.isClassDeclaration(statement)) {
      for (const member of statement.members) {
        const isPrivate = ts.getModifiers(member as ts.HasModifiers)?.some((m) => m.kind === ts.SyntaxKind.PrivateKeyword);
        if (isPrivate || ts.isPropertyDeclaration(member)) continue;
        if (ts.isConstructorDeclaration(member)) members.push({ name: 'constructor', node: member });
        else if (member.name && ts.isIdentifier(member.name)) members.push({ name: member.name.text, node: member });
      }
    }
    for (const name of names) out.push({ name, node: statement, members });
  }
  return out;
}

/** The signature as the file declares it: up to the body, without `export` and the doc comment. */
function signature(file: ts.SourceFile, node: ts.Node): string {
  const text = file.text;
  const start = node.getStart(file);
  let end = node.getEnd();
  if (ts.isFunctionDeclaration(node) || ts.isMethodDeclaration(node) || ts.isConstructorDeclaration(node)) {
    if (node.body) end = node.body.getStart(file);
  } else if (ts.isClassDeclaration(node)) {
    end = text.indexOf('{', node.name ? node.name.getEnd() : start);
  } else if (ts.isInterfaceDeclaration(node)) {
    const members = node.members.map((member) => `  ${member.getText(file)}`).join('\n');
    const head = text.slice(start, text.indexOf('{', node.name.getEnd())).trim();
    return `${head.replace(/^export /, '')} {\n${members}\n}`;
  } else if (ts.isVariableStatement(node)) {
    const first = text.slice(start, end).split('\n')[0] ?? '';
    return first.replace(/^export /, '').replace(/;$/, '');
  }
  return text
    .slice(start, end)
    .trim()
    .replace(/^export /, '')
    .replace(/\s*\{$/, '')
    .replace(/;$/, '')
    // A parameter property's modifiers are the class's business, not the caller's.
    .replace(/\b(private|public|protected) readonly /g, '');
}

/** The source as the file has it, doc comment included, and its first line. */
function sourceOf(file: ts.SourceFile, node: ts.Node): { code: string; line: number } {
  const ranges = ts.getLeadingCommentRanges(file.text, node.getFullStart()) ?? [];
  const doc = ranges.filter((range) => file.text.slice(range.pos, range.pos + 3) === '/**').at(-1);
  const start = doc ? doc.pos : node.getStart(file);
  const lineStart = file.text.lastIndexOf('\n', start - 1) + 1;
  const line = file.getLineAndCharacterOfPosition(start).line + 1;
  return { code: file.text.slice(lineStart, node.getEnd()), line };
}

function paragraphs(html: string): string {
  return html
    .split(/\n\s*\n/)
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => `<p>${part.replace(/\n/g, ' ')}</p>`)
    .join('');
}

/** The whole reference: every module's names, rendered for the page that documents the module. */
export class Reference {
  private constructor(
    private readonly root: string,
    private readonly project: ProjectReflection | undefined,
    private readonly symbols: Map<string, Symbol[]>,
    private readonly modulePages: Map<string, string>,
    private readonly highlight: Highlight,
    private readonly linkTo: LinkTo,
  ) {}

  /**
   * Reads every module with TypeDoc, and finds where each of their names is documented.
   * @param root - The project's folder.
   * @param modulePages - Each module's file, and the page whose Code section documents it.
   * @param highlight - The highlighter.
   * @param linkTo - Builds a link's address.
   * @returns The reference.
   */
  static async read(root: string, modulePages: Map<string, string>, highlight: Highlight, linkTo: LinkTo): Promise<Reference> {
    const symbols = new Map<string, Symbol[]>();
    for (const [path, pageId] of modulePages) {
      const file = ts.createSourceFile(path, readFileSync(join(root, path), 'utf8'), ts.ScriptTarget.Latest, true);
      for (const declaration of declarations(file)) {
        symbols.set(declaration.name, [...(symbols.get(declaration.name) ?? []), { pageId, anchor: `code-${declaration.name}` }]);
      }
    }
    const paths = [...modulePages.keys()];
    if (paths.length === 0) return new Reference(root, undefined, symbols, modulePages, highlight, linkTo);
    const { Application } = await import('typedoc');
    const app = await Application.bootstrap({
      entryPoints: paths.map((path) => join(root, path)),
      tsconfig: join(root, 'tsconfig.json'),
      skipErrorChecking: true,
      excludePrivate: true,
      excludeInternal: true,
      logLevel: 'Error',
    });
    const project = await app.convert();
    return new Reference(root, project, symbols, modulePages, highlight, linkTo);
  }

  /** The TypeDoc reflection of a module's name, by file and name: in the project, or in one of its modules. */
  private reflection(path: string, name: string): DeclarationReflection | undefined {
    const full = join(this.root, path);
    const search = (holder: ProjectReflection | DeclarationReflection, depth: number): DeclarationReflection | undefined => {
      for (const child of holder.children ?? []) {
        if (child.name === name && child.sources?.some((source) => source.fullFileName === full)) return child;
      }
      if (depth > 0) {
        for (const child of holder.children ?? []) {
          const found = search(child, depth - 1);
          if (found) return found;
        }
      }
      return undefined;
    };
    return this.project ? search(this.project, 1) : undefined;
  }

  /** Where a name is documented, seen from a page: on that page when it is there. */
  private symbol(name: string, pageId: string): Symbol | undefined {
    const all = this.symbols.get(name) ?? [];
    return all.find((symbol) => symbol.pageId === pageId) ?? all[0];
  }

  /** A comment's text as HTML, on one line: the reference is HTML, where a blank line would end it. */
  private text(pageId: string, parts: CommentDisplayPart[] | undefined): string {
    return this.paragraph(pageId, parts).replace(/\s*\n\s*/g, ' ');
  }

  private paragraph(pageId: string, parts: CommentDisplayPart[] | undefined): string {
    return (parts ?? [])
      .map((part) => {
        if (part.kind === 'code') return `<code>${escapeHtml(part.text.replace(/^`+|`+$/g, ''))}</code>`;
        if (part.kind === 'inline-tag') {
          const name = part.text.trim();
          const known = this.symbol(name, pageId);
          return known
            ? `<a href="${escapeHtml(this.linkTo(pageId, { type: 'page', page: known.pageId, anchor: known.anchor }))}"><code>${escapeHtml(name)}</code></a>`
            : `<code>${escapeHtml(name)}</code>`;
        }
        return escapeHtml(part.text);
      })
      .join('');
  }

  private signatureHtml(pageId: string, code: string, own: string): string {
    let html = this.highlight(code, 'ts', { copy: false, className: 'kanon-signature' });
    for (const name of this.symbols.keys()) {
      const symbol = this.symbol(name, pageId);
      if (name === own || !symbol) continue;
      const href = this.linkTo(pageId, { type: 'page', page: symbol.pageId, anchor: symbol.anchor });
      html = linkWord(html, name, `<a class="kanon-type" href="${escapeHtml(href)}">${name}</a>`);
    }
    for (const [name, url] of Object.entries(GLOBALS)) {
      html = linkWord(html, name, `<a class="kanon-type" href="${url}">${name}</a>`);
    }
    return html;
  }

  /** The Definition tab: the description, then the parameters, the value returned and what it throws. */
  private definition(pageId: string, comment: Comment | undefined, signature: SignatureReflection | undefined, properties: DeclarationReflection[]): string {
    const out: string[] = [];
    const summary = comment ?? signature?.comment;
    if (summary) out.push(paragraphs(this.paragraph(pageId, summary.summary)));
    const parameters = (signature?.parameters ?? []).filter((parameter) => parameter.comment);
    if (parameters.length) {
      out.push('<p class="kanon-section-title">Parameters:</p><ul class="kanon-doc-list">');
      for (const parameter of parameters) out.push(`<li><code>${escapeHtml(parameter.name)}</code><span>${this.text(pageId, parameter.comment?.summary)}</span></li>`);
      out.push('</ul>');
    }
    const documented = properties.filter((property) => property.comment);
    if (documented.length) {
      out.push('<p class="kanon-section-title">Properties:</p><ul class="kanon-doc-list">');
      for (const property of documented) out.push(`<li><code>${escapeHtml(property.name)}</code><span>${this.text(pageId, property.comment?.summary)}</span></li>`);
      out.push('</ul>');
    }
    const returns = signature?.comment?.getTag('@returns');
    if (returns) out.push(`<p class="kanon-doc-line"><span class="kanon-section-title">Returns:</span> ${this.text(pageId, returns.content)}</p>`);
    const throws = signature?.comment?.getTags('@throws') ?? [];
    if (throws.length) {
      out.push('<p class="kanon-section-title">Throws:</p><ul class="kanon-doc-list">');
      for (const tag of throws) {
        const [first, ...rest] = tag.content;
        out.push(`<li><span>${this.text(pageId, first ? [first] : [])}</span><span>${this.text(pageId, rest)}</span></li>`);
      }
      out.push('</ul>');
    }
    return out.join('\n');
  }

  private tabs(id: string, definition: string, source: string): string {
    return `<div class="kanon-tabs">
<input type="radio" name="${id}--tabs" id="${id}--definition" checked><label for="${id}--definition">Definition</label><input type="radio" name="${id}--tabs" id="${id}--source"><label for="${id}--source">Source</label>
<div class="kanon-tab kanon-tab-definition">${definition}</div>
<div class="kanon-tab kanon-tab-source">${source}</div>
</div>`;
  }

  private fold(id: string, level: number, name: string, open: boolean, signature: string, inside: string): string {
    const heading = `<h${level} id="${id}" class="kanon-heading">${escapeHtml(name)}</h${level}>`;
    return `<details class="kanon-object"${open ? ' open' : ''}>
<summary>${heading}${signature}<a class="header-anchor" href="#${id}" aria-label="Permalink to &quot;${escapeHtml(name)}&quot;">&#8203;</a></summary>
${inside}
</details>
`;
  }

  /**
   * A module's Code section, for the page that documents it.
   * @param pageId - The page.
   * @param path - The module's file.
   * @returns The HTML: one fold per exported name, in the file's order.
   */
  module(pageId: string, path: string): string {
    const file = ts.createSourceFile(path, readFileSync(join(this.root, path), 'utf8'), ts.ScriptTarget.Latest, true);
    const out: string[] = [];
    for (const declaration of declarations(file)) {
      const reflection = this.reflection(path, declaration.name);
      const id = `code-${declaration.name}`;
      const head = this.signatureHtml(pageId, signature(file, declaration.node), declaration.name);
      const { code, line } = sourceOf(file, declaration.node);
      const source = `${this.highlight(code, 'ts')}<p class="kanon-source"><code>${escapeHtml(`${relative(this.root, join(this.root, path))}:${line}`)}</code></p>`;
      // Only the properties the interface declares itself: inherited ones are documented where they come from.
      const full = join(this.root, path);
      const properties = ts.isInterfaceDeclaration(declaration.node)
        ? (reflection?.children ?? [])
            .filter((child) => child.sources?.some((source) => source.fullFileName === full))
            // In the file's order, as the interface declares them.
            .sort((a, b) => (a.sources?.[0]?.line ?? 0) - (b.sources?.[0]?.line ?? 0))
        : [];
      const definition = this.definition(pageId, reflection?.comment, reflection?.signatures?.[0], properties);
      if (ts.isVariableStatement(declaration.node) || ts.isTypeAliasDeclaration(declaration.node)) {
        // A constant or a type: its line is all its source, so only its description follows it.
        out.push(this.fold(id, 3, declaration.name, true, head, `<div class="kanon-tab-definition kanon-plain">${definition}</div>`));
        continue;
      }
      const members = declaration.members
        .map((member) => {
          const child = reflection?.children?.find((c) => c.name === member.name);
          const memberId = `${id}-${member.name}`;
          const memberHead = this.signatureHtml(pageId, signature(file, member.node), member.name);
          const memberSource = sourceOf(file, member.node);
          const sourceHtml = `${this.highlight(memberSource.code.replace(/^ {2}/gm, ''), 'ts')}<p class="kanon-source"><code>${escapeHtml(`${path}:${memberSource.line}`)}</code></p>`;
          const memberDefinition = this.definition(pageId, child?.comment, child?.signatures?.[0], []);
          return this.fold(memberId, 4, `${declaration.name}.${member.name}`, false, memberHead, this.tabs(memberId, memberDefinition, sourceHtml));
        })
        .join('');
      out.push(this.fold(id, 3, declaration.name, true, head, this.tabs(id, definition, source) + (members ? `<div class="kanon-members">${members}</div>` : '')));
    }
    // No blank line: Markdown would end the HTML there.
    return out.join('\n').replace(/\n\s*\n/g, '\n');
  }
}
