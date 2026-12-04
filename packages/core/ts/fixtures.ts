/**
 * The fixtures steps use, read from the `test.extend({...})` calls of the step files and the
 * files they import, with the TypeScript compiler: their doc comments, scopes and dependencies,
 * as pytest reports its own for the Python package.
 * @packageDocumentation
 */
import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import ts from 'typescript';
import { relativePath, type Project } from './project.js';

/**
 * A fixture, in the form the core reads.
 */
export interface FixtureReport {
  name: string;
  path: string | null;
  /** The line the fixture's property starts at. */
  line: number | null;
  scope: string | null;
  uses: string[];
  doc: string | null;
  library: null;
  library_docs: null;
}

interface Found {
  file: string;
  property: ts.ObjectLiteralElementLike;
  value: ts.Expression | undefined;
}

const EXTENSIONS = ['', '.ts', '.mts', '.tsx', '.js', '.mjs', '/index.ts', '/index.js'];

/** The file a relative import names, trying the extensions TypeScript would. */
function resolveImport(from: string, specifier: string): string | null {
  const base = resolve(dirname(from), specifier);
  const candidates = [base.replace(/\.([mc]?)js$/, '.$1ts'), ...EXTENSIONS.map((extension) => base + extension)];
  return candidates.find((candidate) => existsSync(candidate) && !candidate.endsWith('/')) ?? null;
}

/** The text of the JSDoc comment written just above a node, without its markers. */
function docOf(node: ts.Node, text: string): string | null {
  // The last /** */ comment before the node: line comments, such as lint directives, may follow it.
  const ranges = ts.getLeadingCommentRanges(text, node.getFullStart()) ?? [];
  const last = ranges.filter((range) => range.kind === ts.SyntaxKind.MultiLineCommentTrivia).at(-1);
  if (!last) return null;
  const comment = text.slice(last.pos, last.end);
  if (!comment.startsWith('/**')) return null;
  const body = comment
    .replace(/^\/\*\*\s?|\s*\*\/$/g, '')
    .split('\n')
    .map((line) => line.replace(/^\s*\*\s?/, ''))
    .join('\n')
    .trim();
  return body || null;
}

function functionOf(value: ts.Expression | undefined): ts.SignatureDeclaration | null {
  if (!value) return null;
  if (ts.isArrowFunction(value) || ts.isFunctionExpression(value)) return value;
  if (ts.isArrayLiteralExpression(value)) return functionOf(value.elements[0]);
  return null;
}

/** A fixture's scope: vitest's `{ scope }` option, or `test`, its default. */
function scopeOf(value: ts.Expression | undefined): string {
  if (value && ts.isArrayLiteralExpression(value)) {
    const options = value.elements[1];
    if (options && ts.isObjectLiteralExpression(options)) {
      for (const property of options.properties) {
        if (ts.isPropertyAssignment(property) && property.name.getText() === 'scope' && ts.isStringLiteral(property.initializer)) {
          return property.initializer.text;
        }
      }
    }
  }
  return 'test';
}

/** The fixtures a fixture function destructures from its first parameter. */
function usesOf(fn: ts.SignatureDeclaration | null): string[] {
  const first = fn?.parameters[0]?.name;
  if (!first || !ts.isObjectBindingPattern(first)) return [];
  return first.elements.filter((element) => !element.dotDotDotToken).map((element) => (element.propertyName ?? element.name).getText());
}

function nameOf(property: ts.ObjectLiteralElementLike): string | null {
  const name = property.name;
  if (!name) return null;
  if (ts.isIdentifier(name) || ts.isStringLiteral(name)) return name.text;
  return null;
}

/**
 * Reads the fixtures named in `wanted`, and those they are built from, from `files` and the
 * files they import.
 * @param project - The project.
 * @param files - The step definition files, absolute.
 * @param wanted - The fixtures the steps receive.
 * @returns What is known of each fixture found.
 */
export function findFixtures(project: Project, files: string[], wanted: string[]): FixtureReport[] {
  // Several folders may each define a fixture of the same name: all of them are reported.
  const definitions = new Map<string, Found[]>();
  const queue = [...new Set(files)];
  const read = new Set<string>();
  while (queue.length > 0) {
    const file = queue.shift();
    if (file === undefined || read.has(file) || !file.startsWith(project.root)) continue;
    read.add(file);
    let text: string;
    try {
      text = readFileSync(file, 'utf8');
    } catch {
      continue;
    }
    const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true);
    const visit = (node: ts.Node): void => {
      if (ts.isImportDeclaration(node) && ts.isStringLiteral(node.moduleSpecifier) && node.moduleSpecifier.text.startsWith('.')) {
        const target = resolveImport(file, node.moduleSpecifier.text);
        if (target) queue.push(target);
      }
      if (
        ts.isCallExpression(node) &&
        ts.isPropertyAccessExpression(node.expression) &&
        node.expression.name.text === 'extend' &&
        node.arguments[0] &&
        ts.isObjectLiteralExpression(node.arguments[0])
      ) {
        for (const property of node.arguments[0].properties) {
          const name = nameOf(property);
          const value = ts.isPropertyAssignment(property) ? property.initializer : undefined;
          if (name && !definitions.get(name)?.some((found) => found.file === file)) {
            definitions.set(name, [...(definitions.get(name) ?? []), { file, property, value }]);
          }
        }
      }
      ts.forEachChild(node, visit);
    };
    visit(source);
  }
  const reports: FixtureReport[] = [];
  const pending = [...wanted];
  const done = new Set<string>();
  while (pending.length > 0) {
    const name = pending.shift();
    if (name === undefined || done.has(name)) continue;
    done.add(name);
    for (const found of definitions.get(name) ?? []) {
      const text = found.property.getSourceFile().getFullText();
      const uses = usesOf(functionOf(found.value) ?? (ts.isMethodDeclaration(found.property) ? found.property : null));
      reports.push({
        name,
        path: relativePath(project, found.file),
        line: found.property.getSourceFile().getLineAndCharacterOfPosition(found.property.getStart()).line + 1,
        scope: scopeOf(found.value),
        uses,
        doc: docOf(found.property, text),
        library: null,
        library_docs: null,
      });
      pending.push(...uses);
    }
  }
  return reports;
}
