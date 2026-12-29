"use client";

import { useRouter } from "next/navigation";

import { useLocale, useT } from "@/components/locale";
import { Select } from "@/components/ui/select";
import { LOCALES } from "@/lib/i18n/translate";
import { LOCALE_COOKIE, rememberPreference } from "@/lib/ui-preferences";

/** The language of Dossier's own screens, kept in this browser as the colour scheme is. */
export function InterfaceLanguage() {
  const t = useT();
  const router = useRouter();
  return (
    <Select
      className="max-w-[420px]"
      label={t("Interface language")}
      hint={t("For Dossier's own screens, in this browser. What isn't translated yet stays in English. Your documents have their own language, in Documents.")}
      value={useLocale()}
      onChange={(event) => {
        rememberPreference(LOCALE_COOKIE, event.target.value);
        router.refresh();
      }}
    >
      {LOCALES.map(({ value, label }) => (
        <option key={value} value={value} lang={value}>
          {label}
        </option>
      ))}
    </Select>
  );
}
