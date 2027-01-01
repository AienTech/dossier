import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";

import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/route", () => ({
  route: (handler: (req: NextRequest) => Promise<Response>) => handler,
}));

const tempDir = path.join(os.tmpdir(), `dossier-company-icon-test-${process.pid}`);
process.env.DOSSIER_DATA_DIR = tempDir;

const { GET } = await import("./route");

describe("GET /api/company-icon", () => {
  beforeEach(async () => {
    vi.restoreAllMocks();
    await fs.rm(tempDir, { recursive: true, force: true });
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

  it("uses direct employer domains and caches the fetched raster icon", async () => {
    const png = Buffer.alloc(240, 1);
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(png, { status: 200, headers: { "content-type": "image/png" } }),
    );
    const reqUrl = "http://localhost/api/company-icon?company=Northwind&url=https://careers.northwind.example/roles/42";
    const first = await GET(new NextRequest(reqUrl), undefined);
    expect(first.status).toBe(200);
    expect(first.headers.get("content-type")).toBe("image/png");
    expect(String(fetchSpy.mock.calls[0]?.[0] ?? "")).toContain("northwind.example");

    const callsAfterFirst = fetchSpy.mock.calls.length;
    const second = await GET(new NextRequest(reqUrl), undefined);
    expect(second.status).toBe(200);
    expect(second.headers.get("content-type")).toBe("image/png");
    expect(fetchSpy.mock.calls.length).toBe(callsAfterFirst);
  });

  it("resolves ATS board slugs dynamically via Clearbit without hardcoded employer lists", async () => {
    const png = Buffer.alloc(240, 2);
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const target = String(input);
      if (target.includes("autocomplete.clearbit.com")) {
        return new Response(JSON.stringify([{ name: "Acme Systems", domain: "acmesystems.example" }]), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      }
      if (target.includes("acmesystems.example")) {
        return new Response(png, { status: 200, headers: { "content-type": "image/png" } });
      }
      return new Response(null, { status: 404 });
    });

    const res = await GET(
      new NextRequest("http://localhost/api/company-icon?url=https://jobs.ashbyhq.com/acme-systems/abc123"),
      undefined,
    );
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("image/png");
    expect(fetchSpy.mock.calls.some(([u]) => String(u).includes("query=acme%20systems"))).toBe(true);
    expect(fetchSpy.mock.calls.some(([u]) => String(u).includes("acmesystems.example"))).toBe(true);
  });
});
