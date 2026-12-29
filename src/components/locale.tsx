"use client";

import { createContext, use, type ReactNode } from "react";

import { translator, type Locale, type Messages, type Translate } from "@/lib/i18n/translate";

const LocaleContext = createContext<{ locale: Locale; messages: Messages }>({ locale: "en", messages: {} });

/** Gives the components inside it the interface's language. Only the chosen one's messages reach the browser. */
export function LocaleProvider({ locale, messages, children }: { locale: Locale; messages: Messages; children: ReactNode }) {
  return <LocaleContext value={{ locale, messages }}>{children}</LocaleContext>;
}

/** For the `lang` of what's translated: the page itself stays `en` while most screens are. */
export function useLocale(): Locale {
  return use(LocaleContext).locale;
}

/** Translates the interface's own texts: `const t = useT()`, then `t("Settings")`. */
export function useT(): Translate {
  return translator(use(LocaleContext).messages);
}
