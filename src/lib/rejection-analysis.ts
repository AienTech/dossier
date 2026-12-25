import { z } from "zod";

import type { Unit } from "@/lib/application-data";

/**
 * Rejection Analysis and Post-Mortem Report Schema.
 * Analyzes the job description against the submitted resume and cover letter
 * to diagnose reasons for rejection and formulate concrete improvements for future applications.
 */
export const rejectionAnalysisSchema = z.object({
  analyzedAt: z.iso.datetime(),
  analyzedWith: z.string(),

  /** Executive summary diagnosing why this application likely didn't advance and overarching strategic learnings. */
  executiveSummary: z.string(),

  /** Core factors and their estimated impact on rejection. */
  likelihoodFactors: z.array(
    z.object({
      factor: z.string(),
      impact: z.enum(["HIGH", "MEDIUM", "LOW"]),
      explanation: z.string(),
    }),
  ),

  /** Key requirements from the JD compared against evidence in the candidate's submitted materials. */
  requirementGaps: z.array(
    z.object({
      requirement: z.string(),
      status: z.enum(["MISSING", "UNDEREMPHASIZED", "MATCHED"]),
      gapDetails: z.string(),
      recommendation: z.string(),
    }),
  ),

  /** Granular analysis and improvements for the resume. */
  resumeCritique: z.object({
    overallFeedback: z.string(),
    bulletImprovements: z.array(
      z.object({
        originalBullet: z.string().optional(),
        critique: z.string(),
        improvedBullet: z.string(),
        reason: z.string(),
      }),
    ),
    missingKeywords: z.array(z.string()),
    formattingOrLayoutAdvice: z.string().optional(),
  }),

  /** Analysis and improvements for the cover letter. */
  coverLetterCritique: z.object({
    overallFeedback: z.string(),
    strengths: z.array(z.string()),
    weaknesses: z.array(z.string()),
    actionableAdvice: z.string(),
  }),

  /** High-leverage takeaways and improvements to carry forward into new applications and profile updates. */
  futureApplicationsAdvice: z.object({
    keyTakeaways: z.array(z.string()),
    skillsToAcquireOrEmphasize: z.array(z.string()),
    portfolioOrProjectSuggestions: z.array(z.string()),
    nextSteps: z.array(z.string()),
  }),
});

export type RejectionAnalysis = z.infer<typeof rejectionAnalysisSchema>;

/** Extracts structured textual sections from tailored resume units for analysis. */
export function extractResumeText(units: Unit[]) {
  const findUnit = (id: string) => units.find((u) => u.id === id)?.text;

  const summary = findUnit("summary");
  const skills = findUnit("skills");

  const experience: { role: string; company: string; bullets: string[] }[] = [];
  const projects: { name: string; bullets: string[] }[] = [];
  const education: { degree: string; school: string; notes?: string }[] = [];

  for (const unit of units) {
    if (unit.id.startsWith("experience:")) {
      const parts = unit.id.split(":");
      const id = parts[1] ?? "";
      const bullets = unit.text.split("\n").map((b) => b.trim()).filter(Boolean);
      experience.push({ role: id, company: "", bullets });
    } else if (unit.id.startsWith("project:")) {
      const parts = unit.id.split(":");
      const id = parts[1] ?? "";
      const bullets = unit.text.split("\n").map((b) => b.trim()).filter(Boolean);
      projects.push({ name: id, bullets });
    } else if (unit.id.startsWith("education:")) {
      const parts = unit.id.split(":");
      const id = parts[1] ?? "";
      education.push({ degree: id, school: "", notes: unit.text });
    }
  }

  return {
    summary,
    skills,
    experience,
    projects,
    education,
    rawText: units.map((u) => `${u.id}:\n${u.text}`).join("\n\n"),
  };
}

/** Extracts cover letter paragraphs from tailored cover letter units. */
export function extractCoverLetterParagraphs(units: Unit[]): string[] {
  return units.map((u) => u.text.trim()).filter(Boolean);
}
