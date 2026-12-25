import { describe, expect, it } from "vitest";

import { MockProvider } from "../providers/mock";
import { analyzeRejection, ANALYZE_REJECTION_VERSION } from "./analyze-rejection";

const mockReportData = {
  executiveSummary: "Missing required distributed systems scale in Go.",
  likelihoodFactors: [
    {
      factor: "Scale and volume experience missing",
      impact: "HIGH" as const,
      explanation: "Posting specifically sought 100k+ rps systems.",
    },
  ],
  requirementGaps: [
    {
      requirement: "High throughput Go",
      status: "UNDEREMPHASIZED" as const,
      gapDetails: "Resume did not list performance benchmarks.",
      recommendation: "Quantify latency and queries per second.",
    },
  ],
  resumeCritique: {
    overallFeedback: "Clear history but lacked scale metrics.",
    bulletImprovements: [
      {
        originalBullet: "Built APIs",
        critique: "Too vague",
        improvedBullet: "Architected low-latency APIs serving 50M requests daily",
        reason: "Adds metrics",
      },
    ],
    missingKeywords: ["Distributed Systems", "Kafka", "RPS"],
  },
  coverLetterCritique: {
    overallFeedback: "Good narrative",
    strengths: ["Clear voice"],
    weaknesses: ["No mention of their tech stack"],
    actionableAdvice: "Reference their open architecture blog post",
  },
  futureApplicationsAdvice: {
    keyTakeaways: ["Include scale numbers in every engineering bullet"],
    skillsToAcquireOrEmphasize: ["Kafka streaming"],
    portfolioOrProjectSuggestions: ["Benchmark demo with k6"],
    nextSteps: ["Update master resume with scale stats"],
  },
};

describe("analyzeRejection task", () => {
  it("completes rejection analysis through AI provider and returns report with version", async () => {
    const provider = new MockProvider({ reply: () => mockReportData });
    const { data, promptVersion } = await analyzeRejection(
      provider,
      {
        role: "Staff Backend Engineer",
        company: "Stripe",
        postingText: "Looking for Staff Engineer with high scale Go and Kafka experience.",
        resume: {
          summary: "Experienced backend developer",
          skills: "Go, PostgreSQL",
          experience: [{ role: "Backend Engineer", bullets: ["Built APIs"] }],
          projects: [],
          education: [],
        },
        letterParagraphs: ["I am excited to apply for this role."],
      },
      { creativity: "BALANCED", strict: true, language: null },
    );

    expect(promptVersion).toBe(ANALYZE_REJECTION_VERSION);
    expect(data.executiveSummary).toBe(mockReportData.executiveSummary);
    expect(data.likelihoodFactors).toHaveLength(1);
    expect(data.resumeCritique.bulletImprovements).toHaveLength(1);
    expect(data.analyzedWith).toBe(ANALYZE_REJECTION_VERSION);
    expect(typeof data.analyzedAt).toBe("string");
  });
});
