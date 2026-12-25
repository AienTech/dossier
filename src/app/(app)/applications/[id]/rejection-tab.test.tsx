import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { RejectionAnalysis } from "@/lib/rejection-analysis";

import { RejectionTab } from "./rejection-tab";

const actions = vi.hoisted(() => ({
  startRejectionAnalysis: vi.fn(),
  addRejectionFactToProfile: vi.fn(),
}));

vi.mock("./actions", () => ({
  startRejectionAnalysis: (...args: unknown[]) => actions.startRejectionAnalysis(...args),
  addRejectionFactToProfile: (...args: unknown[]) => actions.addRejectionFactToProfile(...args),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn() }),
}));

vi.mock("@/components/toast", () => ({
  toast: vi.fn(),
}));

const mockAnalysis: RejectionAnalysis = {
  analyzedAt: "2026-11-30T12:00:00.000Z",
  analyzedWith: "analyze-rejection@1",
  executiveSummary: "Missing high-scale Go microservices benchmarks and production Kubernetes experience.",
  likelihoodFactors: [
    {
      factor: "Production Kubernetes experience",
      impact: "HIGH",
      explanation: "The team requires active production cluster management.",
    },
  ],
  requirementGaps: [
    {
      requirement: "5+ years backend Go",
      status: "UNDEREMPHASIZED",
      gapDetails: "Resume did not list performance throughput.",
      recommendation: "Quantify requests per second in latest role.",
    },
  ],
  resumeCritique: {
    overallFeedback: "Strong foundation, but missed key scale metrics.",
    bulletImprovements: [
      {
        originalBullet: "Built backend APIs.",
        critique: "Too generic and lacks metrics.",
        improvedBullet: "Architected 10+ Go microservices handling 100k requests/sec.",
        reason: "Shows concrete throughput and scale.",
      },
    ],
    missingKeywords: ["Kubernetes", "gRPC", "Prometheus"],
    formattingOrLayoutAdvice: "Highlight Cloud & DevOps tools in a dedicated section.",
  },
  coverLetterCritique: {
    overallFeedback: "Clear, but lacked connection to company open source tooling.",
    strengths: ["Engaging opening paragraph"],
    weaknesses: ["No mention of their distributed platform"],
    actionableAdvice: "Reference their engineering blog posts on platform stability.",
  },
  futureApplicationsAdvice: {
    keyTakeaways: ["Always highlight throughput numbers in systems roles."],
    skillsToAcquireOrEmphasize: ["CKA Certification (Kubernetes)"],
    portfolioOrProjectSuggestions: ["Build a sample raft consensus distributed node."],
    nextSteps: ["Update master profile with scale numbers."],
  },
};

beforeEach(() => {
  actions.startRejectionAnalysis.mockReset();
  actions.addRejectionFactToProfile.mockReset();
});

describe("RejectionTab", () => {
  it("renders prompt to start analysis when no analysis exists yet", () => {
    render(
      <RejectionTab
        applicationId="app-1"
        company="Stripe"
        role="Backend Engineer"
        hasPostingText={true}
        analysis={null}
        analyzingJobId={null}
        aiReady={true}
      />,
    );

    expect(screen.getByText(/Turn Rejection into Next-Round Advantage/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Start Rejection Analysis" })).toBeInTheDocument();
  });

  it("renders full report with executive summary, gap analysis, rewrites and takeaways", () => {
    render(
      <RejectionTab
        applicationId="app-1"
        company="Stripe"
        role="Backend Engineer"
        hasPostingText={true}
        analysis={mockAnalysis}
        analyzingJobId={null}
        aiReady={true}
      />,
    );

    // Summary & Factors
    expect(screen.getByText(/Missing high-scale Go microservices benchmarks/i)).toBeInTheDocument();
    expect(screen.getByText("Production Kubernetes experience")).toBeInTheDocument();
    expect(screen.getByText("HIGH Impact")).toBeInTheDocument();

    // Gaps
    expect(screen.getByText("5+ years backend Go")).toBeInTheDocument();
    expect(screen.getByText("UNDEREMPHASIZED")).toBeInTheDocument();

    // Keywords & Rewrites
    expect(screen.getByText("Kubernetes")).toBeInTheDocument();
    expect(screen.getByText("gRPC")).toBeInTheDocument();
    expect(screen.getByText(/Architected 10\+ Go microservices handling 100k requests\/sec/i)).toBeInTheDocument();

    // Future Takeaways
    expect(screen.getByText("Always highlight throughput numbers in systems roles.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Save to Profile Facts/i })).toBeInTheDocument();
  });

  it("triggers startRejectionAnalysis when Re-analyze or Start button is clicked", async () => {
    actions.startRejectionAnalysis.mockResolvedValueOnce({ ok: true, data: "job-123" });

    render(
      <RejectionTab
        applicationId="app-1"
        company="Stripe"
        role="Backend Engineer"
        hasPostingText={true}
        analysis={mockAnalysis}
        analyzingJobId={null}
        aiReady={true}
      />,
    );

    const reanalyzeBtn = screen.getByRole("button", { name: "Re-analyze" });
    fireEvent.click(reanalyzeBtn);

    expect(actions.startRejectionAnalysis).toHaveBeenCalledWith({
      id: "app-1",
      provider: null,
      model: null,
    });
  });

  it("calls addRejectionFactToProfile when Save to Profile Facts is clicked", async () => {
    actions.addRejectionFactToProfile.mockResolvedValueOnce({ ok: true });

    render(
      <RejectionTab
        applicationId="app-1"
        company="Stripe"
        role="Backend Engineer"
        hasPostingText={true}
        analysis={mockAnalysis}
        analyzingJobId={null}
        aiReady={true}
      />,
    );

    const saveFactBtn = screen.getByRole("button", { name: /Save to Profile Facts/i });
    fireEvent.click(saveFactBtn);

    expect(actions.addRejectionFactToProfile).toHaveBeenCalledWith({
      text: "Always highlight throughput numbers in systems roles.",
    });
  });
});
