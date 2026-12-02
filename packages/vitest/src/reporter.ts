/**
 * At the end of the run: saves the run's report and writes the documentation model, when asked.
 * @packageDocumentation
 */
import { rmSync } from 'node:fs';
import { load } from '@kanon/core/project';
import { finish } from '@kanon/core/report';

/**
 * A vitest reporter for Kanon's run report and documentation model.
 * @internal
 */
export class KanonReporter {
  constructor(
    private readonly root: string,
    private readonly folder: string,
  ) {}

  /** Clears what an earlier run left. */
  onInit(): void {
    rmSync(this.folder, { recursive: true, force: true });
  }

  /**
   * Saves the report and writes the model.
   * @param _modules - The test modules.
   * @param _errors - Errors outside tests.
   * @param reason - How the run ended.
   */
  onTestRunEnd(_modules: unknown, _errors: unknown, reason: string): void {
    const project = load(this.root);
    if (!project) return;
    for (const line of finish(project, this.folder, reason === 'passed')) process.stdout.write(`${line}\n`);
  }
}
