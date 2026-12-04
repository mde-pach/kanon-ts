#!/usr/bin/env node
/**
 * The `kanon` command.
 * @packageDocumentation
 */
import { realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { binding, type Outcome } from '../binding.js';
import { check } from '../docComments.js';
import { parse } from '../gherkin.js';
import { load } from '../project.js';

const COMMANDS_THAT_CHECK = new Set(['check', 'baseline']);

/**
 * Runs `kanon` with the given arguments.
 * @param argv - The arguments, without the program name.
 * @param cwd - The folder to run in.
 * @returns The exit code, standard output and standard error.
 */
export async function main(argv: string[], cwd: string = process.cwd()): Promise<Outcome> {
  const found = binding.featureFiles(cwd);
  const messages = found ? parse(found.root, found.files) : '';
  const project = load(cwd);
  const extra = project && COMMANDS_THAT_CHECK.has(argv[0] ?? '') ? await check(project) : [];
  return binding.run(argv, cwd, messages, JSON.stringify(extra));
}

// Run as a program, also through a link such as `node_modules/.bin/kanon`: Node runs the file the link leads to.
if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const outcome = await main(process.argv.slice(2));
  process.stdout.write(outcome.stdout);
  process.stderr.write(outcome.stderr);
  process.exitCode = outcome.code;
}
