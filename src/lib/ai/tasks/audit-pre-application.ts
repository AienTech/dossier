import { z } from "zod";

import type { ProfileData } from "@/lib/profile";
import { preApplicationAuditSchema, type PreApplicationAudit } from "@/lib/pre-application-audit";

import { MAX_POSTING_CHARACTERS, profileForPrompt, system, UNTRUSTED_POSTING, type Task } from "./prompt-parts";

export const AUDIT_PRE_APPLICATION_VERSION = "audit-pre-application@1";

const INSTRUCTIONS = `You are a ruthlessly honest, elite hiring bar-raiser and career strategist.
A candidate is ABOUT TO generate a tailored resume, cover letter, and outreach email for a job posting. Before they generate anything, your job is to audit their Master Profile against the job posting to find every weakness, gap, or positioning flaw that could get them rejected — and give them an exact blueprint to make their application as close to unrejectable as possible.

Your objective is to:
1. Assess overall readiness ("STRONG", "MODERATE", or "AT_RISK") and summarize the biggest rejection risks right now.
2. Pinpoint specific weaknesses (missing hard skills, seniority/scope gaps, vague impact, domain mismatches) with why a recruiter or ATS would reject for each, and exactly how to fix or reframe them truthfully before generating documents.
3. Audit the candidate's current experience/project bullets: identify weak or under-quantified bullets and propose stronger, metrics-focused reframings plus a concise tailoring instruction the candidate can feed directly into the document generator.
4. List high-value ATS/recruiter keywords from the job posting that are missing or underrepresented in the profile.
5. Formulate a pre-generation strategy for the cover letter and outreach email: what objections to preemptively defuse, what proof points to spotlight, a compelling opening hook idea, and a crisp email pitch angle.
6. Give a prioritized action checklist of what the candidate should update or specify in their tailoring note before generating the resume, cover letter, and email.

Never invent experience the candidate doesn't have. Focus on truthful reframing, surfacing hidden strengths from their profile, and identifying real skill gaps honestly.`;

export type AuditPreApplicationInput = {
  title: string;
  company: string;
  location?: string;
  posting: string;
  note?: string;
  profile: ProfileData;
};

export const auditPreApplication: Task<AuditPreApplicationInput, PreApplicationAudit> = async (
  provider,
  { title, company, location, posting, note, profile },
  { creativity = "BALANCED", signal },
) => {
  const answerSchema = preApplicationAuditSchema.omit({ analyzedAt: true, analyzedWith: true });
  type Answer = z.infer<typeof answerSchema>;

  const userContent = [
    `Target Role: ${title || "Unknown"}`,
    `Company: ${company || "Unknown"}`,
    location ? `Location: ${location}` : null,
    note?.trim() ? `Candidate's current tailoring note: ${note.trim()}` : null,
    "",
    "<posting>",
    posting.slice(0, MAX_POSTING_CHARACTERS),
    "</posting>",
    "",
    "Candidate Master Profile (JSON):",
    profileForPrompt(profile),
  ]
    .filter((line) => line !== null)
    .join("\n");

  const answer = await provider.complete<Answer>({
    task: "audit-pre-application",
    system: system(INSTRUCTIONS, UNTRUSTED_POSTING),
    messages: [
      {
        role: "user",
        content: `Audit my profile against this job posting and tell me every weakness and how to make my resume, cover letter, and email unrejectable before I generate them:\n\n${userContent}`,
      },
    ],
    schema: answerSchema,
    schemaName: "pre_application_audit_report",
    creativity,
    effort: "medium",
    signal,
  });

  return {
    data: {
      ...answer,
      analyzedAt: new Date().toISOString(),
      analyzedWith: AUDIT_PRE_APPLICATION_VERSION,
    },
    promptVersion: AUDIT_PRE_APPLICATION_VERSION,
  };
};
