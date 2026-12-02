# Kanon for TypeScript

**Documentation that can't drift from the code**, for TypeScript projects tested with vitest or
Jest.

Kanon turns every test into a Gherkin scenario kept beside the code it covers, checks the
boundaries a project sets itself, ties decision records to the scenarios that implement them,
and builds the project's documentation from a run in which every scenario passed. What Kanon is
and why is explained on [Kanon's site](https://mde-pach.github.io/kanon/).

- `@kanon/vitest` runs scenarios with vitest, with `test.extend` fixtures passed to steps.
- `@kanon/jest` runs them with Jest.
- `@kanon/vitepress` builds the documentation site with VitePress, with TypeDoc for the API.
- `@kanon/core` holds the `kanon` command and what the packages above share.

Start with [Getting started](docs/guides/getting-started.md).

Not released on npm yet.
