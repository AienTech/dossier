import { describe, expect, it, vi } from "vitest";
import { z } from "zod";

import type { PrismaClient } from "@/generated/prisma/client";
import { JobStatus } from "@/generated/prisma/enums";
import type { JobDefinition } from "@/lib/jobs/runner";

import { claimNextAgentJob, executeClaimedJob, recoverWorkerJobs } from "./worker-loop";

function mockDb(overrides: Record<string, unknown> = {}) {
  return {
    job: {
      findFirst: vi.fn(async () => null),
      findUnique: vi.fn(async () => ({ status: JobStatus.RUNNING })),
      updateMany: vi.fn(async () => ({ count: 1 })),
      ...overrides,
    },
  } as unknown as PrismaClient;
}

describe("agent worker-loop", () => {
  it("recovers interrupted RUNNING agent jobs on worker startup", async () => {
    const db = mockDb({ updateMany: vi.fn(async () => ({ count: 2 })) });
    const count = await recoverWorkerJobs(db);
    expect(count).toBe(2);
    expect(db.job.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          status: JobStatus.RUNNING,
          type: { in: ["agent-scan", "agent-draft"] },
        },
        data: expect.objectContaining({ status: JobStatus.FAILED }),
      }),
    );
  });

  it("claims the oldest QUEUED agent job atomically", async () => {
    const candidate = { id: "job-1", type: "agent-scan", input: { manual: true } };
    const db = mockDb({
      findFirst: vi.fn(async () => candidate),
      updateMany: vi.fn(async () => ({ count: 1 })),
    });

    const claimed = await claimNextAgentJob(db);
    expect(claimed).toEqual(candidate);
  });

  it("returns null if another worker already claimed the job", async () => {
    const candidate = { id: "job-1", type: "agent-scan", input: { manual: true } };
    const db = mockDb({
      findFirst: vi.fn(async () => candidate),
      updateMany: vi.fn(async () => ({ count: 0 })),
    });

    expect(await claimNextAgentJob(db)).toBeNull();
  });

  it("executes claimed job, updates steps, and saves DONE result", async () => {
    const db = mockDb();
    const def: JobDefinition<{ manual: boolean }, { ok: boolean }> = {
      type: "agent-scan",
      input: z.object({ manual: z.boolean() }),
      result: z.object({ ok: z.boolean() }),
      run: async ({ manual }, { step }) => {
        await step("Scanning");
        return { ok: manual };
      },
    };
    const definitions = new Map<string, JobDefinition<unknown, unknown>>([
      ["agent-scan", def as unknown as JobDefinition<unknown, unknown>],
    ]);

    await executeClaimedJob(db, { id: "job-1", type: "agent-scan", input: { manual: true } }, definitions);

    expect(db.job.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "job-1", status: JobStatus.RUNNING },
        data: { step: "Scanning" },
      }),
    );
    expect(db.job.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "job-1", status: JobStatus.RUNNING },
        data: expect.objectContaining({ status: JobStatus.DONE, result: { ok: true } }),
      }),
    );
  });
});
