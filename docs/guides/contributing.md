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
bun run vitest run --config tests/vitest.config.mts                   # the shared features, with vitest
KANON_RUNNER=jest bun run vitest run --config tests/vitest.config.mts  # with Jest
node packages/core/dist/cli.js check                                   # Kanon's checks, from this build
bun run lint && bun run typecheck                                      # typescript-eslint and tsc
```

The site:

```sh
KANON_PAGES=1 bun run vitest run --config tests/vitest.config.mts
bunx vitepress dev
```

A change to Kanon's behaviour lands in the core first. Moving the pin brings it here:

```sh
git submodule update --remote core
bun run generate:model     # the model's types, from the core's JSON Schema
git add core packages/core/ts/model.ts
```
