import { describe, expect, it, vi } from "vitest";

import { isTailscaleOwner } from "./tailscale";

vi.mock("@/lib/env", () => ({ env: {} }));

const owner = "me@example.com";

describe("isTailscaleOwner", () => {
  it("accepts only the owner's login", () => {
    expect(isTailscaleOwner(new Headers({ "Tailscale-User-Login": "Me@Example.com" }), owner)).toBe(true);
    expect(isTailscaleOwner(new Headers({ "Tailscale-User-Login": "other@example.com" }), owner)).toBe(false);
    expect(isTailscaleOwner(new Headers(), owner)).toBe(false);
  });

  it("is off until an owner is set, and for visitors from the internet", () => {
    expect(isTailscaleOwner(new Headers({ "Tailscale-User-Login": owner }))).toBe(false);
    expect(isTailscaleOwner(new Headers({ "Tailscale-User-Login": owner, "Tailscale-Funnel-Request": "?1" }), owner)).toBe(false);
  });
});
