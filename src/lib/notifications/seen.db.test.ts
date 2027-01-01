import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

import { createTestClient, resetDatabase } from "@/test/db";

const db = vi.hoisted(() => ({ client: undefined as ReturnType<typeof createTestClient> | undefined }));
vi.mock("@/lib/prisma", async () => {
  const { createTestClient } = await import("@/test/db");
  db.client = createTestClient();
  return { prisma: db.client };
});

const { claimUnseenFollowups, claimUnseenPostings, postingNotificationKeys, pruneNotificationSeen } = await import("./seen");

const prisma = () => db.client!;
const now = new Date("2026-12-30T12:00:00Z");

beforeEach(async () => {
  await resetDatabase(prisma());
});
afterAll(() => prisma().$disconnect());

describe("NotificationSeen ledger", () => {
  it("suppresses repeats by canonical URL or (company, canonicalRoleTitle) across regions within 90 days", async () => {
    const firstBatch = await claimUnseenPostings(
      [
        {
          url: "https://job-boards.greenhouse.io/northwind/jobs/101?gh_src=feed",
          company: "Northwind Inc.",
          title: "Senior Solutions Architect (Remote - EMEA)",
          postedAt: "2026-12-28T00:00:00Z",
        },
        {
          url: "https://boards.greenhouse.io/northwind/jobs/102",
          company: "Northwind",
          title: "Sr. Solutions Architect (m/f/d) - Hybrid",
          postedAt: "2026-12-29T00:00:00Z",
        },
        {
          url: "https://boards.greenhouse.io/northwind/jobs/103",
          company: "Northwind",
          title: "Solutions Architect",
          postedAt: "2026-12-29T00:00:00Z",
        },
      ],
      { now },
    );
    expect(firstBatch.map((p) => p.title)).toEqual([
      "Senior Solutions Architect (Remote - EMEA)",
      "Solutions Architect",
    ]);

    const secondBatch = await claimUnseenPostings(
      [
        {
          url: "https://boards.greenhouse.io/northwind/jobs/101",
          company: "Northwind",
          title: "Senior Solutions Architect",
          postedAt: "2026-12-30T00:00:00Z",
        },
        {
          url: "https://boards.greenhouse.io/other/jobs/999",
          company: "Other Co",
          title: "Staff Platform Engineer",
          postedAt: "2026-12-30T00:00:00Z",
        },
      ],
      { now },
    );
    expect(secondBatch.map((p) => p.company)).toEqual(["Other Co"]);
  });

  it("silently records postings older than 14 days without notifying them", async () => {
    const oldPosting = {
      url: "https://boards.greenhouse.io/acme/jobs/1234",
      company: "Acme",
      title: "Engineering Manager",
      postedAt: "2026-12-01T00:00:00Z",
    };
    expect(await claimUnseenPostings([oldPosting], { now })).toEqual([]);
    const keys = postingNotificationKeys(oldPosting);
    expect(await prisma().notificationSeen.count({ where: { key: { in: keys } } })).toBe(2);

    // Even if reposted with a fresh timestamp while inside the 90-day window, it stays suppressed.
    expect(await claimUnseenPostings([{ ...oldPosting, postedAt: "2026-12-30T00:00:00Z" }], { now })).toEqual([]);
  });

  it("re-admits postings once the 90-day retention window expires and prunes expired rows", async () => {
    const posting = {
      url: "https://boards.greenhouse.io/acme/jobs/50",
      company: "Acme",
      title: "Principal Backend Engineer",
      postedAt: "2026-12-29T00:00:00Z",
    };
    const oldNow = new Date(now.getTime() - 95 * 86_400_000);
    expect(await claimUnseenPostings([{ ...posting, postedAt: oldNow.toISOString() }], { now: oldNow })).toHaveLength(1);
    expect(await claimUnseenPostings([posting], { now })).toHaveLength(1);

    await prisma().notificationSeen.create({ data: { key: "expired-key", kind: "posting", notifiedAt: oldNow } });
    await pruneNotificationSeen(now);
    expect(await prisma().notificationSeen.findUnique({ where: { key: "expired-key" } })).toBeNull();
  });

  it("deduplicates follow-up episodes by application id, status, and update day", async () => {
    const app = { id: "app1", status: "SENT", updatedAt: new Date("2026-12-10T09:00:00Z") };
    expect(await claimUnseenFollowups([{ application: app, days: 20 }], { now })).toHaveLength(1);
    expect(await claimUnseenFollowups([{ application: app, days: 21 }], { now })).toHaveLength(0);
    expect(await claimUnseenFollowups([{ application: { ...app, status: "SCREENING" }, days: 10 }], { now })).toHaveLength(1);
    expect(await claimUnseenFollowups([{ application: { ...app, updatedAt: new Date("2026-12-15T09:00:00Z") }, days: 15 }], { now })).toHaveLength(1);
  });
});
