"use client";

import { useLayoutEffect, useRef, useState, useSyncExternalStore, type CSSProperties, type ReactNode } from "react";

import { cn } from "@/lib/cn";
import { PAGE_WIDTH } from "@/lib/themes";

import styles from "./document.module.css";

/** The canvas between two sheets of a paged preview, in page units. */
const SHEET_GAP = 32;

/** Zoom modes for interactive document previews: 100% cap ("default"), fit-to-width, fit-to-height, or a percentage (50–200). */
export type PreviewZoomMode = "default" | "fit-width" | "fit-height" | number;

/** Discrete zoom percentages used by the − / + stepper buttons. */
export const ZOOM_STEPS = [50, 67, 75, 90, 100, 110, 125, 150, 175, 200] as const;

const DEFAULT_ZOOM_STORAGE_KEY = "dossier.previewZoom";
const MIN_UNIT_PX = 0.35;
const MAX_UNIT_PX = 2.5;
const DEFAULT_PAGE_HEIGHT = 905.14;

function parseStoredZoom(raw: string | null): PreviewZoomMode | null {
  if (raw === "default" || raw === "fit-width" || raw === "fit-height") return raw;
  if (!raw) return null;
  const parsed = Number(raw);
  return Number.isInteger(parsed) && parsed >= ZOOM_STEPS[0] && parsed <= ZOOM_STEPS[ZOOM_STEPS.length - 1] ? parsed : null;
}

const clampUnit = (unit: number) => Math.min(MAX_UNIT_PX, Math.max(MIN_UNIT_PX, unit));

const memoryZoom = new Map<string, string>();
const zoomListeners = new Set<() => void>();

function subscribeZoom(callback: () => void) {
  zoomListeners.add(callback);
  const onStorage = (event: StorageEvent) => {
    if (event.storageArea === window.localStorage) callback();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    zoomListeners.delete(callback);
    window.removeEventListener("storage", onStorage);
  };
}

function readStoredZoomRaw(storageKey: string): string | null {
  try {
    return window.localStorage.getItem(storageKey);
  } catch {
    return memoryZoom.get(storageKey) ?? null;
  }
}

function writeStoredZoom(storageKey: string, value: string): void {
  try {
    window.localStorage.setItem(storageKey, value);
  } catch {
    // Fall back to in-memory preference for restricted storage contexts.
    memoryZoom.set(storageKey, value);
  }
  for (const listener of zoomListeners) listener();
}

const never = () => () => {};

/** Whether the browser can lay a document out on sheets (column-wrap, Chromium 145+). */
function canPage(): boolean {
  return typeof CSS !== "undefined" && typeof CSS.supports === "function" && CSS.supports("column-wrap", "wrap");
}

/**
 * The page's height in page units. A paged preview lays the page out at the
 * paper's exact size, which the rounded --page-height is a fraction off.
 */
function pageHeightOf(style: CSSStyleDeclaration, paged: boolean): number {
  const number = (name: string) => Number(style.getPropertyValue(name)) || 0;
  if (!paged) return number("--page-height");
  const width = number("--paper-width");
  return width ? (PAGE_WIDTH * number("--paper-height")) / width : 0;
}

/**
 * What a page that paints to the paper's edge (E35-1) asks every sheet to
 * draw: its colour, and its edge bar on the side the document starts at.
 */
export function sheetPaint(style: CSSStyleDeclaration, dir: string): { style: CSSProperties; bar: boolean; dir: string } {
  const value = (name: string) => style.getPropertyValue(name).trim();
  const background = value("--sheet-bg");
  const bar = value("--bar-width") !== "";
  return {
    style: {
      ...(background && { background }),
      ...(bar && { "--bar-width": value("--bar-width"), "--bar-inset": value("--bar-inset"), "--accent": value("--accent") }),
    } as CSSProperties,
    bar,
    dir: dir === "rtl" ? "rtl" : "ltr",
  };
}

/**
 * How many printed pages a rendered document fills. Printing turns the page
 * padding into margins on every page (printCss), so each page holds its
 * height minus the padding above and below. On a paged preview, each page's
 * bottom margin, the canvas and the next page's top margin come between two
 * pages' content.
 */
export function countPages(page: HTMLElement, { paged = false } = {}): number {
  const unit = page.offsetWidth / PAGE_WIDTH;
  if (!unit) return 1;
  const style = getComputedStyle(page);
  const padding = Number(style.getPropertyValue("--pad-y")) * 2;
  const between = paged ? padding + SHEET_GAP : 0;
  const content = page.offsetHeight / unit - padding;
  const perPage = pageHeightOf(style, paged) - padding;
  if (!(perPage > 0)) return 1;
  // offsetHeight is rounded to whole pixels (up to 2 units), so a full page
  // doesn't count as two.
  return Math.max(1, Math.ceil((content + between - 2) / (perPage + between)));
}

/**
 * A document on the grey canvas, scaled to fit the column (up to its real
 * size) with container units, and a label row above it. Where the browser
 * can, the document is laid out on the sheets it prints on and breaks where
 * the PDF does (document.module.css, "Paged preview"); elsewhere it's one long
 * page with a line where each page ends. `meta` can depend on the number of
 * pages the document fills.
 */
export function DocumentPreview({
  label,
  meta,
  notice,
  onPages,
  className,
  maxWidth = PAGE_WIDTH,
  zoomControls = false,
  defaultZoom = "default",
  storageKey = DEFAULT_ZOOM_STORAGE_KEY,
  children,
}: {
  label: ReactNode;
  meta?: ReactNode | ((pages: number) => ReactNode);
  /** A note between the label row and the page, e.g. what was left out to fit the page limit. */
  notice?: ReactNode | ((pages: number) => ReactNode);
  /** Told the number of pages after each measurement, for "Fit to one page" (public issue 69). */
  onPages?: (pages: number) => void;
  className?: string;
  /** How wide the page may grow, in pixels: its real size unless said, e.g. 820 on an application (E30-9). */
  maxWidth?: number;
  /** Show pinned Fit width / Fit height / zoom toolbar, persisting per browser. */
  zoomControls?: boolean;
  /** Initial zoom mode when `zoomControls` is enabled and no preference is stored yet. */
  defaultZoom?: PreviewZoomMode;
  /** localStorage key for the remembered zoom choice when `zoomControls` is enabled. */
  storageKey?: string;
  /** A document component, e.g. ResumeDocument. */
  children: ReactNode;
}) {
  const viewportRef = useRef<HTMLDivElement>(null);
  const noticeRef = useRef<HTMLDivElement>(null);
  const pageRef = useRef<HTMLDivElement>(null);
  const paged = useSyncExternalStore(never, canPage, () => false);
  const [pages, setPages] = useState(1);
  // The page's height and top padding in page units, for the sheets and page-end lines.
  const [pageHeight, setPageHeight] = useState(0);
  const [padY, setPadY] = useState(0);
  // What a bleed theme paints on every sheet (E35-1): the page sets it, the sheets draw it.
  const [sheetStyle, setSheetStyle] = useState<{ style: CSSProperties; bar: boolean; dir: string }>({ style: {}, bar: false, dir: "ltr" });
  const storedZoomRaw = useSyncExternalStore(
    zoomControls ? subscribeZoom : never,
    () => (zoomControls ? readStoredZoomRaw(storageKey) : null),
    () => null,
  );
  const zoomMode: PreviewZoomMode = zoomControls ? (parseStoredZoom(storedZoomRaw) ?? defaultZoom) : "default";
  const [viewportSize, setViewportSize] = useState<{ width: number; height: number }>({ width: 0, height: 0 });

  const chooseZoom = (next: PreviewZoomMode) => {
    if (!zoomControls) return;
    writeStoredZoom(storageKey, String(next));
  };

  // After every render, since a new theme can change the page padding
  // without changing its height, and whenever the page's size changes, e.g.
  // once the fonts have loaded. A paged preview has a fixed size, so the
  // page itself is watched too.
  useLayoutEffect(() => {
    const measure = () => {
      const vp = viewportRef.current;
      if (vp) {
        const cs = getComputedStyle(vp);
        const padX = (parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.paddingRight) || 0);
        const padTop = parseFloat(cs.paddingTop) || 0;
        const padBottom = Math.min(parseFloat(cs.paddingBottom) || 0, 48);
        const noticeH = noticeRef.current ? noticeRef.current.offsetHeight + 16 : 0;
        const rawW = vp.clientWidth > 0 ? Math.max(0, vp.clientWidth - padX - 2) : 0;
        const windowH = typeof window !== "undefined" ? window.innerHeight : 0;
        const isScrollBounded = (cs.overflowY === "auto" || cs.overflowY === "scroll") && (windowH <= 0 || vp.clientHeight < windowH + 40);
        const effectiveVpH = isScrollBounded ? vp.clientHeight : windowH > 0 ? Math.max(360, windowH - 140) : vp.clientHeight;
        const rawH = vp.clientHeight > 0 ? Math.max(0, effectiveVpH - padTop - padBottom - noticeH - 2) : 0;
        setViewportSize((prev) => (prev.width === rawW && prev.height === rawH ? prev : { width: rawW, height: rawH }));
      }
      const page = pageRef.current?.firstElementChild;
      if (!(page instanceof HTMLElement)) return;
      const style = getComputedStyle(page);
      const counted = countPages(page, { paged });
      setPages(counted);
      onPages?.(counted);
      setPageHeight(pageHeightOf(style, paged));
      setPadY(Number(style.getPropertyValue("--pad-y")) || 0);
      const painted = sheetPaint(style, page.dir);
      setSheetStyle((before) => (JSON.stringify(before) === JSON.stringify(painted) ? before : painted));
    };
    measure();
    const observer = new ResizeObserver(measure);
    if (viewportRef.current) observer.observe(viewportRef.current);
    if (pageRef.current) observer.observe(pageRef.current);
    if (pageRef.current?.firstElementChild) observer.observe(pageRef.current.firstElementChild);
    return () => observer.disconnect();
  });

  const sheets = paged && pageHeight > 0;
  const baseUnitPx = maxWidth / PAGE_WIDTH;
  const targetPageH = pageHeight > 0 ? pageHeight : DEFAULT_PAGE_HEIGHT;

  let unitCss = `min(${baseUnitPx}px, calc(100cqw / ${PAGE_WIDTH}))`;
  let effectiveUnitPx = viewportSize.width > 0 ? Math.min(baseUnitPx, viewportSize.width / PAGE_WIDTH) : baseUnitPx;

  if (zoomControls) {
    if (zoomMode === "fit-width") {
      effectiveUnitPx = viewportSize.width > 0 ? clampUnit(viewportSize.width / PAGE_WIDTH) : baseUnitPx;
      unitCss = viewportSize.width > 0 ? `${effectiveUnitPx}px` : `clamp(${MIN_UNIT_PX}px, calc(100cqw / ${PAGE_WIDTH}), ${MAX_UNIT_PX}px)`;
    } else if (zoomMode === "fit-height") {
      if (viewportSize.width > 0 && viewportSize.height > 0) {
        effectiveUnitPx = clampUnit(Math.min(viewportSize.width / PAGE_WIDTH, viewportSize.height / targetPageH));
        unitCss = `${effectiveUnitPx}px`;
      }
    } else if (typeof zoomMode === "number") {
      effectiveUnitPx = baseUnitPx * (zoomMode / 100);
      unitCss = `${effectiveUnitPx}px`;
    } else if (viewportSize.width > 0) {
      unitCss = `${effectiveUnitPx}px`;
    }
  }

  const effectivePercent = typeof zoomMode === "number" ? zoomMode : Math.round((effectiveUnitPx / baseUnitPx) * 100);
  const canZoomOut = effectivePercent > ZOOM_STEPS[0];
  const canZoomIn = effectivePercent < ZOOM_STEPS[ZOOM_STEPS.length - 1];
  const zoomOut = () => {
    const prev = [...ZOOM_STEPS].reverse().find((step) => step < effectivePercent - 1) ?? ZOOM_STEPS[0];
    chooseZoom(prev);
  };
  const zoomIn = () => {
    const next = ZOOM_STEPS.find((step) => step > effectivePercent + 1) ?? ZOOM_STEPS[ZOOM_STEPS.length - 1];
    chooseZoom(next);
  };

  const metaContent = typeof meta === "function" ? meta(pages) : meta;
  const noticeContent = typeof notice === "function" ? notice(pages) : notice;

  const pageNode = (
    <div
      ref={pageRef}
      className={cn("relative isolate w-fit", paged ? styles.paged : "shadow-page")}
      style={
        {
          "--sheet-gap": SHEET_GAP,
          // The page is shrunk from the paper's size, so the sheets give the preview its size.
          ...(sheets && {
            width: "calc(var(--u) * 640)",
            height: `calc(var(--u) * ${pages * pageHeight + (pages - 1) * SHEET_GAP})`,
          }),
        } as CSSProperties
      }
    >
      {children}
      {sheets &&
        Array.from({ length: pages }, (_, index) => (
          <div
            key={index}
            aria-hidden
            dir={sheetStyle.dir}
            className={cn(styles.sheet, sheetStyle.bar && styles.sheetBar)}
            style={{ ...sheetStyle.style, top: `calc(var(--u) * ${index * (pageHeight + SHEET_GAP)})`, height: `calc(var(--u) * ${pageHeight})` }}
          />
        ))}
      {!paged &&
        pageHeight > 0 &&
        Array.from({ length: pages - 1 }, (_, index) => (
          <div
            key={index}
            aria-hidden
            className={styles.pageEnd}
            data-page={index + 2}
            style={{ top: `calc(var(--u) * ${padY + (index + 1) * (pageHeight - 2 * padY)})` }}
          />
        ))}
    </div>
  );

  if (!zoomControls) {
    return (
      <div
        className={cn(
          "@container flex min-w-0 flex-[999_1_480px] flex-col items-center overflow-auto bg-canvas px-10 pt-10 pb-[var(--composer-space,4rem)]",
          className,
        )}
      >
        <div className="flex flex-col gap-4" style={{ "--u": unitCss } as CSSProperties}>
          <div className="flex w-[calc(var(--u)*640)] items-center justify-between gap-3 text-meta text-muted">
            <span className="min-w-0">{label}</span>
            <span>{metaContent}</span>
          </div>
          {noticeContent && <div className="w-[calc(var(--u)*640)]">{noticeContent}</div>}
          {pageNode}
        </div>
      </div>
    );
  }

  return (
    <div className={cn("flex min-w-0 flex-[999_1_480px] flex-col overflow-hidden bg-canvas", className)}>
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-line bg-canvas px-6 py-2.5 text-meta text-muted">
        <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
          <span className="min-w-0">{label}</span>
          <span>{metaContent}</span>
        </div>
        <div role="toolbar" aria-label="Preview zoom" className="flex shrink-0 items-center gap-1.5">
          <div className="inline-flex items-center rounded-[9px] bg-track p-[2px]">
            <button
              type="button"
              aria-pressed={zoomMode === "fit-width"}
              onClick={() => chooseZoom("fit-width")}
              className={cn(
                "rounded-[7px] border px-2.5 py-1 text-meta font-medium transition-colors",
                zoomMode === "fit-width"
                  ? "border-primary bg-card text-ink shadow-raised"
                  : "border-transparent text-ink hover:bg-card/60",
              )}
            >
              Fit width
            </button>
            <button
              type="button"
              aria-pressed={zoomMode === "fit-height"}
              onClick={() => chooseZoom("fit-height")}
              className={cn(
                "rounded-[7px] border px-2.5 py-1 text-meta font-medium transition-colors",
                zoomMode === "fit-height"
                  ? "border-primary bg-card text-ink shadow-raised"
                  : "border-transparent text-ink hover:bg-card/60",
              )}
            >
              Fit height
            </button>
          </div>
          <div className="inline-flex items-center rounded-[9px] bg-track p-[2px]">
            <button
              type="button"
              aria-label="Zoom out"
              disabled={!canZoomOut}
              onClick={zoomOut}
              className="rounded-[7px] border border-transparent px-2 py-1 text-meta font-medium text-ink transition-colors hover:bg-card/60 disabled:cursor-not-allowed disabled:text-muted disabled:opacity-50"
            >
              −
            </button>
            <button
              type="button"
              title="Reset zoom to 100%"
              aria-pressed={zoomMode === "default" || zoomMode === 100}
              onClick={() => chooseZoom("default")}
              className={cn(
                "min-w-[3.25rem] rounded-[7px] border px-2 py-1 text-center font-mono text-meta font-medium tabular-nums transition-colors",
                zoomMode === "default" || zoomMode === 100
                  ? "border-primary bg-card text-ink shadow-raised"
                  : "border-transparent text-ink hover:bg-card/60",
              )}
            >
              {effectivePercent}%
              <span className="sr-only">, reset zoom to 100%</span>
            </button>
            <button
              type="button"
              aria-label="Zoom in"
              disabled={!canZoomIn}
              onClick={zoomIn}
              className="rounded-[7px] border border-transparent px-2 py-1 text-meta font-medium text-ink transition-colors hover:bg-card/60 disabled:cursor-not-allowed disabled:text-muted disabled:opacity-50"
            >
              +
            </button>
          </div>
        </div>
      </div>
      <div
        ref={viewportRef}
        data-preview-viewport=""
        className="@container min-h-0 flex-1 overflow-auto px-8 pt-6 pb-[var(--composer-space,1.5rem)]"
      >
        <div className="mx-auto flex w-fit flex-col gap-4" style={{ "--u": unitCss } as CSSProperties}>
          {noticeContent && (
            <div ref={noticeRef} className="w-[calc(var(--u)*640)]">
              {noticeContent}
            </div>
          )}
          {pageNode}
        </div>
      </div>
    </div>
  );
}
