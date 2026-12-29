import { describe, expect, it } from "vitest";

import { ptBR } from "./pt-BR";
import { parseLocale, translator } from "./translate";

const placeholders = (text: string) => (text.match(/\{\w+\}/g) ?? []).sort();

describe("translator", () => {
  it("translates, filling in the values", () => {
    const t = translator(ptBR);
    expect(t("Settings")).toBe("Configurações");
    expect(t("{role} at {company}", { role: "Designer", company: "Ledgerly" })).toBe("Designer na empresa Ledgerly");
  });

  it("shows the English text where there's no translation", () => {
    expect(translator({})("{percent}% complete", { percent: 0 })).toBe("0% complete");
  });

  it("leaves braces in a value alone", () => {
    expect(translator({})("{role} at {company}", { role: "{company}", company: "Acme" })).toBe("{company} at Acme");
  });
});

describe("pt-BR", () => {
  it("keeps every message's values", () => {
    for (const [message, translation] of Object.entries(ptBR)) expect(placeholders(translation), message).toEqual(placeholders(message));
  });
});

describe("parseLocale", () => {
  it("takes a language Dossier has, and English otherwise", () => {
    expect(parseLocale("pt-BR")).toBe("pt-BR");
    expect(parseLocale("xx")).toBe("en");
    expect(parseLocale(undefined)).toBe("en");
  });
});
