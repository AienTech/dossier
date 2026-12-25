"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef } from "react";

import { toast } from "@/components/toast";
import { getActiveJobs, subscribeActiveJobs, untrackActiveJob } from "@/lib/active-jobs";
import { friendlyJobTitle, notifyProcessDone, requestNotificationPermission } from "@/lib/browser-notifications";
import type { JobView } from "@/lib/jobs/runner";

/**
 * Global background job watcher for the entire application layout.
 * Ensures that if the user starts a job and switches pages or tabs,
 * the process continues running and notifies them the instant it finishes.
 */
export function GlobalJobNotifier() {
  const router = useRouter();
  const pathname = usePathname();
  const currentPath = useRef(pathname);

  useEffect(() => {
    currentPath.current = pathname;
  }, [pathname]);

  useEffect(() => {
    // Proactively request permission on first page interaction if not asked
    const askPermission = () => {
      void requestNotificationPermission();
      window.removeEventListener("click", askPermission);
    };
    window.addEventListener("click", askPermission, { once: true });

    const activeStreams = new Map<string, EventSource>();

    const checkJobs = () => {
      const tracked = getActiveJobs();

      // Clean up sources no longer tracked
      for (const [id, source] of activeStreams.entries()) {
        if (!tracked.some((j) => j.id === id)) {
          source.close();
          activeStreams.delete(id);
        }
      }

      // Open stream for any newly tracked job
      for (const job of tracked) {
        if (activeStreams.has(job.id)) continue;

        const source = new EventSource(`/api/jobs/${job.id}/events`);
        activeStreams.set(job.id, source);

        source.onmessage = (event: MessageEvent<string>) => {
          try {
            const data = JSON.parse(event.data) as JobView;
            if (data.status === "DONE" || data.status === "FAILED") {
              source.close();
              activeStreams.delete(job.id);
              untrackActiveJob(job.id);

              const title = job.title || friendlyJobTitle(job.type);
              const isSuccess = data.status === "DONE";
              const message = isSuccess
                ? `${title} is ready.`
                : `${title} didn't finish: ${data.error ?? "Process error"}`;

              // If user navigated away from the job's target page, show in-app toast
              if (job.url && currentPath.current !== job.url) {
                toast(message, {
                  action: isSuccess && job.url
                    ? {
                        label: "View",
                        onClick: () => router.push(job.url!),
                      }
                    : undefined,
                });
              }

              // If user switched tabs or window is hidden, fire desktop/browser notification
              if (typeof document !== "undefined" && document.hidden) {
                notifyProcessDone({
                  title: `Dossier: ${title} ${isSuccess ? "Ready" : "Failed"}`,
                  body: message,
                  url: job.url,
                  tag: `job-${job.id}`,
                });
              }
            }
          } catch {
            // Ignore parse errors on individual SSE chunks
          }
        };

        source.onerror = () => {
          // If SSE encounters an error, verify once via REST polling
          fetch(`/api/jobs/${job.id}`)
            .then((res) => (res.ok ? res.json() : null))
            .then((data: JobView | null) => {
              if (data && (data.status === "DONE" || data.status === "FAILED")) {
                source.close();
                activeStreams.delete(job.id);
                untrackActiveJob(job.id);
              }
            })
            .catch(() => {});
        };
      }
    };

    checkJobs();
    const unsubscribe = subscribeActiveJobs(checkJobs);

    return () => {
      unsubscribe();
      for (const source of activeStreams.values()) {
        source.close();
      }
      activeStreams.clear();
      window.removeEventListener("click", askPermission);
    };
  }, [router]);

  return null;
}
