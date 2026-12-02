/**
 * The Gherkin port shared by `@kanon/vitest` and `@kanon/jest`: step definitions written with
 * Cucumber Expressions, matching pickle steps to them, and running a scenario's steps with the
 * runner's fixtures. Parsing and matching come from Cucumber's official packages.
 * @packageDocumentation
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { CucumberExpression, ParameterTypeRegistry } from '@cucumber/cucumber-expressions';
import type { Pickle, PickleStep } from '@cucumber/messages';

/** A step's keyword, as a step definition names it. */
export type Keyword = 'Given' | 'When' | 'Then';

/**
 * A step function: the test's fixtures first, then the values the expression matched, then
 * the step's doc string or data table. The values' types come from the expression at run time,
 * so each function declares its own (`never` accepts any declaration).
 * @typeParam Fixtures - The fixtures of the test the steps are defined for.
 */
export type StepFunction<Fixtures = Record<string, unknown>> = (fixtures: Fixtures, ...values: never[]) => unknown;

/**
 * Defines steps with one keyword.
 * @typeParam Fixtures - The fixtures of the test the steps are defined for.
 */
export type StepKeyword<Fixtures> = (expression: string, fn: StepFunction<Fixtures>) => void;

/**
 * The step keywords that {@link createBdd} returns.
 * @typeParam Fixtures - The fixtures of the test the steps are defined for.
 */
export interface Bdd<Fixtures> {
  /** Defines a Given step with a Cucumber Expression. */
  Given: StepKeyword<Fixtures>;
  /** Defines a When step with a Cucumber Expression. */
  When: StepKeyword<Fixtures>;
  /** Defines a Then step with a Cucumber Expression. */
  Then: StepKeyword<Fixtures>;
}

/**
 * A step definition as Kanon records it.
 * @internal
 */
export interface Definition {
  id: string;
  keyword: Keyword;
  expression: string;
  compiled: CucumberExpression;
  fn: StepFunction<never>;
  /** The extended test (or other runner object) the step was defined for, if any. */
  owner: unknown;
  file: string;
  line: number;
  fixtures: string[];
}

const registry = new ParameterTypeRegistry();

/**
 * Every step definition loaded in this process.
 * @internal
 */
export const definitions: Definition[] = [];

/** Splits on commas outside braces and brackets, as vitest does for fixture names. */
function splitByComma(text: string): string[] {
  const result: string[] = [];
  const stack: string[] = [];
  let start = 0;
  for (let index = 0; index < text.length; index++) {
    const char = text[index];
    if (char === '{' || char === '[') stack.push(char === '{' ? '}' : ']');
    else if (char === stack.at(-1)) stack.pop();
    else if (!stack.length && char === ',') {
      const token = text.slice(start, index).trim();
      if (token) result.push(token);
      start = index + 1;
    }
  }
  const last = text.slice(start).trim();
  if (last) result.push(last);
  return result;
}

/**
 * The fixtures a function destructures from its first parameter, the convention vitest uses.
 * @param fn - The function.
 * @returns The fixture names.
 * @internal
 */
export function fixtureNames(fn: (...args: never[]) => unknown): string[] {
  const source = fn.toString().replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
  const match = /[^(]*\(([^)]*)/.exec(source);
  const first = splitByComma(match?.[1] ?? '')[0];
  if (!first || !(first.startsWith('{') && first.endsWith('}'))) return [];
  return splitByComma(first.slice(1, -1).replace(/\s/g, ''))
    .map((name) => name.replace(/:.*|=.*/g, ''))
    .filter((name) => name && !name.startsWith('...'));
}

/** Kanon's own built files and installed libraries, skipped when looking for a step's file. */
const OWN_FILES = /\/node_modules\/|\/packages\/(?:core|vitest|jest)\/dist\//;

/** The file and line of the code that called `define`. */
function caller(): { file: string; line: number } {
  const lines = (new Error().stack ?? '').split('\n').slice(1);
  for (const line of lines) {
    const found = /\(?((?:file:\/\/)?\/[^()]*?):(\d+):\d+\)?\s*$/.exec(line);
    const [, location, number] = found ?? [];
    if (location === undefined || OWN_FILES.test(location)) continue;
    const file = location.startsWith('file://') ? fileURLToPath(location) : location;
    return { file, line: Number(number) };
  }
  return { file: '', line: 0 };
}

/**
 * Records a step definition.
 * @param keyword - Given, When or Then.
 * @param expression - A Cucumber Expression.
 * @param fn - The step function.
 * @param owner - The extended test it belongs to, if any.
 * @returns The definition.
 * @internal
 */
export function define(keyword: Keyword, expression: string, fn: StepFunction<never>, owner: unknown = null): Definition {
  const { file, line } = caller();
  const definition: Definition = {
    id: `step-definition-${definitions.length}`,
    keyword,
    expression,
    compiled: new CucumberExpression(expression, registry),
    fn,
    owner,
    file,
    line,
    fixtures: fixtureNames(fn),
  };
  definitions.push(definition);
  return definition;
}

/**
 * Step keywords bound to one test, as playwright-bdd's `createBdd(test)` does: the scenarios
 * that use these steps run with that test, and its fixtures.
 * @typeParam Fixtures - The fixtures of that test.
 * @param owner - The test, such as vitest's `test.extend(...)`; `null` for the runner's own.
 * @returns `Given`, `When` and `Then`.
 * @internal
 */
export function createBdd<Fixtures = Record<string, unknown>>(owner: unknown = null): Bdd<Fixtures> {
  const keyword =
    (name: Keyword): StepKeyword<Fixtures> =>
    (expression, fn) =>
      void define(name, expression, fn, owner);
  return { Given: keyword('Given'), When: keyword('When'), Then: keyword('Then') };
}

const TYPES: Record<string, Keyword | undefined> = { Context: 'Given', Action: 'When', Outcome: 'Then' };

/**
 * A pickle step matched to its definition, or the reason it cannot run.
 * @internal
 */
export interface Match {
  step: PickleStep;
  definition?: Definition;
  values: unknown[];
  arguments: { start: number; value: string; parameterTypeName: string }[];
  error?: string;
}

/**
 * Matches each step of a pickle to exactly one definition among `visible`.
 * @param pickle - The pickle.
 * @param visible - The definitions the scenario may use.
 * @returns One match per step.
 * @internal
 */
export function match(pickle: Pickle, visible: Definition[]): Match[] {
  return pickle.steps.map((step) => {
    const keyword = TYPES[step.type ?? ''];
    const found = visible
      .filter((definition) => keyword === undefined || definition.keyword === keyword)
      .map((definition) => ({ definition, result: definition.compiled.match(step.text) }))
      .filter((candidate) => candidate.result !== null);
    if (found.length > 1) {
      const places = found.map(({ definition }) => `${definition.file}:${definition.line}`).join(', ');
      return { step, values: [], arguments: [], error: `"${step.text}" matches ${found.length} step definitions: ${places}` };
    }
    const [only] = found;
    if (only === undefined) return { step, values: [], arguments: [], error: `No step definition matches "${step.text}".` };
    const { definition, result } = only;
    const values: unknown[] = (result ?? []).map((argument) => argument.getValue(null));
    const argument = step.argument;
    if (argument?.docString) values.push(argument.docString.content);
    if (argument?.dataTable) values.push(argument.dataTable.rows.map((row) => row.cells.map((cell) => cell.value)));
    return {
      step,
      definition,
      values,
      arguments: (result ?? []).map((item) => ({
        start: item.group.start ?? 0,
        value: item.group.value,
        parameterTypeName: item.parameterType.name ?? '',
      })),
    };
  });
}

/**
 * The TSDoc comment written just above a step definition, without its markers.
 * @param file - The file.
 * @param line - The definition's first line.
 * @returns The comment text, or `null`.
 * @internal
 */
export function docComment(file: string, line: number): string | null {
  let lines: string[];
  try {
    lines = readFileSync(file, 'utf8').split('\n');
  } catch {
    return null;
  }
  const at = (index: number): string => lines[index] ?? '';
  let end = line - 2;
  while (end >= 0 && at(end).trim() === '') end--;
  if (end < 0 || !at(end).trim().endsWith('*/')) return null;
  let start = end;
  while (start >= 0 && !at(start).includes('/**')) start--;
  if (start < 0) return null;
  return lines
    .slice(start, end + 1)
    .map((text) => text.replace(/^\s*\/\*\*\s?|\s*\*\/\s*$|^\s*\*\s?/g, ''))
    .join('\n')
    .trim() || null;
}
