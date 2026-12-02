# Getting started

## Install

The packages are not on npm yet. To try them, build them from this repository (see
[Contributing](contributing.md)) and link them into your project.

## Declare the project

Kanon reads `kanon.toml` at the project's root. An empty file is enough: every setting has a
default.

```toml
source = "src"
```

## Run scenarios with vitest

```ts
// vitest.config.ts
import { defineConfig } from 'vitest/config';
import { kanon } from '@kanon/vitest';

export default defineConfig({ plugins: [kanon()] });
```

Scenarios live in a `__tests__` folder beside the code they cover. Its `unit/` or
`integration/` subfolder sets their level.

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
Fixtures come from vitest's `test.extend`; `createBdd(test)` binds the steps to it.

```ts
import { test as base } from 'vitest';
import { createBdd } from '@kanon/vitest';
import { Cart } from '../../cart';

const test = base.extend<{ cart: Cart }>({
  cart: async ({}, use) => use(new Cart()),
});
const { Given, Then } = createBdd(test);

Given('a new cart', () => {});
Then('the cart holds {int} items', ({ cart }, count: number) => {
  if (cart.size !== count) throw new Error(`expected ${count}, got ${cart.size}`);
});
```

## Or with Jest

```js
// jest.config.mjs, run with NODE_OPTIONS=--experimental-vm-modules
export default { preset: '@kanon/jest' };
```

Jest has no `test.extend`: with `@kanon/jest`, a step's first argument is an empty object, and
steps share state through module variables or `beforeEach`.

## Run

```sh
vitest run        # runs every scenario, with network blocked and unit scenarios isolated
kanon check       # checks the layout, the imports, the decision records and the links
```

`kanon check` prints one line per violation and exits with 1 when it finds any. To adopt Kanon
in an existing project, `kanon baseline` records today's violations; `kanon check` then fails
only on new ones.

What each rule does, with its exact messages, is shown by the scenarios in the
[Reference](../../core/compatibility/features/README.md).
