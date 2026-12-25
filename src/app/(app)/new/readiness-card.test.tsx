import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import type { PreApplicationAudit } from "@/lib/pre-application-audit";

import { ReadinessCard } from "./readiness-card";

vi.mock("@/components/toast", () => ({
  toast: vi.fn(),
}));

const mockAudit: PreApplicationAudit = {
  analyzedAt: "2026-11-30T19:00:00.000Z",
  analyzedWith: "audit-pre-application@1",
  readinessLevel: "AT_RISK",
  executiveSummary: "Your resume lacks explicit Kubernetes and distributed tracing experience.",
  weaknesses: [
    {
      area: "Kubernetes Production Experience",
      severity: "HIGH",
      whyItCouldReject: "ATS and hiring manager screen for production k8s orchestration.",
      howToFix: "Highlight your Docker Compose / container deployment work and mention k8s familiarity.",
    },
  ],
  profileBulletUpgrades: [
    {
      currentFraming: "Deployed backend services.",
      weakness: "Lacks deployment scale and containerization details.",
      upgradedFraming: "Containerized and deployed 8 backend microservices with zero-downtime rollouts.",
      tailoringInstruction: "Highlight containerized microservices and zero-downtime deployment.",
    },
  ],
  missingKeywords: ["Kubernetes", "OpenTelemetry"],
  coverLetterAndEmailStrategy: {
    objectionsToAddress: ["Transition from Docker to Kubernetes"],
    keyProofPoints: ["High-availability service ownership"],
    openingHookIdea: "Open with your zero-downtime deployment architecture.",
    emailPitchAdvice: "Focus on reliability and observability wins.",
  },
  actionPlanBeforeCreating: ["Apply bullet upgrade to tailoring note"],
};

describe("ReadinessCard", () => {
  it("renders initial state and triggers onAudit when Analyze weaknesses is clicked", () => {
    const onAudit = vi.fn();
    render(
      <ReadinessCard
        audit={null}
        auditing={false}
        step={null}
        onAudit={onAudit}
        onAddToNote={vi.fn()}
      />,
    );

    const btn = screen.getByRole("button", { name: "Analyze weaknesses" });
    fireEvent.click(btn);
    expect(onAudit).toHaveBeenCalledTimes(1);
  });

  it("renders full audit report and appends fixes to tailoring note", () => {
    const onAddToNote = vi.fn();
    render(
      <ReadinessCard
        audit={mockAudit}
        auditing={false}
        step={null}
        onAudit={vi.fn()}
        onAddToNote={onAddToNote}
      />,
    );

    expect(screen.getByText("High Rejection Risk")).toBeInTheDocument();
    expect(screen.getByText("Kubernetes Production Experience")).toBeInTheDocument();
    expect(screen.getByText("OpenTelemetry")).toBeInTheDocument();
    expect(screen.getByText(/Containerized and deployed 8 backend microservices/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Add to tailoring note" }));
    expect(onAddToNote).toHaveBeenCalledWith(
      "Kubernetes Production Experience: Highlight your Docker Compose / container deployment work and mention k8s familiarity.",
    );

    fireEvent.click(screen.getByRole("button", { name: "Apply to note" }));
    expect(onAddToNote).toHaveBeenCalledWith("Highlight containerized microservices and zero-downtime deployment.");
  });
});
