import { safeNextPath } from "@/lib/auth/next-path";
import { startSession } from "@/lib/auth/session";
import { isTailscaleOwner } from "@/lib/auth/tailscale";

/**
 * Signs the owner in without the password when Tailscale vouches for them
 * (DOSSIER_TAILSCALE_USER). The proxy sends signed-out visitors here; anyone
 * else goes on to the sign-in page.
 */
export async function GET(request: Request) {
  const owner = isTailscaleOwner(request.headers);
  if (owner) await startSession({ persistent: true });
  const location = owner ? safeNextPath(new URL(request.url).searchParams.get("next")) : "/login";
  return new Response(null, { status: 303, headers: { location, "cache-control": "no-store" } });
}
