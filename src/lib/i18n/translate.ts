import type { ptBR } from "./pt-BR";

// The interface's language. The English text is the key, so the code reads as
// it did and what has no translation shows in English. The keys come from
// pt-BR.ts: a text passed to `t` that isn't there fails the type check.

export const LOCALES = [
  { value: "en", label: "English" },
  { value: "pt-BR", label: "Português (Brasil)" },
] as const;

export type Locale = (typeof LOCALES)[number]["value"];

/** The language chosen in Settings; English without a choice. */
export function parseLocale(value: string | undefined): Locale {
  return LOCALES.find((locale) => locale.value === value)?.value ?? "en";
}

export type Message = keyof typeof ptBR;
export type Messages = Partial<Record<Message, string>>;
export type Translate = (message: Message, values?: Record<string, string | number>) => string;

/** `t("Hide {name}'s pages", { name })`: the message in the language of `messages`, with its values filled in. */
export function translator(messages: Messages): Translate {
  return (message, values = {}) => (messages[message] ?? message).replace(/\{(\w+)\}/g, (placeholder, name: string) => String(values[name] ?? placeholder));
}
