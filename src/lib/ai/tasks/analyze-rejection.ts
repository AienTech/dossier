import { z } from "zod";

import { rejectionAnalysisSchema, type RejectionAnalysis } from "@/lib/rejection-analysis";

import { system, UNTRUSTED_POSTING, type Task } from "./prompt-parts";

export const ANALYZE_REJECTION_VERSION = "analyze-rejection@1";

const INSTRUCTIONS = `You are an elite talent acquisition director, executive recruiter, and career strategist.
You are conducting a thorough, empathetic, and actionable post-mortem autopsy on a job application that was rejected.

Your objective is to:
1. Objectively evaluate why this candidate was likely screened out or passed over by comparing the job posting against the exact resume and cover letter they submitted.
2. Identify high-impact gaps: missing hard skills, insufficient depth in key tools, scope/scale of experience, seniority mismatches, or poor ATS keyword alignment.
3. Review the candidate's tailored resume: pinpoint weak or vague bullet points, and provide improved, metrics-driven rewrites that demonstrate impact and integrate missing keywords.
4. Review the candidate's cover letter: evaluate narrative hook, value proposition, alignment with the company's specific mission, and areas that felt boilerplate or unconvincing.
5. Provide actionable improvements for new applications: high-leverage takeaways, suggested portfolio projects or certifications to close gaps, and immediate steps for future applications.

Be candid and incisive yet constructive. Avoid generic career platitudes. Focus directly on this job's requirements and the submitted documents.`;

export type AnalyzeRejectionInput = {
  role: string;
  company: string;
  location?: string;
  postingText: string;
  resume: {
    summary?: string;
    skills?: string;
    experience: { role: string; company?: string; bullets: string[] }[];
    projects: { name: string; bullets: string[] }[];
    education: { degree: string; school?: string; notes?: string }[];
    rawText?: string;
  };
  letterParagraphs?: string[];
  candidateSkills?: string[];
  candidateFacts?: string[];
};

export const analyzeRejection: Task<AnalyzeRejectionInput, RejectionAnalysis> = async (
  provider,
  { role, company, location, postingText, resume, letterParagraphs = [], candidateSkills = [], candidateFacts = [] },
  { creativity = "BALANCED", signal },
) => {
  const userContent = JSON.stringify(
    {
      targetJob: {
        role,
        company,
        location,
        description: postingText.slice(0, 15_000),
      },
      submittedResume: {
        summary: resume.summary,
        skills: resume.skills,
        experience: resume.experience,
        projects: resume.projects,
        education: resume.education,
      },
      submittedCoverLetter: letterParagraphs,
      candidateBroaderContext: {
        allKnownSkills: candidateSkills,
        factsAboutMe: candidateFacts,
      },
    },
    null,
    2,
  );

  const answerSchema = rejectionAnalysisSchema.omit({ analyzedAt: true, analyzedWith: true });
  type Answer = z.infer<typeof answerSchema>;

  const answer = await provider.complete<Answer>({
    task: "analyze-rejection",
    system: system(INSTRUCTIONS, UNTRUSTED_POSTING),
    messages: [
      {
        role: "user",
        content: `Please analyze this rejected application and generate a comprehensive post-mortem report:\n\n${userContent}`,
      },
    ],
    schema: answerSchema,
    schemaName: "rejection_analysis_report",
    creativity,
    effort: "medium",
    signal,
  });

  const report: RejectionAnalysis = {
    ...answer,
    analyzedAt: new Date().toISOString(),
    analyzedWith: ANALYZE_REJECTION_VERSION,
  };

  return {
    data: report,
    promptVersion: ANALYZE_REJECTION_VERSION,
  };
};
