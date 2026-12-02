/**
 * The step keywords for scenarios run by Jest.
 * @packageDocumentation
 */
import { createBdd } from '@kanon/core/port';

/**
 * Step keywords for scenarios run by Jest. Jest has no `test.extend`, so each step receives an
 * empty object first, then the values its Cucumber Expression matched.
 */
export const { Given, When, Then } = createBdd<Record<string, never>>(null);
