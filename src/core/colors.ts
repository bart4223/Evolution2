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

/**
 * Display color of a creature: old creatures fade (as in the original renderer).
 * Age 10..19 dark green, 20..29 dark gray, 30 and older gray.
 * (The original used "> 30" for the last step, so age 30 exactly kept its own color; fixed here.)
 */
export function ageColor(color: number, age: number): number {
  if (age >= 30) return GRAY;
  if (age >= 20) return DARK_GRAY;
  if (age >= 10) return DARK_GREEN;
  return color;
}
