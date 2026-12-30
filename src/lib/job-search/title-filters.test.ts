import { describe, expect, it } from "vitest";

import { excludedTitleTerm, isPostingTitleFiltered, requiresUnlistedLanguage, titleTermsFromText } from "./title-filters";

describe("titleTermsFromText", () => {
  it("trims, collapses whitespace, skips blanks, and deduplicates case-insensitively", () => {
    expect(titleTermsFromText("  Engagement   Manager \n\nengagement manager\nPolizei\n")).toEqual([
      "Engagement Manager",
      "Polizei",
    ]);
  });
});

describe("excludedTitleTerm", () => {
  it("matches contiguous whole words only", () => {
    expect(excludedTitleTerm("Senior Engagement Manager (EMEA)", ["Engagement Manager"])).toBe("Engagement Manager");
    expect(excludedTitleTerm("Software Engineer", ["Eng"])).toBeNull();
  });
});

describe("requiresUnlistedLanguage", () => {
  it("filters explicit unlisted fluency tags and non-Latin scripts while keeping alternatives and (m/w/d)", () => {
    const spoken = ["English", "Portuguese"];
    expect(requiresUnlistedLanguage("Backend Engineer (German-speaking)", spoken)).toBe("German");
    expect(requiresUnlistedLanguage("Staff Engineer (Fluent in French)", spoken)).toBe("French");
    expect(requiresUnlistedLanguage("Solutions Architect - German or English speaking", spoken)).toBeNull();
    expect(requiresUnlistedLanguage("Senior Platform Engineer (m/w/d)", spoken)).toBeNull();
    expect(requiresUnlistedLanguage("מהנדס תוכנה", spoken)).toBe("Hebrew");
    expect(requiresUnlistedLanguage("Senior AI Engineer (Portuguese)", spoken)).toBeNull();
  });
});

describe("isPostingTitleFiltered", () => {
  it("combines excluded terms and spoken-language gating cleanly", () => {
    const opts = { excludedTitleTerms: ["Customer Success Manager"], matchProfileLanguages: true, spokenLanguages: ["English"] };
    expect(isPostingTitleFiltered("Customer Success Manager", opts)).toBe(true);
    expect(isPostingTitleFiltered("Softwareentwickler", opts)).toBe(true);
    expect(isPostingTitleFiltered("Principal Platform Engineer", opts)).toBe(false);
    expect(isPostingTitleFiltered("Softwareentwickler", { ...opts, matchProfileLanguages: false })).toBe(false);
  });
});
