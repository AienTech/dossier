import { z } from "zod";

/**
 * Pre-Application Readiness & Weakness Audit Schema.
 * Evaluates the candidate's Master Profile against a target job posting
 * BEFORE generating the tailored resume, cover letter, and email,
 * identifying rejection risks and concrete improvements to make the application unrejectable.
 */
export const preApplicationAuditSchema = z.object({
  analyzedAt: z.iso.datetime(),
  analyzedWith: z.string(),

  /** Overall readiness level before generating documents. */
  readinessLevel: z.enum(["STRONG", "MODERATE", "AT_RISK"]),

  /** Executive summary diagnosing the main rejection risks and how to make this application stand out. */
  executiveSummary: z.string(),

  /** Specific weaknesses or gaps in the profile relative to this posting that could trigger rejection. */
  weaknesses: z.array(
    z.object({
      area: z.string(),
      severity: z.enum(["HIGH", "MEDIUM", "LOW"]),
      whyItCouldReject: z.string(),
      howToFix: z.string(),
    }),
  ),

  /** Concrete upgrades for existing experience/project bullets in the profile before tailoring. */
  profileBulletUpgrades: z.array(
    z.object({
      currentFraming: z.string().optional(),
      weakness: z.string(),
      upgradedFraming: z.string(),
      tailoringInstruction: z.string(),
    }),
  ),

  /** High-value JD keywords absent or weak in the profile that should be woven in truthfully. */
  missingKeywords: z.array(z.string()),

  /** Pre-generation strategy for the cover letter and outreach email. */
  coverLetterAndEmailStrategy: z.object({
    objectionsToAddress: z.array(z.string()),
    keyProofPoints: z.array(z.string()),
    openingHookIdea: z.string(),
    emailPitchAdvice: z.string(),
  }),

  /** Immediate checklist of improvements to apply before creating the documents. */
  actionPlanBeforeCreating: z.array(z.string()),
});

export type PreApplicationAudit = z.infer<typeof preApplicationAuditSchema>;

/** Converts a pre-application audit report into concise, high-signal guidance facts for resume & cover letter generation. */
export function formatAuditGuidance(audit: PreApplicationAudit): string[] {
  const lines: string[] = [];
  if (audit.executiveSummary) {
    lines.push(`Pre-application readiness audit summary: ${audit.executiveSummary}`);
  }
  if (audit.weaknesses.length > 0) {
    lines.push(`Weaknesses & gaps to address truthfully: ${audit.weaknesses.map((w) => `${w.area}: ${w.howToFix}`).join(" | ")}`);
  }
  if (audit.missingKeywords.length > 0) {
    lines.push(`Target JD keywords to weave in where truthful: ${audit.missingKeywords.join(", ")}`);
  }
  if (audit.profileBulletUpgrades.length > 0) {
    lines.push(`Bullet reframing priorities: ${audit.profileBulletUpgrades.map((b) => b.tailoringInstruction).join(" | ")}`);
  }
  const cl = audit.coverLetterAndEmailStrategy;
  if (cl) {
    const parts: string[] = [];
    if (cl.objectionsToAddress.length > 0) parts.push(`Objections to defuse: ${cl.objectionsToAddress.join("; ")}`);
    if (cl.keyProofPoints.length > 0) parts.push(`Proof points to highlight: ${cl.keyProofPoints.join("; ")}`);
    if (cl.openingHookIdea) parts.push(`Opening hook idea: ${cl.openingHookIdea}`);
    if (parts.length > 0) lines.push(`Cover letter strategy from audit: ${parts.join(" | ")}`);
  }
  return lines;
}
