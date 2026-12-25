"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { AiModelSelector } from "@/components/ai-model-selector";
import { toast } from "@/components/toast";
import { Button } from "@/components/ui/button";
import { AiProvider } from "@/generated/prisma/enums";
import { useJob } from "@/hooks/use-job";
import { getDefaultModelForProvider } from "@/lib/ai/models";
import { PROVIDER_OPTIONS, providerOption } from "@/lib/ai/provider-options";
import { copyText } from "@/lib/copy-text";
import { formatDate } from "@/lib/dates";
import type { RejectionAnalysis } from "@/lib/rejection-analysis";

import { addRejectionFactToProfile, startRejectionAnalysis } from "./actions";

export function RejectionTab({
  applicationId,
  company,
  role,
  hasPostingText,
  analysis,
  analyzingJobId,
  aiReady,
  defaultProvider = null,
  defaultModel = null,
}: {
  applicationId: string;
  company: string;
  role: string;
  hasPostingText: boolean;
  analysis: RejectionAnalysis | null;
  analyzingJobId: string | null;
  aiReady: boolean;
  defaultProvider?: AiProvider | null;
  defaultModel?: string | null;
}) {
  const router = useRouter();
  const [jobId, setJobId] = useState(analyzingJobId);
  const [starting, startTransition] = useTransition();
  const [savingFact, setSavingFact] = useState<string | null>(null);

  const [selectedProvider, setSelectedProvider] = useState<AiProvider | null>(null);
  const effectiveProvider = selectedProvider ?? defaultProvider ?? AiProvider.GOOGLE;
  const [selectedModel, setSelectedModel] = useState<string | null>(defaultModel ?? null);

  const job = useJob(jobId, 0, (update) => {
    if (update.status === "DONE") {
      setJobId(null);
      router.refresh();
      toast("Rejection analysis complete.");
    }
    if (update.status === "FAILED") {
      toast(update.error ?? "Analysis didn't work. Try again.");
      setJobId(null);
    }
  });

  const isAnalyzing = starting || (jobId !== null && job?.status !== "DONE" && job?.status !== "FAILED");

  const runAnalysis = () => {
    if (!hasPostingText) {
      return toast("Add the job description on the Job posting tab first.");
    }
    startTransition(async () => {
      const result = await startRejectionAnalysis({
        id: applicationId,
        provider: selectedProvider,
        model: selectedModel,
      });
      if (!result.ok) return toast(result.error);
      setJobId(result.data);
    });
  };

  const saveFact = async (text: string) => {
    setSavingFact(text);
    const result = await addRejectionFactToProfile({ text });
    setSavingFact(null);
    if (!result.ok) {
      toast(result.error);
    }
  };

  const copyBullet = async (text: string) => {
    await copyText(text);
    toast("Copied bullet to clipboard.");
  };

  const defaultProviderName = defaultProvider ? providerOption(defaultProvider).name : "Configured";

  return (
    <div className="flex min-w-0 flex-1 flex-col gap-6 p-4 sm:p-6 md:p-8 max-w-5xl mx-auto overflow-y-auto">
      {/* Header card with actions and model selector */}
      <div className="flex flex-col gap-4 rounded-card border border-line-card bg-card p-5 sm:p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center rounded-full bg-warning-surface px-2.5 py-0.5 text-[12px] font-medium text-warning">
                Rejection Autopsy & Improvements
              </span>
              {analysis && (
                <span className="text-meta text-muted">
                  Analyzed {formatDate(new Date(analysis.analyzedAt))}
                </span>
              )}
            </div>
            <h2 className="mt-1 text-h2 font-semibold text-ink">
              Job Post-Mortem: {role || "Application"} at {company || "Company"}
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="AI Provider"
              className="rounded-input border border-line-card bg-card px-2.5 py-1.5 text-meta text-ink"
              value={selectedProvider ?? ""}
              onChange={(e) => {
                const next = (e.target.value as AiProvider) || null;
                setSelectedProvider(next);
                setSelectedModel(getDefaultModelForProvider(next));
              }}
              disabled={isAnalyzing}
            >
              <option key="" value="">Default ({defaultProviderName})</option>
              {PROVIDER_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.name}
                </option>
              ))}
            </select>

            <AiModelSelector
              provider={effectiveProvider}
              value={selectedModel}
              onChange={setSelectedModel}
              size="sm"
              className="text-meta"
            />

            <Button
              variant={analysis ? "secondary" : "primary"}
              onClick={runAnalysis}
              disabled={isAnalyzing || !aiReady}
            >
              {isAnalyzing
                ? job?.step ?? "Analyzing…"
                : analysis
                  ? "Re-analyze"
                  : "Analyze Rejection"}
            </Button>
          </div>
        </div>

        {isAnalyzing && (
          <div className="mt-2 flex items-center gap-3 rounded-card bg-track/50 p-3 text-meta text-muted">
            <div className="h-4 w-4 animate-spin rounded-full border-2 border-primary border-t-transparent" />
            <span>{job?.step ?? "Evaluating job requirements against your resume and cover letter…"}</span>
          </div>
        )}
      </div>

      {/* When no analysis yet and not analyzing */}
      {!analysis && !isAnalyzing && (
        <div className="flex flex-col items-center justify-center rounded-card border border-dashed border-line-card p-8 sm:p-12 text-center bg-card">
          <div className="max-w-md">
            <h3 className="text-h3 font-medium text-ink">Turn Rejection into Next-Round Advantage</h3>
            <p className="mt-2 text-meta text-muted">
              Analyze the job posting description against your submitted resume and cover letter to diagnose exact skill gaps, keyword mismatches, and obtain concrete bullet point improvements for your next applications.
            </p>
            <Button
              variant="primary"
              className="mt-6"
              onClick={runAnalysis}
              disabled={!aiReady}
            >
              Start Rejection Analysis
            </Button>
          </div>
        </div>
      )}

      {/* Full Analysis Report */}
      {analysis && (
        <div className="flex flex-col gap-6">
          {/* Executive Summary */}
          <div className="rounded-card border border-line-card bg-card p-5 sm:p-6 shadow-sm">
            <h3 className="text-h3 font-semibold text-ink">Executive Summary</h3>
            <p className="mt-3 text-body text-ink/90 leading-relaxed whitespace-pre-line">
              {analysis.executiveSummary}
            </p>

            {/* Likelihood Factors */}
            <div className="mt-5 border-t border-line-card pt-4">
              <h4 className="text-meta font-medium text-muted uppercase tracking-wider">
                Key Decision Factors
              </h4>
              <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {analysis.likelihoodFactors.map((factor, i) => (
                  <div
                    key={i}
                    className="flex flex-col justify-between rounded-card border border-line-card bg-surface p-3.5"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold uppercase ${
                            factor.impact === "HIGH"
                              ? "bg-danger-surface text-danger"
                              : factor.impact === "MEDIUM"
                                ? "bg-warning-surface text-warning"
                                : "bg-track text-muted"
                          }`}
                        >
                          {factor.impact} Impact
                        </span>
                      </div>
                      <h5 className="mt-2 text-meta font-medium text-ink">{factor.factor}</h5>
                      <p className="mt-1 text-meta text-muted leading-snug">{factor.explanation}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Requirements vs. Materials Gap Analysis */}
          <div className="rounded-card border border-line-card bg-card p-5 sm:p-6 shadow-sm">
            <h3 className="text-h3 font-semibold text-ink">Job Description Requirements Gap Analysis</h3>
            <p className="mt-1 text-meta text-muted">
              How your submitted materials stacked up against the core qualifications in the posting.
            </p>

            <div className="mt-4 flex flex-col gap-3">
              {analysis.requirementGaps.map((gap, i) => (
                <div
                  key={i}
                  className="rounded-card border border-line-card bg-surface p-4 flex flex-col gap-2"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-medium text-ink text-body">{gap.requirement}</span>
                    <span
                      className={`inline-flex rounded-full px-2.5 py-0.5 text-[12px] font-medium ${
                        gap.status === "MATCHED"
                          ? "bg-track text-ink"
                          : gap.status === "UNDEREMPHASIZED"
                            ? "bg-warning-surface text-warning"
                            : "bg-danger-surface text-danger"
                      }`}
                    >
                      {gap.status}
                    </span>
                  </div>
                  <div className="grid gap-2 sm:grid-cols-2 text-meta">
                    <div>
                      <span className="font-medium text-muted">Gap Diagnosis: </span>
                      <span className="text-ink/80">{gap.gapDetails}</span>
                    </div>
                    <div>
                      <span className="font-medium text-muted">Recommendation: </span>
                      <span className="text-ink/80">{gap.recommendation}</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Resume Critique & Bullet Rewrites */}
          <div className="rounded-card border border-line-card bg-card p-5 sm:p-6 shadow-sm">
            <h3 className="text-h3 font-semibold text-ink">Resume Critique & Improvements</h3>
            <p className="mt-2 text-body text-ink/90">{analysis.resumeCritique.overallFeedback}</p>

            {/* Missing Keywords */}
            {analysis.resumeCritique.missingKeywords.length > 0 && (
              <div className="mt-4">
                <span className="text-meta font-medium text-muted">Missing JD Keywords (for ATS):</span>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {analysis.resumeCritique.missingKeywords.map((kw, i) => (
                    <span
                      key={i}
                      className="rounded-full bg-track px-2.5 py-1 text-meta font-mono text-ink"
                    >
                      {kw}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* Layout Advice */}
            {analysis.resumeCritique.formattingOrLayoutAdvice && (
              <div className="mt-3 text-meta text-muted bg-track/30 p-3 rounded-card">
                <span className="font-medium text-ink">Layout & Formatting Advice: </span>
                {analysis.resumeCritique.formattingOrLayoutAdvice}
              </div>
            )}

            {/* Bullet Point Rewrites */}
            <div className="mt-5 border-t border-line-card pt-4">
              <h4 className="text-meta font-medium text-muted uppercase tracking-wider">
                Concrete Bullet Point Rewrites for Future Applications
              </h4>
              <div className="mt-3 flex flex-col gap-3">
                {analysis.resumeCritique.bulletImprovements.map((bullet, i) => (
                  <div key={i} className="rounded-card border border-line-card bg-surface p-4 flex flex-col gap-2">
                    {bullet.originalBullet && (
                      <div className="text-meta">
                        <span className="font-medium text-muted">Original / Weak Phrasing: </span>
                        <span className="text-muted line-through">{bullet.originalBullet}</span>
                      </div>
                    )}
                    <div className="text-meta">
                      <span className="font-medium text-danger">Critique: </span>
                      <span className="text-ink/80">{bullet.critique}</span>
                    </div>
                    <div className="rounded-card bg-card border border-line-card p-3 flex items-start justify-between gap-3">
                      <div className="text-body font-medium text-ink">
                        <span className="text-primary font-semibold mr-1.5">Rewrite:</span>
                        {bullet.improvedBullet}
                      </div>
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => void copyBullet(bullet.improvedBullet)}
                      >
                        Copy
                      </Button>
                    </div>
                    <div className="text-meta text-muted">
                      <span className="font-medium text-ink">Why this works: </span>
                      {bullet.reason}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Cover Letter Critique */}
          <div className="rounded-card border border-line-card bg-card p-5 sm:p-6 shadow-sm">
            <h3 className="text-h3 font-semibold text-ink">Cover Letter Critique</h3>
            <p className="mt-2 text-body text-ink/90">{analysis.coverLetterCritique.overallFeedback}</p>

            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <div className="rounded-card bg-surface p-4 border border-line-card">
                <h4 className="text-meta font-medium text-ink flex items-center gap-1.5">
                  <span className="text-primary">✓</span> Strengths
                </h4>
                <ul className="mt-2 list-disc list-inside text-meta text-ink/80 space-y-1">
                  {analysis.coverLetterCritique.strengths.map((s, i) => (
                    <li key={i}>{s}</li>
                  ))}
                </ul>
              </div>

              <div className="rounded-card bg-surface p-4 border border-line-card">
                <h4 className="text-meta font-medium text-ink flex items-center gap-1.5">
                  <span className="text-warning">!</span> Missed Opportunities
                </h4>
                <ul className="mt-2 list-disc list-inside text-meta text-ink/80 space-y-1">
                  {analysis.coverLetterCritique.weaknesses.map((w, i) => (
                    <li key={i}>{w}</li>
                  ))}
                </ul>
              </div>
            </div>

            <div className="mt-4 rounded-card bg-track/30 p-3 text-meta">
              <span className="font-medium text-ink">Actionable Advice for Future Letters: </span>
              <span className="text-ink/80">{analysis.coverLetterCritique.actionableAdvice}</span>
            </div>
          </div>

          {/* Strategy for Future Applications */}
          <div className="rounded-card border border-line-card bg-card p-5 sm:p-6 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-h3 font-semibold text-ink">Action Blueprint for Future Applications</h3>
                <p className="text-meta text-muted">
                  Tactical improvements to carry into your master profile and upcoming job submissions.
                </p>
              </div>
            </div>

            {/* Key Takeaways */}
            <div className="mt-4">
              <h4 className="text-meta font-medium text-muted uppercase tracking-wider">
                Key Strategic Takeaways
              </h4>
              <div className="mt-2 flex flex-col gap-2">
                {analysis.futureApplicationsAdvice.keyTakeaways.map((takeaway, i) => (
                  <div
                    key={i}
                    className="flex items-center justify-between gap-3 rounded-card border border-line-card bg-surface p-3"
                  >
                    <span className="text-body text-ink">{takeaway}</span>
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={savingFact === takeaway}
                      onClick={() => void saveFact(takeaway)}
                      title="Save to your master Profile Facts so the AI always remembers this when tailoring"
                    >
                      {savingFact === takeaway ? "Saving…" : "Save to Profile Facts"}
                    </Button>
                  </div>
                ))}
              </div>
            </div>

            {/* Skills & Portfolio Suggestions */}
            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              <div className="rounded-card bg-surface p-4 border border-line-card">
                <h4 className="text-meta font-medium text-ink">Target Skills to Emphasize / Acquire</h4>
                <ul className="mt-2 list-disc list-inside text-meta text-ink/80 space-y-1">
                  {analysis.futureApplicationsAdvice.skillsToAcquireOrEmphasize.map((skill, i) => (
                    <li key={i}>{skill}</li>
                  ))}
                </ul>
              </div>

              <div className="rounded-card bg-surface p-4 border border-line-card">
                <h4 className="text-meta font-medium text-ink">Portfolio & Project Ideas</h4>
                <ul className="mt-2 list-disc list-inside text-meta text-ink/80 space-y-1">
                  {analysis.futureApplicationsAdvice.portfolioOrProjectSuggestions.map((proj, i) => (
                    <li key={i}>{proj}</li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
