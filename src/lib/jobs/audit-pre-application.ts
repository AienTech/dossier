import "server-only";

import { z } from "zod";

import { AiProvider } from "@/generated/prisma/enums";
import { getAiProvider } from "@/lib/ai";
import { loadTaskOptions } from "@/lib/ai/task-options";
import { auditPreApplication } from "@/lib/ai/tasks";
import { preApplicationAuditSchema } from "@/lib/pre-application-audit";
import { loadProfile } from "@/lib/profile-data";

import { defineJob } from "./runner";

/**
 * Pre-Application Audit Job:
 * Evaluates the candidate's Master Profile against a pasted job posting
 * BEFORE generating the resume, cover letter, and email, returning a
 * structured weakness & improvement report.
 */
export const auditPreApplicationJob = defineJob({
  type: "audit-pre-application",
  input: z.object({
    posting: z.string().trim().min(1).max(100_000),
    title: z.string().max(300),
    company: z.string().max(200),
    location: z.string().max(200).optional(),
    note: z.string().max(2000).optional(),
    provider: z.enum(AiProvider).nullable().optional(),
    model: z.string().nullable().optional(),
  }),
  result: preApplicationAuditSchema,
  async run({ posting, title, company, location, note, provider: providerOverride, model: modelOverride }, { step, signal }) {
    await step("Reading your profile and the job posting");
    const [profile, aiProvider, taskOptions] = await Promise.all([
      loadProfile(),
      getAiProvider(providerOverride, modelOverride),
      loadTaskOptions(),
    ]);

    await step("Auditing weaknesses and rejection risks");
    const { data } = await auditPreApplication(
      aiProvider,
      { title, company, location, posting, note, profile },
      { ...taskOptions, signal },
    );

    return data;
  },
});
