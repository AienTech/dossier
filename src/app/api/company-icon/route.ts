import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";

import { NextResponse } from "next/server";

import { route } from "@/lib/route";

const CACHE_DIR = path.join(process.env.DOSSIER_DATA_DIR || "/data", "company-icons");
const RASTER_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const FALLBACK_TTL_MS = 24 * 60 * 60 * 1000;
const MIN_RASTER_BYTES = 180;

const ALLOWED_TYPES = new Set([
  "image/png",
  "image/x-icon",
  "image/vnd.microsoft.icon",
  "image/webp",
  "image/jpeg",
  "image/gif",
]);

const DNS_HOST_RE = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/i;
const IPV4_RE = /^\d{1,3}(?:\.\d{1,3}){3}$/;
const LOCAL_HOST_RE = /(^|\.)(localhost|local|internal|lan|home\.arpa)\.?$/i;

const MONOGRAM_PALETTE = [
  "#1d1c1a",
  "#1b365d",
  "#1b4332",
  "#4a1942",
  "#3d2b1f",
  "#2b2d42",
] as const;

const KNOWN_DOMAINS: Readonly<Record<string, string>> = {
  // Configured Greenhouse boards (18)
  anthropic: "anthropic.com",
  cloudflare: "cloudflare.com",
  gitlab: "gitlab.com",
  databricks: "databricks.com",
  grafanalabs: "grafana.com",
  grafana: "grafana.com",
  remote: "remote.com",
  swordhealth: "swordhealth.com",
  sword: "swordhealth.com",
  mongodb: "mongodb.com",
  elastic: "elastic.co",
  stripe: "stripe.com",
  vercel: "vercel.com",
  canonical: "canonical.com",
  datadog: "datadoghq.com",
  celonis: "celonis.com",
  contentful: "contentful.com",
  scaleai: "scale.com",
  scale: "scale.com",
  tailscale: "tailscale.com",
  cockroachlabs: "cockroachlabs.com",
  cockroach: "cockroachlabs.com",
  // Configured Ashby boards (16)
  langchain: "langchain.com",
  linear: "linear.app",
  elevenlabs: "elevenlabs.io",
  posthog: "posthog.com",
  deepl: "deepl.com",
  n8n: "n8n.io",
  supabase: "supabase.com",
  synthesia: "synthesia.io",
  cohere: "cohere.com",
  vapi: "vapi.ai",
  dust: "dust.tt",
  modal: "modal.com",
  baseten: "baseten.co",
  braintrust: "braintrust.dev",
  resend: "resend.com",
  railway: "railway.com",
  // Common public employers & AI labs
  deloitte: "deloitte.com",
  accenture: "accenture.com",
  openai: "openai.com",
  mistral: "mistral.ai",
  huggingface: "huggingface.co",
  // Additional verified Ashby & Clera/hiCalibre employers (Phase 16)
  harvey: "harvey.ai",
  clickhouse: "clickhouse.com",
  perplexity: "perplexity.ai",
  cerebras: "cerebras.ai",
  sierra: "sierra.ai",
  writer: "writer.com",
  render: "render.com",
  lovable: "lovable.dev",
  replit: "replit.com",
  pleo: "pleo.io",
  oyster: "oysterhr.com",
  oysterhr: "oysterhr.com",
  pinecone: "pinecone.io",
  enode: "enode.com",
  dash0: "dash0.com",
  runway: "runwayml.com",
  polar: "polar.sh",
  zapier: "zapier.com",
  neon: "neon.tech",
  weaviate: "weaviate.io",
  blocklabs: "blocklabs.io",
  qdrant: "qdrant.tech",
  alan: "alan.com",
  splitmetrics: "splitmetrics.com",
  revenuecat: "revenuecat.com",
  gnosis: "gnosis.io",
  dtact: "dtact.com",
  veeam: "veeam.com",
  volkswagen: "volkswagen-group.com",
};

const BOARD_HOST_SNIPPETS = [
  "linkedin.com",
  "remotive.com",
  "remoteok.com",
  "himalayas.app",
  "jobicy.com",
  "freehire.me",
  "getclera.com",
  "greenhouse.io",
  "ashbyhq.com",
  "lever.co",
  "workable.com",
  "ycombinator.com",
  "workatastartup.com",
  "news.ycombinator.com",
  "adzuna.",
  "arbeitsagentur.de",
  "indeed.",
  "glassdoor.",
];

const LEGAL_SUFFIX_RE =
  /\b(inc|incorporated|llc|llp|lp|ltd|limited|plc|corp|corporation|company|gmbh|ag|se|kg|kgaa|ug|ohg|bv|nv|sa|sas|sarl|srl|spa|sl|sau|lda|oy|ab|as|asa|aps|pty|pte|group|holding|holdings|technologies|technology|labs)\b\.?/gi;

type CachedEntry = {
  kind: "raster" | "fallback";
  contentType: string;
  bodyBase64: string;
  storedAt: number;
};

function cleanCompanyKey(company: string): string {
  return company
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "");
}

function cleanCompanyName(company: string): string {
  return company
    .replace(LEGAL_SUFFIX_RE, " ")
    .replace(/[(),/]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function isValidPublicDomain(host: string): boolean {
  const clean = host.trim().toLowerCase().replace(/\.$/, "");
  if (!clean || clean.length > 253 || clean.includes(":")) return false;
  if (!DNS_HOST_RE.test(clean) || IPV4_RE.test(clean) || LOCAL_HOST_RE.test(clean)) return false;
  return true;
}

function isBoardHost(host: string): boolean {
  const h = host.toLowerCase();
  return BOARD_HOST_SNIPPETS.some((part) => h === part || h.endsWith(`.${part}`) || h.includes(part));
}

function lookupKnownDomain(value: string): string | null {
  const key = cleanCompanyKey(value);
  if (!key) return null;
  if (KNOWN_DOMAINS[key]) return KNOWN_DOMAINS[key];
  const cleanedKey = cleanCompanyKey(cleanCompanyName(value));
  if (cleanedKey && KNOWN_DOMAINS[cleanedKey]) return KNOWN_DOMAINS[cleanedKey];
  if (key.startsWith("deloitte")) return "deloitte.com";
  if (key.startsWith("accenture")) return "accenture.com";
  return null;
}

function domainFromUrl(rawUrl: string): string | null {
  if (!rawUrl) return null;
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return null;
  }
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return null;
  const host = parsed.hostname.toLowerCase();
  const segments = parsed.pathname.split("/").filter(Boolean);

  if (host.includes("greenhouse.io") || host.includes("ashbyhq.com") || host.includes("lever.co") || host.includes("workable.com")) {
    const slug = segments[0] ?? "";
    return lookupKnownDomain(slug);
  }
  if (host.includes("getclera.com") && segments[0] === "jobs" && segments[1]) {
    return lookupKnownDomain(segments[1]);
  }
  if (isBoardHost(host)) return null;

  const stripped = host.replace(/^(?:www|careers|jobs|apply|hire)\./i, "");
  return isValidPublicDomain(stripped) ? stripped : null;
}

async function resolveDomainViaClearbit(company: string): Promise<string | null> {
  const cleaned = cleanCompanyName(company);
  if (!cleaned || cleaned.length < 2) return null;
  const targetNorm = cleanCompanyKey(cleaned);
  if (!targetNorm) return null;

  try {
    const res = await fetch(
      `https://autocomplete.clearbit.com/v1/companies/suggest?query=${encodeURIComponent(cleaned)}`,
      { signal: AbortSignal.timeout(2500), headers: { Accept: "application/json" } },
    );
    if (!res.ok) return null;
    const data: unknown = await res.json();
    if (!Array.isArray(data)) return null;
    for (const item of data) {
      if (!item || typeof item !== "object") continue;
      const name = "name" in item && typeof item.name === "string" ? cleanCompanyKey(cleanCompanyName(item.name)) : "";
      const domain = "domain" in item && typeof item.domain === "string" ? item.domain.trim().toLowerCase() : "";
      if (!name || !isValidPublicDomain(domain)) continue;
      if (name.startsWith(targetNorm) || targetNorm.startsWith(name)) {
        return domain;
      }
    }
  } catch {
    return null;
  }
  return null;
}

async function fetchRasterFromUrl(targetUrl: string): Promise<{ contentType: string; buf: Buffer } | null> {
  try {
    const res = await fetch(targetUrl, {
      signal: AbortSignal.timeout(3000),
      redirect: "follow",
      headers: { Accept: "image/png,image/webp,image/jpeg,image/x-icon,image/gif;q=0.8,*/*;q=0.1" },
    });
    if (!res.ok) return null;
    const rawType = (res.headers.get("content-type") || "").split(";", 1)[0].trim().toLowerCase();
    if (!ALLOWED_TYPES.has(rawType)) return null;
    const arr = await res.arrayBuffer();
    const buf = Buffer.from(arr);
    if (buf.length <= MIN_RASTER_BYTES || buf.length > 256 * 1024) return null;
    return { contentType: rawType, buf };
  } catch {
    return null;
  }
}

async function fetchRasterForDomain(domain: string): Promise<{ contentType: string; buf: Buffer } | null> {
  const google = await fetchRasterFromUrl(`https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=64`);
  if (google) return google;
  return fetchRasterFromUrl(`https://icons.duckduckgo.com/ip3/${encodeURIComponent(domain)}.ico`);
}

function escapeXml(value: string): string {
  return value.replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" })[ch] ?? ch);
}

function initialsOf(company: string): string {
  const cleaned = cleanCompanyName(company) || company.trim();
  const [first, second] = cleaned.match(/[\p{L}\p{N}]+/gu) ?? [];
  if (!first) return "?";
  if (!second) return first.slice(0, 2).toUpperCase();
  return `${first.charAt(0)}${second.charAt(0)}`.toUpperCase();
}

function buildMonogramSvg(company: string): Buffer {
  const initials = escapeXml(initialsOf(company));
  const hash = crypto.createHash("sha256").update(cleanCompanyKey(company) || "company").digest();
  const bg = MONOGRAM_PALETTE[hash[0] % MONOGRAM_PALETTE.length];
  const fontSize = initials.length === 1 ? 30 : 25;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64"><rect width="64" height="64" rx="14" fill="${bg}"/><text x="50%" y="52%" dominant-baseline="middle" text-anchor="middle" fill="#fbfaf7" font-family="ui-sans-serif, system-ui, -apple-system, sans-serif" font-size="${fontSize}" font-weight="700" letter-spacing="-0.02em">${initials}</text></svg>`;
  return Buffer.from(svg, "utf8");
}

function cachePathFor(company: string, url: string): string {
  const key = `${cleanCompanyKey(company)}|${domainFromUrl(url) ?? ""}`;
  const digest = crypto.createHash("sha256").update(key, "utf8").digest("hex").slice(0, 20);
  return path.join(CACHE_DIR, `${digest}.json`);
}

async function readCache(filePath: string): Promise<CachedEntry | null> {
  try {
    const raw = await fs.readFile(filePath, "utf8");
    const parsed = JSON.parse(raw) as Partial<CachedEntry>;
    if ((parsed.kind !== "raster" && parsed.kind !== "fallback") || typeof parsed.contentType !== "string" || typeof parsed.bodyBase64 !== "string" || typeof parsed.storedAt !== "number") {
      return null;
    }
    const ttl = parsed.kind === "raster" ? RASTER_TTL_MS : FALLBACK_TTL_MS;
    if (Date.now() - parsed.storedAt > ttl) return null;
    return parsed as CachedEntry;
  } catch {
    return null;
  }
}

async function writeCache(filePath: string, entry: CachedEntry): Promise<void> {
  try {
    await fs.mkdir(CACHE_DIR, { recursive: true });
    const tmp = `${filePath}.${process.pid}.${Date.now()}.tmp`;
    await fs.writeFile(tmp, JSON.stringify(entry), "utf8");
    await fs.rename(tmp, filePath);
  } catch {
    // Non-fatal: still serve the computed icon.
  }
}

function iconResponse(contentType: string, buf: Buffer): NextResponse {
  return new NextResponse(new Uint8Array(buf), {
    status: 200,
    headers: {
      "Content-Type": contentType,
      "Content-Length": String(buf.length),
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, max-age=86400, stale-while-revalidate=604800",
    },
  });
}

export const GET = route(async (request) => {
  const company = (request.nextUrl.searchParams.get("company") ?? "").trim().slice(0, 160);
  const rawUrl = (request.nextUrl.searchParams.get("url") ?? "").trim().slice(0, 1000);

  if (!company && !rawUrl) {
    return iconResponse("image/svg+xml", buildMonogramSvg("?"));
  }

  const filePath = cachePathFor(company, rawUrl);
  const cached = await readCache(filePath);
  if (cached) {
    return iconResponse(cached.contentType, Buffer.from(cached.bodyBase64, "base64"));
  }

  const domain = lookupKnownDomain(company) ?? domainFromUrl(rawUrl) ?? (await resolveDomainViaClearbit(company));
  if (domain) {
    const raster = await fetchRasterForDomain(domain);
    if (raster) {
      await writeCache(filePath, {
        kind: "raster",
        contentType: raster.contentType,
        bodyBase64: raster.buf.toString("base64"),
        storedAt: Date.now(),
      });
      return iconResponse(raster.contentType, raster.buf);
    }
  }

  const fallback = buildMonogramSvg(company || domain || "?");
  await writeCache(filePath, {
    kind: "fallback",
    contentType: "image/svg+xml",
    bodyBase64: fallback.toString("base64"),
    storedAt: Date.now(),
  });
  return iconResponse("image/svg+xml", fallback);
});
