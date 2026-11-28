export interface RgbColor {
  r: number;
  g: number;
  b: number;
}

export interface HsvColor {
  h: number; // 0..360
  s: number; // 0..1
  v: number; // 0..1
}

interface StoredColorEntry {
  hex: string;
  count: number;
  lastUsed: number;
}

const RECENT_COLORS_KEY = 'kc_recent_colors_v1';
const RECENT_COLORS_EVENT = 'kc-recent-colors-updated';
const MAX_STORED_COLORS = 10;

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function normalizeHex(input?: string | null): string | null {
  if (!input) return null;
  const trimmed = input.trim();

  if (trimmed.startsWith('#')) {
    const clean = trimmed.slice(1);
    if (/^[0-9a-fA-F]{3}$/.test(clean)) {
      const r = clean[0] + clean[0];
      const g = clean[1] + clean[1];
      const b = clean[2] + clean[2];
      return `#${r}${g}${b}`.toLowerCase();
    }
    if (/^[0-9a-fA-F]{6}$/.test(clean)) {
      return `#${clean}`.toLowerCase();
    }
    return null;
  }

  const rgbMatch = trimmed.match(
    /^rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})(?:\s*,\s*[\d.]+)?\s*\)$/i
  );
  if (rgbMatch) {
    return rgbToHex(Number(rgbMatch[1]), Number(rgbMatch[2]), Number(rgbMatch[3]));
  }

  return null;
}

export function hexToRgb(hex: string): RgbColor | null {
  const norm = normalizeHex(hex);
  if (!norm) return null;
  return {
    r: parseInt(norm.slice(1, 3), 16),
    g: parseInt(norm.slice(3, 5), 16),
    b: parseInt(norm.slice(5, 7), 16),
  };
}

export function rgbToHex(r: number, g: number, b: number): string {
  const toHex = (n: number) => clamp(Math.round(n), 0, 255).toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

export function rgbToHsv(r: number, g: number, b: number): HsvColor {
  const rn = clamp(r, 0, 255) / 255;
  const gn = clamp(g, 0, 255) / 255;
  const bn = clamp(b, 0, 255) / 255;

  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const delta = max - min;

  let h = 0;
  if (delta !== 0) {
    if (max === rn) h = 60 * (((gn - bn) / delta) % 6);
    else if (max === gn) h = 60 * ((bn - rn) / delta + 2);
    else h = 60 * ((rn - gn) / delta + 4);
  }
  if (h < 0) h += 360;

  const s = max === 0 ? 0 : delta / max;
  return { h, s, v: max };
}

export function hsvToRgb(h: number, s: number, v: number): RgbColor {
  const hh = ((h % 360) + 360) % 360;
  const ss = clamp(s, 0, 1);
  const vv = clamp(v, 0, 1);

  const c = vv * ss;
  const x = c * (1 - Math.abs(((hh / 60) % 2) - 1));
  const m = vv - c;

  let r1 = 0;
  let g1 = 0;
  let b1 = 0;

  if (hh < 60) [r1, g1, b1] = [c, x, 0];
  else if (hh < 120) [r1, g1, b1] = [x, c, 0];
  else if (hh < 180) [r1, g1, b1] = [0, c, x];
  else if (hh < 240) [r1, g1, b1] = [0, x, c];
  else if (hh < 300) [r1, g1, b1] = [x, 0, c];
  else [r1, g1, b1] = [c, 0, x];

  return {
    r: Math.round((r1 + m) * 255),
    g: Math.round((g1 + m) * 255),
    b: Math.round((b1 + m) * 255),
  };
}

export function hsvToHex(h: number, s: number, v: number): string {
  const { r, g, b } = hsvToRgb(h, s, v);
  return rgbToHex(r, g, b);
}

export function hexWithAlpha(hex: string, alpha: number): string {
  const rgb = hexToRgb(hex);
  if (!rgb) return hex;
  return `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${alpha})`;
}

function readStoredEntries(): StoredColorEntry[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(RECENT_COLORS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is StoredColorEntry =>
        Boolean(item && typeof item.hex === 'string' && typeof item.lastUsed === 'number')
    );
  } catch {
    return [];
  }
}

function sortEntries(entries: StoredColorEntry[]): StoredColorEntry[] {
  const now = Date.now();
  return [...entries].sort((a, b) => {
    // Equilibra uso mais recente com frequência de uso
    const ageHoursA = Math.max(0, (now - a.lastUsed) / 3600000);
    const ageHoursB = Math.max(0, (now - b.lastUsed) / 3600000);
    const scoreA = a.count * 2 - Math.min(ageHoursA, 72) * 0.15 + (ageHoursA < 0.25 ? 8 : 0);
    const scoreB = b.count * 2 - Math.min(ageHoursB, 72) * 0.15 + (ageHoursB < 0.25 ? 8 : 0);
    return scoreB - scoreA || b.lastUsed - a.lastUsed;
  });
}

export function getSavedCustomColors(): string[] {
  return sortEntries(readStoredEntries())
    .slice(0, MAX_STORED_COLORS)
    .map((e) => e.hex);
}

export function recordSavedCustomColor(color: string): string[] {
  if (typeof window === 'undefined') return [];
  const hex = normalizeHex(color);
  if (!hex) return getSavedCustomColors();

  const entries = readStoredEntries();
  const idx = entries.findIndex((e) => e.hex === hex);
  const now = Date.now();

  if (idx >= 0) {
    entries[idx] = {
      hex,
      count: (entries[idx].count || 1) + 1,
      lastUsed: now,
    };
  } else {
    entries.unshift({ hex, count: 1, lastUsed: now });
  }

  const trimmed = sortEntries(entries).slice(0, MAX_STORED_COLORS);
  try {
    localStorage.setItem(RECENT_COLORS_KEY, JSON.stringify(trimmed));
    window.dispatchEvent(new CustomEvent(RECENT_COLORS_EVENT));
  } catch {
    // ignora quota cheia
  }
  return trimmed.map((e) => e.hex);
}

export function subscribeRecentColors(listener: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const handler = () => listener();
  window.addEventListener(RECENT_COLORS_EVENT, handler);
  window.addEventListener('storage', handler);
  return () => {
    window.removeEventListener(RECENT_COLORS_EVENT, handler);
    window.removeEventListener('storage', handler);
  };
}