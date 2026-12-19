// Independent reference implementation on an unbounded plane (set of "x,y" keys), used to
// check the real habitat. It shares no code with src/core.

export type Cells = Set<string>;

export function key(x: number, y: number): string {
  return `${x},${y}`;
}

export function fromPoints(points: ReadonlyArray<readonly [number, number]>, ox = 0, oy = 0): Cells {
  return new Set(points.map(([x, y]) => key(x + ox, y + oy)));
}

export function stepReference(cells: Cells, born: (n: number) => boolean, survives: (n: number) => boolean): Cells {
  const counts = new Map<string, number>();
  for (const k of cells) {
    const [x, y] = k.split(",").map(Number) as [number, number];
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (dx === 0 && dy === 0) continue;
        const nk = key(x + dx, y + dy);
        counts.set(nk, (counts.get(nk) ?? 0) + 1);
      }
    }
  }
  const next: Cells = new Set();
  for (const [k, n] of counts) {
    if (cells.has(k) ? survives(n) : born(n)) next.add(k);
  }
  // Living cells without any neighbor never appear in counts: they die unless 0 is a survival count.
  for (const k of cells) if (!counts.has(k) && survives(0)) next.add(k);
  return next;
}

export const lifeBorn = (n: number): boolean => n === 3;
export const lifeSurvives = (n: number): boolean => n === 2 || n === 3;
export const moduloBorn = (n: number): boolean => n % 2 === 1;
export const moduloSurvives = (n: number): boolean => n % 2 === 1;

export function sorted(cells: Cells): string[] {
  return [...cells].sort();
}
