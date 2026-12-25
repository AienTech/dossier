import { describe, expect, it } from "vitest";

import { getActiveJobs, trackActiveJob, untrackActiveJob } from "./active-jobs";
import { friendlyJobTitle, hasNotificationPermission, requestNotificationPermission } from "./browser-notifications";

describe("browser-notifications & active-jobs", () => {
  it("maps friendly job titles", () => {
    expect(friendlyJobTitle("write-documents")).toBe("Resume & Cover Letter");
    expect(friendlyJobTitle("analyze-rejection")).toBe("Rejection Autopsy");
    expect(friendlyJobTitle("score-resume")).toBe("Resume Score");
    expect(friendlyJobTitle("write-email")).toBe("Application Email");
  });

  it("handles notification permission safely in node / mock environment", async () => {
    expect(hasNotificationPermission()).toBe(false);
    expect(await requestNotificationPermission()).toBe(false);
  });

  it("tracks and untracks active jobs", () => {
    const job = { id: "job-1", type: "analyze-rejection", url: "/applications/app-1?tab=rejection" };
    trackActiveJob(job);
    expect(getActiveJobs()).toContainEqual(job);

    untrackActiveJob("job-1");
    expect(getActiveJobs().some((j) => j.id === "job-1")).toBe(false);
  });
});
