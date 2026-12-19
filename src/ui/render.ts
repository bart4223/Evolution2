import type { Habitat } from "../core/index.ts";
import { displayColor, paletteFor } from "./palette.ts";

export interface DrawOptions {
  /** Cell size in CSS pixels. */
  cell: number;
  grid: boolean;
  dark: boolean;
  dpr: number;
}

/** A colony shown under the pointer before it is placed. */
export interface Ghost {
  points: ReadonlyArray<readonly [number, number]>;
  x: number;
  y: number;
}

/** Largest canvas side in CSS pixels, so that big habitats at big zoom stay drawable. */
export const MAX_CANVAS = 6000;

/** The cell size really used: the wanted zoom, reduced when the canvas would get too big. */
export function effectiveCell(zoom: number, width: number, height: number): number {
  return Math.max(1, Math.min(zoom, Math.floor(MAX_CANVAS / Math.max(width, height))));
}

export function drawHabitat(canvas: HTMLCanvasElement, habitat: Habitat, o: DrawOptions, ghost?: Ghost | null): void {
  const { cell, dpr } = o;
  const cssW = habitat.width * cell;
  const cssH = habitat.height * cell;
  const pxW = Math.round(cssW * dpr);
  const pxH = Math.round(cssH * dpr);
  if (canvas.width !== pxW || canvas.height !== pxH) {
    canvas.width = pxW;
    canvas.height = pxH;
  }
  canvas.style.width = `${cssW}px`;
  canvas.style.height = `${cssH}px`;
  const ctx = canvas.getContext("2d") as CanvasRenderingContext2D;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const p = paletteFor(o.dark);
  ctx.fillStyle = p.bg;
  ctx.fillRect(0, 0, cssW, cssH);
  if (o.grid && cell >= 5) {
    ctx.strokeStyle = p.grid;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = 0; x <= habitat.width; x++) {
      ctx.moveTo(x * cell + 0.5, 0);
      ctx.lineTo(x * cell + 0.5, cssH);
    }
    for (let y = 0; y <= habitat.height; y++) {
      ctx.moveTo(0, y * cell + 0.5);
      ctx.lineTo(cssW, y * cell + 0.5);
    }
    ctx.stroke();
  }
  // Leave a hair of the grid visible between creatures when the cells are big enough.
  const inset = o.grid && cell >= 5 ? 1 : 0;
  let style = "";
  habitat.forEach((x, y, color, age) => {
    const css = displayColor(color, age, o.dark);
    if (css !== style) {
      ctx.fillStyle = css;
      style = css;
    }
    ctx.fillRect(x * cell + inset, y * cell + inset, cell - inset, cell - inset);
  });
  if (ghost) {
    ctx.fillStyle = p.ghost;
    for (const [dx, dy] of ghost.points) {
      let gx = ghost.x + dx;
      let gy = ghost.y + dy;
      if (habitat.edge === "torus") {
        gx = ((gx % habitat.width) + habitat.width) % habitat.width;
        gy = ((gy % habitat.height) + habitat.height) % habitat.height;
      } else if (!habitat.inBounds(gx, gy)) {
        continue;
      }
      ctx.fillRect(gx * cell + inset, gy * cell + inset, cell - inset, cell - inset);
    }
  }
}
