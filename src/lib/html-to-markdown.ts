import { parse, type HTMLElement, type Node } from "node-html-parser";

import { safeLink } from "@/lib/job-search/search";
import { decodeEntities } from "@/lib/startups/text";

// Converts untrusted job-posting HTML (including entity-escaped JSON-LD HTML
// such as "&lt;p&gt;…&lt;/p&gt;") into clean, safe Markdown using the existing
// node-html-parser dependency. Output contains no raw HTML tags and only
// http:/https: links validated through safeLink().

const STRIP_TAGS = new Set(["script", "style", "noscript", "template", "svg", "img", "iframe", "form", "button", "input", "select", "textarea"]);
const HEADING_LEVEL: Record<string, string> = {
  h1: "##",
  h2: "##",
  h3: "###",
  h4: "####",
  h5: "####",
  h6: "####",
};
const BLOCK_TAGS = new Set(["p", "div", "section", "article", "main", "header", "footer", "aside", "dl", "dt", "dd"]);
const ESCAPED_BLOCK_RE = /&lt;\/?(?:p|div|ul|ol|li|br|h[1-6]|strong|em|b|i|a|table|blockquote|pre)\b/i;
const RAW_HTML_TAG_RE = /<\/?(?:p|div|ul|ol|li|br|hr|h[1-6]|strong|em|b|i|a|code|pre|blockquote|table|thead|tbody|tr|th|td|span|section|article|main)\b[^>]*>/i;

function wrapInline(raw: string, marker: string): string {
  const leading = /^\s*/.exec(raw)?.[0] ?? "";
  const trailing = /\s*$/.exec(raw)?.[0] ?? "";
  const core = raw.slice(leading.length, raw.length - trailing.length);
  if (!core) return raw ? " " : "";
  return `${leading}${marker}${core}${marker}${trailing}`;
}

function collapseSpaces(text: string): string {
  return text.replace(/[ \t\f\v]+/g, " ");
}

function tidyInline(text: string): string {
  return collapseSpaces(text.replace(/\r?\n/g, " ")).trim();
}

function isElement(node: Node): node is HTMLElement {
  return node.nodeType === 1;
}

type WalkContext = {
  listDepth: number;
  inPre: boolean;
};

function renderChildren(node: Node, ctx: WalkContext): string {
  let out = "";
  for (const child of node.childNodes) {
    out += renderNode(child, ctx);
  }
  return out;
}

function renderList(element: HTMLElement, ordered: boolean, ctx: WalkContext): string {
  const indent = "  ".repeat(ctx.listDepth);
  const items: string[] = [];
  let index = 1;
  for (const child of element.childNodes) {
    if (!isElement(child)) continue;
    const tag = child.rawTagName?.toLowerCase();
    if (tag === "li") {
      const marker = ordered ? `${index}. ` : "- ";
      index += 1;
      const bodyParts: string[] = [];
      const nestedParts: string[] = [];
      let inlineBuf = "";
      const flushInline = () => {
        const cleaned = collapseSpaces(inlineBuf)
          .split("\n")
          .map((line) => line.trim())
          .filter(Boolean)
          .join(" ");
        if (cleaned) bodyParts.push(cleaned);
        inlineBuf = "";
      };
      for (const grand of child.childNodes) {
        if (isElement(grand)) {
          const gtag = grand.rawTagName?.toLowerCase();
          if (gtag === "ul" || gtag === "ol") {
            flushInline();
            nestedParts.push(renderList(grand, gtag === "ol", { ...ctx, listDepth: ctx.listDepth + 1 }).replace(/^\n+|\n+$/g, ""));
            continue;
          }
          if (gtag === "p" || gtag === "div" || gtag === "br") {
            flushInline();
            if (gtag !== "br") {
              const pText = renderChildren(grand, { ...ctx, listDepth: ctx.listDepth + 1 }).trim();
              if (pText) bodyParts.push(collapseSpaces(pText.replace(/\n+/g, " ")));
            }
            continue;
          }
        }
        inlineBuf += renderNode(grand, { ...ctx, listDepth: ctx.listDepth + 1 });
      }
      flushInline();
      const firstLine = bodyParts.join(" ").trim();
      if (firstLine || nestedParts.length > 0) {
        let entry = firstLine ? `${indent}${marker}${firstLine}` : "";
        if (nestedParts.length > 0) {
          entry = entry ? `${entry}\n${nestedParts.join("\n")}` : nestedParts.join("\n");
        }
        items.push(entry);
      }
    } else if (tag === "ul" || tag === "ol") {
      items.push(renderList(child, tag === "ol", { ...ctx, listDepth: ctx.listDepth + 1 }).replace(/^\n+|\n+$/g, ""));
    }
  }
  if (items.length === 0) return "";
  return ctx.listDepth === 0 ? `\n\n${items.join("\n")}\n\n` : `\n${items.join("\n")}\n`;
}

function renderTable(element: HTMLElement, ctx: WalkContext): string {
  const rows: string[][] = [];
  let hasHeader = false;
  for (const row of element.querySelectorAll("tr")) {
    const cells = row.querySelectorAll("th, td").map((cell) => tidyInline(renderChildren(cell, ctx)).replace(/\|/g, "\\|"));
    if (cells.length === 0 || cells.every((c) => !c)) continue;
    if (row.querySelector("th")) hasHeader = true;
    rows.push(cells);
  }
  if (rows.length === 0) return "";
  const maxCols = Math.max(...rows.map((r) => r.length));
  if (maxCols <= 1) {
    return `\n\n${rows.map((r) => r[0] ?? "").filter(Boolean).join("\n\n")}\n\n`;
  }
  if (hasHeader && rows.length >= 2) {
    const pad = (r: string[]) => Array.from({ length: maxCols }, (_, i) => r[i] ?? "");
    const header = `| ${pad(rows[0]).join(" | ")} |`;
    const sep = `| ${Array.from({ length: maxCols }, () => "---").join(" | ")} |`;
    const body = rows.slice(1).map((r) => `| ${pad(r).join(" | ")} |`);
    return `\n\n${[header, sep, ...body].join("\n")}\n\n`;
  }
  return `\n\n${rows.map((r) => r.filter(Boolean).join(" · ")).join("\n")}\n\n`;
}

function renderNode(node: Node, ctx: WalkContext): string {
  if (node.nodeType === 3) {
    const raw = node.text.replace(/\u00a0/g, " ");
    return ctx.inPre ? raw : raw.replace(/\r?\n/g, " ");
  }
  if (!isElement(node)) return "";
  const tag = node.rawTagName?.toLowerCase() ?? "";
  if (STRIP_TAGS.has(tag)) return "";

  if (tag === "br") return "\n";
  if (tag === "hr") return "\n\n---\n\n";

  if (tag === "pre") {
    const content = decodeEntities(node.text.replace(/\r\n?/g, "\n")).replace(/^\n+|\n+$/g, "");
    if (!content.trim()) return "";
    return `\n\n\`\`\`\n${content}\n\`\`\`\n\n`;
  }

  if (tag === "code") {
    if (ctx.inPre) return node.text;
    const inner = collapseSpaces(node.text).trim();
    return inner ? `\`${inner.replace(/`/g, "'")}\`` : "";
  }

  if (tag in HEADING_LEVEL) {
    const text = tidyInline(renderChildren(node, ctx)).replace(/^\*{2}(.+)\*{2}$/, "$1").trim();
    return text ? `\n\n${HEADING_LEVEL[tag]} ${text}\n\n` : "";
  }

  if (tag === "strong" || tag === "b") {
    const inner = renderChildren(node, ctx);
    // Avoid double-wrapping already bolded text.
    if (/^\s*\*\*/.test(inner) && /\*\*\s*$/.test(inner)) return inner;
    return wrapInline(inner, "**");
  }

  if (tag === "em" || tag === "i") {
    const inner = renderChildren(node, ctx);
    if (/^\s*\*(?!\*)/.test(inner) && /(?<!\*)\*\s*$/.test(inner)) return inner;
    return wrapInline(inner, "*");
  }

  if (tag === "a") {
    const href = safeLink(decodeEntities(node.getAttribute("href") ?? "").trim());
    const label = tidyInline(renderChildren(node, ctx));
    if (!href) return label;
    if (!label || label === href) return href;
    return `[${label.replace(/\]/g, "\\]")}](${href})`;
  }

  if (tag === "ul" || tag === "ol") {
    return renderList(node, tag === "ol", ctx);
  }

  if (tag === "blockquote") {
    const inner = normalizeMarkdown(renderChildren(node, ctx));
    if (!inner) return "";
    const quoted = inner
      .split("\n")
      .map((line) => (line.trim() ? `> ${line}` : ">"))
      .join("\n");
    return `\n\n${quoted}\n\n`;
  }

  if (tag === "table") {
    return renderTable(node, ctx);
  }

  const inner = renderChildren(node, ctx);
  if (BLOCK_TAGS.has(tag)) {
    const trimmed = inner.trim();
    return trimmed ? `\n\n${trimmed}\n\n` : "";
  }
  return inner;
}

function normalizeMarkdown(raw: string): string {
  const lines = raw.replace(/\r\n?/g, "\n").split("\n");
  const out: string[] = [];
  let inFence = false;
  for (const line of lines) {
    const trimmedStart = line.trimStart();
    if (trimmedStart.startsWith("```")) {
      inFence = !inFence;
      out.push(trimmedStart.trimEnd());
      continue;
    }
    if (inFence) {
      out.push(line);
      continue;
    }
    // Preserve leading list indentation while collapsing internal runs of spaces.
    const listIndent = /^( *)((?:[-*]|\d+\.) )(.*)$/.exec(line);
    if (listIndent) {
      out.push(`${listIndent[1]}${listIndent[2]}${collapseSpaces(listIndent[3]).trim()}`);
      continue;
    }
    out.push(collapseSpaces(line).trim());
  }
  return out
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/**
 * Converts HTML (including entity-escaped HTML from JSON-LD / ATS APIs) into
 * clean Markdown. Plain text without HTML tags is returned with line breaks
 * and paragraphs preserved.
 */
export function htmlToMarkdown(input: string | null | undefined): string {
  if (!input) return "";
  let source = input.replace(/\r\n?/g, "\n");
  if (!RAW_HTML_TAG_RE.test(source) && ESCAPED_BLOCK_RE.test(source)) {
    source = decodeEntities(source);
  }
  if (!RAW_HTML_TAG_RE.test(source)) {
    return source
      .replace(/\u00a0/g, " ")
      .replace(/[ \t]{2,}/g, " ")
      .replace(/[ \t]+\n/g, "\n")
      .replace(/\n[ \t]+/g, "\n")
      .replace(/\n{3,}/g, "\n\n")
      .trim();
  }

  let root = parse(source, { blockTextElements: { script: false, style: false, noscript: false } });
  let md = normalizeMarkdown(renderChildren(root, { listDepth: 0, inPre: false }));

  // Some JSON-LD feeds double-escape HTML inside an outer wrapper tag (ignore fenced code blocks).
  const withoutFences = md.replace(/```[\s\S]*?```/g, "");
  if (!withoutFences.includes("\n#") && RAW_HTML_TAG_RE.test(withoutFences)) {
    root = parse(md, { blockTextElements: { script: false, style: false, noscript: false } });
    md = normalizeMarkdown(renderChildren(root, { listDepth: 0, inPre: false }));
  }

  return md;
}
