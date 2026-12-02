# Kanon for TypeScript

`@kanon/core`, `@kanon/vitest` and `@kanon/jest` on npm: the `kanon` command and the test runner packages of [Kanon](https://github.com/mde-pach/kanon), documentation that can't drift from the code.

The Rust core is the [kanon](https://github.com/mde-pach/kanon) repository, pinned here as a Git submodule at `core/`. Clone with `git clone --recurse-submodules`.

## Develop

```
bun install
(cd packages/core && bun run build:debug && bun run build:ts)
(cd packages/vitest && bun run build)
(cd packages/jest && bun run build)
cd packages/vitest
bun run vitest run --config compatibility/vitest.config.ts
KANON_RUNNER=jest bun run vitest run --config compatibility/vitest.config.ts
```
