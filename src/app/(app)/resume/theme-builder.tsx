"use client";

import { RadioGroup } from "radix-ui";
import { useId, useState, type ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { PhotoPosition, SidebarStyle, ThemeFont } from "@/generated/prisma/enums";
import { cn } from "@/lib/cn";
import {
  matchPatternSizePreset,
  MAX_PATTERN_REACH,
  MIN_PATTERN_REACH,
  PATTERN_REACH_STEP,
  patternSwatchBackground,
  THEME_PATTERN_OPTIONS,
  THEME_PATTERN_SIZE_PRESETS,
  type ThemePatternId,
} from "@/lib/theme-patterns";
import {
  ACCENTS,
  ALIGNMENTS,
  DATE_STYLES,
  DENSITIES,
  HEADER_STYLES,
  HEADING_STYLES,
  HIGHLIGHTS,
  LANGUAGE_STYLES,
  LAYOUTS,
  NAME_STYLES,
  PAGE_STYLES,
  PAPER_SIZES,
  PHOTO_POSITIONS,
  PHOTO_SHAPES,
  PHOTO_SIZES,
  SIDEBAR_STYLES,
  THEME_FONTS,
  WORD_MAX_LENGTH,
  accentName,
  hasSidebar,
  highlightName,
  needsHighlight,
  pageHeldBack,
  readableOnPage,
  unitsToMm,
  type ThemeData,
} from "@/lib/themes";

/** A theme being customised: a custom theme's id, or null for a new one. */
export type ThemeDraft = Omit<ThemeData, "id" | "builtIn"> & { id: string | null };

/** Where the builder starts: a copy named "My theme" of a built-in, or the custom theme itself. */
export function draftFrom({ builtIn, id, ...theme }: ThemeData): ThemeDraft {
  return builtIn ? { ...theme, id: null, name: "My theme" } : { ...theme, id };
}

const options = <T extends string>(labels: Record<T, { label: string }>) =>
  (Object.keys(labels) as T[]).map((value) => ({ value, label: labels[value].label }));

const FONT_OPTIONS = Object.values(ThemeFont).map((font) => ({
  value: font,
  label: THEME_FONTS[font].label,
  font: THEME_FONTS[font].family,
}));

type ThemeBuilderProps = {
  draft: ThemeDraft;
  onChange: (draft: ThemeDraft) => void;
  onSave: () => void;
  onCancel: () => void;
  saving: boolean;
};

const formatReach = (units: number) => {
  if (units <= 0) return "Off";
  const pct = Math.round((units / PAPER_SIZES.A4.pageHeight) * 100);
  const mm = Math.round(unitsToMm(units, "A4"));
  return `${pct}% · ${mm} mm`;
};

/** The Customize tab (RES-3): every change shows in the preview as you make it. */
export function ThemeBuilder({ draft, onChange, onSave, onCancel, saving }: ThemeBuilderProps) {
  const [separateToggle, setSeparateToggle] = useState(false);
  // A page colour, a glow and a disc only exist in a highlight: choosing one without a highlight picks the first.
  const set =
    <K extends keyof ThemeDraft>(key: K) =>
    (value: ThemeDraft[K]) => {
      const next = { ...draft, [key]: value };
      onChange(needsHighlight(next) && !next.highlight ? { ...next, highlight: HIGHLIGHTS[0].value } : next);
    };
  // Minimal's grey and custom colours aren't swatches; keep them on offer while they're the draft's colour.
  const accents = ACCENTS.some((accent) => accent.value === draft.accent)
    ? ACCENTS
    : [{ value: draft.accent, name: accentName(draft.accent) }, ...ACCENTS];
  const split = hasSidebar(draft.layout);
  const matchedPreset = matchPatternSizePreset(draft.patternTop, draft.patternBottom);
  const isSeparate = separateToggle || (draft.patternTop !== draft.patternBottom && matchedPreset === null);
  const setReach = (patternTop: number, patternBottom: number) => onChange({ ...draft, patternTop, patternBottom });
  // The highlight is offered where something would draw in it: what needs one, a quote mark, or a dark panel's titles.
  const highlightUsed = needsHighlight(draft) || draft.quoteMark || (split && draft.sidebarStyle === SidebarStyle.DARK);
  const highlights = !draft.highlight || HIGHLIGHTS.some((highlight) => highlight.value === draft.highlight) ? HIGHLIGHTS : [{ value: draft.highlight, name: highlightName(draft.highlight) }, ...HIGHLIGHTS];

  return (
    <form
      className="flex flex-col gap-[22px]"
      onSubmit={(event) => {
        event.preventDefault();
        onSave();
      }}
    >
      <Input
        label="Theme name"
        value={draft.name}
        maxLength={60}
        placeholder="My theme"
        onChange={(event) => set("name")(event.target.value)}
      />
      <Choices label="Heading font" value={draft.headFont} options={FONT_OPTIONS} onChange={set("headFont")} />
      <Choices label="Body font" value={draft.bodyFont} options={FONT_OPTIONS} onChange={set("bodyFont")} />
      <Group
        label="Accent"
        hint={readableOnPage(draft.accent, draft) ? undefined : "This color is light, so text in it is hard to read. A darker one works better."}
      >
        {(labelId) => (
          <>
            <RadioGroup.Root
              aria-labelledby={labelId}
              orientation="horizontal"
              value={draft.accent}
              onValueChange={set("accent")}
              className="flex flex-wrap gap-1.5"
            >
              {accents.map((accent) => (
                <RadioGroup.Item
                  key={accent.value}
                  value={accent.value}
                  aria-label={accent.name}
                  title={accent.name}
                  className="size-7 rounded-full data-[state=checked]:shadow-[0_0_0_2px_var(--color-paper),0_0_0_4px_var(--color-ink)]"
                  style={{ background: accent.value }}
                />
              ))}
            </RadioGroup.Root>
            <CustomColor value={draft.accent} onChange={set("accent")} />
          </>
        )}
      </Group>
      <Choices label="Page" value={draft.pageStyle} options={options(PAGE_STYLES)} onChange={set("pageStyle")} />
      {highlightUsed && (
        <Group
          label="Highlight"
          hint={
            pageHeldBack(draft)
              ? "This color is dark, so the page takes less of it and text stays readable."
              : "A second color for shapes: the page, a glow, a disc, a quote mark. Text is never set in it on the page."
          }
        >
          {(labelId) => (
            <>
              <RadioGroup.Root aria-labelledby={labelId} orientation="horizontal" value={draft.highlight} onValueChange={set("highlight")} className="flex flex-wrap gap-1.5">
                {highlights.map((highlight) => (
                  <RadioGroup.Item
                    key={highlight.value}
                    value={highlight.value}
                    aria-label={highlight.name}
                    title={highlight.name}
                    className="size-7 rounded-full border border-line-field data-[state=checked]:shadow-[0_0_0_2px_var(--color-paper),0_0_0_4px_var(--color-ink)]"
                    style={{ background: highlight.value }}
                  />
                ))}
              </RadioGroup.Root>
              <CustomColor value={draft.highlight || HIGHLIGHTS[0].value} onChange={set("highlight")} label="highlight" />
            </>
          )}
        </Group>
      )}
      <Group
        label="Background pattern"
        hint="Light vector shapes drawn at the top and bottom of every page. Never adds characters to the PDF text."
      >
        {(labelId) => (
          <>
            {draft.pattern && (
              <Checkbox
                label="Apply accent color to background pattern"
                checked={draft.patternAccent}
                onChange={(event) => set("patternAccent")(event.target.checked)}
              />
            )}
            <RadioGroup.Root
              aria-labelledby={labelId}
              value={draft.pattern}
              onValueChange={(next) => set("pattern")(next)}
              className="grid grid-cols-2 gap-2"
            >
              {THEME_PATTERN_OPTIONS.map((option) => {
                const bg = patternSwatchBackground(option.value as ThemePatternId | "", draft.accent, draft.patternAccent);
                return (
                  <RadioGroup.Item
                    key={option.value || "none"}
                    value={option.value}
                    className={cn(
                      "rounded-control border border-line-field bg-card p-2 text-left transition-colors hover:border-line-strong",
                      "data-[state=checked]:border-primary data-[state=checked]:ring-2 data-[state=checked]:ring-primary",
                    )}
                  >
                    <span
                      aria-hidden
                      className="block h-[38px] w-full rounded-[4px] bg-white ring-1 ring-black/10"
                      style={bg ? { background: bg } : undefined}
                    />
                    <span className="mt-1.5 block truncate text-xs font-medium text-ink">{option.label}</span>
                  </RadioGroup.Item>
                );
              })}
            </RadioGroup.Root>
            {draft.pattern && (
              <div className="mt-2 flex flex-col gap-3 rounded-control border border-line-card bg-card p-3">
                <span className="text-label text-muted">Pattern size</span>
                <RadioGroup.Root
                  aria-label="Pattern size"
                  orientation="horizontal"
                  value={matchedPreset ?? ""}
                  onValueChange={(value) => {
                    const preset = THEME_PATTERN_SIZE_PRESETS.find((entry) => entry.value === value);
                    if (preset) setReach(preset.top, preset.bottom);
                  }}
                  className="flex flex-wrap gap-1.5"
                >
                  {THEME_PATTERN_SIZE_PRESETS.map((preset) => (
                    <RadioGroup.Item
                      key={preset.value}
                      value={preset.value}
                      className={cn(
                        "rounded-control border border-line-field bg-paper px-2.5 py-1.5 text-xs font-medium text-ink hover:border-line-strong",
                        "data-[state=checked]:border-primary data-[state=checked]:bg-primary data-[state=checked]:text-on-primary",
                      )}
                    >
                      {preset.label}
                    </RadioGroup.Item>
                  ))}
                </RadioGroup.Root>
                {isSeparate ? (
                  <>
                    <ReachSlider
                      label="Max length from top"
                      value={draft.patternTop}
                      onChange={(value) => setReach(value, draft.patternBottom)}
                    />
                    <ReachSlider
                      label="Max length from bottom"
                      value={draft.patternBottom}
                      onChange={(value) => setReach(draft.patternTop, value)}
                    />
                  </>
                ) : (
                  <ReachSlider
                    label="Max length (top & bottom)"
                    readout={
                      draft.patternTop === draft.patternBottom
                        ? formatReach(draft.patternTop)
                        : `Top ${formatReach(draft.patternTop)} · Bottom ${formatReach(draft.patternBottom)}`
                    }
                    value={draft.patternTop}
                    onChange={(value) => setReach(value, value)}
                  />
                )}
                <Checkbox
                  label="Set top and bottom separately"
                  checked={isSeparate}
                  onChange={(event) => {
                    const next = event.target.checked;
                    setSeparateToggle(next);
                    if (!next && draft.patternTop !== draft.patternBottom && matchedPreset === null) {
                      setReach(draft.patternTop, draft.patternTop);
                    }
                  }}
                />
              </div>
            )}
          </>
        )}
      </Group>
      <Choices label="Layout" value={draft.layout} options={options(LAYOUTS)} onChange={set("layout")} />
      {split && <Choices label="Sidebar" value={draft.sidebarStyle} options={options(SIDEBAR_STYLES)} onChange={set("sidebarStyle")} />}
      {split && (
        <Checkbox
          label="Keep this layout on tailored resumes"
          hint="Otherwise a tailored resume folds the sidebar into one column, unless you switch it on there."
          checked={draft.keepsLayout}
          onChange={(event) => set("keepsLayout")(event.target.checked)}
        />
      )}
      <Choices
        label="Header"
        value={split ? "LEFT" : draft.align}
        options={options(ALIGNMENTS)}
        onChange={set("align")}
        disabled={split}
        hint={split ? "Sidebar layouts always align the header left." : undefined}
      />
      <Choices label="Header style" value={draft.headerStyle} options={options(HEADER_STYLES)} onChange={set("headerStyle")} />
      <Choices label="Name" value={draft.nameStyle} options={options(NAME_STYLES)} onChange={set("nameStyle")} />
      <Choices
        label="Photo"
        value={draft.photoShape}
        options={options(PHOTO_SHAPES)}
        onChange={set("photoShape")}
        hint="Your photo from Profile → Basics, while it's shown on resumes."
      />
      <Choices label="Photo size" value={draft.photoSize} options={options(PHOTO_SIZES)} onChange={set("photoSize")} />
      <Choices
        label="Photo position"
        // Only sidebar layouts have a sidebar to put it in; the others show it at the end of the header.
        value={!split && draft.photoPosition === PhotoPosition.SIDEBAR ? PhotoPosition.HEADER_END : draft.photoPosition}
        options={options(PHOTO_POSITIONS).filter((option) => split || option.value !== PhotoPosition.SIDEBAR)}
        onChange={set("photoPosition")}
      />
      <Choices label="Section titles" value={draft.headingStyle} options={options(HEADING_STYLES)} onChange={set("headingStyle")} />
      <Choices label="Dates" value={draft.dateStyle} options={options(DATE_STYLES)} onChange={set("dateStyle")} />
      <Choices label="Language levels" value={draft.languageStyle} options={options(LANGUAGE_STYLES)} onChange={set("languageStyle")} />
      <Group label="Ornaments">
        {(labelId) => (
          <div role="group" aria-labelledby={labelId} className="flex flex-col gap-2.5">
            <Checkbox label="A bar down the edge of every page" checked={draft.edgeBar} onChange={(event) => set("edgeBar")(event.target.checked)} />
            <Checkbox label="A glow behind the name" checked={draft.glow} onChange={(event) => set("glow")(event.target.checked)} />
            <Checkbox label="A quote mark on the summary" checked={draft.quoteMark} onChange={(event) => set("quoteMark")(event.target.checked)} />
            <Checkbox label="The headline in handwriting" checked={draft.scriptHeadline} onChange={(event) => set("scriptHeadline")(event.target.checked)} />
            <Checkbox label="A word on its side in the margin" checked={draft.verticalWord} onChange={(event) => set("verticalWord")(event.target.checked)} />
            {draft.verticalWord && (
              <Input
                label="The word"
                value={draft.word}
                maxLength={WORD_MAX_LENGTH}
                placeholder="Resume"
                hint="Left empty, it's what the document is called in its language. Job sites read this word with the rest of your resume."
                onChange={(event) => set("word")(event.target.value)}
              />
            )}
          </div>
        )}
      </Group>
      <Choices label="Spacing" value={draft.density} options={options(DENSITIES)} onChange={set("density")} />
      <div className="flex gap-2 pt-1.5">
        <Button type="submit" className="flex-1" disabled={saving}>
          {saving ? "Saving…" : "Save theme"}
        </Button>
        <Button type="button" variant="secondary" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </form>
  );
}

const HEX = /^#[0-9a-f]{6}$/i;

function ReachSlider({
  label,
  value,
  readout,
  onChange,
}: {
  label: string;
  value: number;
  readout?: string;
  onChange: (value: number) => void;
}) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="flex items-baseline justify-between gap-2 text-xs">
        <span className="text-muted">{label}</span>
        <span className="tabular-nums font-medium text-ink">{readout ?? formatReach(value)}</span>
      </span>
      <input
        type="range"
        aria-label={label}
        min={MIN_PATTERN_REACH}
        max={MAX_PATTERN_REACH}
        step={PATTERN_REACH_STEP}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
        className="w-full accent-primary"
      />
    </label>
  );
}

/**
 * Any accent: the system colour picker, and the colour as hex to type or
 * paste ("1f6f5c" works too). Typing takes effect once it's a whole colour;
 * the rest of the time the field shows the draft's.
 */
function CustomColor({ value, onChange, label }: { value: string; onChange: (accent: string) => void; label?: string }) {
  const [typing, setTyping] = useState<string | null>(null);
  // Two of them on the form need names of their own.
  const names = label ? { picker: `Custom ${label} color`, hex: `Hex ${label} color` } : { picker: "Custom color", hex: "Hex color" };
  return (
    <div className="flex items-center gap-2">
      <input
        type="color"
        aria-label={names.picker}
        title={names.picker}
        value={value}
        onChange={(event) => onChange(event.target.value.toLowerCase())}
        className="size-[34px] flex-none cursor-pointer rounded-control border border-line-field bg-card p-[3px] hover:border-line-strong"
      />
      <Input
        aria-label={names.hex}
        value={typing ?? value}
        maxLength={7}
        spellCheck={false}
        autoComplete="off"
        onFocus={() => setTyping(value)}
        onBlur={() => setTyping(null)}
        onChange={(event) => {
          const text = event.target.value.trim();
          setTyping(text);
          const hex = text.startsWith("#") ? text : `#${text}`;
          if (HEX.test(hex)) onChange(hex.toLowerCase());
        }}
        className="w-[112px]"
        inputClassName="py-[7px] font-mono text-control"
      />
    </div>
  );
}

function Group({ label, hint, children }: { label: string; hint?: string; children: (labelId: string) => ReactNode }) {
  const labelId = useId();
  return (
    <div className="flex flex-col gap-[9px]">
      <span id={labelId} className="text-label text-muted">
        {label}
      </span>
      {children(labelId)}
      {hint && <p className="text-label text-muted">{hint}</p>}
    </div>
  );
}

/** One choice out of a few, shown as chips; a radio group underneath. */
function Choices<T extends string>({
  label,
  value,
  options,
  onChange,
  disabled,
  hint,
}: {
  label: string;
  value: T;
  options: { value: T; label: string; font?: string }[];
  onChange: (value: T) => void;
  disabled?: boolean;
  hint?: string;
}) {
  return (
    <Group label={label} hint={hint}>
      {(labelId) => (
        <RadioGroup.Root
          aria-labelledby={labelId}
          orientation="horizontal"
          value={value}
          onValueChange={(next) => onChange(next as T)}
          disabled={disabled}
          className="flex flex-wrap gap-1.5"
        >
          {options.map((option) => (
            <RadioGroup.Item
              key={option.value}
              value={option.value}
              className={cn(
                "rounded-control border border-line-field bg-card px-3 py-[7px] text-control text-ink hover:border-line-strong",
                "data-[state=checked]:border-primary data-[state=checked]:bg-primary data-[state=checked]:text-on-primary",
                "disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:border-line-field",
              )}
              style={option.font ? { fontFamily: option.font } : undefined}
            >
              {option.label}
            </RadioGroup.Item>
          ))}
        </RadioGroup.Root>
      )}
    </Group>
  );
}
