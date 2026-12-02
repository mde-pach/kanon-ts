# Building the documentation site

Kanon writes the project's documentation model after a run in which every scenario passed.
`@kanon/vitepress` turns it into a VitePress site, with TypeDoc for the API.

```sh
KANON_PAGES=1 vitest run      # writes .kanon/pages.json, only if every scenario passed
vitepress build
```

```ts
// .vitepress/config.mts
import { defineConfig } from 'vitepress';
import { kanon } from '@kanon/vitepress';

export default defineConfig(await kanon({ title: 'My project' }));
```

`kanon()` writes each page of the model where VitePress reads it, and returns the site's
source folder, navigation, sidebar, local search and styles. Any other VitePress option given
to `kanon()` passes through.

## Several test runs

When a project's scenarios run in more than one runner, save each run's report and join them:

```sh
KANON_REPORT=.kanon/vitest.json vitest run
kanon pages .kanon/vitest.json .kanon/python.json
```
