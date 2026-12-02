/**
 * The documentation model, `pages.json`, that Kanon's core writes and each package renders.
 * Generated from the core's JSON Schema by `scripts/generate-model.mjs`: do not edit.
 * @packageDocumentation
 * @internal
 */

/**
 * This interface was referenced by `Site`'s JSON-Schema
 * via the `definition` "PageKind".
 */
export type PageKind = 'home' | 'document' | 'entry_point' | 'folder' | 'decisions' | 'decision';
/**
 * A block of a page, in reading order.
 *
 * This interface was referenced by `Site`'s JSON-Schema
 * via the `definition` "Block".
 */
export type Block =
  | HeadingBlock
  | MetaBlock
  | MarkdownBlock
  | LabelBlock
  | StepsBlock
  | ExamplesBlock
  | DefinitionBlock
  | FixtureBlock
  | ApiBlock
  | DecisionBlock
  | LinksBlock;
/**
 * A piece of text in a line.
 *
 * This interface was referenced by `Site`'s JSON-Schema
 * via the `definition` "Inline".
 */
export type Inline = TextInline | CodeInline | ValueInline | PlaceholderInline | LinkInline;
/**
 * Where a link goes.
 *
 * This interface was referenced by `Site`'s JSON-Schema
 * via the `definition` "Target".
 */
export type Target = PageTarget | AnchorTarget | UrlTarget;
/**
 * A step's doc string or data table.
 *
 * This interface was referenced by `Site`'s JSON-Schema
 * via the `definition` "StepArgument".
 */
export type StepArgument = DocStringArgument | DataTableArgument;

/**
 * The whole site.
 */
export interface Site {
  /**
   * Version of this format. It changes when the model changes in a way renderers must follow.
   */
  format: number;
  pages: Page[];
  nav: NavItem[];
}
/**
 * One page.
 *
 * This interface was referenced by `Site`'s JSON-Schema
 * via the `definition` "Page".
 */
export interface Page {
  /**
   * The page's path without extension, relative to the site root: `index`, `docs/guide`,
   * `src/shop/index`, `docs/decisions/0001-carts-start-empty`. Hand-written pages keep the
   * path of their source file, so their relative links keep working.
   */
  id: string;
  title: string;
  kind: PageKind;
  blocks: Block[];
}
/**
 * A heading. `toc` is false for headings the page's table of contents leaves out.
 */
export interface HeadingBlock {
  type: 'heading';
  level: number;
  id: string;
  text: Inline[];
  toc: boolean;
}
export interface TextInline {
  type: 'text';
  text: string;
}
export interface CodeInline {
  type: 'code';
  text: string;
}
/**
 * A value a step matched, shown emphasised.
 */
export interface ValueInline {
  type: 'value';
  text: string;
}
/**
 * A Scenario Outline's `<column>`.
 */
export interface PlaceholderInline {
  type: 'placeholder';
  name: string;
}
export interface LinkInline {
  type: 'link';
  text: Inline[];
  target: Target;
}
/**
 * Another page, or a place on it.
 */
export interface PageTarget {
  type: 'page';
  page: string;
  anchor?: string | null;
}
/**
 * A place on the same page.
 */
export interface AnchorTarget {
  type: 'anchor';
  anchor: string;
}
/**
 * Another site.
 */
export interface UrlTarget {
  type: 'url';
  url: string;
}
/**
 * One line of facts, shown smaller than the text, its items separated by " · ".
 */
export interface MetaBlock {
  type: 'meta';
  items: Inline[][];
}
/**
 * Hand-written Markdown (a README, a custom document, a record's body, a doc comment,
 * a Feature's description), included as written.
 */
export interface MarkdownBlock {
  type: 'markdown';
  text: string;
}
/**
 * A short label above a list of steps, such as "Background".
 */
export interface LabelBlock {
  type: 'label';
  text: string;
}
/**
 * Steps, one per line.
 */
export interface StepsBlock {
  type: 'steps';
  steps: StepLine[];
}
/**
 * One step of a scenario.
 *
 * This interface was referenced by `Site`'s JSON-Schema
 * via the `definition` "StepLine".
 */
export interface StepLine {
  /**
   * The keyword as written: `Given`, `And`, `Soit`.
   */
  keyword: string;
  text: Inline[];
  /**
   * The anchor of its definition in the Steps section, when it has one.
   */
  definition?: string | null;
  argument?: StepArgument | null;
}
export interface DocStringArgument {
  type: 'doc_string';
  content: string;
  media_type?: string | null;
}
export interface DataTableArgument {
  type: 'data_table';
  rows: string[][];
}
/**
 * One Examples block of a Scenario Outline, collapsed, with each row written out.
 */
export interface ExamplesBlock {
  type: 'examples';
  title: string;
  rows: StepLine[][];
}
/**
 * A step definition, in the Steps section.
 */
export interface DefinitionBlock {
  type: 'definition';
  id: string;
  keyword: string;
  expression: string;
  meta: Inline[][];
  doc?: string | null;
}
/**
 * A fixture, in the Fixtures section.
 */
export interface FixtureBlock {
  type: 'fixture';
  id: string;
  name: string;
  meta: Inline[][];
  doc?: string | null;
  used_by: Inline[][];
}
/**
 * The folder's API, rendered by the language's documentation tool.
 */
export interface ApiBlock {
  type: 'api';
  modules: ApiModule[];
}
/**
 * A module or file whose doc comments the API section shows.
 *
 * This interface was referenced by `Site`'s JSON-Schema
 * via the `definition` "ApiModule".
 */
export interface ApiModule {
  /**
   * `python` or `typescript`.
   */
  language: string;
  /**
   * The Python module (`shop.cart`) or the file, relative to the project root.
   */
  name: string;
  /**
   * The file, relative to the project root.
   */
  path: string;
}
/**
 * One entry of the decision list.
 */
export interface DecisionBlock {
  type: 'decision';
  id: string;
  title: Inline[];
  meta: Inline[][];
  summary?: string | null;
  superseded: boolean;
}
/**
 * A list of links, such as the scenarios tagged with a decision.
 */
export interface LinksBlock {
  type: 'links';
  items: Inline[][];
}
/**
 * The navigation: sections and pages, in order.
 *
 * This interface was referenced by `Site`'s JSON-Schema
 * via the `definition` "NavItem".
 */
export interface NavItem {
  title: string;
  /**
   * The page it opens, if any; a section without one only groups its children.
   */
  page?: string | null;
  children: NavItem[];
  /**
   * Shown greyed out, as superseded decision records are.
   */
  muted: boolean;
}
