import "server-only";

import { createHash } from "node:crypto";

import { companyKey } from "@/lib/dedupe";
import { linkKey } from "@/lib/job-search/search";
import { prisma } from "@/lib/prisma";
import { inBatches } from "@/lib/query-batches";

// Persistent 90-day notification fingerprint ledger shared by Dossier's Job Agent
// and daily follow-up checks. Guarantees overlapping portals, regional requisition
// clones, budget-overflow scans, and repeated daily checks do not announce the
// same job or quiet episode twice.

const NOTIFICATION_RETENTION_DAYS = 90;
const NOTIFICATION_MAX_POSTING_AGE_DAYS = 14;
const DAY_MS = 86_400_000;

const GENDER_TAGS = /\(\s*(?:[mwfdxhn]\s*[/|,]\s*){1,3}[mwfdxhn]\s*\)|\b(?:[mwfdxhn]\s*\/\s*){1,3}[mwfdxhn]\b|\(\s*all\s+genders?\s*\)|\(\s*gn\s*\)|\*\s*in\b/gi;
const MODE_OR_REGION = "(?:remote|hybrid|on-?site|in-?office|distributed|worldwide|global|anywhere|emea|amer|americas|apac|latam|eu|eea|na|all\\s+locations|multiple\\s+locations)";
const PAREN_LOCATION_OR_MODE = new RegExp(`\\(\\s*${MODE_OR_REGION}(?:[^)]*)\\)`, "gi");
const TRAILING_LOCATION_OR_MODE = new RegExp(`(?:\\s+[-–—/|]\\s*${MODE_OR_REGION}(?:\\s*[-–—/,]?\\s*${MODE_OR_REGION})*)+$`, "gi");

const sha256 = (value: string) => createHash("sha256").update(value).digest("hex");

/** Canonical URL key for notification dedupe, unifying Greenhouse board hosts. */
export function canonicalNotificationLinkKey(url: string): string {
  const trimmed = (url ?? "").trim();
  if (!trimmed) return "";
  try {
    const parsed = new URL(trimmed);
    if (parsed.hostname.toLowerCase() === "job-boards.greenhouse.io") {
      parsed.hostname = "boards.greenhouse.io";
    }
    return linkKey(parsed.toString());
  } catch {
    return "";
  }
}

/**
 * Role title normalized for cross-portal and multi-city dedupe: strips gender
 * tags, parenthetical/trailing location or work-mode tags, and punctuation,
 * while preserving all seniority/level tokens ("senior" !== "staff").
 */
export function canonicalRoleTitleKey(title: string): string {
  const cleaned = (title ?? "")
    .replace(GENDER_TAGS, " ")
    .replace(PAREN_LOCATION_OR_MODE, " ")
    .trim()
    .replace(TRAILING_LOCATION_OR_MODE, " ")
    .trim();
  return cleaned
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLocaleLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()
    .split(" ")
    .filter(Boolean)
    .map((word) => (word === "sr" ? "senior" : word))
    .join(" ");
}

/** Notification ledger keys for a posting: canonical URL + (company, role title). */
export function postingNotificationKeys(posting: { url: string; company: string; title: string }): string[] {
  const keys: string[] = [];
  const link = canonicalNotificationLinkKey(posting.url);
  if (link) keys.push(`url:${sha256(link)}`);
  const comp = companyKey(posting.company);
  const role = canonicalRoleTitleKey(posting.title);
  if (comp && role) keys.push(`role:${sha256(`${comp}::${role}`)}`);
  return keys;
}

function postedAtMs(raw: string | Date | null | undefined): number | null {
  if (!raw) return null;
  const ms = raw instanceof Date ? raw.getTime() : Date.parse(raw);
  return Number.isNaN(ms) ? null : ms;
}

async function readActiveSeenKeys(keys: readonly string[], cutoff: Date): Promise<Set<string>> {
  const unique = [...new Set(keys)];
  if (unique.length === 0) return new Set();
  const rows = await inBatches(unique, (batch) =>
    prisma.notificationSeen.findMany({
      where: { key: { in: batch }, notifiedAt: { gte: cutoff } },
      select: { key: true },
    }),
  );
  return new Set(rows.map((row) => row.key));
}

async function recordSeenKeys(keys: readonly string[], kind: string, now: Date, cutoff: Date): Promise<void> {
  const unique = [...new Set(keys)];
  if (unique.length === 0) return;
  await inBatches(unique, async (batch) => {
    await prisma.notificationSeen.deleteMany({ where: { key: { in: batch }, notifiedAt: { lt: cutoff } } });
    const existing = new Set(
      (await prisma.notificationSeen.findMany({ where: { key: { in: batch } }, select: { key: true } })).map((row) => row.key),
    );
    const fresh = batch.filter((key) => !existing.has(key));
    if (fresh.length > 0) {
      await prisma.notificationSeen.createMany({ data: fresh.map((key) => ({ key, kind, notifiedAt: now })) });
    }
    return [];
  });
}

/**
 * Claims unseen posting fingerprints within the retention window and returns
 * only fresh postings that have not been announced before. Postings older than
 * `maxAgeDays` are silently recorded so evergreen backlogs never trigger alerts.
 */
export async function claimUnseenPostings<T extends { url: string; company: string; title: string; postedAt?: string | Date | null }>(
  postings: readonly T[],
  { now = new Date(), retentionDays = NOTIFICATION_RETENTION_DAYS, maxAgeDays = NOTIFICATION_MAX_POSTING_AGE_DAYS }: { now?: Date; retentionDays?: number; maxAgeDays?: number } = {},
): Promise<T[]> {
  if (postings.length === 0) return [];
  const cutoff = new Date(now.getTime() - retentionDays * DAY_MS);
  const ageCutoffMs = now.getTime() - maxAgeDays * DAY_MS;
  const keyed = postings.map((posting) => ({ posting, keys: postingNotificationKeys(posting) }));
  const seen = await readActiveSeenKeys(
    keyed.flatMap((entry) => entry.keys),
    cutoff,
  );
  const toRecord: string[] = [];
  const freshToNotify: T[] = [];
  for (const { posting, keys } of keyed) {
    if (keys.some((key) => seen.has(key))) continue;
    for (const key of keys) {
      seen.add(key);
      toRecord.push(key);
    }
    const published = postedAtMs(posting.postedAt);
    if (published === null || published >= ageCutoffMs) {
      freshToNotify.push(posting);
    }
  }
  await recordSeenKeys(toRecord, "posting", now, cutoff);
  return freshToNotify;
}

const followupKey = (application: { id: string; status: string; updatedAt: Date }) =>
  `followup:${sha256(`${application.id}:${application.status}:${application.updatedAt.toISOString().slice(0, 10)}`)}`;

/**
 * Filters quiet applications to episodes not yet announced within the window.
 * Each quiet episode is keyed by application id, status, and last update day.
 */
export async function claimUnseenFollowups<T extends { application: { id: string; status: string; updatedAt: Date }; days: number }>(
  items: readonly T[],
  { now = new Date(), retentionDays = NOTIFICATION_RETENTION_DAYS }: { now?: Date; retentionDays?: number } = {},
): Promise<T[]> {
  if (items.length === 0) return [];
  const cutoff = new Date(now.getTime() - retentionDays * DAY_MS);
  const keyed = items.map((item) => ({ item, key: followupKey(item.application) }));
  const seen = await readActiveSeenKeys(
    keyed.map((entry) => entry.key),
    cutoff,
  );
  const toRecord: string[] = [];
  const unseen: T[] = [];
  for (const { item, key } of keyed) {
    if (seen.has(key)) continue;
    seen.add(key);
    toRecord.push(key);
    unseen.push(item);
  }
  await recordSeenKeys(toRecord, "followup", now, cutoff);
  return unseen;
}

/** Deletes notification ledger fingerprints older than the retention window. */
export async function pruneNotificationSeen(now = new Date(), retentionDays = NOTIFICATION_RETENTION_DAYS): Promise<void> {
  await prisma.notificationSeen.deleteMany({
    where: { notifiedAt: { lt: new Date(now.getTime() - retentionDays * DAY_MS) } },
  });
}
