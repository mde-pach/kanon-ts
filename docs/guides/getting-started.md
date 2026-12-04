# Getting started

## Install

The packages are not on npm yet. Build them from this repository, which needs
[Rust](https://rustup.rs), Node 22.12 or later and [Bun](https://bun.sh), then link them into
your project:

```sh
git clone --recurse-submodules https://github.com/mde-pach/kanon-ts
cd kanon-ts
bun install
(cd packages/core && bun run build && bun run build:ts && bun link)
(cd packages/vitest && bun run build && bun link)

cd ../your-project
bun link @kanon/core @kanon/vitest
```

For Jest, build and link `packages/jest` and `@kanon/jest` the same way; for the documentation
site, `packages/vitepress` and `@kanon/vitepress`, with `vitepress` installed in your project.
Linking `@kanon/core` puts the `kanon` command in `node_modules/.bin`. The packages work with
vitest 5, Jest 30 and VitePress 1.6.

## Declare the project

Kanon reads `kanon.toml` at the project's root. An empty file is enough; its defaults are on
the [Configuration](https://mde-pach.github.io/kanon/docs/guides/configuration) page. A
project whose code is not in `src/` says where it is:

```toml
source = "app"
```

## Run scenarios with vitest

```ts
// vitest.config.mts
import { defineConfig } from 'vitest/config';
import { kanon } from '@kanon/vitest';

export default defineConfig({ plugins: [kanon()] });
```

Scenarios live in a `__tests__` folder beside the code they cover. Its `unit/` or
`integration/` subfolder sets their level. Every code file in that subfolder, and every one
directly in `__tests__/`, holds step definitions for its scenarios.

```text
src/shop/
├── cart.ts
└── __tests__/
    └── unit/
        ├── cart.feature
        └── cart.steps.ts
```

```gherkin
Feature: Cart
  Scenario: A new cart is empty
    Given a new cart
    Then the cart holds 0 items
```

A step receives the test's fixtures first, then the values its Cucumber Expression matched,
then its doc string or data table. Fixtures come from vitest's `test.extend`, and
`createBdd(test)` binds the steps to them, with their types. Steps that use no fixture can
import `Given`, `When` and `Then` from `@kanon/vitest` directly.

```ts
import { test as base } from 'vitest';
import { createBdd } from '@kanon/vitest';
import { Cart } from '../../cart';

const test = base.extend<{ cart: Cart }>({
  cart: async ({}, use) => use(new Cart()),
});
const { Given, Then } = createBdd(test);

// vitest makes a new cart for each scenario that uses one.
Given('a new cart', ({ cart }) => {
  if (cart.size !== 0) throw new Error('a new cart holds nothing');
});
Then('the cart holds {int} items', ({ cart }, count: number) => {
  if (cart.size !== count) throw new Error(`expected ${count}, got ${cart.size}`);
});
```

## Or with Jest

```js
// jest.config.mjs; run Jest with NODE_OPTIONS=--experimental-vm-modules
export default { preset: '@kanon/jest' };
```

```js
// src/shop/__tests__/unit/cart.steps.mjs
import { Given, Then } from '@kanon/jest';
import { Cart } from '../../cart.mjs';

let cart;
Given('a new cart', () => {
  cart = new Cart();
});
Then('the cart holds {int} items', (_, count) => {
  if (cart.size !== count) throw new Error(`expected ${count}, got ${cart.size}`);
});
```

Jest has no `test.extend`, so a step's first argument is an empty object, and steps share state
through module variables. The preset transforms `.feature` files only: step files written in
TypeScript need a TypeScript transform in `jest.config.mjs`, as any Jest project has.

## Run

```sh
bunx vitest run      # or: NODE_OPTIONS=--experimental-vm-modules bunx jest
bunx kanon check
```

The runner runs every scenario. A unit scenario runs only its own folder's code, not its
subfolders' or any other folder's, and opens no network connection; an integration scenario may
connect to the project's own hosts, `local_hosts` in `kanon.toml`.

When the code under test calls another folder, the unit scenario replaces that code: injected
where the code takes it as an argument, mocked where it does not. Here `shop/cart.ts` imports
`shop/pricing`, which the steps file replaces with vitest's `vi.mock`:

```ts
import { vi } from 'vitest';

vi.mock('../../pricing', () => ({ rate: () => 2 }));
```

`kanon check` checks the folders, the imports of steps, the decision records, the links and the
doc comments' `@param` names. It prints one line per violation and exits with 1 when it finds
any. To adopt Kanon in an existing project, `kanon baseline` records today's violations;
`kanon check` then fails only on new ones. The
[kanon command](https://mde-pach.github.io/kanon/docs/guides/command) page describes every
command.

Each rule, with its exact messages, is shown by the scenarios of the
[kanon command](../../packages/core/ts/command/README.md) entry point on this site.
