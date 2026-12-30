import { describe, expect, it } from "vitest";

import { htmlToMarkdown } from "./html-to-markdown";

describe("htmlToMarkdown", () => {
  it("converts headings, emphasis, lists, links, and breaks cleanly", () => {
    const html = `
      <h1>About the Role</h1>
      <p>Build <strong>reliable </strong>systems with <em>clarity</em> and <code>TypeScript</code>.</p>
      <h3>Requirements</h3>
      <ul>
        <li><strong>5+ years</strong> backend experience</li>
        <li>Cloud platforms<ul><li>Kubernetes</li><li>AWS</li></ul></li>
      </ul>
      <p>See <a href="https://example.com/team">our team</a> or <a href="javascript:alert(1)">bad link</a>.</p>
      <script>evil()</script><style>body{}</style><img src="https://tracker.example/p.gif" />
    `;
    expect(htmlToMarkdown(html)).toBe(
      [
        "## About the Role",
        "",
        "Build **reliable** systems with *clarity* and `TypeScript`.",
        "",
        "### Requirements",
        "",
        "- **5+ years** backend experience",
        "- Cloud platforms",
        "  - Kubernetes",
        "  - AWS",
        "",
        "See [our team](https://example.com/team) or bad link.",
      ].join("\n"),
    );
  });

  it("handles ordered lists, blockquotes, horizontal rules, and fenced code", () => {
    const html = `
      <ol><li>Intro call</li><li>Pair programming</li></ol>
      <blockquote><p>Written communication comes first.</p></blockquote>
      <hr/>
      <pre><code>const x = 1;\nconsole.log(x);</code></pre>
    `;
    expect(htmlToMarkdown(html)).toBe(
      [
        "1. Intro call",
        "2. Pair programming",
        "",
        "> Written communication comes first.",
        "",
        "---",
        "",
        "```",
        "const x = 1;",
        "console.log(x);",
        "```",
      ].join("\n"),
    );
  });

  it("decodes entity-escaped and double-escaped JSON-LD HTML", () => {
    const escaped = "&lt;h2&gt;Role&lt;/h2&gt;&lt;p&gt;Own &amp; scale APIs.&lt;/p&gt;&lt;ul&gt;&lt;li&gt;Python&lt;/li&gt;&lt;/ul&gt;";
    expect(htmlToMarkdown(escaped)).toBe("## Role\n\nOwn & scale APIs.\n\n- Python");
  });

  it("renders simple tables with headers as GFM tables and strips identical link labels", () => {
    const html = `
      <p>Apply at <a href="https://acme.example/apply">https://acme.example/apply</a>.</p>
      <table><thead><tr><th>Band</th><th>Pay</th></tr></thead><tbody><tr><td>Senior</td><td>€120K</td></tr></tbody></table>
    `;
    expect(htmlToMarkdown(html)).toBe(
      ["Apply at https://acme.example/apply.", "", "| Band | Pay |", "| --- | --- |", "| Senior | €120K |"].join("\n"),
    );
  });

  it("moves trailing non-breaking spaces outside bold and italic markers", () => {
    expect(htmlToMarkdown("<p><b>Label&nbsp;</b>Value and <em>note&nbsp;</em>here.</p>")).toBe("**Label** Value and *note* here.");
  });

  it("keeps plain text untouched aside from tidy whitespace", () => {
    expect(htmlToMarkdown("Line one\n\n\nLine two  with spaces")).toBe("Line one\n\nLine two with spaces");
    expect(htmlToMarkdown("")).toBe("");
    expect(htmlToMarkdown(null)).toBe("");
  });
});
