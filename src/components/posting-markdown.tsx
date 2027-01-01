import { Fragment, type ReactNode } from "react";

import { cn } from "@/lib/cn";
import type { PostingHighlight } from "@/lib/posting-highlights";

// Zero-dependency pure React renderer for job-posting Markdown and structured
// plain text. Uses no dangerouslySetInnerHTML: every node is created as a React
// element, and links only accept http:/https: URLs.

export type PostingMarkdownProps = {
  text: string;
  /** Uses the editorial serif voice (Positions / Agent / Startups previews). */
  serif?: boolean;
  className?: string;
  /** Optional character-offset highlights from postingHighlights(). */
  highlights?: readonly PostingHighlight[];
  /** Renders one highlighted text slice. `isEnd` is true on the slice closing the highlight. */
  renderMark?: (slice: string, highlight: PostingHighlight, isEnd: boolean) => ReactNode;
};

type HighlightCtx = {
  highlights: readonly PostingHighlight[];
  renderMark: (slice: string, highlight: PostingHighlight, isEnd: boolean) => ReactNode;
  markTail: ReadonlyMap<number, number>;
};

const LINK_CLASS = "underline decoration-line-strong underline-offset-3 transition-colors hover:text-ink";
const HEADING_RE = /^(#{1,6})\s+(.+?)\s*#*$/;
const HR_RE = /^(?:-{3,}|\*{3,}|_{3,})$/;
const UL_RE = /^( *)([-*•])\s+(.*)$/;
const OL_RE = /^( *)(\d{1,2})[.)]\s+(.*)$/;
const TABLE_SEP_RE = /^\|?\s*:?-{3,}:?(?:\s*\|\s*:?-{3,}:?)*\s*\|?$/;
const FENCE_RE = /^```/;
const SAFE_URL_RE = /^https?:\/\//i;

type Line = { start: number; end: number; raw: string };

function splitLines(text: string): Line[] {
  const lines: Line[] = [];
  let start = 0;
  while (start <= text.length) {
    const nl = text.indexOf("\n", start);
    const end = nl === -1 ? text.length : nl;
    const raw = text.endsWith("\r", end) && end > start ? text.slice(start, end - 1) : text.slice(start, end);
    lines.push({ start, end: start + raw.length, raw });
    if (nl === -1) break;
    start = nl + 1;
  }
  return lines;
}

function safeHref(raw: string): string | null {
  const trimmed = raw.trim();
  if (!SAFE_URL_RE.test(trimmed)) return null;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "http:" || parsed.protocol === "https:" ? parsed.toString() : null;
  } catch {
    return null;
  }
}

/** Finds the last non-delimiter character position inside a highlight range so the badge renders once. */
function computeMarkTails(text: string, highlights: readonly PostingHighlight[]): Map<number, number> {
  const tails = new Map<number, number>();
  for (const h of highlights) {
    let end = Math.min(h.end, text.length);
    while (end > h.start && /[*_`\]) \t\r\n]/.test(text[end - 1] ?? "")) {
      end -= 1;
    }
    tails.set(h.index, end > h.start ? end : h.end);
  }
  return tails;
}

function renderTextRange(text: string, start: number, end: number, hctx: HighlightCtx | null, keyPrefix: string): ReactNode {
  if (end <= start) return null;
  if (!hctx || hctx.highlights.length === 0) return text.slice(start, end);

  const overlapping = hctx.highlights.filter((h) => h.start < end && h.end > start);
  if (overlapping.length === 0) return text.slice(start, end);

  const parts: ReactNode[] = [];
  let cursor = start;
  for (const h of overlapping) {
    const hStart = Math.max(start, h.start);
    const hEnd = Math.min(end, h.end);
    if (hStart > cursor) parts.push(<Fragment key={`${keyPrefix}-t-${cursor}`}>{text.slice(cursor, hStart)}</Fragment>);
    const tail = hctx.markTail.get(h.index) ?? h.end;
    const isEnd = hEnd >= tail;
    parts.push(<Fragment key={`${keyPrefix}-m-${h.index}-${hStart}`}>{hctx.renderMark(text.slice(hStart, hEnd), h, isEnd)}</Fragment>);
    cursor = Math.max(cursor, hEnd);
  }
  if (cursor < end) parts.push(<Fragment key={`${keyPrefix}-t-${cursor}`}>{text.slice(cursor, end)}</Fragment>);
  return parts;
}

function findClosing(text: string, from: number, end: number, marker: string): number {
  let at = from;
  while (at < end) {
    const found = text.indexOf(marker, at);
    if (found === -1 || found + marker.length > end) return -1;
    // Require a non-space character immediately before the closing marker.
    if (found > from && !/\s/.test(text[found - 1] ?? "")) return found;
    at = found + 1;
  }
  return -1;
}

function isSingleEmOpen(text: string, pos: number, end: number, ch: string): boolean {
  if (text[pos] !== ch || text[pos + 1] === ch) return false;
  if (pos + 1 >= end || /\s/.test(text[pos + 1] ?? "")) return false;
  // For underscore emphasis, avoid matching mid-word snake_case identifiers.
  if (ch === "_" && pos > 0 && /[\p{L}\p{N}]/u.test(text[pos - 1] ?? "")) return false;
  return true;
}

function findSingleEmClose(text: string, from: number, end: number, ch: string): number {
  for (let i = from; i < end; i++) {
    if (text[i] === ch && text[i - 1] !== ch && text[i + 1] !== ch && !/\s/.test(text[i - 1] ?? "")) {
      if (ch === "_" && i + 1 < end && /[\p{L}\p{N}]/u.test(text[i + 1] ?? "")) continue;
      return i;
    }
  }
  return -1;
}

function renderInline(text: string, start: number, end: number, hctx: HighlightCtx | null, keyPrefix: string): ReactNode[] {
  const out: ReactNode[] = [];
  let plainStart = start;
  let i = start;
  let seq = 0;

  const flushPlain = (to: number) => {
    if (to > plainStart) {
      out.push(<Fragment key={`${keyPrefix}-p-${seq++}`}>{renderTextRange(text, plainStart, to, hctx, `${keyPrefix}-r-${seq}`)}</Fragment>);
    }
    plainStart = to;
  };

  while (i < end) {
    const ch = text[i];

    // Inline code: `...`
    if (ch === "`") {
      const close = text.indexOf("`", i + 1);
      if (close !== -1 && close < end && close > i + 1) {
        flushPlain(i);
        out.push(
          <code key={`${keyPrefix}-c-${seq++}`} className="rounded-[4px] bg-track px-1 py-0.5 font-mono text-[0.88em] text-ink">
            {renderTextRange(text, i + 1, close, hctx, `${keyPrefix}-ci-${seq}`)}
          </code>,
        );
        i = close + 1;
        plainStart = i;
        continue;
      }
    }

    // Markdown link: [label](https://...)
    if (ch === "[") {
      const closeBracket = text.indexOf("]", i + 1);
      if (closeBracket !== -1 && closeBracket < end && text[closeBracket + 1] === "(") {
        const closeParen = text.indexOf(")", closeBracket + 2);
        if (closeParen !== -1 && closeParen < end) {
          const href = safeHref(text.slice(closeBracket + 2, closeParen));
          if (href && closeBracket > i + 1) {
            flushPlain(i);
            out.push(
              <a key={`${keyPrefix}-a-${seq++}`} href={href} target="_blank" rel="noopener noreferrer" className={LINK_CLASS}>
                {renderInline(text, i + 1, closeBracket, hctx, `${keyPrefix}-al-${seq}`)}
              </a>,
            );
            i = closeParen + 1;
            plainStart = i;
            continue;
          }
        }
      }
    }

    // Strong: **...** or __...__
    if ((ch === "*" && text[i + 1] === "*") || (ch === "_" && text[i + 1] === "_")) {
      const marker = ch + ch;
      if (i + 2 < end && !/\s/.test(text[i + 2] ?? "")) {
        const close = findClosing(text, i + 2, end, marker);
        if (close !== -1) {
          flushPlain(i);
          out.push(
            <strong key={`${keyPrefix}-s-${seq++}`} className="font-semibold text-ink">
              {renderInline(text, i + 2, close, hctx, `${keyPrefix}-si-${seq}`)}
            </strong>,
          );
          i = close + 2;
          plainStart = i;
          continue;
        }
      }
    }

    // Emphasis: *...* or _..._
    if ((ch === "*" || ch === "_") && isSingleEmOpen(text, i, end, ch)) {
      const close = findSingleEmClose(text, i + 1, end, ch);
      if (close !== -1) {
        flushPlain(i);
        out.push(
          <em key={`${keyPrefix}-e-${seq++}`} className="italic">
            {renderInline(text, i + 1, close, hctx, `${keyPrefix}-ei-${seq}`)}
          </em>,
        );
        i = close + 1;
        plainStart = i;
        continue;
      }
    }

    // Bare URL: https://...
    if (ch === "h" && (text.startsWith("https://", i) || text.startsWith("http://", i))) {
      const prev = i > start ? text[i - 1] ?? "" : "";
      if (!prev || /[\s(]/.test(prev)) {
        let urlEnd = i;
        while (urlEnd < end && !/[\s)<>"']/.test(text[urlEnd] ?? "")) urlEnd += 1;
        while (urlEnd > i && /[.,;:!?]/.test(text[urlEnd - 1] ?? "")) urlEnd -= 1;
        const href = safeHref(text.slice(i, urlEnd));
        if (href) {
          flushPlain(i);
          out.push(
            <a key={`${keyPrefix}-u-${seq++}`} href={href} target="_blank" rel="noopener noreferrer" className={cn(LINK_CLASS, "break-all")}>
              {renderTextRange(text, i, urlEnd, hctx, `${keyPrefix}-ui-${seq}`)}
            </a>,
          );
          i = urlEnd;
          plainStart = i;
          continue;
        }
      }
    }

    i += 1;
  }

  flushPlain(end);
  return out;
}

type ListItem = {
  ordered: boolean;
  start: number;
  end: number;
  indent: number;
  children: ListNode[];
};
type ListNode = { ordered: boolean; items: ListItem[] };

function parseListMatch(raw: string): { indent: number; ordered: boolean; contentOffset: number } | null {
  const ul = UL_RE.exec(raw);
  if (ul) return { indent: ul[1].length, ordered: false, contentOffset: ul[1].length + ul[2].length + 1 + (raw.slice(ul[1].length + ul[2].length + 1).match(/^\s*/)?.[0].length ?? 0) };
  const ol = OL_RE.exec(raw);
  if (ol) return { indent: ol[1].length, ordered: true, contentOffset: ol[1].length + ol[2].length + 2 + (raw.slice(ol[1].length + ol[2].length + 2).match(/^\s*/)?.[0].length ?? 0) };
  return null;
}

function buildListTree(flat: { ordered: boolean; indent: number; start: number; end: number }[]): ListNode[] {
  const roots: ListNode[] = [];
  const stack: { indent: number; list: ListNode }[] = [];

  for (const item of flat) {
    while (stack.length > 0 && item.indent < stack[stack.length - 1].indent) {
      stack.pop();
    }
    const top = stack[stack.length - 1];
    const nodeItem: ListItem = { ordered: item.ordered, start: item.start, end: item.end, indent: item.indent, children: [] };

    if (!top) {
      const list: ListNode = { ordered: item.ordered, items: [nodeItem] };
      roots.push(list);
      stack.push({ indent: item.indent, list });
    } else if (item.indent > top.indent) {
      const parentItem = top.list.items[top.list.items.length - 1];
      const nested: ListNode = { ordered: item.ordered, items: [nodeItem] };
      parentItem.children.push(nested);
      stack.push({ indent: item.indent, list: nested });
    } else if (top.list.ordered !== item.ordered) {
      stack.pop();
      const parent = stack[stack.length - 1];
      const list: ListNode = { ordered: item.ordered, items: [nodeItem] };
      if (parent && parent.list.items.length > 0) {
        parent.list.items[parent.list.items.length - 1].children.push(list);
      } else {
        roots.push(list);
      }
      stack.push({ indent: item.indent, list });
    } else {
      top.list.items.push(nodeItem);
    }
  }
  return roots;
}

function renderListNode(list: ListNode, text: string, hctx: HighlightCtx | null, keyPrefix: string, nested = false): ReactNode {
  const Tag = list.ordered ? "ol" : "ul";
  return (
    <Tag
      key={keyPrefix}
      className={cn(
        nested ? "mt-1.5 space-y-1 pl-5" : "my-2.5 space-y-1.5 pl-5 first:mt-0 last:mb-0",
        list.ordered ? "list-decimal" : nested ? "list-[circle]" : "list-disc",
      )}
    >
      {list.items.map((item, idx) => (
        <li key={`${keyPrefix}-i-${idx}`} className="pl-0.5 marker:text-muted">
          {renderInline(text, item.start, item.end, hctx, `${keyPrefix}-li-${idx}`)}
          {item.children.map((child, cIdx) => renderListNode(child, text, hctx, `${keyPrefix}-sub-${idx}-${cIdx}`, true))}
        </li>
      ))}
    </Tag>
  );
}

function splitTableCells(line: Line): { start: number; end: number }[] {
  let contentStart = line.start;
  let contentEnd = line.end;
  while (contentStart < contentEnd && /\s/.test(line.raw[contentStart - line.start] ?? "")) contentStart += 1;
  if (line.raw[contentStart - line.start] === "|") contentStart += 1;
  while (contentEnd > contentStart && /\s/.test(line.raw[contentEnd - 1 - line.start] ?? "")) contentEnd -= 1;
  if (contentEnd > contentStart && line.raw[contentEnd - 1 - line.start] === "|") contentEnd -= 1;

  const cells: { start: number; end: number }[] = [];
  let cellStart = contentStart;
  for (let i = contentStart; i < contentEnd; i++) {
    if (line.raw[i - line.start] === "|" && line.raw[i - 1 - line.start] !== "\\") {
      cells.push({ start: cellStart, end: i });
      cellStart = i + 1;
    }
  }
  cells.push({ start: cellStart, end: contentEnd });
  return cells;
}

function trimOffsets(text: string, start: number, end: number): { start: number; end: number } {
  let s = start;
  let e = end;
  while (s < e && /\s/.test(text[s] ?? "")) s += 1;
  while (e > s && /\s/.test(text[e - 1] ?? "")) e -= 1;
  return { start: s, end: e };
}

export function PostingMarkdown({ text, serif = false, className, highlights, renderMark }: PostingMarkdownProps) {
  const hctx: HighlightCtx | null =
    highlights && highlights.length > 0 && renderMark
      ? { highlights, renderMark, markTail: computeMarkTails(text, highlights) }
      : null;

  const lines = splitLines(text);
  const blocks: ReactNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.raw.trim();

    if (!trimmed) {
      i += 1;
      continue;
    }

    // Fenced code block
    if (FENCE_RE.test(trimmed)) {
      const codeLines: string[] = [];
      let j = i + 1;
      while (j < lines.length && !FENCE_RE.test(lines[j].raw.trim())) {
        codeLines.push(lines[j].raw);
        j += 1;
      }
      blocks.push(
        <pre key={`code-${i}`} className="my-3 overflow-x-auto rounded-[8px] border border-line bg-canvas px-3.5 py-2.5 font-mono text-[13px] leading-[1.55] text-ink first:mt-0 last:mb-0">
          <code>{codeLines.join("\n")}</code>
        </pre>,
      );
      i = j < lines.length ? j + 1 : j;
      continue;
    }

    // Horizontal rule
    if (HR_RE.test(trimmed)) {
      blocks.push(<hr key={`hr-${i}`} className="my-4 border-line" />);
      i += 1;
      continue;
    }

    // ATX Heading
    const heading = HEADING_RE.exec(trimmed);
    if (heading) {
      const level = heading[1].length;
      const hashOffset = line.raw.indexOf(heading[1]) + heading[1].length;
      const { start: hStart, end: hEnd } = trimOffsets(text, line.start + hashOffset, line.end);
      const cleanEnd = text.slice(hStart, hEnd).replace(/\s*#+$/, "").length + hStart;
      const children = renderInline(text, hStart, cleanEnd, hctx, `h-${i}`);
      if (level <= 2) {
        blocks.push(
          <h2 key={`h-${i}`} className="mt-5 mb-1.5 font-sans text-[17px] leading-[1.35] font-semibold tracking-tight text-ink first:mt-0">
            {children}
          </h2>,
        );
      } else if (level === 3) {
        blocks.push(
          <h3 key={`h-${i}`} className="mt-4 mb-1 font-sans text-[15.5px] leading-[1.4] font-semibold tracking-tight text-ink first:mt-0">
            {children}
          </h3>,
        );
      } else {
        blocks.push(
          <h4 key={`h-${i}`} className="mt-3 mb-1 font-sans text-[14.5px] leading-[1.4] font-semibold text-ink first:mt-0">
            {children}
          </h4>,
        );
      }
      i += 1;
      continue;
    }

    // GFM pipe table
    if (trimmed.includes("|") && i + 1 < lines.length && TABLE_SEP_RE.test(lines[i + 1].raw.trim())) {
      const headerCells = splitTableCells(line);
      const bodyRows: Line[] = [];
      let j = i + 2;
      while (j < lines.length && lines[j].raw.trim().includes("|") && lines[j].raw.trim() !== "") {
        bodyRows.push(lines[j]);
        j += 1;
      }
      blocks.push(
        <div key={`tbl-${i}`} className="my-3 overflow-x-auto first:mt-0 last:mb-0">
          <table className="w-full border-collapse text-left font-sans text-[13.5px] leading-[1.45]">
            <thead>
              <tr className="border-b border-line-strong">
                {headerCells.map((cell, ci) => {
                  const trimmedCell = trimOffsets(text, cell.start, cell.end);
                  return (
                    <th key={ci} className="px-2.5 py-1.5 font-semibold text-ink">
                      {renderInline(text, trimmedCell.start, trimmedCell.end, hctx, `th-${i}-${ci}`)}
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {bodyRows.map((row, ri) => (
                <tr key={ri} className="border-b border-line last:border-b-0">
                  {splitTableCells(row).map((cell, ci) => {
                    const trimmedCell = trimOffsets(text, cell.start, cell.end);
                    return (
                      <td key={ci} className="px-2.5 py-1.5 text-document">
                        {renderInline(text, trimmedCell.start, trimmedCell.end, hctx, `td-${i}-${ri}-${ci}`)}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>,
      );
      i = j;
      continue;
    }

    // Blockquote
    if (trimmed.startsWith(">")) {
      const quoteLines: ReactNode[] = [];
      let j = i;
      while (j < lines.length && lines[j].raw.trimStart().startsWith(">")) {
        const ql = lines[j];
        const gtIdx = ql.raw.indexOf(">");
        const contentOffset = gtIdx + 1 + (ql.raw[gtIdx + 1] === " " ? 1 : 0);
        if (quoteLines.length > 0) quoteLines.push(<br key={`qbr-${j}`} />);
        quoteLines.push(...renderInline(text, ql.start + contentOffset, ql.end, hctx, `q-${j}`));
        j += 1;
      }
      blocks.push(
        <blockquote key={`bq-${i}`} className="my-3 border-l-2 border-line-strong pl-3.5 text-muted italic first:mt-0 last:mb-0">
          {quoteLines}
        </blockquote>,
      );
      i = j;
      continue;
    }

    // Unordered or ordered list (supports nested sub-lists and wrapped continuation lines)
    const firstList = parseListMatch(line.raw);
    if (firstList) {
      const flat: { ordered: boolean; indent: number; start: number; end: number }[] = [];
      let j = i;
      while (j < lines.length) {
        const cur = lines[j];
        const curTrim = cur.raw.trim();
        if (!curTrim) {
          // Allow single blank line only when the next non-blank line continues a list item.
          let nextNonEmpty = j + 1;
          while (nextNonEmpty < lines.length && !lines[nextNonEmpty].raw.trim()) nextNonEmpty += 1;
          if (nextNonEmpty < lines.length && parseListMatch(lines[nextNonEmpty].raw)) {
            j = nextNonEmpty;
            continue;
          }
          break;
        }
        const matched = parseListMatch(cur.raw);
        if (matched) {
          flat.push({ ordered: matched.ordered, indent: matched.indent, start: cur.start + matched.contentOffset, end: cur.end });
          j += 1;
          continue;
        }
        // Continuation line indented under the current bullet item.
        if (flat.length > 0 && cur.raw.startsWith("  ") && !HEADING_RE.test(curTrim) && !FENCE_RE.test(curTrim) && !HR_RE.test(curTrim)) {
          const prev = flat[flat.length - 1];
          prev.end = cur.end;
          j += 1;
          continue;
        }
        break;
      }
      const tree = buildListTree(flat);
      blocks.push(...tree.map((node, ni) => renderListNode(node, text, hctx, `list-${i}-${ni}`)));
      i = j;
      continue;
    }

    // Paragraph (preserves intentional single line breaks as <br />)
    const paraLines: Line[] = [line];
    let j = i + 1;
    while (j < lines.length) {
      const next = lines[j];
      const nextTrim = next.raw.trim();
      if (!nextTrim || FENCE_RE.test(nextTrim) || HR_RE.test(nextTrim) || HEADING_RE.test(nextTrim) || nextTrim.startsWith(">") || parseListMatch(next.raw)) {
        break;
      }
      if (nextTrim.includes("|") && j + 1 < lines.length && TABLE_SEP_RE.test(lines[j + 1].raw.trim())) {
        break;
      }
      paraLines.push(next);
      j += 1;
    }
    const content: ReactNode[] = [];
    paraLines.forEach((pl, pi) => {
      if (pi > 0) content.push(<br key={`pbr-${i}-${pi}`} />);
      content.push(...renderInline(text, pl.start, pl.end, hctx, `p-${i}-${pi}`));
    });
    blocks.push(
      <p key={`p-${i}`} className="my-2.5 first:mt-0 last:mb-0">
        {content}
      </p>,
    );
    i = j;
  }

  return (
    <div
      className={cn(
        "min-w-0 break-words",
        serif ? "font-serif text-[17px] leading-[1.65] text-ink" : "leading-[1.65] text-document",
        className,
      )}
    >
      {blocks}
    </div>
  );
}
