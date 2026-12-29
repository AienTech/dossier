import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { postingHighlights } from "@/lib/posting-highlights";

import { PostingMarkdown } from "./posting-markdown";

describe("PostingMarkdown", () => {
  it("renders headings, bold, italic, code, lists, blockquotes, links, and tables without raw HTML", () => {
    const md = [
      "## About the role",
      "",
      "Build **resilient** systems with *clarity*, `snake_case_var`, and [our docs](https://example.com/docs).",
      "",
      "- First item",
      "  - Nested item",
      "- Bad [link](javascript:alert(1))",
      "",
      "> Async written specs first.",
      "",
      "| Level | Range |",
      "| --- | --- |",
      "| Staff | €154K–€250K |",
      "",
      "```",
      "const ok = true;",
      "```",
    ].join("\n");

    const { container } = render(<PostingMarkdown text={md} serif />);
    expect(screen.getByRole("heading", { level: 2, name: "About the role" })).toBeInTheDocument();
    expect(container.querySelector("strong")).toHaveTextContent("resilient");
    expect(container.querySelector("em")).toHaveTextContent("clarity");
    expect(container.querySelector("code")).toHaveTextContent("snake_case_var");
    expect(screen.getByRole("link", { name: "our docs" })).toHaveAttribute("href", "https://example.com/docs");
    expect(container.querySelector("a[href^='javascript:']")).toBeNull();
    expect(container.querySelector("ul ul li")).toHaveTextContent("Nested item");
    expect(container.querySelector("blockquote")).toHaveTextContent("Async written specs first.");
    expect(screen.getByRole("columnheader", { name: "Level" })).toBeInTheDocument();
    expect(screen.getByRole("cell", { name: "€154K–€250K" })).toBeInTheDocument();
    expect(container.querySelector("pre code")).toHaveTextContent("const ok = true;");
  });

  it("applies requirement highlights across bold, wrapped bullets, and links with a single badge each", () => {
    const md = [
      "## What we're looking for",
      "- 5+ years of **product design**",
      "- Experience with [Kubernetes](https://k8s.io) in production",
    ].join("\n");
    const highlights = postingHighlights(md, ["5+ years of product design", "Experience with Kubernetes in production"]);
    const { container } = render(
      <PostingMarkdown
        text={md}
        highlights={highlights}
        renderMark={(slice, h, isEnd) => (
          <>
            <mark data-idx={h.index}>{slice}</mark>
            {isEnd && <sup>{h.index + 1}</sup>}
          </>
        )}
      />,
    );
    const sups = [...container.querySelectorAll("sup")].map((el) => el.textContent);
    expect(sups).toEqual(["1", "2"]);
    expect([...container.querySelectorAll("mark[data-idx='0']")].map((el) => el.textContent).join("")).toBe("5+ years of product design");
    expect([...container.querySelectorAll("mark[data-idx='1']")].map((el) => el.textContent).join("")).toBe("Experience with Kubernetes in production");
  });

  it("escapes literal HTML tags safely as text", () => {
    const { container } = render(<PostingMarkdown text="Use <script>alert(1)</script> safely." />);
    expect(container.querySelector("script")).toBeNull();
    expect(container).toHaveTextContent("Use <script>alert(1)</script> safely.");
  });
});
