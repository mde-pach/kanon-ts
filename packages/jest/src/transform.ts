/**
 * The Jest transformer for `.feature` files: each becomes a test module that imports its step
 * files and registers its scenarios.
 * @packageDocumentation
 */
import { load } from '@kanon/core/project';
import { featureData, featureModule } from '@kanon/core/scenario';

function process(_source: string, path: string, options: { config: { rootDir: string } }) {
  const root = options.config.rootDir;
  return { code: featureModule(path, featureData(path, load(root), root), '@kanon/jest/runtime') };
}

/** The transformer Jest loads. @internal */
export default {
  process,
  processAsync: (source: string, path: string, options: { config: { rootDir: string } }) => Promise.resolve(process(source, path, options)),
};
