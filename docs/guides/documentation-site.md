# Building the documentation site

Kanon writes the project's documentation model after a run in which every scenario passed.
`@kanon/vitepress` turns it into a [VitePress](https://vitepress.dev) site, with
[TypeDoc](https://typedoc.org) for the API.

```sh
KANON_PAGES=1 bunx vitest run    # writes .kanon/pages.json, only if every scenario passed
bunx vitepress build
```

With Jest, the first line is `KANON_PAGES=1 NODE_OPTIONS=--experimental-vm-modules bunx jest`.

```ts
// .vitepress/config.mts
import { defineConfig } from 'vitepress';
import { kanon } from '@kanon/vitepress';

export default defineConfig(await kanon({ title: 'My project' }));
```

`kanon()` writes each page of the model to `.kanon/site/`, where VitePress reads them, and
returns the site's source folder, navigation, sidebar, local search and styles. Any other
VitePress option given to `kanon()` passes through. Add `.kanon/` to `.gitignore`.

A project whose scenarios also run in a Python runner joins both runs: see
[a project in both languages](https://mde-pach.github.io/kanon/docs/guides/packages#a-project-in-both-languages).
