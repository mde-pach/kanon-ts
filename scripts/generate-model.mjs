// Generates packages/core/ts/model.ts, the types of the documentation model, from the core's
// JSON Schema (core/schema/pages.schema.json), with json-schema-to-typescript. CI checks that
// the committed file is what this script writes.
import { readFileSync, writeFileSync } from 'node:fs';
import { compile } from 'json-schema-to-typescript';

const root = new URL('../', import.meta.url);
const schema = JSON.parse(readFileSync(new URL('core/schema/pages.schema.json', root), 'utf8'));
const types = await compile(schema, 'Site', {
  bannerComment:
    '/**\n * The documentation model, `pages.json`, that Kanon\'s core writes and each package renders.\n' +
    ' * Generated from the core\'s JSON Schema by `scripts/generate-model.mjs`: do not edit.\n * @packageDocumentation\n * @internal\n */',
  additionalProperties: false,
  unreachableDefinitions: true,
  style: { singleQuote: true, printWidth: 120 },
});
writeFileSync(new URL('packages/core/ts/model.ts', root), types);
