import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import * as simpleIcons from "simple-icons";
import subsetFont from "subset-font";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, "..");
const CONFIG_PATH = path.join(__dirname, "config.json");
const DATA_PATH = path.join(__dirname, "data", "github.json");
const CARDS_DIR = path.join(__dirname, "cards");
const README_PATH = path.join(ROOT_DIR, "README.md");

const FULL_W = 1280;
const HALF_W = 630;
const FONT_FAMILY = "JetBrains Mono";

// Compact 5x7 bitmap font (uppercase A-Z, 0-9, space, brackets, basic punctuation)
const PIXEL_FONT = {
  A: ["01110", "10001", "10001", "11111", "10001", "10001", "10001"],
  B: ["11110", "10001", "10001", "11110", "10001", "10001", "11110"],
  C: ["01110", "10001", "10000", "10000", "10000", "10001", "01110"],
  D: ["11100", "10010", "10001", "10001", "10001", "10010", "11100"],
  E: ["11111", "10000", "10000", "11110", "10000", "10000", "11111"],
  F: ["11111", "10000", "10000", "11110", "10000", "10000", "10000"],
  G: ["01110", "10001", "10000", "10111", "10001", "10001", "01110"],
  H: ["10001", "10001", "10001", "11111", "10001", "10001", "10001"],
  I: ["01110", "00100", "00100", "00100", "00100", "00100", "01110"],
  J: ["00111", "00010", "00010", "00010", "10010", "10010", "01100"],
  K: ["10001", "10010", "10100", "11000", "10100", "10010", "10001"],
  L: ["10000", "10000", "10000", "10000", "10000", "10000", "11111"],
  M: ["10001", "11011", "10101", "10101", "10001", "10001", "10001"],
  N: ["10001", "11001", "10101", "10011", "10001", "10001", "10001"],
  O: ["01110", "10001", "10001", "10001", "10001", "10001", "01110"],
  P: ["11110", "10001", "10001", "11110", "10000", "10000", "10000"],
  Q: ["01110", "10001", "10001", "10001", "10101", "10010", "01101"],
  R: ["11110", "10001", "10001", "11110", "10100", "10010", "10001"],
  S: ["01111", "10000", "10000", "01110", "00001", "00001", "11110"],
  T: ["11111", "00100", "00100", "00100", "00100", "00100", "00100"],
  U: ["10001", "10001", "10001", "10001", "10001", "10001", "01110"],
  V: ["10001", "10001", "10001", "10001", "10001", "01010", "00100"],
  W: ["10001", "10001", "10001", "10101", "10101", "11011", "10001"],
  X: ["10001", "10001", "01010", "00100", "01010", "10001", "10001"],
  Y: ["10001", "10001", "01010", "00100", "00100", "00100", "00100"],
  Z: ["11111", "00001", "00010", "00100", "01000", "10000", "11111"],
  "0": ["01110", "10001", "10011", "10101", "11001", "10001", "01110"],
  "1": ["00100", "01100", "00100", "00100", "00100", "00100", "01110"],
  "2": ["01110", "10001", "00001", "00110", "01000", "10000", "11111"],
  "3": ["11110", "00001", "00001", "01110", "00001", "00001", "11110"],
  "4": ["00010", "00110", "01010", "10010", "11111", "00010", "00010"],
  "5": ["11111", "10000", "10000", "11110", "00001", "00001", "11110"],
  "6": ["01110", "10000", "10000", "11110", "10001", "10001", "01110"],
  "7": ["11111", "00001", "00010", "00100", "01000", "01000", "01000"],
  "8": ["01110", "10001", "10001", "01110", "10001", "10001", "01110"],
  "9": ["01110", "10001", "10001", "01111", "00001", "00001", "01110"],
  "-": ["00000", "00000", "00000", "11111", "00000", "00000", "00000"],
  ".": ["00000", "00000", "00000", "00000", "00000", "01100", "01100"],
  "[": ["01110", "01000", "01000", "01000", "01000", "01000", "01110"],
  "]": ["01110", "00010", "00010", "00010", "00010", "00010", "01110"],
  " ": ["00000", "00000", "00000", "00000", "00000", "00000", "00000"]
};

// Simple line icon fallbacks when simple-icons does not include a requested logo
const FALLBACK_ICONS = {
  email: `<path d="M3 6h18v12H3z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="m3 7 9 6 9-6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>`,
  linkedin: `<rect x="3" y="3" width="18" height="18" rx="3" fill="none" stroke="currentColor" stroke-width="2"/><path d="M8 10v7M8 7v.01M12 17v-4a2 2 0 1 1 4 0v4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>`,
  code: `<path d="m8 7-5 5 5 5M16 7l5 5-5 5M14 4l-4 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>`
};

function esc(str = "") {
  return String(str)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function shortHash(text) {
  return createHash("sha1").update(String(text)).digest("hex").slice(0, 7);
}

function seededRandom(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function formatNum(n) {
  if (n >= 1000) return `${(n / 1000).toFixed(n >= 10000 ? 0 : 1)}k`;
  return String(n);
}

function truncate(text, max) {
  const s = String(text || "");
  return s.length > max ? `${s.slice(0, max - 1)}…` : s;
}

function getIconMarkup(slug, color, size = 24) {
  const normalized = String(slug || "").toLowerCase().replace(/[^a-z0-9]/g, "");
  if (FALLBACK_ICONS[normalized] && normalized === "email") {
    return `<svg viewBox="0 0 24 24" width="${size}" height="${size}" style="color:${color}">${FALLBACK_ICONS.email}</svg>`;
  }

  const key = `si${normalized.charAt(0).toUpperCase()}${normalized.slice(1)}`;
  const icon =
    simpleIcons[key] ||
    Object.values(simpleIcons).find(
      (v) => v && typeof v === "object" && v.slug?.toLowerCase() === normalized
    );

  if (icon?.path) {
    return `<svg viewBox="0 0 24 24" width="${size}" height="${size}"><path fill="${color}" d="${icon.path}"/></svg>`;
  }

  const fallback = FALLBACK_ICONS[normalized] || FALLBACK_ICONS.code;
  return `<svg viewBox="0 0 24 24" width="${size}" height="${size}" style="color:${color}">${fallback}</svg>`;
}

async function loadFontBase64(fontPath, text) {
  if (!fontPath) return null;
  const abs = path.isAbsolute(fontPath) ? fontPath : path.join(ROOT_DIR, fontPath);
  if (!existsSync(abs)) return null;

  try {
    const buf = await readFile(abs);
    const uniqueChars = [...new Set(text)].join("");
    const subset = await subsetFont(buf, uniqueChars || " ", {
      targetFormat: "woff2"
    });
    return Buffer.from(subset).toString("base64");
  } catch (err) {
    console.warn(`Font subsetting failed for ${fontPath}: ${err.message}`);
    return null;
  }
}

function fontFaceCss(base64) {
  if (!base64) return "";
  return `@font-face {
  font-family: "${FONT_FAMILY}";
  font-style: normal;
  font-weight: 400;
  src: url("data:font/woff2;base64,${base64}") format("woff2");
}`;
}

function buildSampleData() {
  const rand = seededRandom(20261217);
  const weeks = [];
  const today = new Date("2026-12-17T00:00:00Z");
  const start = new Date(today);
  start.setUTCDate(start.getUTCDate() - 52 * 7 + 1);

  let totalContributions = 0;
  const allDays = [];

  for (let w = 0; w < 52; w++) {
    const week = [];
    for (let d = 0; d < 7; d++) {
      const dt = new Date(start);
      dt.setUTCDate(start.getUTCDate() + w * 7 + d);
      const iso = dt.toISOString().slice(0, 10);
      const isStreakBand = w >= 24 && w <= 26;
      const r = rand();
      let count = 0;
      let level = 0;
      if (isStreakBand || r > 0.34) {
        level = isStreakBand ? 2 + Math.floor(rand() * 3) : 1 + Math.floor(rand() * 4);
        count = level * 2 + Math.floor(rand() * 3);
      }
      totalContributions += count;
      const entry = { date: iso, count, level };
      week.push(entry);
      allDays.push(entry);
    }
    weeks.push(week);
  }

  let longest = { count: 0, start: null, end: null };
  let run = { count: 0, start: null, end: null };
  for (const day of allDays) {
    if (day.count > 0) {
      if (run.count === 0) run.start = day.date;
      run.end = day.date;
      run.count += 1;
      if (run.count > longest.count) longest = { ...run };
    } else {
      run = { count: 0, start: null, end: null };
    }
  }

  let current = { count: 0, start: null, end: null };
  for (let i = allDays.length - 1; i >= 0; i--) {
    if (allDays[i].count > 0) {
      if (current.count === 0) current.end = allDays[i].date;
      current.start = allDays[i].date;
      current.count += 1;
    } else if (current.count > 0) {
      break;
    }
  }

  return {
    sample: true,
    username: "[USERNAME]",
    followers: 42,
    stats: {
      commits: 418,
      prs: 36,
      issues: 19,
      stars: 84,
      repos: 18
    },
    languages: [
      { name: "TypeScript", color: "#3178C6", percent: 38 },
      { name: "JavaScript", color: "#F1E05A", percent: 26 },
      { name: "Python", color: "#3572A5", percent: 18 },
      { name: "CSS", color: "#663399", percent: 11 },
      { name: "Shell", color: "#89E051", percent: 7 }
    ],
    calendar: {
      totalContributions,
      weeks,
      streaks: { current, longest }
    }
  };
}

async function loadPortraitGrid(photoPath) {
  const size = 40;
  const abs = photoPath
    ? path.isAbsolute(photoPath)
      ? photoPath
      : path.join(ROOT_DIR, photoPath)
    : null;

  if (abs && existsSync(abs)) {
    const raw = await sharp(abs)
      .resize(size, size, { fit: "cover", position: "attention" })
      .grayscale()
      .raw()
      .toBuffer();

    const grid = [];
    for (let y = 0; y < size; y++) {
      const row = [];
      for (let x = 0; x < size; x++) {
        const lum = raw[y * size + x];
        // Treat very bright/plain background pixels as empty (-1)
        if (lum > 235) {
          row.push(-1);
        } else {
          // 0..6 shade index
          const shade = Math.min(6, Math.max(0, Math.floor(((235 - lum) / 235) * 7)));
          row.push(shade);
        }
      }
      grid.push(row);
    }
    return grid;
  }

  // Fallback geometric silhouette grid when no photo is present yet
  const grid = [];
  for (let y = 0; y < size; y++) {
    const row = [];
    for (let x = 0; x < size; x++) {
      const dx = x - 19.5;
      const head = (dx * dx) / (8.5 * 8.5) + ((y - 14.5) * (y - 14.5)) / (10.5 * 10.5) <= 1;
      const shoulders =
        y >= 26 && (dx * dx) / (15.5 * 15.5) + ((y - 36) * (y - 36)) / (12 * 12) <= 1;
      if (head || shoulders) {
        const dist = Math.hypot(dx / 10, (y - 15) / 14);
        const shade = Math.min(6, Math.max(1, Math.round(6 - dist * 3.5)));
        row.push(shade);
      } else {
        row.push(-1);
      }
    }
    grid.push(row);
  }
  return grid;
}

function wrapSvg({ width, height, title, palette, fontBase64, css, body, badge }) {
  const badgeMarkup = badge
    ? `<g class="badge">
  <rect x="${width - 118}" y="18" width="96" height="24" rx="6" fill="${palette.squares[0]}" stroke="${palette.border}" stroke-width="1"/>
  <text x="${width - 70}" y="34" text-anchor="middle" font-size="11" fill="${palette.secondary}">${esc(badge)}</text>
</g>`
    : "";

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="${esc(title)}">
  <title>${esc(title)}</title>
  <style>
    ${fontFaceCss(fontBase64)}
    * { box-sizing: border-box; }
    text { font-family: "${FONT_FAMILY}", ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace; }
    ${css}
    @media (prefers-reduced-motion: reduce) {
      *, *::before, *::after {
        animation: none !important;
        transition: none !important;
      }
    }
  </style>
  <rect x="0.75" y="0.75" width="${width - 1.5}" height="${height - 1.5}" rx="16" fill="${palette.card}" stroke="${palette.border}" stroke-width="1.5"/>
  ${body}
  ${badgeMarkup}
</svg>
`;
}

// 1. Header card (1280 x 420)
async function renderHeader(config, portraitGrid, palette, mode, fontPath) {
  const width = FULL_W;
  const height = 420;
  const shortName = String(config.shortName || "DEV").toUpperCase().slice(0, 8);
  const role = truncate(config.role || "", 68);
  const location = truncate(config.location || "", 40);
  const textForFont = `${shortName}${role}${location}`;
  const fontBase64 = await loadFontBase64(fontPath, textForFont);

  // Left: 40x40 rounded square portrait grid
  const pCell = 7;
  const pGap = 1.5;
  const pStartX = 44;
  const pStartY = 40;
  const portraitRects = [];

  for (let y = 0; y < 40; y++) {
    for (let x = 0; x < 40; x++) {
      const shadeIdx = portraitGrid[y][x];
      const rx = (pStartX + x * (pCell + pGap)).toFixed(1);
      const ry = (pStartY + y * (pCell + pGap)).toFixed(1);
      if (shadeIdx < 0) {
        portraitRects.push(
          `<rect x="${rx}" y="${ry}" width="${pCell}" height="${pCell}" rx="1.6" fill="${palette.squares[0]}" opacity="0.45"/>`
        );
      } else {
        // Flip shades between light and dark so it always reads clearly as a face
        const mapped = mode === "dark" ? 6 - shadeIdx : shadeIdx;
        const fill = palette.portrait[Math.min(6, Math.max(0, mapped))];
        const delay = (((x + y) / 80) * 1.4).toFixed(2);
        portraitRects.push(
          `<rect class="px" style="animation-delay:${delay}s" x="${rx}" y="${ry}" width="${pCell}" height="${pCell}" rx="1.6" fill="${fill}"/>`
        );
      }
    }
  }

  // Right: 5x7 pixel font name on a grid of squares
  const nameChars = [...shortName];
  const cols = Math.max(48, nameChars.length * 6 - 1 + 4);
  const rows = 11;
  const nCell = 11.5;
  const nGap = 3;
  const nStartX = 436;
  const nStartY = 74;
  const rand = seededRandom(9991);
  const nameRects = [];

  const litSet = new Set();
  nameChars.forEach((ch, ci) => {
    const glyph = PIXEL_FONT[ch] || PIXEL_FONT[" "];
    const baseX = 2 + ci * 6;
    for (let gy = 0; gy < 7; gy++) {
      for (let gx = 0; gx < 5; gx++) {
        if (glyph[gy][gx] === "1") {
          litSet.add(`${baseX + gx},${2 + gy}`);
        }
      }
    }
  });

  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const rx = (nStartX + x * (nCell + nGap)).toFixed(1);
      const ry = (nStartY + y * (nCell + nGap)).toFixed(1);
      if (litSet.has(`${x},${y}`)) {
        const delay = ((x / cols) * 1.5).toFixed(2);
        nameRects.push(
          `<rect class="name-px" style="animation-delay:${delay}s" x="${rx}" y="${ry}" width="${nCell}" height="${nCell}" rx="2.4" fill="${palette.squares[3]}"/>`
        );
      } else {
        const bgLevel = rand() > 0.65 ? (rand() > 0.5 ? 2 : 1) : 0;
        const fill = palette.squares[bgLevel];
        nameRects.push(
          `<rect x="${rx}" y="${ry}" width="${nCell}" height="${nCell}" rx="2.4" fill="${fill}" opacity="${bgLevel === 0 ? 0.5 : 0.32}"/>`
        );
      }
    }
  }

  const css = `
    .px { animation: popLoop 12s ease-in-out infinite both; transform-box: fill-box; transform-origin: center; }
    .name-px { animation: nameLoop 12s ease-in-out infinite both; }
    .sweep { animation: sweepLoop 12s ease-in-out infinite; }
    @keyframes popLoop {
      0% { opacity: 0; transform: scale(0.5); }
      14%, 84% { opacity: 1; transform: scale(1); }
      94%, 100% { opacity: 0.12; transform: scale(0.8); }
    }
    @keyframes nameLoop {
      0%, 8% { fill: ${palette.squares[1]}; opacity: 0.35; }
      20%, 82% { fill: ${palette.squares[4]}; opacity: 1; }
      94%, 100% { fill: ${palette.squares[1]}; opacity: 0.35; }
    }
    @keyframes sweepLoop {
      0%, 24% { transform: translateX(-180px); opacity: 0; }
      32% { opacity: 0.35; }
      46% { transform: translateX(860px); opacity: 0; }
      100% { transform: translateX(860px); opacity: 0; }
    }
  `;

  const body = `
    <defs>
      <clipPath id="nameClip">
        <rect x="${nStartX}" y="${nStartY}" width="800" height="${rows * (nCell + nGap)}"/>
      </clipPath>
      <linearGradient id="sweepGrad" x1="0" x2="1" y1="0" y2="0">
        <stop offset="0%" stop-color="${palette.sweep}" stop-opacity="0"/>
        <stop offset="50%" stop-color="${palette.sweep}" stop-opacity="0.75"/>
        <stop offset="100%" stop-color="${palette.sweep}" stop-opacity="0"/>
      </linearGradient>
    </defs>
    ${portraitRects.join("")}
    ${nameRects.join("")}
    <g clip-path="url(#nameClip)">
      <rect class="sweep" x="${nStartX}" y="${nStartY - 8}" width="140" height="${rows * (nCell + nGap) + 16}" fill="url(#sweepGrad)"/>
    </g>
    <text x="${nStartX}" y="294" font-size="22" fill="${palette.text}">${esc(role)}</text>
    <text x="${nStartX}" y="330" font-size="16" fill="${palette.secondary}">${esc(location)}</text>
    <text x="${nStartX}" y="366" font-size="14" fill="${palette.squares[3]}">@${esc(config.username || "[USERNAME]")}</text>
  `;

  return wrapSvg({
    width,
    height,
    title: `${shortName} — ${role}`,
    palette,
    fontBase64,
    css,
    body
  });
}

// 2. About card: git log --graph
async function renderAbout(config, palette, fontPath) {
  const entries = config.about || [];
  const width = FULL_W;
  const rowH = 54;
  const height = 92 + entries.length * rowH + 24;
  const lines = entries.map((e, i) => ({
    hash: shortHash(`${i}:${e.message}`),
    message: truncate(e.message, 84),
    date: e.date || "",
    isHead: i === 0
  }));

  const textForFont =
    "$ git log --graph --oneline (HEAD -> main) " +
    lines.map((l) => `${l.hash} ${l.message} ${l.date}`).join(" ");
  const fontBase64 = await loadFontBase64(fontPath, textForFont);

  const lineLen = Math.max(40, (entries.length - 1) * rowH);
  const rowsMarkup = lines
    .map((l, i) => {
      const y = 114 + i * rowH;
      const delay = (0.35 + i * 0.4).toFixed(2);
      const headBadge = l.isHead
        ? `<tspan fill="${palette.squares[3]}"> (HEAD -&gt; main)</tspan>`
        : "";
      return `<g class="commit" style="animation-delay:${delay}s">
        <rect x="44" y="${y - 11}" width="16" height="16" rx="3.5" fill="${l.isHead ? palette.squares[3] : palette.squares[2]}"/>
        <text x="80" y="${y + 2}" font-size="15" fill="${palette.squares[3]}">${esc(l.hash)}</text>
        <text x="164" y="${y + 2}" font-size="16" fill="${palette.text}">${esc(l.message)}${headBadge}</text>
        <text x="${width - 42}" y="${y + 2}" text-anchor="end" font-size="13" fill="${palette.secondary}">${esc(l.date)}</text>
      </g>`;
    })
    .join("\n");

  const css = `
    .branch { stroke-dasharray: ${lineLen}; stroke-dashoffset: ${lineLen}; animation: drawLine 11s ease-in-out infinite; }
    .commit { animation: fadeRow 11s ease-in-out infinite both; }
    @keyframes drawLine {
      0%, 4% { stroke-dashoffset: ${lineLen}; }
      22%, 85% { stroke-dashoffset: 0; }
      95%, 100% { stroke-dashoffset: ${lineLen}; }
    }
    @keyframes fadeRow {
      0% { opacity: 0; transform: translateX(-10px); }
      14%, 85% { opacity: 1; transform: translateX(0); }
      95%, 100% { opacity: 0; transform: translateX(-6px); }
    }
  `;

  const body = `
    <text x="42" y="48" font-size="15" fill="${palette.secondary}">$ git log --graph --oneline</text>
    <line class="branch" x1="52" y1="114" x2="52" y2="${114 + lineLen}" stroke="${palette.squares[2]}" stroke-width="3" stroke-linecap="round"/>
    ${rowsMarkup}
  `;

  return wrapSvg({
    width,
    height,
    title: "About — git log",
    palette,
    fontBase64,
    css,
    body
  });
}

// 3. Stack card: 8 square tiles per row
async function renderStack(config, palette, fontPath) {
  const stack = (config.stack || []).slice(0, 16);
  const cols = 8;
  const rows = Math.max(1, Math.ceil(stack.length / cols));
  const width = FULL_W;
  const tileW = 136;
  const tileH = 104;
  const gap = 16;
  const startX = 42;
  const startY = 74;
  const height = startY + rows * tileH + (rows - 1) * gap + 34;

  const textForFont = "STACK " + stack.map((s) => s.name).join(" ");
  const fontBase64 = await loadFontBase64(fontPath, textForFont);

  const tiles = stack
    .map((item, i) => {
      const col = i % cols;
      const row = Math.floor(i / cols);
      const x = startX + col * (tileW + gap);
      const y = startY + row * (tileH + gap);
      const delay = (i * 0.1).toFixed(2);
      const iconSvg = getIconMarkup(item.icon || item.name, palette.squares[3], 34);
      return `<g class="tile" style="animation-delay:${delay}s" transform="translate(${x}, ${y})">
        <rect width="${tileW}" height="${tileH}" rx="12" fill="${palette.squares[0]}" stroke="${palette.border}" stroke-width="1"/>
        <g transform="translate(${(tileW - 34) / 2}, 20)">${iconSvg}</g>
        <text x="${tileW / 2}" y="80" text-anchor="middle" font-size="13" fill="${palette.text}">${esc(truncate(item.name, 14))}</text>
      </g>`;
    })
    .join("\n");

  const css = `
    .tile { transform-box: fill-box; transform-origin: center; animation: flipIn 12s ease-in-out infinite both; }
    @keyframes flipIn {
      0% { opacity: 0; transform: scaleX(0.15); }
      14%, 84% { opacity: 1; transform: scaleX(1); }
      94%, 100% { opacity: 0.1; transform: scaleX(0.15); }
    }
  `;

  const body = `
    <text x="42" y="46" font-size="15" fill="${palette.secondary}">STACK</text>
    ${tiles}
  `;

  return wrapSvg({
    width,
    height,
    title: "Tech Stack",
    palette,
    fontBase64,
    css,
    body
  });
}

// 4. Stats card (half width 630): stacked block towers on log scale
async function renderStats(data, palette, fontPath) {
  const width = HALF_W;
  const height = 340;
  const stats = data.stats;
  const items = [
    { label: "Commits", value: stats.commits },
    { label: "PRs", value: stats.prs },
    { label: "Issues", value: stats.issues },
    { label: "Stars", value: stats.stars },
    { label: "Repos", value: stats.repos }
  ];

  const maxLog = Math.max(...items.map((i) => Math.log10(Math.max(1, i.value) + 1)), 1);
  const maxBlocks = 10;
  const textForFont =
    "STATS Sample data " + items.map((i) => `${i.label} ${formatNum(i.value)}`).join(" ");
  const fontBase64 = await loadFontBase64(fontPath, textForFont);

  const colW = 106;
  const startX = 48;
  const baseY = 278;
  const blockH = 14;
  const blockW = 62;
  const gap = 4;

  const towers = items
    .map((item, idx) => {
      const x = startX + idx * colW;
      const blocks = Math.max(
        item.value > 0 ? 1 : 0,
        Math.round((Math.log10(Math.max(1, item.value) + 1) / maxLog) * maxBlocks)
      );
      const rects = [];
      for (let b = 0; b < blocks; b++) {
        const y = baseY - (b + 1) * (blockH + gap);
        const shadeIdx = Math.min(4, 1 + Math.floor((b / maxBlocks) * 3.5));
        const delay = (idx * 0.14 + b * 0.08).toFixed(2);
        rects.push(
          `<rect class="blk" style="animation-delay:${delay}s" x="${x}" y="${y}" width="${blockW}" height="${blockH}" rx="3" fill="${palette.squares[shadeIdx]}"/>`
        );
      }
      const numY = baseY - blocks * (blockH + gap) - 12;
      return `${rects.join("")}
      <text x="${x + blockW / 2}" y="${numY}" text-anchor="middle" font-size="16" fill="${palette.text}">${esc(formatNum(item.value))}</text>
      <text x="${x + blockW / 2}" y="${baseY + 24}" text-anchor="middle" font-size="13" fill="${palette.secondary}">${esc(item.label)}</text>`;
    })
    .join("\n");

  const css = `
    .blk { animation: dropIn 11s cubic-bezier(0.2, 0.8, 0.2, 1) infinite both; }
    @keyframes dropIn {
      0% { opacity: 0; transform: translateY(-28px); }
      14%, 84% { opacity: 1; transform: translateY(0); }
      94%, 100% { opacity: 0; transform: translateY(-12px); }
    }
  `;

  const body = `
    <text x="36" y="44" font-size="15" fill="${palette.secondary}">STATS</text>
    ${towers}
  `;

  return wrapSvg({
    width,
    height,
    title: "GitHub Stats",
    palette,
    fontBase64,
    css,
    body,
    badge: data.sample ? "Sample data" : null
  });
}

// 5. Languages card (half width 630): 10x10 grid where each square is 1%
async function renderLanguages(data, palette, fontPath) {
  const width = HALF_W;
  const height = 340;
  const langs = (data.languages || []).slice(0, 6);
  const textForFont =
    "LANGUAGES Sample data " + langs.map((l) => `${l.name} ${l.percent}%`).join(" ");
  const fontBase64 = await loadFontBase64(fontPath, textForFont);

  // Build 100-square allocation
  const squares = [];
  let remaining = 100;
  langs.forEach((lang, idx) => {
    const count =
      idx === langs.length - 1
        ? remaining
        : Math.min(remaining, Math.max(1, Math.round(lang.percent)));
    for (let i = 0; i < count; i++) squares.push(lang);
    remaining -= count;
  });
  while (squares.length < 100) squares.push(null);

  const cell = 19;
  const gap = 4;
  const startX = 36;
  const startY = 76;
  const gridRects = squares
    .map((lang, i) => {
      const col = i % 10;
      const row = Math.floor(i / 10);
      const x = startX + col * (cell + gap);
      const y = startY + row * (cell + gap);
      const delay = (i * 0.025).toFixed(2);
      const fill = lang ? lang.color : palette.squares[0];
      return `<rect class="sq" style="animation-delay:${delay}s" x="${x}" y="${y}" width="${cell}" height="${cell}" rx="3.5" fill="${fill}"/>`;
    })
    .join("");

  const legend = langs
    .map((lang, i) => {
      const y = 94 + i * 38;
      return `<g>
        <rect x="304" y="${y - 12}" width="14" height="14" rx="3" fill="${lang.color}"/>
        <text x="330" y="${y}" font-size="15" fill="${palette.text}">${esc(truncate(lang.name, 16))}</text>
        <text x="${width - 36}" y="${y}" text-anchor="end" font-size="14" fill="${palette.secondary}">${esc(String(lang.percent))}%</text>
      </g>`;
    })
    .join("\n");

  const css = `
    .sq { transform-box: fill-box; transform-origin: center; animation: fillSq 11s ease-in-out infinite both; }
    @keyframes fillSq {
      0% { opacity: 0; transform: scale(0.4); }
      14%, 84% { opacity: 1; transform: scale(1); }
      94%, 100% { opacity: 0.1; transform: scale(0.6); }
    }
  `;

  const body = `
    <text x="36" y="44" font-size="15" fill="${palette.secondary}">LANGUAGES</text>
    ${gridRects}
    ${legend}
  `;

  return wrapSvg({
    width,
    height,
    title: "Languages",
    palette,
    fontBase64,
    css,
    body,
    badge: data.sample ? "Sample data" : null
  });
}

// 6. Streak card (full width 1280): full year graph + longest streak highlight
async function renderStreak(data, palette, fontPath) {
  const width = FULL_W;
  const height = 270;
  const { totalContributions, weeks, streaks } = data.calendar;
  const longestStart = streaks.longest.start;
  const longestEnd = streaks.longest.end;

  const textForFont =
    `CONTRIBUTION STREAK Sample data Total contributions ${totalContributions} Current streak ${streaks.current.count} days Longest streak ${streaks.longest.count} days ${streaks.current.start || ""} ${streaks.current.end || ""} ${longestStart || ""} ${longestEnd || ""}`;
  const fontBase64 = await loadFontBase64(fontPath, textForFont);

  const cell = 13;
  const gap = 3;
  const startX = 42;
  const startY = 82;
  const rects = [];
  let streakStep = 0;

  weeks.slice(-52).forEach((week, wi) => {
    week.forEach((day, di) => {
      const x = startX + wi * (cell + gap);
      const y = startY + di * (cell + gap);
      const inLongest =
        longestStart &&
        longestEnd &&
        day.date >= longestStart &&
        day.date <= longestEnd &&
        day.count > 0;
      const fill = palette.squares[day.level] || palette.squares[0];
      if (inLongest) {
        const delay = (0.4 + streakStep * 0.08).toFixed(2);
        streakStep += 1;
        rects.push(
          `<rect class="streak-day" style="animation-delay:${delay}s" x="${x}" y="${y}" width="${cell}" height="${cell}" rx="2.5" fill="${palette.squares[4]}"/>`
        );
      } else {
        rects.push(
          `<rect x="${x}" y="${y}" width="${cell}" height="${cell}" rx="2.5" fill="${fill}"/>`
        );
      }
    });
  });

  const panelX = 918;
  const css = `
    .streak-day { animation: streakGlow 13s ease-in-out infinite both; }
    @keyframes streakGlow {
      0%, 8% { opacity: 0.35; }
      22%, 82% { opacity: 1; }
      94%, 100% { opacity: 0.35; }
    }
  `;

  const body = `
    <text x="42" y="46" font-size="15" fill="${palette.secondary}">CONTRIBUTION STREAK</text>
    ${rects.join("")}
    <line x1="${panelX - 24}" y1="68" x2="${panelX - 24}" y2="232" stroke="${palette.border}" stroke-width="1"/>
    <text x="${panelX}" y="94" font-size="13" fill="${palette.secondary}">TOTAL</text>
    <text x="${panelX}" y="120" font-size="26" fill="${palette.text}">${esc(String(totalContributions))}</text>
    <text x="${panelX}" y="156" font-size="13" fill="${palette.secondary}">CURRENT STREAK</text>
    <text x="${panelX}" y="182" font-size="22" fill="${palette.text}">${esc(String(streaks.current.count))} days</text>
    <text x="${panelX}" y="200" font-size="11" fill="${palette.secondary}">${esc(streaks.current.start || "—")} → ${esc(streaks.current.end || "—")}</text>
    <text x="${panelX + 180}" y="156" font-size="13" fill="${palette.secondary}">LONGEST STREAK</text>
    <text x="${panelX + 180}" y="182" font-size="22" fill="${palette.squares[3]}">${esc(String(streaks.longest.count))} days</text>
    <text x="${panelX + 180}" y="200" font-size="11" fill="${palette.secondary}">${esc(longestStart || "—")} → ${esc(longestEnd || "—")}</text>
  `;

  return wrapSvg({
    width,
    height,
    title: "Contribution Streak",
    palette,
    fontBase64,
    css,
    body,
    badge: data.sample ? "Sample data" : null
  });
}

// 7. Projects heading card
async function renderProjectsHeading(palette, fontPath) {
  const width = FULL_W;
  const height = 68;
  const text = "PROJECTS";
  const fontBase64 = await loadFontBase64(fontPath, text);
  const squares = [0, 1, 2, 3, 4]
    .map((lvl, i) => {
      const delay = (i * 0.12).toFixed(2);
      return `<rect class="hsq" style="animation-delay:${delay}s" x="${width - 134 + i * 18}" y="27" width="12" height="12" rx="2.5" fill="${palette.squares[lvl]}"/>`;
    })
    .join("");

  const css = `
    .hsq { animation: hPulse 10s ease-in-out infinite both; }
    @keyframes hPulse {
      0% { opacity: 0.2; }
      15%, 85% { opacity: 1; }
      95%, 100% { opacity: 0.2; }
    }
  `;

  const body = `
    <text x="42" y="40" font-size="16" fill="${palette.text}">${text}</text>
    ${squares}
  `;

  return wrapSvg({ width, height, title: "Projects", palette, fontBase64, css, body });
}

// 7b. Single Project card (half width 630)
async function renderProjectCard(project, index, palette, fontPath) {
  const width = HALF_W;
  const height = 186;
  const tags = (project.tags || []).slice(0, 3);
  const name = truncate(project.name, 34);
  const desc = truncate(project.description, 64);
  const textForFont = `${name} ${desc} ${project.language || ""} ${tags.join(" ")}`;
  const fontBase64 = await loadFontBase64(fontPath, textForFont);

  let tagX = 36;
  const tagMarkup = tags
    .map((tag, i) => {
      const t = truncate(tag, 14);
      const w = Math.max(58, t.length * 8 + 20);
      const x = tagX;
      tagX += w + 8;
      const delay = (index * 0.15 + i * 0.12).toFixed(2);
      return `<g class="tag" style="animation-delay:${delay}s">
        <rect x="${x}" y="128" width="${w}" height="26" rx="6" fill="${palette.squares[0]}" stroke="${palette.border}" stroke-width="1"/>
        <text x="${x + w / 2}" y="145" text-anchor="middle" font-size="12" fill="${palette.secondary}">${esc(t)}</text>
      </g>`;
    })
    .join("");

  const css = `
    .accent { animation: barIn 12s ease-in-out infinite both; transform-origin: left center; }
    .tag { animation: tagIn 12s ease-in-out infinite both; }
    @keyframes barIn {
      0% { transform: scaleX(0); }
      14%, 85% { transform: scaleX(1); }
      95%, 100% { transform: scaleX(0); }
    }
    @keyframes tagIn {
      0% { opacity: 0; }
      18%, 85% { opacity: 1; }
      95%, 100% { opacity: 0; }
    }
  `;

  const body = `
    <rect class="accent" x="36" y="28" width="44" height="6" rx="3" fill="${palette.squares[3]}"/>
    <text x="36" y="64" font-size="20" fill="${palette.text}">${esc(name)}</text>
    <text x="36" y="96" font-size="14" fill="${palette.secondary}">${esc(desc)}</text>
    ${tagMarkup}
    <circle cx="${width - 134}" cy="141" r="6" fill="${project.languageColor || palette.squares[3]}"/>
    <text x="${width - 120}" y="145" font-size="13" fill="${palette.secondary}">${esc(truncate(project.language || "", 12))}</text>
  `;

  return wrapSvg({ width, height, title: project.name, palette, fontBase64, css, body });
}

// 8. Link button card
async function renderLinkCard(link, index, palette, fontPath) {
  const width = 296;
  const height = 84;
  const label = truncate(link.label, 14);
  const handle = truncate(link.handle || "", 20);
  const fontBase64 = await loadFontBase64(fontPath, `${label} ${handle}`);
  const iconSvg = getIconMarkup(link.icon || link.label, palette.squares[3], 28);
  const delay = (index * 0.14).toFixed(2);

  const css = `
    .btn { animation: btnIn 11s ease-in-out infinite both; }
    @keyframes btnIn {
      0% { opacity: 0.25; }
      14%, 85% { opacity: 1; }
      95%, 100% { opacity: 0.25; }
    }
  `;

  const body = `
    <g class="btn" style="animation-delay:${delay}s">
      <rect x="20" y="20" width="44" height="44" rx="10" fill="${palette.squares[0]}" stroke="${palette.border}" stroke-width="1"/>
      <g transform="translate(28, 28)">${iconSvg}</g>
      <text x="78" y="38" font-size="16" fill="${palette.text}">${esc(label)}</text>
      <text x="78" y="58" font-size="12" fill="${palette.secondary}">${esc(handle)}</text>
    </g>
  `;

  return wrapSvg({ width, height, title: label, palette, fontBase64, css, body });
}

// 9. Footer card: git push origin main + square bar + Everything up-to-date
async function renderFooter(palette, fontPath) {
  const width = FULL_W;
  const height = 96;
  const leftText = "$ git push origin main";
  const rightText = "Everything up-to-date";
  const fontBase64 = await loadFontBase64(fontPath, `${leftText} ${rightText}`);

  const totalSquares = 28;
  const squares = [];
  for (let i = 0; i < totalSquares; i++) {
    const x = 350 + i * 20;
    const delay = (i * 0.08).toFixed(2);
    const fill = palette.squares[Math.min(4, 1 + Math.floor((i / totalSquares) * 3.5))];
    squares.push(
      `<rect x="${x}" y="41" width="14" height="14" rx="3" fill="${palette.squares[0]}"/>` +
        `<rect class="bar-sq" style="animation-delay:${delay}s" x="${x}" y="41" width="14" height="14" rx="3" fill="${fill}"/>`
    );
  }

  const css = `
    .bar-sq { animation: pushBar 11s ease-in-out infinite both; }
    .done-txt { animation: doneIn 11s ease-in-out infinite both; }
    @keyframes pushBar {
      0% { opacity: 0; }
      18%, 85% { opacity: 1; }
      95%, 100% { opacity: 0; }
    }
    @keyframes doneIn {
      0%, 18% { opacity: 0; }
      28%, 85% { opacity: 1; }
      95%, 100% { opacity: 0; }
    }
  `;

  const body = `
    <text x="42" y="54" font-size="16" fill="${palette.text}">${leftText}</text>
    ${squares.join("")}
    <text class="done-txt" x="${width - 42}" y="54" text-anchor="end" font-size="15" fill="${palette.squares[3]}">${rightText}</text>
  `;

  return wrapSvg({
    width,
    height,
    title: "git push origin main — Everything up-to-date",
    palette,
    fontBase64,
    css,
    body
  });
}

function generateReadme(config) {
  const linkSlug = (l) => String(l.icon || l.label).toLowerCase().replace(/[^a-z0-9]/g, "");
  const projects = (config.projects || []).slice(0, 4);
  const links = (config.links || []).slice(0, 4);

  const projectHtml = (p, i) => `<a href="${esc(p.link)}">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="./profile/cards/project-${i + 1}-dark.svg">
    <source media="(prefers-color-scheme: light)" srcset="./profile/cards/project-${i + 1}-light.svg">
    <img alt="${esc(p.name)}: ${esc(p.description)}" src="./profile/cards/project-${i + 1}-light.svg" width="49%">
  </picture>
</a>`;

  const linkHtml = (l) => {
    const slug = linkSlug(l);
    return `<a href="${esc(l.url)}">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="./profile/cards/link-${slug}-dark.svg">
    <source media="(prefers-color-scheme: light)" srcset="./profile/cards/link-${slug}-light.svg">
    <img alt="${esc(l.label)}" src="./profile/cards/link-${slug}-light.svg" width="23%">
  </picture>
</a>`;
  };

  return `<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./profile/cards/header-dark.svg">
  <source media="(prefers-color-scheme: light)" srcset="./profile/cards/header-light.svg">
  <img alt="${esc(config.shortName)} — ${esc(config.role)}, ${esc(config.location)}" src="./profile/cards/header-light.svg" width="100%">
</picture>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./profile/cards/about-dark.svg">
  <source media="(prefers-color-scheme: light)" srcset="./profile/cards/about-light.svg">
  <img alt="About ${esc(config.username)} as a git log" src="./profile/cards/about-light.svg" width="100%">
</picture>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./profile/cards/stack-dark.svg">
  <source media="(prefers-color-scheme: light)" srcset="./profile/cards/stack-light.svg">
  <img alt="Tech stack" src="./profile/cards/stack-light.svg" width="100%">
</picture>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./profile/cards/stats-dark.svg">
  <source media="(prefers-color-scheme: light)" srcset="./profile/cards/stats-light.svg">
  <img alt="GitHub stats for ${esc(config.username)}" src="./profile/cards/stats-light.svg" width="49%">
</picture>
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./profile/cards/languages-dark.svg">
  <source media="(prefers-color-scheme: light)" srcset="./profile/cards/languages-light.svg">
  <img alt="Top languages for ${esc(config.username)}" src="./profile/cards/languages-light.svg" width="49%">
</picture>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./profile/cards/streak-dark.svg">
  <source media="(prefers-color-scheme: light)" srcset="./profile/cards/streak-light.svg">
  <img alt="Contribution graph and streak for ${esc(config.username)}" src="./profile/cards/streak-light.svg" width="100%">
</picture>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./profile/cards/projects-heading-dark.svg">
  <source media="(prefers-color-scheme: light)" srcset="./profile/cards/projects-heading-light.svg">
  <img alt="Projects" src="./profile/cards/projects-heading-light.svg" width="100%">
</picture>

${projects.map(projectHtml).join("\n")}

${links.map(linkHtml).join("\n")}

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./profile/cards/footer-dark.svg">
  <source media="(prefers-color-scheme: light)" srcset="./profile/cards/footer-light.svg">
  <img alt="git push origin main — Everything up-to-date" src="./profile/cards/footer-light.svg" width="100%">
</picture>

</div>
`;
}

async function main() {
  const config = JSON.parse(await readFile(CONFIG_PATH, "utf8"));
  let data;
  if (existsSync(DATA_PATH)) {
    data = JSON.parse(await readFile(DATA_PATH, "utf8"));
  } else {
    console.log("No profile/data/github.json found; rendering with Sample data.");
    data = buildSampleData();
  }

  const portraitGrid = await loadPortraitGrid(config.photo);
  await mkdir(CARDS_DIR, { recursive: true });

  const fontPath = config.font;
  if (fontPath && !existsSync(path.join(ROOT_DIR, fontPath))) {
    console.log(`Optional font not found at ${fontPath}; using system monospace fallback.`);
  }

  for (const mode of ["light", "dark"]) {
    const palette = config.colors[mode];

    await writeFile(
      path.join(CARDS_DIR, `header-${mode}.svg`),
      await renderHeader(config, portraitGrid, palette, mode, fontPath),
      "utf8"
    );
    await writeFile(
      path.join(CARDS_DIR, `about-${mode}.svg`),
      await renderAbout(config, palette, fontPath),
      "utf8"
    );
    await writeFile(
      path.join(CARDS_DIR, `stack-${mode}.svg`),
      await renderStack(config, palette, fontPath),
      "utf8"
    );
    await writeFile(
      path.join(CARDS_DIR, `stats-${mode}.svg`),
      await renderStats(data, palette, fontPath),
      "utf8"
    );
    await writeFile(
      path.join(CARDS_DIR, `languages-${mode}.svg`),
      await renderLanguages(data, palette, fontPath),
      "utf8"
    );
    await writeFile(
      path.join(CARDS_DIR, `streak-${mode}.svg`),
      await renderStreak(data, palette, fontPath),
      "utf8"
    );
    await writeFile(
      path.join(CARDS_DIR, `projects-heading-${mode}.svg`),
      await renderProjectsHeading(palette, fontPath),
      "utf8"
    );

    const projects = (config.projects || []).slice(0, 4);
    for (let i = 0; i < projects.length; i++) {
      await writeFile(
        path.join(CARDS_DIR, `project-${i + 1}-${mode}.svg`),
        await renderProjectCard(projects[i], i, palette, fontPath),
        "utf8"
      );
    }

    const links = (config.links || []).slice(0, 4);
    for (let i = 0; i < links.length; i++) {
      const slug = String(links[i].icon || links[i].label)
        .toLowerCase()
        .replace(/[^a-z0-9]/g, "");
      await writeFile(
        path.join(CARDS_DIR, `link-${slug}-${mode}.svg`),
        await renderLinkCard(links[i], i, palette, fontPath),
        "utf8"
      );
    }

    await writeFile(
      path.join(CARDS_DIR, `footer-${mode}.svg`),
      await renderFooter(palette, fontPath),
      "utf8"
    );
  }

  await writeFile(README_PATH, generateReadme(config), "utf8");
  console.log(`Rendered light & dark SVG cards to profile/cards/ and updated README.md`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
