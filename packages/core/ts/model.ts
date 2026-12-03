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
export type PageKind =
  | 'home'
  | 'document'
  | 'entry_points'
  | 'internals'
  | 'entry_point'
  | 'area'
  | 'feature'
  | 'module'
  | 'by_tag'
  | 'decisions'
  | 'decision'
  | 'about';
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
  | ParagraphBlock
  | StepsBlock
  | ExamplesBlock
  | EntriesBlock
  | CodeBlock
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
 * This interface was referenced by `Site`'s JSON-Schema
 * via the `definition` "CodeLinkKind".
 */
export type CodeLinkKind = 'fixture' | 'support' | 'concept';

/**
 * The whole site.
 */
export interface Site {
  /**
   * Version of this format. It changes when the model changes in a way renderers must follow.
   */
  format: number;
  generated: Generated;
  pages: Page[];
  nav: NavItem[];
}
/**
 * When and from what the site was generated.
 */
export interface Generated {
  /**
   * The day the pages were written, `YYYY-MM-DD`.
   */
  date: string;
  /**
   * The commit checked out, when the project is a Git repository.
   */
  commit?: string | null;
  /**
   * That commit in the repository's web view, when its remote is known.
   */
  commit_url?: string | null;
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
  /**
   * The file the page mostly comes from, relative to the project root.
   */
  source?: string | null;
  /**
   * That file in the repository's web view, at the commit checked out.
   */
  source_url?: string | null;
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
 * A paragraph of generated text.
 */
export interface ParagraphBlock {
  type: 'paragraph';
  text: Inline[];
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
  argument?: StepArgument | null;
  /**
   * The step definition that ran it, when the run reports one.
   */
  detail?: StepDetail | null;
  /**
   * Its anchor, so a later step's code can lead to it.
   */
  id?: string | null;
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
 * The step definition a step ran, shown when the step is opened.
 *
 * This interface was referenced by `Site`'s JSON-Schema
 * via the `definition` "StepDetail".
 */
export interface StepDetail {
  doc?: string | null;
  code: SourceCode;
}
/**
 * Source code shown on a page, with the names in it that lead elsewhere.
 *
 * This interface was referenced by `Site`'s JSON-Schema
 * via the `definition` "SourceCode".
 */
export interface SourceCode {
  /**
   * `python` or `typescript`.
   */
  language: string;
  code: string;
  /**
   * Its file and line, shown under it.
   */
  source?: string | null;
  links: CodeLink[];
  /**
   * Fixture names it defines, such as pytest-bdd's `target_fixture`, highlighted where they
   * are written.
   */
  defines: string[];
}
/**
 * A name in source code that leads to where it is defined.
 *
 * This interface was referenced by `Site`'s JSON-Schema
 * via the `definition` "CodeLink".
 */
export interface CodeLink {
  /**
   * The name as the code writes it, such as `cart` or `@given`.
   */
  name: string;
  kind: CodeLinkKind;
  /**
   * Linked only in the function's first line, not where its body uses it.
   */
  signature_only: boolean;
  target: Target;
}
/**
 * One Examples block of a Scenario Outline: its title, and its table as Gherkin has it.
 */
export interface ExamplesBlock {
  type: 'examples';
  title: string;
  header: string[];
  rows: string[][];
}
/**
 * A list of pages or places, each with a one-line summary.
 */
export interface EntriesBlock {
  type: 'entries';
  items: Entry[];
}
/**
 * One item of a list of entries.
 *
 * This interface was referenced by `Site`'s JSON-Schema
 * via the `definition` "Entry".
 */
export interface Entry {
  title: Inline[];
  /**
   * A sentence the project wrote about it, such as the first one of its README.
   */
  summary?: string | null;
}
/**
 * Source code, such as a fixture's, with its file and line under it.
 */
export interface CodeBlock {
  type: 'code';
  code: SourceCode;
}
/**
 * The folder's code, documented by the language's documentation tool.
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
/**
 * When and from what the site was generated, for the line every page ends with.
 *
 * This interface was referenced by `Site`'s JSON-Schema
 * via the `definition` "Generated".
 */
export interface Generated1 {
  /**
   * The day the pages were written, `YYYY-MM-DD`.
   */
  date: string;
  /**
   * The commit checked out, when the project is a Git repository.
   */
  commit?: string | null;
  /**
   * That commit in the repository's web view, when its remote is known.
   */
  commit_url?: string | null;
}
