import { excludedEmployer } from "./employers";
import { excludedSite } from "./sites";
import { isPostingTitleFiltered } from "./title-filters";

// What the lists in Settings → Job search leave out: employers (#236), job
// sites (public issue 187), and optional title/language filters. A search
// drops these before anything is kept or scored, and Positions hides the ones
// it already has.

/** The lists, as the settings hold them. */
export type LeaveOutLists = {
  excludedEmployers: readonly string[];
  excludedSites: readonly string[];
  excludedTitleTerms?: readonly string[];
  matchProfileLanguages?: boolean;
  spokenLanguages?: readonly string[];
};

/** How many postings each list left out. One that's on several counts under the first matching list. */
export type LeftOut = { employers: number; sites: number; titles?: number };

/** The postings no list leaves out, and how many each did; one that `stays` is kept whatever they say. */
export function leaveOut<P extends { company: string; via: string; url: string; title?: string }>(
  postings: readonly P[],
  { excludedEmployers, excludedSites, excludedTitleTerms = [], matchProfileLanguages = false, spokenLanguages = [] }: LeaveOutLists,
  stays: (posting: P) => boolean = () => false,
): LeftOut & { postings: P[] } {
  const left = { employers: 0, sites: 0, titles: 0 };
  const checkTitles = excludedTitleTerms.length > 0 || (matchProfileLanguages && spokenLanguages.length > 0);
  const kept = postings.filter((posting) => {
    if (stays(posting)) return true;
    const by = excludedEmployer(posting.company, excludedEmployers)
      ? "employers"
      : excludedSite(posting, excludedSites)
        ? "sites"
        : checkTitles && isPostingTitleFiltered(posting.title, { excludedTitleTerms, matchProfileLanguages, spokenLanguages })
          ? "titles"
          : null;
    if (by) left[by] += 1;
    return !by;
  });
  return {
    employers: left.employers,
    sites: left.sites,
    ...(left.titles > 0 ? { titles: left.titles } : {}),
    postings: kept,
  };
}

/** What several portals or searches left out together; each has only the counts that aren't 0. */
export const sumLeftOut = (parts: readonly Partial<LeftOut>[]): LeftOut => {
  const sum = parts.reduce<{ employers: number; sites: number; titles: number }>(
    (acc, { employers = 0, sites = 0, titles = 0 }) => ({
      employers: acc.employers + employers,
      sites: acc.sites + sites,
      titles: acc.titles + titles,
    }),
    { employers: 0, sites: 0, titles: 0 },
  );
  return sum.titles > 0 ? sum : { employers: sum.employers, sites: sum.sites };
};

/** The counts to keep with a search: only those that aren't 0. */
export const someLeftOut = ({ employers, sites, titles = 0 }: LeftOut): Partial<LeftOut> => ({
  ...(employers > 0 ? { employers } : {}),
  ...(sites > 0 ? { sites } : {}),
  ...(titles > 0 ? { titles } : {}),
});

/** "3 left out by your employer list, 2 by your job site list, 1 by your title filter"; empty for none. */
export function leftOutLine({ employers, sites, titles = 0 }: LeftOut): string {
  const parts = [
    employers > 0 ? `${employers} by your employer list` : "",
    sites > 0 ? `${sites} by your job site list` : "",
    titles > 0 ? `${titles} by your title filter` : "",
  ].filter(Boolean);
  return parts.length > 0 ? `${parts[0].replace(" by ", " left out by ")}${parts.length > 1 ? `, ${parts.slice(1).join(", ")}` : ""}` : "";
}
