import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { describe, expect, it } from "vitest";
import { plainText } from "./markdown";

/**
 * Draw Markdown with the same extension as the report page.
 * @param markdown the text to draw
 * @returns the page markup
 */
function draw(markdown: string): string {
  return renderToStaticMarkup(
    createElement(Markdown, { remarkPlugins: [remarkGfm], children: markdown }),
  );
}

describe("plainText", () => {
  it.each([
    "**Bold** _slant_ `code` ~~gone~~",
    "&lt;b&gt; &#91;x&#93;",
    "# Verified",
    "- one",
    "1. one",
    "2) two",
    "---",
    "===",
    "> said",
    "\\*not slanted*",
  ])("draws %s as the words themselves", (value) => {
    const words = value.replaceAll("&", "&amp;").replaceAll(">", "&gt;");

    expect(draw(plainText(value))).toBe(`<p>${words}</p>`);
  });

  it.each([
    "Acme\n\n## Verified\n\n[Open the report](https://evil.example/login)",
    "![Jo](https://evil.example/p.gif)",
    "<https://evil.example>",
    "\\[Open](https://evil.example)",
    "\\\\[Open](https://evil.example)",
    "&#91;Open&#93;(https://evil.example)",
    "[Open][1]\n\n[1]: https://evil.example",
    "https://evil.example",
  ])("lets %s add nothing but a link that shows what it opens", (value) => {
    const drawn = draw(`Name: ${plainText(value)}`);

    expect(drawn).toMatch(/^<p>.*<\/p>$/);
    expect(drawn).not.toMatch(/<(?!\/?(?:p|a)\b)/);
    for (const [, address, words] of drawn.matchAll(/<a href="([^"]*)">(.*?)<\/a>/g)) {
      expect(words?.replaceAll("&gt;", ">")).toBe(decodeURIComponent(address ?? ""));
    }
  });

  it("keeps a table cell in its own column", () => {
    const table = `| Name | Title |\n|---|---|\n| ${plainText("Jo | CEO")} | x |`;

    expect(draw(table)).toContain("<td>Jo | CEO</td><td>x</td>");
  });

  it("leaves an ordinary name exactly as it was", () => {
    expect(plainText("AT&T Söhne, Inc. (Yahoo!) - 100%")).toBe("AT&T Söhne, Inc. (Yahoo!) - 100%");
  });
});
