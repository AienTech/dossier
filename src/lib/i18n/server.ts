import "server-only";

import { cookies } from "next/headers";

import { LOCALE_COOKIE } from "@/lib/ui-preferences";

import { ptBR } from "./pt-BR";
import { parseLocale, type Locale, type Messages } from "./translate";

const MESSAGES: Record<Locale, Messages> = { en: {}, "pt-BR": ptBR };

/** The interface's language, as this browser chose it, and its messages. */
export async function loadLocale(): Promise<{ locale: Locale; messages: Messages }> {
  const locale = parseLocale((await cookies()).get(LOCALE_COOKIE)?.value);
  return { locale, messages: MESSAGES[locale] };
}
