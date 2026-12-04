/** The step definitions of these scenarios: each works on the sample project, through its fixture. */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createBdd } from '@kanon/vitest';
import { equal, withSample } from '../../../../../../sample';

const { Given, When, Then } = createBdd(withSample('vitest'));

Given('a project', ({ sample }) => sample.write('kanon.toml', ''));

Given('the file {string}:', ({ sample }, path: string, content: string) => sample.write(path, `${content}\n`));

Given('an empty file {string}', ({ sample }, path: string) => sample.write(path, ''));

Given('the file {string} is removed', ({ sample }, path: string) => sample.remove(path));

Given('I ran {string}', ({ sample }, command: string) => sample.run(command));

Given('step definitions in {string}:', ({ sample }, folder: string, table: string[][]) => sample.addSteps(folder, table.slice(1)));

When('I run {string}', ({ sample }, command: string) => sample.run(command));

When('the tests of {string} run and save their report as {string}', ({ sample }, path: string, name: string) => sample.runTests({ only: path, saveReport: name }));

Then('the output is:', ({ sample }, expected: string) => equal(sample.output, expected));

Then('the output is empty', ({ sample }) => equal(sample.output, ''));

Then('it exits with code {int}', ({ sample }, code: number) => equal(String(sample.code), String(code)));

Then('the file {string} is:', ({ sample }, path: string, expected: string) => equal(readFileSync(join(sample.root, path), 'utf8'), expected));

Then('the page {string} shows the scenario {string}:', ({ sample }, title: string, name: string, expected: string) => equal(sample.scenarioLines(title, name), expected));
