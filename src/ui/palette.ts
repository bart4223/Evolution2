// Colors for drawing a habitat, for light and dark appearance. No DOM here, so it can be tested.
import { ageStage, formatColor } from "../core/index.ts";

export interface Palette {
  dark: boolean;
  /** Empty cells. */
  bg: string;
  /** Grid lines. */
  grid: string;
  /** Creatures with the color black (the default for creatures placed by hand). */
  ink: string;
  /** Preview of a colony under the pointer. */
  ghost: string;
  /** Creatures of age 10..19, 20..29 and 30 and older (the original fades them). */
  aged: readonly [string, string, string];
}

export const LIGHT: Palette = {
  dark: false,
  bg: "#ffffff",
  grid: "#e3e3dd",
  ink: "#111111",
  ghost: "rgba(59, 109, 240, 0.45)",
  aged: ["#006400", "#a9a9a9", "#808080"],
};

export const DARK: Palette = {
  dark: true,
  bg: "#121211",
  grid: "#242422",
  ink: "#ececea",
  ghost: "rgba(111, 147, 255, 0.5)",
  aged: ["#3f9b4f", "#9a9aa0", "#76767c"],
};

export function paletteFor(dark: boolean): Palette {
  return dark ? DARK : LIGHT;
}

function lighten(color: number, amount: number): string {
  const mix = (c: number): number => Math.round(c + (255 - c) * amount);
  const r = mix((color >> 16) & 255);
  const g = mix((color >> 8) & 255);
  const b = mix(color & 255);
  return formatColor((r << 16) | (g << 8) | b);
}

const cache = new Map<string, string>();

/**
 * CSS color of a creature. Black creatures take the ink color, so they stay visible in dark mode.
 * In dark mode all other colors are lightened. Old creatures fade as in the original.
 */
export function displayColor(color: number, age: number, dark: boolean): string {
  const stage = ageStage(age);
  const key = `${dark ? 1 : 0}:${stage}:${color}`;
  let css = cache.get(key);
  if (css === undefined) {
    const p = paletteFor(dark);
    if (stage > 0) css = p.aged[stage - 1] as string;
    else if ((color & 0xffffff) === 0) css = p.ink;
    else css = dark ? lighten(color, 0.4) : formatColor(color);
    cache.set(key, css);
  }
  return css;
}
