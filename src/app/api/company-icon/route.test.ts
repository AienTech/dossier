import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/route", () => ({
  route: (handler: (req: NextRequest) => Promise<Response>) => handler,
}));

import { GET } from "./route";

describe("GET /api/company-icon", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("returns an SVG monogram fallback when no query parameters are given", async () => {
    const res = await GET(new NextRequest("http://localhost/api/company-icon"), undefined);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("image/svg+xml");
    expect(res.headers.get("x-content-type-options")).toBe("nosniff");
    expect(await res.text()).toContain("?");
  });

  it("rejects local/IP hosts and falls back safely to a monogram SVG", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(null, { status: 404 }));
    for (const badUrl of ["http://127.0.0.1:8080/jobs/1", "http://[::1]:8080/jobs/1"]) {
      const res = await GET(
        new NextRequest(`http://localhost/api/company-icon?company=Private%20Lab&url=${encodeURIComponent(badUrl)}`),
        undefined,
      );
      expect(res.status).toBe(200);
      expect(res.headers.get("content-type")).toBe("image/svg+xml");
      expect(await res.text()).toContain(">PL<");
    }
    expect(fetchSpy.mock.calls.some(([u]) => String(u).includes("127.0.0.1") || String(u).includes("::1"))).toBe(false);
  });

  it("uses known ATS slugs for domain resolution when upstream icon fetch returns a PNG", async () => {
    const png = Buffer.alloc(240, 1);
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(png, { status: 200, headers: { "content-type": "image/png" } }),
    );
    const res = await GET(
      new NextRequest("http://localhost/api/company-icon?company=Linear&url=https://jobs.ashbyhq.com/linear/abc"),
      undefined,
    );
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("image/png");
    expect(String(fetchSpy.mock.calls[0]?.[0] ?? "")).toContain("linear.app");
  });
});
