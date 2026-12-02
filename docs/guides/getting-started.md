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

For Jest, build and link `packages/jest` and `@kanon/jest` the same way.

## Declare the project

Kanon reads `kanon.toml` at the project's root. An empty file is enough; its defaults are on
the [Configuration](https://mde-pach.github.io/kanon/docs/guides/configuration/) page. A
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

A step receives the test's fixtures first, then the values its Cucumber Expression matched.
(In Python the order is the other way round: values first.) Fixtures come from vitest's
`test.extend`, and `createBdd(test)` binds the steps to them. Steps that use no fixture can
import `Given`, `When` and `Then` from `@kanon/vitest` directly.

```ts
import { test as base } from 'vitest';
import { createBdd } from '@kanon/vitest';
import { Cart } from '../../cart';

const test = base.extend<{ cart: Cart }>({
  cart: async ({}, use) => use(new Cart()),
});
const { Given, Then } = createBdd(test);

// The cart comes from the fixture: a new one for each scenario.
Given('a new cart', () => {});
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
vitest run           # or: NODE_OPTIONS=--experimental-vm-modules jest
npx kanon check
```

The runner runs every scenario. A unit scenario runs only its own folder's code, not its
subfolders' or any other folder's, and opens no network connection; an integration scenario may
connect to the project's own hosts, `local_hosts` in `kanon.toml`.

`kanon check` checks the folders, the imports of steps, the decision records, the links and the
doc comments' `@param` names. It prints one line per violation and exits with 1 when it finds
any. To adopt Kanon in an existing project, `kanon baseline` records today's violations;
`kanon check` then fails only on new ones.

Each rule, with its exact messages, is shown by the scenarios in the Reference.
