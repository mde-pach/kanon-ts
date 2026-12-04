/**
 * The native binding, typed.
 * @packageDocumentation
 */
/** What a command printed, and its exit code. */
export interface Outcome {
  /** The exit code. */
  code: number;
  /** The standard output. */
  stdout: string;
  /** The standard error. */
  stderr: string;
}

/** What the core, built from Rust with napi-rs, offers Node. */
export interface Binding {
  /** The project root and its `.feature` files, or `null` when no `kanon.toml` is found. */
  featureFiles(cwd: string): { root: string; files: string[] } | null;
  /**
   * Runs a `kanon` command with the scenarios parsed into newline-delimited Cucumber Messages.
   * `extra` is a JSON list of diagnostics found by the package, such as doc comment checks.
   */
  run(argv: string[], cwd: string, messages: string, extra?: string): Outcome;
  /** The project as JSON, or `null` when no `kanon.toml` is found. */
  project(cwd: string): string | null;
  /** Writes the documentation pages from a finished run, and returns the output folder. */
  writePages(cwd: string, report: string): string;
}

/** The core, loaded from `index.js`, which `napi build --esm` generates at the package root. */
export const binding: Binding = (await import(new URL('../index.js', import.meta.url).href)) as Binding;
