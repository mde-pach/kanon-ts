# Kanon for TypeScript

**Documentation that can't drift from the code**, for TypeScript projects tested with vitest or
Jest.

Kanon turns every test into a Gherkin scenario kept beside the code it covers, checks the
boundaries a project sets itself, ties decision records to the scenarios that implement them,
and builds the project's documentation from a run in which every scenario passed.

| Package | For |
| --- | --- |
| `@kanon/vitest` | running scenarios with vitest, with `test.extend` fixtures passed to steps |
| `@kanon/jest` | running scenarios with Jest |
| `@kanon/vitepress` | building the documentation site with VitePress, with TypeDoc for the API |
| `@kanon/core` | the `kanon` command, and what the packages above share |

The Rust core they share is [mde-pach/kanon](https://github.com/mde-pach/kanon), where Kanon's
concepts and decisions are explained.

- [Getting started](docs/guides/getting-started.md)
- [Building the documentation site](docs/guides/documentation-site.md)
- [Contributing](docs/guides/contributing.md)

Not released on npm yet.
