import "server-only";

import type { Prisma, PrismaClient } from "@/generated/prisma/client";
import { JobStatus } from "@/generated/prisma/enums";
import { AiError } from "@/lib/ai/errors";
import type { JobDefinition } from "@/lib/jobs/runner";
import { EXTERNAL_AGENT_JOB_TYPES, JOB_MESSAGES } from "@/lib/jobs/runner";
import { logServerError, logServerWarning } from "@/lib/log";
import { withoutNul } from "@/lib/without-nul";

export type ClaimedJob = {
  id: string;
  type: string;
  input: unknown;
};

/** Marks any agent jobs left RUNNING by a previous crashed worker as FAILED. */
export async function recoverWorkerJobs(db: PrismaClient): Promise<number> {
  const { count } = await db.job.updateMany({
    where: {
      status: JobStatus.RUNNING,
      type: { in: [...EXTERNAL_AGENT_JOB_TYPES] },
    },
    data: {
      status: JobStatus.FAILED,
      error: JOB_MESSAGES.interrupted,
      finishedAt: new Date(),
    },
  });
  return count;
}

/** Atomically claims the oldest QUEUED agent job for execution. */
export async function claimNextAgentJob(db: PrismaClient): Promise<ClaimedJob | null> {
  const candidate = await db.job.findFirst({
    where: {
      status: JobStatus.QUEUED,
      type: { in: [...EXTERNAL_AGENT_JOB_TYPES] },
    },
    orderBy: { createdAt: "asc" },
    select: { id: true, type: true, input: true },
  });
  if (!candidate) return null;

  const { count } = await db.job.updateMany({
    where: { id: candidate.id, status: JobStatus.QUEUED },
    data: { status: JobStatus.RUNNING, startedAt: new Date() },
  });
  if (count === 0) return null;

  return candidate;
}

/** Executes a claimed agent job to completion, updating step/status/result in Postgres. */
export async function executeClaimedJob(
  db: PrismaClient,
  job: ClaimedJob,
  definitions: Map<string, JobDefinition<unknown, unknown>>,
): Promise<void> {
  const controller = new AbortController();
  const cancelPoll = setInterval(() => {
    void db.job
      .findUnique({ where: { id: job.id }, select: { status: true } })
      .then((row) => {
        if (!row || row.status !== JobStatus.RUNNING) controller.abort();
      })
      .catch(() => {});
  }, 2_000);

  try {
    const definition = definitions.get(job.type);
    if (!definition) throw new Error(`No job type "${job.type}" is defined.`);

    const result = await definition.run(definition.input.parse(job.input), {
      id: job.id,
      signal: controller.signal,
      step: async (name) => {
        const { count } = await db.job.updateMany({
          where: { id: job.id, status: JobStatus.RUNNING },
          data: { step: name },
        });
        if (count === 0) controller.abort();
      },
    });

    await db.job.updateMany({
      where: { id: job.id, status: JobStatus.RUNNING },
      data: {
        status: JobStatus.DONE,
        result: definition.result.parse(withoutNul(result)) as Prisma.InputJsonValue,
        finishedAt: new Date(),
      },
    });
  } catch (error) {
    const message = controller.signal.aborted
      ? JOB_MESSAGES.cancelled
      : error instanceof AiError
        ? error.message
        : JOB_MESSAGES.failed;
    if (!(error instanceof AiError) && !controller.signal.aborted) logServerError(`agent-worker job ${job.id}`, error);
    if (error instanceof AiError && !controller.signal.aborted) {
      logServerWarning(`agent-worker job ${job.id}`, `${job.type} failed: AI ${error.kind}${error.detail ? ` (${error.detail})` : ""}`);
    }
    await db.job
      .updateMany({
        where: { id: job.id, status: JobStatus.RUNNING },
        data: { status: JobStatus.FAILED, error: message, finishedAt: new Date() },
      })
      .catch((cause: unknown) => logServerError(`agent-worker job ${job.id}`, cause));
  } finally {
    clearInterval(cancelPoll);
  }
}
