/** The step definitions of these scenarios: each works on the sample project, through its fixture. */
import { createBdd } from '@kanon/vitest';
import { withSample } from '../../../../../sample';

const { Given, When, Then } = createBdd(withSample('vitest'));

Given('a project', ({ sample }) => sample.write('kanon.toml', ''));

Given('the file {string}:', ({ sample }, path: string, content: string) => sample.write(path, `${content}\n`));

Given('step definitions in {string}:', ({ sample }, folder: string, table: string[][]) => sample.addSteps(folder, table.slice(1)));

When('the tests run and pages are written', ({ sample }) => sample.runTests({ pages: true }));

When('the documentation site is built', ({ sample }) => sample.buildSite());

Then("the site's page {string} reads {string}", ({ sample }, title: string, text: string) => {
  if (!sample.sitePage(title).includes(text)) throw new Error(`${title} does not read ${text}`);
});
