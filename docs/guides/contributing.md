# Contributing

This repository holds the TypeScript packages. The Rust core is a Git submodule at `core/`,
pinned to a commit of [mde-pach/kanon](https://github.com/mde-pach/kanon). It needs Rust,
Node 24 and Bun.

```sh
git clone --recurse-submodules https://github.com/mde-pach/kanon-ts
cd kanon-ts
bun install
(cd packages/core && bun run build:debug && bun run build:ts)
for package in vitest jest vitepress; do (cd packages/$package && bun run build); done
```

Then:

```sh
cd packages/vitest
bun run vitest run --config compatibility/vitest.config.ts                   # with vitest
KANON_RUNNER=jest bun run vitest run --config compatibility/vitest.config.ts  # with Jest
cd ../..
node packages/core/dist/cli.js check                                           # Kanon's checks
```

The site:

```sh
(cd packages/vitest && KANON_PAGES=1 bun run vitest run --config compatibility/vitest.config.ts)
bunx vitepress dev
```

A change to the core lands in the core first. Moving the pin brings it here:

```sh
git -C core pull origin main
git add core
```
