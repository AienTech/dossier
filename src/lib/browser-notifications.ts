"use client";

/**
 * Browser / Web Notification service for background tasks and jobs.
 * When a process is running and the user switches tabs or navigates away,
 * this delivers an OS-level notification and in-app toast when complete.
 */

export async function requestNotificationPermission(): Promise<boolean> {
  if (typeof window === "undefined" || !("Notification" in window)) return false;
  if (Notification.permission === "granted") return true;
  if (Notification.permission === "denied") return false;
  try {
    const permission = await Notification.requestPermission();
    return permission === "granted";
  } catch {
    return false;
  }
}

export function hasNotificationPermission(): boolean {
  if (typeof window === "undefined" || !("Notification" in window)) return false;
  return Notification.permission === "granted";
}

export type JobNotificationParams = {
  title: string;
  body?: string;
  url?: string;
  tag?: string;
};

export function notifyProcessDone({ title, body, url, tag }: JobNotificationParams): void {
  if (typeof window === "undefined" || !("Notification" in window)) return;
  if (Notification.permission !== "granted") return;

  try {
    const notification = new Notification(title, {
      body: body || "Background task finished.",
      icon: "/favicon.ico",
      tag: tag || "dossier-job",
    });

    notification.onclick = () => {
      window.focus();
      if (url && window.location.pathname !== url) {
        window.location.href = url;
      }
      notification.close();
    };
  } catch {
    // Some browsers or security contexts restrict notifications
  }
}

export function friendlyJobTitle(type: string): string {
  switch (type) {
    case "write-documents":
      return "Resume & Cover Letter";
    case "write-document":
      return "Document";
    case "score-resume":
      return "Resume Score";
    case "analyze-rejection":
      return "Rejection Autopsy";
    case "write-email":
      return "Application Email";
    case "read-posting":
      return "Job Posting Analysis";
    case "import-profile":
      return "Profile Import";
    case "refine":
      return "AI Refinement";
    default:
      return "Background Process";
  }
}
