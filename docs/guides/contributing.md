# Contributing

This repository holds the TypeScript packages. The Rust core is a Git submodule at `core/`,
pinned to a commit of [mde-pach/kanon](https://github.com/mde-pach/kanon). It needs Rust,
Node 22.12 or later and Bun.

```sh
git clone --recurse-submodules https://github.com/mde-pach/kanon-ts
cd kanon-ts
bun install
(cd packages/core && bun run build:debug && bun run build:ts)
for package in vitest jest vitepress; do (cd packages/$package && bun run build); done
```

Then, from the repository's root:

```sh
bun run vitest run                     # the scenarios beside each entry point
node packages/core/dist/command/index.js check   # Kanon's checks, from this build
bun run lint && bun run typecheck      # typescript-eslint and tsc
```

The site:

```sh
KANON_PAGES=1 bun run vitest run
bunx vitepress dev
```

Each package's entry point has its scenarios in its folder's `__tests__/integration/`: they use
the package as its users do. `@kanon/jest`'s run their sample projects with Jest, the others' with
vitest. The steps of every folder work on one sample project, the `sample` fixture of the root
`sample.ts`.

A change to the core lands there first. Moving the pin brings it here, and these packages'
scenarios say what it changes for their users:

```sh
git submodule update --remote core
bun run generate:model     # the model's types, from the core's JSON Schema
git add core packages/core/ts/model.ts
```
