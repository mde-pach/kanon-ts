/**
 * The run as Cucumber Messages, for the pages. Each test worker writes what it ran to a
 * fragment file; the main process joins the fragments once the run is over.
 * @packageDocumentation
 */
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type { Pickle } from '@cucumber/messages';
import { binding } from './binding.js';
import { parseEnvelopes } from './gherkin.js';
import { findFixtures } from './fixtures.js';
import { docComment, type Match } from './port.js';
import { relativePath, type Project } from './project.js';

/**
 * What one worker recorded.
 */
export interface Fragment {
  /** The feature files this worker ran. */
  uris: string[];
  stepDefinitions: Record<string, unknown>;
  steps: Record<string, unknown>;
  envelopes: unknown[];
}

const fragment: Fragment = { uris: [], stepDefinitions: {}, steps: {}, envelopes: [] };

function timestamp() {
  const now = Date.now();
  return { seconds: Math.floor(now / 1000), nanos: (now % 1000) * 1_000_000 };
}

/**
 * Records one scenario's steps and their outcomes.
 * @param project - The project.
 * @param pickle - The pickle that ran.
 * @param matches - Its steps matched to definitions.
 * @param statuses - Each step's Cucumber status, in order.
 */
export function record(project: Project, pickle: Pickle, matches: Match[], statuses: string[]): void {
  if (!fragment.uris.includes(pickle.uri)) fragment.uris.push(pickle.uri);
  const testSteps = matches.map((item) => {
    const step: Record<string, unknown> = { id: `test-step-${item.step.id}`, pickleStepId: item.step.id };
    const definition = item.definition;
    if (definition) {
      // Each worker numbers its own definitions: their file and line name them across workers.
      const uri = relativePath(project, definition.file);
      const id = `${uri}:${definition.line}`;
      step.stepDefinitionIds = [id];
      step.stepMatchArgumentsLists = [
        {
          stepMatchArguments: item.arguments.map((argument) => ({
            group: { start: argument.start, value: argument.value, children: [] },
            parameterTypeName: argument.parameterTypeName,
          })),
        },
      ];
      fragment.stepDefinitions[id] = {
        id,
        pattern: { source: definition.expression, type: 'CUCUMBER_EXPRESSION' },
        sourceReference: { uri, location: { line: definition.line } },
      };
      fragment.steps[id] = {
        step_definition_id: id,
        keyword: definition.keyword,
        fixtures: definition.fixtures,
        doc: docComment(definition.file, definition.line),
      };
    }
    return step;
  });
  const testCase = { id: `test-case-${pickle.id}`, pickleId: pickle.id, testSteps };
  const started = { attempt: 0, id: `started-${pickle.id}`, testCaseId: testCase.id, timestamp: timestamp() };
  fragment.envelopes.push({ testCase }, { testCaseStarted: started });
  testSteps.forEach((step, index) => {
    fragment.envelopes.push({
      testStepFinished: {
        testCaseStartedId: started.id,
        testStepId: step.id,
        testStepResult: { status: statuses[index] ?? 'SKIPPED', duration: { seconds: 0, nanos: 0 } },
        timestamp: timestamp(),
      },
    });
  });
}

/**
 * Writes this worker's fragment to `folder`.
 * @param folder - Where fragments are gathered.
 * @param name - A name unique to this worker's file.
 */
export function flush(folder: string, name: string): void {
  mkdirSync(folder, { recursive: true });
  writeFileSync(join(folder, `${name}.json`), JSON.stringify(fragment));
}

/**
 * Joins the fragments into the run's report: the Cucumber Messages of the run, parsing
 * included, and what is known of its steps. Only the feature files the run ran are included.
 * @param project - The project.
 * @param folder - Where fragments were gathered.
 * @param success - Whether every test passed.
 * @returns The report, as JSON.
 */
export function buildReport(project: Project, folder: string, success: boolean): string {
  const definitions: Record<string, unknown> = {};
  const steps: Record<string, unknown> = {};
  const uris = new Set<string>();
  const runs: unknown[] = [];
  let names: string[];
  try {
    names = readdirSync(folder).filter((name) => name.endsWith('.json'));
  } catch {
    names = [];
  }
  for (const name of names) {
    const part = JSON.parse(readFileSync(join(folder, name), 'utf8')) as Fragment;
    part.uris.forEach((uri) => uris.add(uri));
    Object.assign(definitions, part.stepDefinitions);
    Object.assign(steps, part.steps);
    runs.push(...part.envelopes);
  }
  const envelopes: unknown[] = parseEnvelopes(project.root, [...uris].sort());
  envelopes.push(...Object.values(definitions).map((stepDefinition) => ({ stepDefinition })), ...runs);
  envelopes.push({ testRunFinished: { success, timestamp: timestamp() } });
  const stepInfos = Object.values(steps) as { fixtures: string[] }[];
  const stepFiles = Object.values(definitions).map((definition) =>
    join(project.root, (definition as { sourceReference: { uri: string } }).sourceReference.uri),
  );
  return JSON.stringify({
    messages: envelopes.map((envelope) => JSON.stringify(envelope)).join('\n'),
    steps: stepInfos,
    fixtures: findFixtures(project, stepFiles, [...new Set(stepInfos.flatMap((step) => step.fixtures))]),
  });
}

/**
 * At the end of a run: saves the report to `KANON_REPORT`, and writes the documentation model
 * when `KANON_PAGES=1` and every test passed.
 * @param project - The project.
 * @param folder - Where fragments were gathered.
 * @param success - Whether every test passed.
 * @returns What happened, one line each, for the terminal.
 */
export function finish(project: Project, folder: string, success: boolean): string[] {
  const lines: string[] = [];
  const report = buildReport(project, folder, success);
  const path = process.env.KANON_REPORT;
  if (path) writeFileSync(resolve(path), report);
  if (process.env.KANON_PAGES === '1') {
    try {
      const output = binding.writePages(project.root, report);
      lines.push(`kanon: pages written to ${relativePath(project, output)}`);
    } catch (error) {
      lines.push(`kanon: ${(error as Error).message}`);
    }
  }
  return lines;
}

/**
 * Whether this run gathers fragments, for a report or for the pages.
 */
export function reporting(): boolean {
  return process.env.KANON_PAGES === '1' || Boolean(process.env.KANON_REPORT);
}
