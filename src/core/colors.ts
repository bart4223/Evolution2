// Colors are packed integers 0xRRGGBB.

/**
 * The original paints every colony in JavaFX Color.GREEN, randomly darker, plain or brighter:
 * darker() = x 0.7 -> #005a00, plain = #008000, brighter() = x 1/0.7 -> #00b700.
 */
export const GREEN_SHADES: ReadonlyArray<number> = [0x005a00, 0x008000, 0x00b700];

/** Color of a creature placed by hand (the original uses black). */
export const DEFAULT_COLOR = 0x000000;

export function parseColor(text: string): number | undefined {
  const m = /^#([0-9a-f]{6})$/i.exec(text.trim());
  return m ? parseInt(m[1] as string, 16) : undefined;
}

export function formatColor(color: number): string {
  return "#" + (color & 0xffffff).toString(16).padStart(6, "0");
}

const DARK_GREEN = 0x006400;
const DARK_GRAY = 0xa9a9a9;
const GRAY = 0x808080;

/** How far a creature has faded: 0 = young, 1 = age 10..19, 2 = age 20..29, 3 = age 30 and older. */
export type AgeStage = 0 | 1 | 2 | 3;

export function ageStage(age: number): AgeStage {
  if (age >= 30) return 3;
  if (age >= 20) return 2;
  if (age >= 10) return 1;
  return 0;
}

/**
 * Display color of a creature: old creatures fade (as in the original renderer).
 * Age 10..19 dark green, 20..29 dark gray, 30 and older gray.
 * (The original used "> 30" for the last step, so age 30 exactly kept its own color; fixed here.)
 */
export function ageColor(color: number, age: number): number {
  switch (ageStage(age)) {
    case 3:
      return GRAY;
    case 2:
      return DARK_GRAY;
    case 1:
      return DARK_GREEN;
    default:
      return color;
  }
}

/** Colors that can be chosen by name (window tool, console). "auto" means: the default of the thing placed. */
export const NAMED_COLORS: Readonly<Record<string, number>> = {
  black: 0x000000,
  green: 0x2e9e4f,
  red: 0xc0392b,
  blue: 0x2a6fdb,
  orange: 0xe67e22,
  purple: 0x8e44ad,
};

/** "auto" gives undefined, a name or #rrggbb gives the color, anything else undefined too (check with isColorWord). */
export function colorByWord(word: string): number | undefined {
  const w = word.trim().toLowerCase();
  return NAMED_COLORS[w] ?? parseColor(w);
}

export function isColorWord(word: string): boolean {
  const w = word.trim().toLowerCase();
  return w === "auto" || colorByWord(w) !== undefined;
}

/**
 * A neighbor color of the same family: the hue moves by `degrees`, and a color that is too dark or
 * too gray to see the difference is lifted a little (black stays recognizable as a family of its own).
 */
export function shiftHue(color: number, degrees: number): number {
  const r = ((color >> 16) & 255) / 255;
  const g = ((color >> 8) & 255) / 255;
  const b = (color & 255) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  let l = (max + min) / 2;
  const d = max - min;
  let hue = 0;
  let sat = 0;
  if (d > 0) {
    sat = d / (1 - Math.abs(2 * l - 1));
    if (max === r) hue = ((g - b) / d) % 6;
    else if (max === g) hue = (b - r) / d + 2;
    else hue = (r - g) / d + 4;
    hue *= 60;
  }
  hue = (((hue + degrees) % 360) + 360) % 360;
  sat = Math.max(sat, 0.7);
  l = Math.min(0.6, Math.max(0.35, l));
  const c = (1 - Math.abs(2 * l - 1)) * sat;
  const x = c * (1 - Math.abs(((hue / 60) % 2) - 1));
  const m = l - c / 2;
  const [r1, g1, b1] = hue < 60 ? [c, x, 0] : hue < 120 ? [x, c, 0] : hue < 180 ? [0, c, x] : hue < 240 ? [0, x, c] : hue < 300 ? [x, 0, c] : [c, 0, x];
  const to = (v: number): number => Math.round((v + m) * 255);
  return (to(r1) << 16) | (to(g1) << 8) | to(b1);
}
