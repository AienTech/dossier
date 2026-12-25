import { describe, expect, it, vi } from "vitest";

import { analyzeRejectionJob } from "./analyze-rejection";

const mockReport = {
  executiveSummary: "Strong background, but lacked production Go scale.",
  likelihoodFactors: [
    {
      factor: "Go scale",
      impact: "HIGH" as const,
      explanation: "Did not meet 10k rps requirement",
    },
  ],
  requirementGaps: [
    {
      requirement: "High throughput Go",
      status: "UNDEREMPHASIZED" as const,
      gapDetails: "Missing benchmarks",
      recommendation: "Highlight rps metrics",
    },
  ],
  resumeCritique: {
    overallFeedback: "Solid experience",
    bulletImprovements: [
      {
        originalBullet: "Built APIs",
        critique: "Too brief",
        improvedBullet: "Engineered scalable Go microservices",
        reason: "Shows tech and scale",
      },
    ],
    missingKeywords: ["Go", "Kafka"],
  },
  coverLetterCritique: {
    overallFeedback: "Clear",
    strengths: ["Engaging hook"],
    weaknesses: ["Short"],
    actionableAdvice: "Add concrete achievements",
  },
  futureApplicationsAdvice: {
    keyTakeaways: ["Quantify scale in bullets"],
    skillsToAcquireOrEmphasize: ["Kafka"],
    portfolioOrProjectSuggestions: ["Benchmark project"],
    nextSteps: ["Update profile"],
  },
};

const updatedData = vi.hoisted(() => ({ payload: null as unknown }));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    application: {
      findUniqueOrThrow: vi.fn(async () => ({
        id: "app-1",
        company: "Stripe",
        role: "Backend Engineer",
        postingText: "Looking for a backend engineer with Go experience.",
        documents: [
          {
            kind: "RESUME",
            units: [{ id: "summary", label: "Summary", text: "Software Engineer." }],
          },
          {
            kind: "COVER_LETTER",
            units: [{ id: "para:1", label: "Paragraph", text: "I am writing to apply." }],
          },
        ],
        facts: [],
        posting: null,
      })),
      update: vi.fn(async ({ data }: { data: unknown }) => {
        updatedData.payload = data;
        return {};
      }),
    },
  },
}));

vi.mock("@/lib/profile-data", async () => {
  const { demoProfile } = await import("@/lib/demo-profile");
  return { loadProfile: async () => demoProfile() };
});

vi.mock("@/lib/ai/task-options", () => ({
  loadTaskOptions: async () => ({ creativity: "BALANCED" as const, strict: true, language: null }),
}));

vi.mock("@/lib/ai/tasks", () => ({
  analyzeRejection: async () => ({
    data: {
      ...mockReport,
      analyzedAt: new Date().toISOString(),
      analyzedWith: "analyze-rejection@1",
    },
    promptVersion: "analyze-rejection@1",
  }),
}));

vi.mock("@/lib/ai", () => ({
  getAiProvider: async () => ({}),
}));

vi.mock("./runner", () => ({ defineJob: <T,>(definition: T) => definition }));

const context = { id: "test-job", step: async () => {}, signal: new AbortController().signal };

describe("analyzeRejectionJob", () => {
  it("analyzes rejection, updates application.rejectionAnalysis and returns report", async () => {
    const report = await analyzeRejectionJob.run({ applicationId: "app-1" }, context);
    expect(report.executiveSummary).toBe(mockReport.executiveSummary);
    expect(report.likelihoodFactors).toHaveLength(1);
    expect(updatedData.payload).toMatchObject({
      rejectionAnalysis: expect.objectContaining({
        executiveSummary: mockReport.executiveSummary,
      }),
    });
  });
});
