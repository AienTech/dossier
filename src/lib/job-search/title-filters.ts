// UI-configurable title phrase & spoken-language filtering for Job search.
// Shared by Settings → Job search, Positions library, portal searches, and
// Dossier's server actions. Pure TypeScript (safe for client & server imports).

/** Maximum number of excluded title words/phrases kept in Settings. */
export const TITLE_TERMS_MOST = 100;
const TERM_MOST = 100;

/** Canonical language codes and common aliases/spellings in titles or Profile → Languages. */
const LANGUAGE_DEFS: readonly { code: string; label: string; aliases: readonly string[] }[] = [
  { code: "en", label: "English", aliases: ["english", "ingles", "inglês", "eng"] },
  { code: "pt", label: "Portuguese", aliases: ["portuguese", "portugues", "português", "pt-pt", "pt-br"] },
  { code: "de", label: "German", aliases: ["german", "deutsch", "alemao", "alemão"] },
  { code: "fr", label: "French", aliases: ["french", "francais", "français", "frances", "francês"] },
  { code: "es", label: "Spanish", aliases: ["spanish", "espanol", "español", "espanhol", "castilian", "castellano"] },
  { code: "it", label: "Italian", aliases: ["italian", "italiano"] },
  { code: "nl", label: "Dutch", aliases: ["dutch", "nederlands", "flemish", "vlaams"] },
  { code: "he", label: "Hebrew", aliases: ["hebrew", "ivrit", "hebraico"] },
  { code: "el", label: "Greek", aliases: ["greek", "hellenic", "grego"] },
  { code: "ar", label: "Arabic", aliases: ["arabic", "arabe", "árabe"] },
  { code: "pl", label: "Polish", aliases: ["polish", "polski", "polaco"] },
  { code: "sv", label: "Swedish", aliases: ["swedish", "svenska", "sueco"] },
  { code: "da", label: "Danish", aliases: ["danish", "dansk", "dinamarques", "dinamarquês"] },
  { code: "no", label: "Norwegian", aliases: ["norwegian", "norsk", "bokmal", "bokmål", "noruegues", "norueguês"] },
  { code: "fi", label: "Finnish", aliases: ["finnish", "suomi", "finlandes", "finlandês"] },
  { code: "ru", label: "Russian", aliases: ["russian", "russky", "russo"] },
  { code: "uk", label: "Ukrainian", aliases: ["ukrainian", "ucraniano"] },
  { code: "tr", label: "Turkish", aliases: ["turkish", "turkce", "türkçe", "turco"] },
  { code: "ja", label: "Japanese", aliases: ["japanese", "nihongo", "japones", "japonês"] },
  { code: "ko", label: "Korean", aliases: ["korean", "hangul", "coreano"] },
  { code: "zh", label: "Chinese", aliases: ["chinese", "mandarin", "cantonese", "chines", "chinês"] },
  { code: "cs", label: "Czech", aliases: ["czech", "cesky", "česky", "checo"] },
  { code: "hu", label: "Hungarian", aliases: ["hungarian", "magyar", "hungaro", "húngaro"] },
  { code: "ro", label: "Romanian", aliases: ["romanian", "romana", "română", "romeno"] },
  { code: "hi", label: "Hindi", aliases: ["hindi"] },
];

const ALIAS_TO_DEF = new Map<string, { code: string; label: string }>();
const ALL_ALIASES: string[] = [];
for (const def of LANGUAGE_DEFS) {
  ALIAS_TO_DEF.set(def.code, { code: def.code, label: def.label });
  for (const alias of def.aliases) {
    ALIAS_TO_DEF.set(alias.toLowerCase(), { code: def.code, label: def.label });
    ALL_ALIASES.push(alias.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  }
}
// Match longer aliases first so e.g. "portuguese" matches before shorter tokens.
const LANG_PATTERN = ALL_ALIASES.toSorted((a, b) => b.length - a.length).join("|");

const FLUENCY_AFTER_RE = new RegExp(
  `(?:^|[^\\p{L}\\p{N}])(${LANG_PATTERN})[-\\s]+(?:speaking|speaker|speakers|fluent|fluency|native|bilingual|required|only)(?=$|[^\\p{L}\\p{N}])`,
  "giu",
);
const FLUENCY_BEFORE_RE = new RegExp(
  `(?:^|[^\\p{L}\\p{N}])(?:fluent|native|bilingual)\\s+(?:in\\s+)?(${LANG_PATTERN})(?=$|[^\\p{L}\\p{N}])`,
  "giu",
);
const FLUENCY_TAG_RE = new RegExp(
  `[\\(\\[\\-–—|]\\s*(${LANG_PATTERN})(?:\\s*(?:speaking|speaker|speakers|fluent|native|only|required|c1|c2|b2))?\\s*(?=[\\)\\]]|$)`,
  "giu",
);
const OR_LANG_BEFORE_RE = new RegExp(`(?:^|[^\\p{L}\\p{N}])(${LANG_PATTERN})\\s*(?:\\/|or)\\s*$`, "iu");
const OR_LANG_AFTER_RE = new RegExp(`^\\s*(?:\\/|or)\\s*(${LANG_PATTERN})(?=$|[^\\p{L}\\p{N}])`, "iu");

const SCRIPT_CHECKS: readonly { re: RegExp; codes: readonly string[]; label: string }[] = [
  { re: /[\u0590-\u05FF]/, codes: ["he"], label: "Hebrew" },
  { re: /[\u0370-\u03FF]/, codes: ["el"], label: "Greek" },
  { re: /[\u0400-\u04FF]/, codes: ["ru", "uk"], label: "Cyrillic" },
  { re: /[\u0600-\u06FF]/, codes: ["ar"], label: "Arabic" },
  { re: /[\u3040-\u30FF\u4E00-\u9FFF]/, codes: ["ja", "zh"], label: "CJK" },
  { re: /[\uAC00-\uD7AF]/, codes: ["ko"], label: "Korean" },
];

// Unambiguous German and French job title nouns (ignores "(m/w/d)", which English postings in Germany also use).
const GERMAN_TITLE_RE = /\b(entwickler|entwicklerin|softwareentwickler|systemadministrator|projektleiter|architektin|berater|beraterin|öffentlicher\s+dienst|sachbearbeiter)\b/i;
const FRENCH_TITLE_RE = /\b(ingénieur|ingenieur|développeur|developpeur|architecte\s+logiciel|chef\s+de\s+projet)\b/i;

function wordsOf(value: string): string[] {
  return value
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()
    .split(" ")
    .filter(Boolean);
}

function resolveLang(raw: string): { code: string; label: string } | null {
  const key = raw.trim().toLowerCase();
  if (ALIAS_TO_DEF.has(key)) return ALIAS_TO_DEF.get(key)!;
  const plain = key.normalize("NFKD").replace(/\p{M}/gu, "");
  return ALIAS_TO_DEF.get(plain) ?? null;
}

function spokenCodesOf(spokenLanguages: readonly string[]): Set<string> {
  const codes = new Set<string>();
  for (const name of spokenLanguages) {
    const resolved = resolveLang(name);
    if (resolved) codes.add(resolved.code);
  }
  return codes;
}

/** Deduplicates lines as typed in Settings, one word or phrase per line. */
export function titleTermsFromText(text: string): string[] {
  const seen = new Set<string>();
  const terms: string[] = [];
  for (const line of text.split("\n")) {
    const term = line.trim().replace(/\s+/g, " ").slice(0, TERM_MOST);
    const key = wordsOf(term).join(" ");
    if (!key || seen.has(key)) continue;
    seen.add(key);
    terms.push(term);
    if (terms.length === TITLE_TERMS_MOST) break;
  }
  return terms;
}

/** The excluded phrase matched as contiguous whole words against `title`, or null. */
export function excludedTitleTerm(title: string | null | undefined, list: readonly string[]): string | null {
  const words = wordsOf(title ?? "");
  if (words.length === 0) return null;
  for (const term of list) {
    const wanted = wordsOf(term);
    if (wanted.length === 0 || wanted.length > words.length) continue;
    for (let start = 0; start + wanted.length <= words.length; start++) {
      if (wanted.every((word, index) => words[start + index] === word)) return term;
    }
  }
  return null;
}

/**
 * Checks whether a posting title explicitly requires a spoken language not in
 * `spokenLanguages` (sourced from Profile → Languages). Returns the matched
 * language label, or null when allowed or indeterminate.
 */
export function requiresUnlistedLanguage(title: string | null | undefined, spokenLanguages: readonly string[]): string | null {
  const text = (title ?? "").trim();
  if (!text || spokenLanguages.length === 0) return null;
  const spokenCodes = spokenCodesOf(spokenLanguages);
  if (spokenCodes.size === 0) return null;

  for (const pattern of [FLUENCY_AFTER_RE, FLUENCY_BEFORE_RE, FLUENCY_TAG_RE]) {
    pattern.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = pattern.exec(text)) !== null) {
      const def = resolveLang(match[1]);
      if (!def || spokenCodes.has(def.code)) continue;
      // Allow "German or English speaking" / "Hebrew / English" when a spoken language satisfies the alternative.
      const before = text.slice(Math.max(0, match.index - 24), match.index + match[0].indexOf(match[1]));
      const after = text.slice(match.index + match[0].length, match.index + match[0].length + 24);
      const beforeAlt = OR_LANG_BEFORE_RE.exec(before);
      const afterAlt = OR_LANG_AFTER_RE.exec(after);
      const beforeDef = beforeAlt ? resolveLang(beforeAlt[1]) : null;
      const afterDef = afterAlt ? resolveLang(afterAlt[1]) : null;
      if ((beforeDef && spokenCodes.has(beforeDef.code)) || (afterDef && spokenCodes.has(afterDef.code))) continue;
      return def.label;
    }
  }

  for (const check of SCRIPT_CHECKS) {
    if (check.re.test(text) && !check.codes.some((code) => spokenCodes.has(code))) {
      return check.label;
    }
  }

  if (!spokenCodes.has("de") && GERMAN_TITLE_RE.test(text)) return "German";
  if (!spokenCodes.has("fr") && FRENCH_TITLE_RE.test(text)) return "French";

  return null;
}

/** True when a posting title should be hidden/excluded by the UI Settings filters. */
export function isPostingTitleFiltered(
  title: string | null | undefined,
  opts: { excludedTitleTerms: readonly string[]; matchProfileLanguages: boolean; spokenLanguages: readonly string[] },
): boolean {
  if (opts.excludedTitleTerms.length > 0 && excludedTitleTerm(title, opts.excludedTitleTerms) !== null) return true;
  if (opts.matchProfileLanguages && requiresUnlistedLanguage(title, opts.spokenLanguages) !== null) return true;
  return false;
}
