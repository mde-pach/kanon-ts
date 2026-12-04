/** The step definitions of these scenarios: each works on the sample project, through its fixture. */
import { createBdd } from '@kanon/vitest';
import { equal, withSample } from '../../../../../sample';

const { Given, When, Then } = createBdd(withSample('jest'));

Given('a project', ({ sample }) => sample.write('kanon.toml', ''));

Given('the file {string}:', ({ sample }, path: string, content: string) => sample.write(path, `${content}\n`));

Given('the file {string} is removed', ({ sample }, path: string) => sample.remove(path));

Given('step definitions in {string}:', ({ sample }, folder: string, table: string[][]) => sample.addSteps(folder, table.slice(1)));

Given('a step definition {string} in {string} that connects to {string}', ({ sample }, expression: string, folder: string, host: string) => sample.addStepConnectingTo(expression, folder, host));

Given('a step definition {string} in {string} that connects to a local server', ({ sample }, expression: string, folder: string) => sample.addStepConnectingLocally(expression, folder));

Given('code in {string} that calls code in {string}', ({ sample }, caller: string, callee: string) => sample.addCodeCalling(caller, callee));

Given('a step definition {string} in {string} that calls the code in {string}', ({ sample }, expression: string, folder: string, target: string) => sample.addStepCalling(expression, folder, target));

Given('a step definition {string} in {string} that calls the code in {string} with {string} replaced', ({ sample }, expression: string, folder: string, target: string, replaced: string) => sample.addStepCallingWithReplacement(expression, folder, target, replaced));

When('the tests run', ({ sample }) => sample.runTests());

When('the tests run and pages are written', ({ sample }) => sample.runTests({ pages: true }));

Then('{int} scenario(s) pass(es)', ({ sample }, count: number) => {
  const { passed, failed } = sample.counts();
  sample.check(passed === count && failed === 0);
});

Then('{int} scenario(s) fail(s)', ({ sample }, count: number) => sample.check(sample.counts().failed === count));

Then('{int} scenario(s) fail(s) because an outgoing connection was blocked', ({ sample }, count: number) => sample.check(sample.counts().failed === count && sample.output.includes('ConnectionBlockedError')));

Then('{int} scenario(s) fail(s) because it ran code from {string}', ({ sample }, count: number, folder: string) => sample.check(sample.counts().failed === count && sample.output.includes(`A unit scenario ran code from another folder: ${folder}/`)));

Then('the steps ran:', ({ sample }, expected: string) => equal(sample.stepsRan(), expected));

Then('the page {string} shows the scenario {string}:', ({ sample }, title: string, name: string, expected: string) => equal(sample.scenarioLines(title, name), expected));

Then('the page {string} shows the text {string}', ({ sample }, title: string, text: string) => {
  if (!sample.texts(title).some((markdown) => markdown.includes(text))) throw new Error(`no text ${text} on ${title}`);
});

Then('the page {string} lists {string}', ({ sample }, title: string, name: string) => {
  const items = sample.entries(title);
  if (!items.some(([entry]) => entry === name)) throw new Error(`${title} lists ${JSON.stringify(items)}`);
});

Then('the page {string} lists {string}: {string}', ({ sample }, title: string, name: string, summary: string) => {
  const items = sample.entries(title);
  if (!items.some(([entry, text]) => entry === name && text === summary)) throw new Error(`${title} lists ${JSON.stringify(items)}`);
});

Then('the decision list shows:', ({ sample }, expected: string) => equal(sample.decisionLines(), expected));

Then('the page {string} lists the scenario {string} from {string}', ({ sample }, title: string, name: string, source: string) => {
  if (!sample.scenariosShownBy(title, source).includes(name)) throw new Error(`no scenario ${name} from ${source} on ${title}`);
});

Then('no pages are written', ({ sample }) => sample.check(!sample.hasPages()));

Then('on the page {string}, the step {string} opens on its step definition in {string}', ({ sample }, title: string, expression: string, folder: string) => {
  const source = sample.openedStep(title, expression).detail?.code.source ?? '';
  if (!source.startsWith(`${folder}/`)) throw new Error(source);
});

Then('the navigation section {string} opens with the page {string}', ({ sample }, section: string, title: string) => {
  const page = sample.navSection(section).page;
  if (page !== sample.page(title).id) throw new Error(`${section} opens with ${page}`);
});

Then('the navigation section {string} holds:', ({ sample }, section: string, expected: string) => equal(sample.navOutline(sample.navSection(section).children), expected));
