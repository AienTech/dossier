import "server-only";

import { env } from "@/lib/env";

/**
 * Whether Tailscale says the visitor is the owner (DOSSIER_TAILSCALE_USER).
 * `tailscale serve` sets Tailscale-User-Login itself and drops any copy a
 * visitor sends, so the header is only as safe as the port: publish it on
 * 127.0.0.1. Visitors from the public internet (Funnel) are never the owner.
 */
export function isTailscaleOwner(headers: Headers, owner = env.DOSSIER_TAILSCALE_USER): boolean {
  if (!owner || headers.has("tailscale-funnel-request")) return false;
  return headers.get("tailscale-user-login")?.trim().toLowerCase() === owner;
}
