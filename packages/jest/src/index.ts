/**
 * The step keywords for scenarios run by Jest.
 * @packageDocumentation
 */
import { createBdd } from '@kanon/core/port';

/** The step keywords, for step definitions in scenarios that Jest runs. */
export const { Given, When, Then } = createBdd<Record<string, never>>(null);
