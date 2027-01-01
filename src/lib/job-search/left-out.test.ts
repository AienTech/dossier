import { describe, expect, it } from "vitest";

import { leaveOut, leftOutLine, someLeftOut, sumLeftOut } from "./left-out";

const posting = (id: string, company: string, via = "", url = "", title = "") => ({ id, company, via, url, title });

describe("what the lists leave out (#236, public issue 187)", () => {
  const lists = { excludedEmployers: ["Deloitte"], excludedSites: ["JobLeads"] };
  const postings = [posting("a", "Deloitte"), posting("b", "Northwind", "JobLeads"), posting("c", "Deloitte", "JobLeads"), posting("d", "Northwind", "LinkedIn")];

  it("counts each list's, one that's on both once", () => {
    expect(leaveOut(postings, lists)).toEqual({ postings: [postings[3]], employers: 2, sites: 1 });
    expect(leaveOut(postings, { excludedEmployers: [], excludedSites: [] })).toEqual({ postings, employers: 0, sites: 0 });
  });

  it("filters titles and unlisted spoken languages when enabled", () => {
    const titled = [
      posting("1", "Acme", "", "", "Customer Success Manager"),
      posting("2", "Beta", "", "", "Backend Engineer (German-speaking)"),
      posting("3", "Gamma", "", "", "Principal Platform Engineer"),
    ];
    expect(
      leaveOut(titled, {
        excludedEmployers: [],
        excludedSites: [],
        excludedTitleTerms: ["Customer Success Manager"],
        matchProfileLanguages: true,
        spokenLanguages: ["English"],
      }),
    ).toEqual({ postings: [titled[2]], employers: 0, sites: 0, titles: 2 });
  });

  it("keeps what the user keeps, whatever the lists say", () => {
    expect(leaveOut(postings, lists, ({ id }) => id === "b").postings.map(({ id }) => id)).toEqual(["b", "d"]);
  });

  it("adds up portals, and keeps only counts that aren't 0", () => {
    expect(sumLeftOut([{ employers: 2 }, {}, { sites: 1 }, { employers: 1, sites: 4 }])).toEqual({ employers: 3, sites: 5 });
    expect(sumLeftOut([{ employers: 1 }, { titles: 2 }])).toEqual({ employers: 1, sites: 0, titles: 2 });
    expect(someLeftOut({ employers: 0, sites: 0 })).toEqual({});
    expect(someLeftOut({ employers: 0, sites: 2 })).toEqual({ sites: 2 });
    expect(someLeftOut({ employers: 0, sites: 0, titles: 3 })).toEqual({ titles: 3 });
  });

  it("says how many were left out and by which list, and nothing for none", () => {
    expect(leftOutLine({ employers: 3, sites: 0 })).toBe("3 left out by your employer list");
    expect(leftOutLine({ employers: 0, sites: 1 })).toBe("1 left out by your job site list");
    expect(leftOutLine({ employers: 3, sites: 2 })).toBe("3 left out by your employer list, 2 by your job site list");
    expect(leftOutLine({ employers: 0, sites: 0, titles: 4 })).toBe("4 left out by your title filter");
    expect(leftOutLine({ employers: 3, sites: 2, titles: 1 })).toBe("3 left out by your employer list, 2 by your job site list, 1 by your title filter");
    expect(leftOutLine({ employers: 0, sites: 0 })).toBe("");
  });
});
