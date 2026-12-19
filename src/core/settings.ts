// What the app remembers between visits: the look, the restore switch and, when restore is on,
// the open windows. Loading never throws: anything unusable falls back to the default.

import type { Biotope } from "./biotope.ts";
import { validateBiotope } from "./biotope.ts";

export interface WindowState {
  /** The biotope the window was opened with (for Reset). */
  source: Biotope;
  /** The creatures as they were; left out when there were too many to keep. */
  snapshot?: Biotope;
  x: number;
  y: number;
  zoom: number;
  speed: number;
  grid: boolean;
}

export interface Settings {
  version: 1;
  modern: boolean;
  restore: boolean;
  consoleOpen: boolean;
  windows: WindowState[];
}

export const MAX_WINDOWS = 12;
/** Cells kept per window; larger habitats come back from their source biotope. */
export const MAX_SNAPSHOT_CELLS = 1500;
/** The stored document must stay well below the 256 KiB limit of one db document. */
export const MAX_SETTINGS_CHARS = 200_000;

export function defaultSettings(): Settings {
  return { version: 1, modern: false, restore: false, consoleOpen: true, windows: [] };
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const clamp = (v: unknown, min: number, max: number, fallback: number): number => (typeof v === "number" && Number.isFinite(v) ? Math.max(min, Math.min(max, Math.round(v))) : fallback);

function windowState(v: unknown): WindowState | undefined {
  if (!isObject(v)) return undefined;
  const source = validateBiotope(v.source).biotope;
  if (!source) return undefined;
  const w: WindowState = {
    source,
    x: clamp(v.x, 0, 20000, 0),
    y: clamp(v.y, 0, 20000, 0),
    zoom: clamp(v.zoom, 2, 24, 7),
    speed: clamp(v.speed, 1, 60, 10),
    grid: typeof v.grid === "boolean" ? v.grid : true,
  };
  if (v.snapshot !== undefined) {
    const snap = validateBiotope(v.snapshot).biotope;
    if (snap && snap.width === source.width && snap.height === source.height) w.snapshot = snap;
  }
  return w;
}

/** Reads stored settings (an object or JSON text); unusable parts become defaults. */
export function parseSettings(input: unknown): Settings {
  const out = defaultSettings();
  let data = input;
  if (typeof data === "string") {
    try {
      data = JSON.parse(data);
    } catch {
      return out;
    }
  }
  if (!isObject(data)) return out;
  if (typeof data.modern === "boolean") out.modern = data.modern;
  if (typeof data.restore === "boolean") out.restore = data.restore;
  if (typeof data.consoleOpen === "boolean") out.consoleOpen = data.consoleOpen;
  if (Array.isArray(data.windows)) {
    for (const w of data.windows.slice(0, MAX_WINDOWS)) {
      const s = windowState(w);
      if (s) out.windows.push(s);
    }
  }
  return out;
}

/**
 * The settings as a plain object ready to store. Windows are only kept when restore is on;
 * if the result would be too large the snapshots go first, then the windows themselves.
 */
export function storableSettings(s: Settings): Settings {
  const out: Settings = { ...s, windows: s.restore ? s.windows.slice(0, MAX_WINDOWS) : [] };
  if (JSON.stringify(out).length <= MAX_SETTINGS_CHARS) return out;
  out.windows = out.windows.map(({ snapshot: _drop, ...rest }) => rest);
  while (out.windows.length > 0 && JSON.stringify(out).length > MAX_SETTINGS_CHARS) out.windows.pop();
  return out;
}
