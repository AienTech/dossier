"use client";

export type TrackedJob = {
  id: string;
  type: string;
  title?: string;
  url?: string;
};

const STORAGE_KEY = "dossier:active-jobs";
const listeners = new Set<() => void>();
let inMemoryFallback: TrackedJob[] = [];

function readStorage(): TrackedJob[] {
  if (typeof window === "undefined" || typeof sessionStorage === "undefined") {
    return inMemoryFallback;
  }
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as TrackedJob[]) : inMemoryFallback;
  } catch {
    return inMemoryFallback;
  }
}

function writeStorage(jobs: TrackedJob[]) {
  inMemoryFallback = jobs;
  if (typeof window !== "undefined" && typeof sessionStorage !== "undefined") {
    try {
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify(jobs));
    } catch {
      // Ignore storage write errors
    }
  }
  for (const listener of listeners) listener();
}

/** Registers a job to track in the background across page switches. */
export function trackActiveJob(job: TrackedJob): void {
  const current = readStorage();
  if (current.some((entry) => entry.id === job.id)) return;
  writeStorage([...current, job]);
}

/** Removes a job once finished or dismissed. */
export function untrackActiveJob(id: string): void {
  const current = readStorage();
  writeStorage(current.filter((entry) => entry.id !== id));
}

/** Subscribes to changes in tracked background jobs. */
export function subscribeActiveJobs(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getActiveJobs(): TrackedJob[] {
  return readStorage();
}
