import "server-only";

import { checkEnvOnStartup } from "@/lib/env";
import type { JobDefinition } from "@/lib/jobs/runner";
import { prisma } from "@/lib/prisma";

import { agentDraftJob } from "./draft";
import { agentScanJob } from "./jobs";
import { claimNextAgentJob, executeClaimedJob, recoverWorkerJobs } from "./worker-loop";

const POLL_MS = 1_500;

const definitions = new Map<string, JobDefinition<unknown, unknown>>([
  [agentScanJob.type, agentScanJob as unknown as JobDefinition<unknown, unknown>],
  [agentDraftJob.type, agentDraftJob as unknown as JobDefinition<unknown, unknown>],
]);

async function sleep(ms: number, signal: AbortSignal): Promise<void> {
  if (signal.aborted) return;
  await new Promise<void>((resolve) => {
    const timer = setTimeout(resolve, ms);
    signal.addEventListener("abort", () => {
      clearTimeout(timer);
      resolve();
    }, { once: true });
  });
}

async function main(): Promise<void> {
  checkEnvOnStartup();
  const stop = new AbortController();
  for (const sig of ["SIGINT", "SIGTERM"] as const) {
    process.on(sig, () => {
      console.log(`[agent-worker] Received ${sig}, shutting down...`);
      stop.abort();
    });
  }

  const recovered = await recoverWorkerJobs(prisma);
  if (recovered > 0) {
    console.log(`[agent-worker] Recovered ${recovered} interrupted agent job(s).`);
  }
  console.log("[agent-worker] Ready and watching for queued agent jobs.");

  while (!stop.signal.aborted) {
    try {
      const job = await claimNextAgentJob(prisma);
      if (job) {
        console.log(`[agent-worker] Claimed ${job.type} (${job.id}).`);
        await executeClaimedJob(prisma, job, definitions);
        console.log(`[agent-worker] Finished ${job.type} (${job.id}).`);
        continue;
      }
    } catch (error) {
      console.error("[agent-worker] Poll error:", error);
    }
    await sleep(POLL_MS, stop.signal);
  }

  await prisma.$disconnect();
}

void main();
