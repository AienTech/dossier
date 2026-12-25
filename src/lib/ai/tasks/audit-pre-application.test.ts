import { describe, expect, it } from "vitest";

import { demoProfile } from "@/lib/demo-profile";

import { MockProvider } from "../providers/mock";
import { auditPreApplication, AUDIT_PRE_APPLICATION_VERSION } from "./audit-pre-application";

const mockAudit = {
  readinessLevel: "MODERATE" as const,
  executiveSummary: "Strong design fundamentals, but missing explicit B2B SaaS metrics.",
  weaknesses: [
    {
      area: "B2B SaaS Design Metrics",
      severity: "HIGH" as const,
      whyItCouldReject: "Role specifically seeks conversion and retention improvements.",
      howToFix: "Highlight checkout redesign conversion rate lift in your latest role.",
    },
  ],
  profileBulletUpgrades: [
    {
      currentFraming: "Redesigned checkout flow.",
      weakness: "No measurable business outcome.",
      upgradedFraming: "Redesigned B2B checkout flow, increasing completion rate by 18%.",
      tailoringInstruction: "Emphasize the 18% checkout conversion lift in the top role.",
    },
  ],
  missingKeywords: ["B2B SaaS", "Activation Rate", "Design Tokens"],
  coverLetterAndEmailStrategy: {
    objectionsToAddress: ["B2B enterprise workflow complexity"],
    keyProofPoints: ["Design system governance across 4 squads"],
    openingHookIdea: "Lead with how your design system cut developer handoff time in half.",
    emailPitchAdvice: "Keep to 3 sentences focusing on B2B conversion wins.",
  },
  actionPlanBeforeCreating: ["Add B2B metrics to tailoring note", "Mention Design Tokens"],
};

describe("auditPreApplication task", () => {
  it("audits profile against posting and returns structured readiness report", async () => {
    const provider = new MockProvider({ reply: () => mockAudit });
    const profile = demoProfile();

    const { data, promptVersion } = await auditPreApplication(
      provider,
      {
        title: "Senior Product Designer",
        company: "Ledgerly",
        location: "Amsterdam",
        posting: "Looking for a Senior Product Designer with B2B SaaS metrics and Design Tokens.",
        note: "Focus on fintech",
        profile,
      },
      { creativity: "BALANCED", strict: true, language: null },
    );

    expect(promptVersion).toBe(AUDIT_PRE_APPLICATION_VERSION);
    expect(data.readinessLevel).toBe("MODERATE");
    expect(data.weaknesses).toHaveLength(1);
    expect(data.profileBulletUpgrades).toHaveLength(1);
    expect(data.analyzedWith).toBe(AUDIT_PRE_APPLICATION_VERSION);
  });
});
