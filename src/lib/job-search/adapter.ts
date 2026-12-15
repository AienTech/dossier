import "server-only";

// What the job search hands a source (E14-1). Every built-in source runs on
// the portal engine since E22-2 (src/lib/portals); its credentials are its
// config's field values, by field name.

import type { FoundPosting, JobSource, JSearchHost, SearchPage, SearchQuery } from "./search";

// What every job source implements (E14-1). Adapters turn a source's own
// request and answer into the shared query and posting shapes, and every
// failure into a JobSearchError.

export type { JSearchHost };

/** What each source needs to be asked. */
export type SourceCredentials = {
  JSEARCH: { key: string; host: JSearchHost };
  ADZUNA: { appId: string; key: string };
  ARBEITSAGENTUR: Record<string, never>;
  FREEHIRE: Record<string, never>;
  WTTJ: Record<string, never>;
  FRANCETRAVAIL: { clientId: string; clientSecret: string };
  STARTUPS: Record<string, never>;
};

export type JobSourceAdapter<S extends keyof SourceCredentials = keyof SourceCredentials> = {
  source: S;
  search: (query: SearchQuery, credentials: SourceCredentials[S], next: string | null, context?: RequestContext) => Promise<SearchPage>;
  details: (posting: FoundPosting, credentials: SourceCredentials[S], context?: RequestContext) => Promise<string | null>;
  test: (credentials: SourceCredentials[S], context?: RequestContext) => Promise<void>;
};

export type RequestContext = {
  /** Replaces the source's own address; for the end-to-end tests' fake source, or a self-hosted FreeHire. */
  baseUrl?: string;
  signal?: AbortSignal;
};
