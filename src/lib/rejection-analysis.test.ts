import { describe, expect, it } from "vitest";

import { extractCoverLetterParagraphs, extractResumeText, rejectionAnalysisSchema } from "./rejection-analysis";

describe("rejection-analysis", () => {
  it("validates a valid rejection analysis object", () => {
    const sample = {
      analyzedAt: new Date().toISOString(),
      analyzedWith: "analyze-rejection@1",
      executiveSummary: "The application had strong fundamentals but missed explicit Kubernetes and Go experience.",
      likelihoodFactors: [
        {
          factor: "Missing production Kubernetes experience",
          impact: "HIGH" as const,
          explanation: "The role required managing large-scale k8s clusters in production.",
        },
      ],
      requirementGaps: [
        {
          requirement: "5+ years backend Go microservices",
          status: "UNDEREMPHASIZED" as const,
          gapDetails: "Resume only mentioned Go once in skills list without metrics.",
          recommendation: "Rewrite bullet in latest role to emphasize Go service throughput.",
        },
      ],
      resumeCritique: {
        overallFeedback: "Solid experience framing, but lacking quantitative metrics on performance.",
        bulletImprovements: [
          {
            originalBullet: "Worked on APIs for customer portal.",
            critique: "Vague, lacks scale, tech stack, and measurable impact.",
            improvedBullet: "Architected 12 high-throughput Go microservices supporting 250k daily active users.",
            reason: "Showcases Go, volume, and leadership.",
          },
        ],
        missingKeywords: ["Kubernetes", "gRPC", "Prometheus"],
        formattingOrLayoutAdvice: "Move Technical Skills section higher up.",
      },
      coverLetterCritique: {
        overallFeedback: "Well written, but generic opening.",
        strengths: ["Clear enthusiasm for developer tooling."],
        weaknesses: ["Did not mention company's open-source contributions."],
        actionableAdvice: "Hook the reader in paragraph 1 with a concrete project using their tech.",
      },
      futureApplicationsAdvice: {
        keyTakeaways: ["Always quantify impact in microservice roles."],
        skillsToAcquireOrEmphasize: ["Kubernetes certification or hands-on cluster management."],
        portfolioOrProjectSuggestions: ["Deploy a sample distributed worker pool on Minikube."],
        nextSteps: ["Update master profile skills and facts."],
      },
    };

    const parsed = rejectionAnalysisSchema.safeParse(sample);
    expect(parsed.success).toBe(true);
  });

  it("extracts text from units correctly", () => {
    const resumeUnits = [
      { id: "summary", label: "Summary", text: "Senior Software Engineer" },
      { id: "experience:exp1", label: "Experience", text: "Bullet 1\nBullet 2" },
      { id: "skills", label: "Skills", text: "TypeScript, Python" },
    ];
    const extracted = extractResumeText(resumeUnits);
    expect(extracted.summary).toBe("Senior Software Engineer");
    expect(extracted.skills).toBe("TypeScript, Python");
    expect(extracted.experience).toHaveLength(1);
    expect(extracted.experience[0]?.bullets).toEqual(["Bullet 1", "Bullet 2"]);

    const letterUnits = [
      { id: "para:1", label: "Salutation", text: "Dear Hiring Team," },
      { id: "para:2", label: "Body", text: "I am excited to apply..." },
    ];
    const paras = extractCoverLetterParagraphs(letterUnits);
    expect(paras).toEqual(["Dear Hiring Team,", "I am excited to apply..."]);
  });
});
