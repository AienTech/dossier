"use client";

import { useState } from "react";

import { toast } from "@/components/toast";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { copyText } from "@/lib/copy-text";
import type { PreApplicationAudit } from "@/lib/pre-application-audit";

/**
 * Pre-Application Weakness & Readiness Audit card on /new:
 * analyzes the candidate's Master Profile against the posting BEFORE generating
 * the resume, cover letter, and email so weaknesses can be fixed upfront.
 */
export function ReadinessCard({
  audit,
  auditing,
  step,
  onAudit,
  onAddToNote,
}: {
  audit: PreApplicationAudit | null;
  auditing: boolean;
  step: string | null;
  onAudit: () => void;
  onAddToNote: (instruction: string) => void;
}) {
  const [expanded, setExpanded] = useState(true);

  const copyLine = async (text: string) => {
    await copyText(text);
    toast("Copied to clipboard.");
  };

  const readinessBadge = (level: PreApplicationAudit["readinessLevel"]) => {
    if (level === "STRONG") return { label: "Strong Fit", cls: "bg-track text-ink" };
    if (level === "MODERATE") return { label: "Moderate Fit · Fixable Gaps", cls: "bg-warning-surface text-warning" };
    return { label: "High Rejection Risk", cls: "bg-danger-surface text-danger" };
  };

  return (
    <Card padding="none" className="flex flex-col gap-4 px-7 py-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-0.5">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-field font-medium">Weakness &amp; readiness audit</h3>
            {audit && !auditing && (
              <span className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${readinessBadge(audit.readinessLevel).cls}`}>
                {readinessBadge(audit.readinessLevel).label}
              </span>
            )}
          </div>
          <p className="text-meta text-muted">
            Spot weaknesses, missing keywords, and bullet upgrades to make your resume, cover letter, and email unrejectable before generating them.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {audit && !auditing && (
            <Button variant="text" size="sm" onClick={() => setExpanded((prev) => !prev)}>
              {expanded ? "Hide report" : "Show report"}
            </Button>
          )}
          <Button variant="secondary" size="sm" aria-disabled={auditing || undefined} onClick={() => !auditing && onAudit()}>
            {auditing ? "Auditing…" : audit ? "Audit again" : "Analyze weaknesses"}
          </Button>
        </div>
      </div>

      {auditing && (
        <div role="status" className="flex items-center gap-2.5 text-meta text-muted">
          <div className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-primary border-t-transparent" />
          <span>{step ?? "Auditing your profile against the job posting…"}</span>
        </div>
      )}

      {audit && !auditing && expanded && (
        <div className="flex flex-col gap-5 border-t border-line-card pt-4">
          {/* Executive Summary */}
          <div>
            <h4 className="text-meta font-semibold text-ink uppercase tracking-wider">Summary &amp; Rejection Risks</h4>
            <p className="mt-1.5 text-body text-ink/90 leading-relaxed whitespace-pre-line">{audit.executiveSummary}</p>
          </div>

          {/* Weaknesses */}
          {audit.weaknesses.length > 0 && (
            <div className="flex flex-col gap-2.5">
              <h4 className="text-meta font-semibold text-ink uppercase tracking-wider">Where Your Profile Is Vulnerable</h4>
              <div className="flex flex-col gap-2.5">
                {audit.weaknesses.map((w, i) => (
                  <div key={i} className="rounded-card border border-line-card bg-surface p-3.5 flex flex-col gap-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-medium text-ink text-body">{w.area}</span>
                      <span
                        className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold uppercase ${
                          w.severity === "HIGH"
                            ? "bg-danger-surface text-danger"
                            : w.severity === "MEDIUM"
                              ? "bg-warning-surface text-warning"
                              : "bg-track text-muted"
                        }`}
                      >
                        {w.severity} Risk
                      </span>
                    </div>
                    <p className="text-meta text-muted">
                      <span className="font-medium text-danger">Why it could reject: </span>
                      {w.whyItCouldReject}
                    </p>
                    <div className="flex flex-wrap items-start justify-between gap-2 text-meta">
                      <p className="text-ink/85 flex-1">
                        <span className="font-medium text-ink">How to fix: </span>
                        {w.howToFix}
                      </p>
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => onAddToNote(`${w.area}: ${w.howToFix}`)}
                        title="Append this instruction to the tailoring note below before generating"
                      >
                        Add to tailoring note
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Missing Keywords */}
          {audit.missingKeywords.length > 0 && (
            <div>
              <h4 className="text-meta font-semibold text-ink uppercase tracking-wider">Missing JD Keywords (Weave In Truthfully)</h4>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {audit.missingKeywords.map((kw, i) => (
                  <span key={i} className="rounded-full bg-track px-2.5 py-1 text-meta font-mono text-ink">
                    {kw}
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Bullet Upgrades */}
          {audit.profileBulletUpgrades.length > 0 && (
            <div className="flex flex-col gap-2.5">
              <h4 className="text-meta font-semibold text-ink uppercase tracking-wider">Resume Bullet Upgrades Before Generating</h4>
              <div className="flex flex-col gap-2.5">
                {audit.profileBulletUpgrades.map((b, i) => (
                  <div key={i} className="rounded-card border border-line-card bg-surface p-3.5 flex flex-col gap-2">
                    {b.currentFraming && (
                      <div className="text-meta text-muted line-through">{b.currentFraming}</div>
                    )}
                    <div className="text-meta text-danger">{b.weakness}</div>
                    <div className="rounded-card border border-line-card bg-card p-3 flex flex-wrap items-start justify-between gap-2">
                      <div className="text-body font-medium text-ink flex-1">
                        <span className="text-primary font-semibold mr-1.5">Stronger:</span>
                        {b.upgradedFraming}
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <Button variant="secondary" size="sm" onClick={() => void copyLine(b.upgradedFraming)}>
                          Copy
                        </Button>
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => onAddToNote(b.tailoringInstruction)}
                          title="Add this instruction to the tailoring note below"
                        >
                          Apply to note
                        </Button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Cover Letter & Email Strategy */}
          <div className="rounded-card border border-line-card bg-surface p-4 flex flex-col gap-3">
            <h4 className="text-meta font-semibold text-ink uppercase tracking-wider">Cover Letter &amp; Email Strategy</h4>
            <div className="grid gap-3 sm:grid-cols-2 text-meta">
              <div>
                <span className="font-medium text-ink block mb-1">Objections to Defuse</span>
                <ul className="list-disc list-inside text-ink/80 space-y-1">
                  {audit.coverLetterAndEmailStrategy.objectionsToAddress.map((obj, i) => (
                    <li key={i}>{obj}</li>
                  ))}
                </ul>
              </div>
              <div>
                <span className="font-medium text-ink block mb-1">Key Proof Points to Highlight</span>
                <ul className="list-disc list-inside text-ink/80 space-y-1">
                  {audit.coverLetterAndEmailStrategy.keyProofPoints.map((pt, i) => (
                    <li key={i}>{pt}</li>
                  ))}
                </ul>
              </div>
            </div>
            <div className="text-meta text-ink/85">
              <span className="font-medium text-ink">Opening Hook Idea: </span>
              {audit.coverLetterAndEmailStrategy.openingHookIdea}
            </div>
            <div className="text-meta text-ink/85">
              <span className="font-medium text-ink">Outreach Email Pitch: </span>
              {audit.coverLetterAndEmailStrategy.emailPitchAdvice}
            </div>
          </div>

          {/* Action Plan Before Creating */}
          {audit.actionPlanBeforeCreating.length > 0 && (
            <div className="rounded-card bg-track/40 p-3.5">
              <h4 className="text-meta font-semibold text-ink uppercase tracking-wider">Checklist Before Clicking Create</h4>
              <ul className="mt-2 list-disc list-inside text-meta text-ink/85 space-y-1">
                {audit.actionPlanBeforeCreating.map((stepItem, i) => (
                  <li key={i}>{stepItem}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </Card>
  );
}
