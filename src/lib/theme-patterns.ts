// Optional geometric vector patterns drawn at the top and foot of each sheet.
//
// Every pattern is encoded as a CSS `background-image` SVG data URI inside the
// document's bleed layer (E35-1), using `gradientUnits="userSpaceOnUse"` to
// fade smoothly into white and keeping the middle of the sheet clear. Because
// no DOM text nodes are added, PDF text extraction and job portals see only the
// resume's own characters.

export type ThemeCollection = "original" | "ats" | "stylus" | "custom";

/** Classifies a theme into its picker and menu collection. */
export function themeCollection(theme: { id: string; builtIn: boolean }): ThemeCollection {
  if (!theme.builtIn) return "custom";
  if (theme.id.startsWith("ats-")) return "ats";
  if (theme.id.startsWith("stylus-")) return "stylus";
  return "original";
}

export type ThemePatternId =
  | "lattice"
  | "nodes"
  | "tri"
  | "tech"
  | "pcb"
  | "stems"
  | "mesh"
  | "waves"
  | "orbits"
  | "hex"
  | "mosaic"
  | "octa"
  | "scallop"
  | "rings"
  | "poly"
  | "chev"
  | "dots"
  | "diag"
  | "topo"
  | "bauhaus";

const NEUTRAL_INK = "#64748b";

export const DEFAULT_PATTERN_TOP = 165;
export const DEFAULT_PATTERN_BOTTOM = 130;
export const MIN_PATTERN_REACH = 0;
export const MAX_PATTERN_REACH = 360;
export const PATTERN_REACH_STEP = 5;

export const THEME_PATTERN_SIZE_PRESETS = [
  { value: "compact", label: "Compact", top: 100, bottom: 80 },
  { value: "regular", label: "Regular", top: DEFAULT_PATTERN_TOP, bottom: DEFAULT_PATTERN_BOTTOM },
  { value: "extended", label: "Extended", top: 235, bottom: 185 },
  { value: "deep", label: "Deep", top: 305, bottom: 240 },
] as const;

export const THEME_PATTERN_OPTIONS: readonly { value: "" | ThemePatternId; label: string }[] = [
  { value: "", label: "None" },
  { value: "lattice", label: "Rounded lattice" },
  { value: "nodes", label: "Constellation" },
  { value: "tri", label: "Triangles" },
  { value: "tech", label: "Signal traces" },
  { value: "pcb", label: "Hex circuit" },
  { value: "stems", label: "Data stems" },
  { value: "mesh", label: "Molecular mesh" },
  { value: "waves", label: "Silk waves" },
  { value: "orbits", label: "Orbit arcs" },
  { value: "hex", label: "Honeycomb" },
  { value: "mosaic", label: "Diamond mosaic" },
  { value: "octa", label: "Octagon grid" },
  { value: "scallop", label: "Wave arches" },
  { value: "rings", label: "Floating rings" },
  { value: "poly", label: "Low-poly mesh" },
  { value: "chev", label: "Chevron lines" },
  { value: "dots", label: "Halftone dots" },
  { value: "diag", label: "Diagonal draft" },
  { value: "topo", label: "Topographic" },
  { value: "bauhaus", label: "Corner geometry" },
];

const VALID_PATTERNS: ReadonlySet<string> = new Set(
  THEME_PATTERN_OPTIONS.flatMap((option) => (option.value ? [option.value] : [])),
);

/** Whether `value` names one of the built-in decorative patterns. */
export function isThemePattern(value: string): value is ThemePatternId {
  return VALID_PATTERNS.has(value);
}

/** Rounds a reach in page units to an integer within `[0, 360]`. */
export function clampPatternReach(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(MIN_PATTERN_REACH, Math.min(MAX_PATTERN_REACH, Math.round(value)));
}

/** The size preset matching `(top, bottom)` exactly, or `null` for a custom pair. */
export function matchPatternSizePreset(top: number, bottom: number): string | null {
  return THEME_PATTERN_SIZE_PRESETS.find((preset) => preset.top === top && preset.bottom === bottom)?.value ?? null;
}

function svgUrl(svg: string): string {
  return `url("data:image/svg+xml,${encodeURIComponent(svg.trim())}")`;
}

type OpacityProfile = { sMax: number; sMid: number; fMax: number; fMid: number };

const PRINT_OPACITY: OpacityProfile = { sMax: 0.105, sMid: 0.055, fMax: 0.048, fMid: 0.024 };
const PREVIEW_OPACITY: OpacityProfile = { sMax: 0.3, sMid: 0.17, fMax: 0.14, fMid: 0.075 };

function defsFor(edge: "top" | "bottom", height: number, ink: string, op: OpacityProfile): string {
  const sId = edge === "top" ? "ts" : "bs";
  const fId = edge === "top" ? "tf" : "bf";
  const y1 = edge === "top" ? 0 : height;
  const y2 = edge === "top" ? height : 0;
  return `<defs><linearGradient id="${sId}" gradientUnits="userSpaceOnUse" x1="0" y1="${y1}" x2="0" y2="${y2}"><stop offset="0%" stop-color="${ink}" stop-opacity="${op.sMax}"/><stop offset="48%" stop-color="${ink}" stop-opacity="${op.sMid}"/><stop offset="100%" stop-color="${ink}" stop-opacity="0"/></linearGradient><linearGradient id="${fId}" gradientUnits="userSpaceOnUse" x1="0" y1="${y1}" x2="0" y2="${y2}"><stop offset="0%" stop-color="${ink}" stop-opacity="${op.fMax}"/><stop offset="52%" stop-color="${ink}" stop-opacity="${op.fMid}"/><stop offset="100%" stop-color="${ink}" stop-opacity="0"/></linearGradient></defs>`;
}

/** Deterministic PRNG so scatter patterns stay balanced across renders. */
function seeded(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function buildPatternBody(
  pattern: ThemePatternId,
  edge: "top" | "bottom",
  h: number,
  s: string,
  f: string,
): string {
  const bottom = edge === "bottom";
  const refH = bottom ? DEFAULT_PATTERN_BOTTOM : DEFAULT_PATTERN_TOP;
  const k = h / refH;
  const scaleFull = h / DEFAULT_PATTERN_TOP;
  const fNum = (n: number) => Math.round(n * 10) / 10;
  const fy = (y: number) => (bottom ? h - y * scaleFull : y * scaleFull);

  switch (pattern) {
    case "lattice": {
      const cols = [
        [24, 18, 28, 28, true], [60, 18, 34, 28, false], [102, 12, 26, 36, false], [136, 26, 32, 22, true],
        [44, 54, 24, 24, false], [76, 54, 30, 26, true], [114, 56, 28, 22, false],
        [428, 16, 28, 28, false], [464, 12, 34, 32, true], [506, 20, 26, 26, false], [540, 12, 34, 36, true], [582, 18, 34, 28, false],
        [456, 54, 30, 24, true], [494, 54, 28, 28, false], [530, 56, 32, 24, false], [570, 54, 28, 26, true],
        [516, 88, 24, 24, false], [550, 86, 28, 22, true], [590, 92, 22, 22, false],
        [220, 14, 24, 24, false], [254, 18, 32, 20, true], [336, 14, 28, 24, true], [374, 18, 26, 22, false],
      ] as const;
      const extra =
        h >= 215
          ? ([
              [68, 122, 26, 22, true],
              [122, 126, 28, 20, false],
              [474, 122, 26, 22, false],
              [536, 126, 28, 20, true],
            ] as const)
          : ([] as const);
      const rects = [...cols, ...extra]
        .map(([x, y, w, rh, filled]) => {
          const drawH = bottom ? Math.max(12, rh * 0.72) : rh;
          const ry = bottom ? h - y * k * 0.72 - drawH : y * k;
          return `<rect x="${x}" y="${fNum(ry)}" width="${w}" height="${fNum(drawH)}" rx="8" fill="${filled ? f : "none"}" stroke="${s}" stroke-width="1.35"/>`;
        })
        .join("");
      const rings = [
        [188, 42, 11], [298, 26, 8], [412, 52, 9], [608, 66, 12], [148, 86, 8], [482, 98, 10], [28, 92, 9], [358, 68, 7],
      ]
        .map(([cx, cy, r]) => `<circle cx="${cx}" cy="${fNum(fy(cy))}" r="${r}" fill="none" stroke="${s}" stroke-width="1.4"/>`)
        .join("");
      return rects + rings;
    }

    case "nodes": {
      const rand = seeded(bottom ? 202 : 101);
      const count = Math.max(10, Math.min(32, Math.round(18 * Math.sqrt(k))));
      const linkDist = 105 * Math.min(1.25, Math.max(0.85, Math.sqrt(k)));
      const pts: [number, number, number][] = [];
      for (let i = 0; i < count; i++) {
        const x = 18 + (i * 604) / Math.max(1, count - 1) + (rand() - 0.5) * 26;
        const y = 8 + rand() * (h * 0.78);
        const r = i % 5 === 0 ? 6.5 : i % 3 === 0 ? 4.2 : 2.6;
        pts.push([fNum(x), fNum(bottom ? h - y : y), r]);
      }
      let lines = "";
      for (let i = 0; i < pts.length; i++) {
        for (let j = i + 1; j < pts.length; j++) {
          const dx = pts[i][0] - pts[j][0];
          const dy = pts[i][1] - pts[j][1];
          if (Math.hypot(dx, dy) < linkDist) {
            lines += `<line x1="${pts[i][0]}" y1="${pts[i][1]}" x2="${pts[j][0]}" y2="${pts[j][1]}" stroke="${s}" stroke-width="1.15"/>`;
          }
        }
      }
      const dots = pts
        .map(([x, y, r], idx) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${idx % 2 === 0 ? f : "none"}" stroke="${s}" stroke-width="1.35"/>`)
        .join("");
      return lines + dots;
    }

    case "tri": {
      const rand = seeded(bottom ? 404 : 303);
      const count = Math.max(12, Math.min(42, Math.round(24 * k)));
      let out = "";
      for (let i = 0; i < count; i++) {
        const cx = 18 + rand() * 604;
        const yBase = rand() * rand() * (h * 0.85);
        const cy = bottom ? h - yBase : yBase;
        const sz = 6 + rand() * 19;
        const ang = rand() * Math.PI * 2;
        const p = [0, 1, 2]
          .map((m) => {
            const a = ang + (m * 2 * Math.PI) / 3;
            return `${fNum(cx + Math.cos(a) * sz)},${fNum(cy + Math.sin(a) * sz)}`;
          })
          .join(" ");
        out += `<polygon points="${p}" fill="${i % 3 !== 0 ? f : "none"}" stroke="${s}" stroke-width="1.2"/>`;
      }
      return out;
    }

    case "tech": {
      const edgeY = bottom ? h : 0;
      const dir = bottom ? -1 : 1;
      const traces = [
        [40, 56, 24, 18], [92, 34, -22, 24], [148, 72, 28, 22], [208, 42, 18, 20],
        [276, 54, -24, 18], [344, 38, 22, 24], [412, 68, -28, 24], [472, 48, 24, 18],
        [528, 74, -22, 26], [590, 52, -18, 22],
      ];
      let out = "";
      for (const [x, len1, dx, len2] of traces) {
        const y1 = edgeY + dir * (len1 * k * (bottom ? 0.78 : 1));
        const y2 = y1 + dir * (len2 * k * (bottom ? 0.78 : 1));
        out += `<path d="M${x} ${edgeY}V${fNum(y1)}L${x + dx} ${fNum(y1 + dir * Math.abs(dx) * 0.6)}V${fNum(y2)}" fill="none" stroke="${s}" stroke-width="1.3"/>`;
        out += `<circle cx="${x + dx}" cy="${fNum(y2 + dir * 3.5)}" r="3.4" fill="none" stroke="${s}" stroke-width="1.3"/>`;
      }
      for (const cx of [176, 498]) {
        const cy = bottom ? h - 45 * k : 45 * k;
        out += `<circle cx="${cx}" cy="${fNum(cy)}" r="15" fill="${f}" stroke="${s}" stroke-width="1.2"/>`;
        out += `<path d="M${cx - 7} ${fNum(cy + 2)}A7 7 0 0 1 ${cx + 7} ${fNum(cy + 2)}M${cx - 4} ${fNum(cy + 4)}A4 4 0 0 1 ${cx + 4} ${fNum(cy + 4)}" fill="none" stroke="${s}" stroke-width="1.2"/>`;
      }
      return out;
    }

    case "pcb": {
      const y = (v: number) => fNum(bottom ? h - v * scaleFull : v * scaleFull);
      const tracks = [
        `M0 ${y(26)}h78l24 24h58l16-16h64`,
        `M0 ${y(42)}h64l24 24h76`,
        `M122 ${y(0)}v${fNum((bottom ? -1 : 1) * 20 * k)}l22 22h82l18 18h46`,
        `M280 ${y(0)}v${fNum((bottom ? -1 : 1) * 28 * k)}l26 26h58l22-22h66`,
        `M364 ${y(84)}l26-26h78l22 22h64l18-18h68`,
        `M452 ${y(0)}v${fNum((bottom ? -1 : 1) * 18 * k)}l22 22h86l18 18h62`,
        `M516 ${y(0)}v${fNum((bottom ? -1 : 1) * 12 * k)}l22 22h52`,
        `M22 ${y(96)}h48l22-22h42l18 18h48`,
      ];
      const dots = [
        [240, 34], [290, 60], [452, 32], [164, 66], [200, 92], [364, 84], [590, 34], [574, 80], [92, 74],
      ];
      return (
        tracks.map((d) => `<path d="${d}" fill="none" stroke="${s}" stroke-width="1.3"/>`).join("") +
        dots.map(([cx, cy]) => `<circle cx="${cx}" cy="${y(cy)}" r="2.8" fill="${f}" stroke="${s}" stroke-width="1.2"/>`).join("")
      );
    }

    case "stems": {
      const edgeY = bottom ? h : 0;
      const dir = bottom ? -1 : 1;
      let out = `<path d="M0 ${fNum(edgeY + dir * 24 * k)}H640M0 ${fNum(edgeY + dir * 56 * k)}H640" fill="none" stroke="${s}" stroke-width="0.9"/>`;
      if (h >= 220) {
        out += `<path d="M0 ${fNum(edgeY + dir * 92 * k)}H640" fill="none" stroke="${s}" stroke-width="0.8"/>`;
      }
      for (let x = 22; x < 630; x += 38) {
        const len = (28 + ((x * 37) % 72)) * scaleFull;
        const yEnd = fNum(edgeY + dir * len);
        out += `<line x1="${x}" y1="${edgeY}" x2="${x}" y2="${yEnd}" stroke="${s}" stroke-width="1.25"/>`;
        out += `<circle cx="${x}" cy="${yEnd}" r="${x % 76 === 22 ? 3.4 : 2.3}" fill="${s}"/>`;
      }
      return out;
    }

    case "mesh": {
      const rand = seeded(bottom ? 606 : 505);
      const count = Math.max(14, Math.min(42, Math.round(24 * k)));
      const pts: [number, number][] = [];
      for (let i = 0; i < count; i++) {
        pts.push([
          fNum(14 + (i * 612) / Math.max(1, count - 1) + (rand() - 0.5) * 18),
          fNum(bottom ? h - (6 + rand() * h * 0.8) : 6 + rand() * h * 0.8),
        ]);
      }
      let out = `<rect x="0" y="0" width="640" height="${h}" fill="${f}"/>`;
      for (let i = 0; i < pts.length; i++) {
        for (let j = i + 1; j < pts.length; j++) {
          if (Math.hypot(pts[i][0] - pts[j][0], pts[i][1] - pts[j][1]) < 78) {
            out += `<line x1="${pts[i][0]}" y1="${pts[i][1]}" x2="${pts[j][0]}" y2="${pts[j][1]}" stroke="${s}" stroke-width="1.05"/>`;
          }
        }
      }
      out += pts.map(([x, y], i) => `<circle cx="${x}" cy="${y}" r="${i % 4 === 0 ? 4.4 : 2.6}" fill="${s}"/>`).join("");
      return out;
    }

    case "waves": {
      let out = "";
      for (let i = 0; i < 11; i++) {
        const off = i * 6.2 * k;
        const y0 = fNum(bottom ? h - (10 * k + off * 0.9) : 10 * k + off * 0.9);
        const c1 = fNum(bottom ? h - (82 * k - off * 0.4) : 82 * k - off * 0.4);
        const c2 = fNum(bottom ? h - (-4 * k + off * 1.15) : -4 * k + off * 1.15);
        const yM = fNum(bottom ? h - (42 * k + off * 0.45) : 42 * k + off * 0.45);
        const c3 = fNum(bottom ? h - (88 * k - off * 0.35) : 88 * k - off * 0.35);
        const c4 = fNum(bottom ? h - (14 * k + off * 0.95) : 14 * k + off * 0.95);
        const yE = fNum(bottom ? h - (22 * k + off * 0.85) : 22 * k + off * 0.85);
        out += `<path d="M-10 ${y0}C110 ${c1} 210 ${c2} 320 ${yM}S520 ${c3} 650 ${yE}" fill="none" stroke="${s}" stroke-width="1.05"/>`;
        if (i % 3 === 0) {
          out += `<path d="M-10 ${yE}C140 ${c4} 290 ${c1} 450 ${yM}S570 ${c2} 650 ${y0}" fill="none" stroke="${s}" stroke-width="0.9"/>`;
        }
      }
      return out;
    }

    case "orbits": {
      const dr = (h - refH) * 0.82;
      const circles = [
        [72, fy(-32), 148], [72, fy(-32), 192], [164, fy(-18), 116],
        [568, fy(-44), 165], [568, fy(-44), 214], [478, fy(-12), 124],
        [324, fy(-96), 178], [324, fy(-96), 216],
      ];
      return circles
        .map(([cx, cy, r]) => `<circle cx="${cx}" cy="${fNum(cy)}" r="${Math.max(36, fNum(r + dr))}" fill="none" stroke="${s}" stroke-width="1.25"/>`)
        .join("");
    }

    case "hex": {
      const r = 24;
      const dx = r * 1.5;
      const dy = r * Math.sqrt(3);
      const rows = Math.max(1, Math.ceil((h + r) / dy));
      let out = "";
      for (let col = 0; col < 19; col++) {
        for (let row = 0; row < rows; row++) {
          const cx = col * dx + 4;
          const stagger = col % 2 === 1 ? dy / 2 : 0;
          const cy = bottom ? h + 6 - row * dy - stagger : -6 + row * dy + stagger;
          if (cy < -r || cy > h + r) continue;
          const pts = [0, 1, 2, 3, 4, 5]
            .map((m) => {
              const a = (Math.PI / 3) * m;
              return `${fNum(cx + r * Math.cos(a))},${fNum(cy + r * Math.sin(a))}`;
            })
            .join(" ");
          const shade = (col * 7 + row * 3) % 11 === 0;
          out += `<polygon points="${pts}" fill="${shade ? f : "none"}" stroke="${s}" stroke-width="1.15"/>`;
        }
      }
      return out;
    }

    case "mosaic": {
      const rand = seeded(bottom ? 808 : 707);
      const count = Math.max(18, Math.min(56, Math.round(34 * k)));
      let out = "";
      for (let i = 0; i < count; i++) {
        const cx = 14 + rand() * 612;
        const yOff = rand() * rand() * (h * 0.88);
        const cy = bottom ? h - yOff : yOff;
        const sz = 5 + rand() * 14;
        const pts = `${fNum(cx)},${fNum(cy - sz)} ${fNum(cx + sz)},${fNum(cy)} ${fNum(cx)},${fNum(cy + sz)} ${fNum(cx - sz)},${fNum(cy)}`;
        out += `<polygon points="${pts}" fill="${i % 2 === 0 ? f : "none"}" stroke="${s}" stroke-width="1.15"/>`;
      }
      return out;
    }

    case "octa": {
      const step = 54;
      const rowStep = 50;
      const rows = Math.max(1, Math.round((h * 0.82) / rowStep));
      let out = "";
      for (let x = 27; x < 640; x += step) {
        for (let row = 0; row < rows; row++) {
          const cy = bottom ? h - (22 + row * rowStep) : 22 + row * rowStep;
          const d = 17;
          const o = 7.5;
          const pts = [
            [x - o, cy - d], [x + o, cy - d], [x + d, cy - o], [x + d, cy + o],
            [x + o, cy + d], [x - o, cy + d], [x - d, cy + o], [x - d, cy - o],
          ]
            .map(([px, py]) => `${fNum(px)},${fNum(py)}`)
            .join(" ");
          out += `<polygon points="${pts}" fill="${(x + row) % 3 === 0 ? f : "none"}" stroke="${s}" stroke-width="1.15"/>`;
          if (x + step < 640) {
            out += `<line x1="${x + d}" y1="${cy}" x2="${x + step - d}" y2="${cy}" stroke="${s}" stroke-width="1"/>`;
          }
          if (row < rows - 1 && x + step < 640) {
            const mx = x + step / 2;
            const my = bottom ? cy - rowStep / 2 : cy + rowStep / 2;
            out += `<polygon points="${mx},${my - 4} ${mx + 4},${my} ${mx},${my + 4} ${mx - 4},${my}" fill="${f}" stroke="${s}" stroke-width="1"/>`;
          }
        }
      }
      return out;
    }

    case "scallop": {
      const step = 64;
      const rowStep = 30;
      const rows = Math.max(1, Math.round((h * 0.72) / rowStep));
      let out = "";
      for (let row = 0; row < rows; row++) {
        const offset = row % 2 === 1 ? step / 2 : 0;
        const baseY = bottom ? h - row * rowStep : row * 32;
        for (let cx = -32 + offset; cx <= 672; cx += step) {
          for (const rad of [13, 22, 31]) {
            const sweep = bottom ? 1 : 0;
            const arc = `M${cx - rad} ${baseY}A${rad} ${rad} 0 0 ${sweep} ${cx + rad} ${baseY}`;
            out += `<path d="${arc}" fill="none" stroke="${s}" stroke-width="1.15"/>`;
          }
        }
      }
      return out;
    }

    case "rings": {
      const rand = seeded(bottom ? 1002 : 909);
      const count = Math.max(14, Math.min(42, Math.round(24 * k)));
      let out = "";
      for (let i = 0; i < count; i++) {
        const cx = 18 + rand() * 604;
        const yOff = rand() * (h * 0.82);
        const cy = bottom ? h - yOff : yOff;
        const r = 5 + rand() * 19;
        const sw = i % 4 === 0 ? 2.6 : 1.25;
        out += `<circle cx="${fNum(cx)}" cy="${fNum(cy)}" r="${fNum(r)}" fill="${i % 5 === 0 ? f : "none"}" stroke="${s}" stroke-width="${sw}"/>`;
      }
      return out;
    }

    case "poly": {
      const rand = seeded(bottom ? 1202 : 1101);
      const cols = 10;
      const rows = Math.max(2, Math.min(6, Math.round(3 * k)));
      const grid: [number, number][][] = [];
      for (let r = 0; r <= rows; r++) {
        const rowPts: [number, number][] = [];
        for (let c = 0; c <= cols; c++) {
          const x = c === 0 ? 0 : c === cols ? 640 : fNum((c * 640) / cols + (rand() - 0.5) * 32);
          const yRaw = r === 0 ? 0 : (r * h * 0.84) / rows + (rand() - 0.5) * 16;
          rowPts.push([x, fNum(bottom ? h - yRaw : yRaw)]);
        }
        grid.push(rowPts);
      }
      let out = "";
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const a = grid[r][c];
          const b = grid[r][c + 1];
          const d = grid[r + 1][c];
          const e = grid[r + 1][c + 1];
          out += `<polygon points="${a[0]},${a[1]} ${b[0]},${b[1]} ${d[0]},${d[1]}" fill="${(r + c) % 3 === 0 ? f : "none"}" stroke="${s}" stroke-width="1"/>`;
          out += `<polygon points="${b[0]},${b[1]} ${e[0]},${e[1]} ${d[0]},${d[1]}" fill="${(r + c) % 4 === 1 ? f : "none"}" stroke="${s}" stroke-width="1"/>`;
        }
      }
      return out;
    }

    case "chev": {
      const w = 48;
      const rowStep = 25;
      const rows = Math.max(2, Math.round((h * 0.78) / rowStep));
      let out = "";
      for (let row = 0; row < rows; row++) {
        const y0 = bottom ? h - row * rowStep - 8 : row * rowStep + 8;
        const dy = bottom ? -14 : 14;
        let d = `M0 ${y0}`;
        for (let x = 0; x < 640; x += w) {
          d += `L${x + w / 2} ${y0 + dy}L${x + w} ${y0}`;
        }
        out += `<path d="${d}" fill="none" stroke="${s}" stroke-width="1.3"/>`;
      }
      return out;
    }

    case "dots": {
      const rowStep = 15;
      const rows = Math.max(3, Math.round((h * 0.84) / rowStep));
      let out = "";
      for (let row = 0; row < rows; row++) {
        const y = bottom ? h - (8 + row * rowStep) : 8 + row * rowStep;
        const rad = Math.max(0.75, fNum(2.35 - (row / Math.max(1, rows - 1)) * 1.45));
        const shift = row % 2 === 1 ? 10 : 0;
        for (let x = 10 + shift; x < 636; x += 20) {
          out += `<circle cx="${x}" cy="${fNum(y)}" r="${rad}" fill="${s}"/>`;
        }
      }
      return out;
    }

    case "diag": {
      let out = "";
      for (let x = -h; x < 640 + h; x += 16) {
        const x2 = bottom ? x - h : x + h;
        out += `<line x1="${x}" y1="${bottom ? h : 0}" x2="${x2}" y2="${bottom ? 0 : h}" stroke="${s}" stroke-width="1.15"/>`;
      }
      return out;
    }

    case "topo": {
      const rings = Math.max(3, Math.min(9, Math.round(5 * k)));
      let out = "";
      const peaks = bottom
        ? [[110, h + 18], [390, h + 28], [575, h + 12]]
        : [[95, -22], [350, -34], [565, -18]];
      for (const [cx, cy] of peaks) {
        for (let m = 1; m <= rings; m++) {
          const rx = 38 + m * 28;
          const ry = 24 + m * 17;
          out += `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="none" stroke="${s}" stroke-width="1.15"/>`;
        }
      }
      return out;
    }

    case "bauhaus": {
      const y = (v: number) => fNum(bottom ? h - v * scaleFull : v * scaleFull);
      const qScale = Math.min(1.45, Math.max(0.6, k));
      const r1 = fNum(96 * qScale);
      const r2 = fNum(108 * qScale);
      const r3 = fNum(48 * qScale);
      const q = (d: string, filled = false) =>
        `<path d="${d}" fill="${filled ? f : "none"}" stroke="${s}" stroke-width="1.35"/>`;
      const cross = (cx: number, cy: number) =>
        `<path d="M${cx - 5} ${cy}H${cx + 5}M${cx} ${cy - 5}V${cy + 5}" stroke="${s}" stroke-width="1.2"/>`;
      return (
        `<rect x="0" y="${bottom ? h - 22 : 0}" width="110" height="22" fill="${f}" stroke="${s}" stroke-width="1"/>` +
        `<rect x="524" y="${bottom ? h - 42 : 0}" width="116" height="42" fill="${f}" stroke="${s}" stroke-width="1"/>` +
        q(`M0 ${bottom ? h - r1 : r1}A${r1} ${r1} 0 0 ${bottom ? 1 : 0} ${r1} ${bottom ? h : 0}`) +
        q(`M640 ${bottom ? h - r2 : r2}A${r2} ${r2} 0 0 ${bottom ? 0 : 1} ${fNum(640 - r2)} ${bottom ? h : 0}`) +
        q(`M${r3} ${bottom ? h : 0}A${r3} ${r3} 0 0 ${bottom ? 0 : 1} 0 ${bottom ? h - r3 : r3}`, true) +
        `<circle cx="492" cy="${y(38)}" r="16" fill="none" stroke="${s}" stroke-width="1.3"/>` +
        `<line x1="128" y1="${y(20)}" x2="296" y2="${y(20)}" stroke="${s}" stroke-width="1"/>` +
        `<line x1="344" y1="${y(34)}" x2="466" y2="${y(34)}" stroke="${s}" stroke-width="1"/>` +
        cross(168, y(46)) +
        cross(318, y(26)) +
        cross(436, y(58))
      );
    }
  }
}

function buildEdgeSvg(
  pattern: ThemePatternId,
  edge: "top" | "bottom",
  ink: string,
  op: OpacityProfile,
  height: number,
): string {
  const s = edge === "top" ? "url(#ts)" : "url(#bs)";
  const f = edge === "top" ? "url(#tf)" : "url(#bf)";
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 ${height}" preserveAspectRatio="${edge === "top" ? "xMidYMin" : "xMidYMax"} slice">${defsFor(edge, height, ink, op)}${buildPatternBody(pattern, edge, height, s, f)}</svg>`;
}

function bannerAccentSvg(pattern: ThemePatternId, onAccent: string): string {
  const op: OpacityProfile = { sMax: 0.12, sMid: 0.08, fMax: 0.06, fMid: 0.03 };
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 165" preserveAspectRatio="xMidYMid slice">${defsFor("top", 165, onAccent, op)}${buildPatternBody(pattern, "top", 165, "url(#ts)", "url(#tf)")}</svg>`;
}

/** CSS background preview for a pattern swatch tile in the theme builder. */
export function patternSwatchBackground(
  pattern: ThemePatternId | "" | null,
  accent: string,
  useAccent: boolean,
): string | undefined {
  if (!pattern) return undefined;
  const ink = useAccent ? accent : NEUTRAL_INK;
  const op: OpacityProfile = { sMax: 0.42, sMid: 0.24, fMax: 0.18, fMid: 0.09 };
  const top = buildEdgeSvg(pattern, "top", ink, op, DEFAULT_PATTERN_TOP);
  const bottom = buildEdgeSvg(pattern, "bottom", ink, op, DEFAULT_PATTERN_BOTTOM);
  return `${svgUrl(top)} no-repeat top center / 100% 56%, ${svgUrl(bottom)} no-repeat bottom center / 100% 48%, #ffffff`;
}

/**
 * Resolves the top and foot SVG layers for a theme's bleed background, plus a
 * faint matching overlay for banner headers when the top edge is enabled.
 */
export function resolvePatternLayers({
  pattern,
  useAccent = true,
  top = DEFAULT_PATTERN_TOP,
  bottom = DEFAULT_PATTERN_BOTTOM,
  accent,
  onAccent,
  banner,
  baseSheetBackground,
  preview = false,
}: {
  pattern: ThemePatternId | null;
  useAccent?: boolean;
  top?: number;
  bottom?: number;
  accent: string;
  onAccent: string;
  banner: boolean;
  baseSheetBackground: string | null;
  preview?: boolean;
}): {
  sheetBackground: string | null;
  bannerBackground: string | null;
  bleed: boolean;
} {
  const t = clampPatternReach(top);
  const b = clampPatternReach(bottom);
  if (!pattern || (t === 0 && b === 0)) {
    return {
      sheetBackground: baseSheetBackground,
      bannerBackground: null,
      bleed: false,
    };
  }

  const ink = useAccent ? accent : NEUTRAL_INK;
  const op = preview ? PREVIEW_OPACITY : PRINT_OPACITY;
  const layers: string[] = [];
  if (t > 0) layers.push(`${svgUrl(buildEdgeSvg(pattern, "top", ink, op, t))} no-repeat top center / 100% auto`);
  if (b > 0) layers.push(`${svgUrl(buildEdgeSvg(pattern, "bottom", ink, op, b))} no-repeat bottom center / 100% auto`);
  layers.push(baseSheetBackground ?? "#ffffff");
  const bannerBackground =
    banner && t > 0 ? `${svgUrl(bannerAccentSvg(pattern, onAccent))} no-repeat center / 100% 100%, ${accent}` : null;

  return {
    sheetBackground: layers.join(", "),
    bannerBackground,
    bleed: true,
  };
}
