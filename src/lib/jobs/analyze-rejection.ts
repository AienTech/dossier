import "server-only";

import { z } from "zod";

import { AiProvider, DocumentKind } from "@/generated/prisma/enums";
import { getAiProvider } from "@/lib/ai";
import { AiError } from "@/lib/ai/errors";
import { loadTaskOptions } from "@/lib/ai/task-options";
import { analyzeRejection } from "@/lib/ai/tasks";
import { unitsSchema } from "@/lib/application-data";
import { prisma } from "@/lib/prisma";
import { loadProfile } from "@/lib/profile-data";
import { extractCoverLetterParagraphs, extractResumeText, rejectionAnalysisSchema } from "@/lib/rejection-analysis";

import { defineJob } from "./runner";

/** The key for analyzing an application's rejection, to find running jobs or prevent duplicate runs. */
export const analyzeRejectionJobKey = (applicationId: string) => `analyze-rejection:${applicationId}`;

/**
 * Rejection Analysis Job:
 * Evaluates a rejected application by comparing the job posting description
 * with the submitted tailored resume and cover letter to diagnose rejection
 * reasons and generate actionable improvements for future applications.
 */
export const analyzeRejectionJob = defineJob({
  type: "analyze-rejection",
  input: z.object({
    applicationId: z.string().min(1),
    provider: z.enum(AiProvider).nullable().optional(),
    model: z.string().nullable().optional(),
  }),
  result: rejectionAnalysisSchema,
  async run({ applicationId, provider: providerOverride, model: modelOverride }, { step, signal }) {
    await step("Reading application and job posting");

    const application = await prisma.application.findUniqueOrThrow({
      where: { id: applicationId },
      include: {
        documents: {
          select: { kind: true, units: true },
        },
        facts: {
          select: { text: true },
        },
        posting: {
          select: { description: true },
        },
      },
    });

    const postingText = application.postingText.trim() || application.posting?.description?.trim() || "";
    if (!postingText) {
      throw AiError.config("This application has no job description to analyze. Add the job posting text first.");
    }

    const resumeDoc = application.documents.find((d) => d.kind === DocumentKind.RESUME);
    const letterDoc = application.documents.find((d) => d.kind === DocumentKind.COVER_LETTER);

    const resumeUnitsParsed = unitsSchema.safeParse(resumeDoc?.units);
    const letterUnitsParsed = unitsSchema.safeParse(letterDoc?.units);

    const resumeUnits = resumeUnitsParsed.success ? resumeUnitsParsed.data : [];
    const letterUnits = letterUnitsParsed.success ? letterUnitsParsed.data : [];

    const resumeData = extractResumeText(resumeUnits);
    const letterParagraphs = extractCoverLetterParagraphs(letterUnits);

    const [fullProfile, aiProvider, taskOptions] = await Promise.all([
      loadProfile(),
      getAiProvider(providerOverride, modelOverride),
      loadTaskOptions(),
    ]);

    await step("Analyzing rejection reasons and skill gaps");

    const { data: report } = await analyzeRejection(
      aiProvider,
      {
        role: application.role || application.title,
        company: application.company,
        location: application.location,
        postingText,
        resume: resumeData,
        letterParagraphs,
        candidateSkills: fullProfile.skills.map((s) => s.name),
        candidateFacts: application.facts.map((f) => f.text),
      },
      {
        ...taskOptions,
        signal,
      },
    );

    await step("Saving rejection report");

    await prisma.application.update({
      where: { id: applicationId },
      data: {
        rejectionAnalysis: report,
      },
    });

    return report;
  },
});
