/**
 * Putting text that a website or the model wrote into a report as plain words.
 * Reports are drawn as Markdown, so without this a scraped name could add its
 * own heading, link or picture.
 */

/** Characters that style text, open a link or a tag, or split a table cell. */
const MARKUP_PATTERN = /[\\`*_~[\]<>|]/g;

/** An HTML character code, which Markdown would turn into its character. */
const CHARACTER_CODE_PATTERN = /&(?=#?\w+;)/g;

/** An opening that would make the line a heading, a list item or a rule. */
const LINE_OPENING_PATTERN = /^(\d*)([-+#=.)])/;

/**
 * Make text safe to place inside one line of a Markdown report. A bare web or
 * email address still becomes a link, which shows the address it opens.
 * @param value text from a website or the model
 * @returns the same words on one line, with every piece of markup escaped
 */
export function plainText(value: string): string {
  return value
    .replace(/\s+/g, " ")
    .trim()
    .replace(MARKUP_PATTERN, "\\$&")
    .replace(CHARACTER_CODE_PATTERN, "\\&")
    .replace(LINE_OPENING_PATTERN, "$1\\$2");
}
