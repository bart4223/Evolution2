import type { Biotope, BiotopeColony } from "./biotope.ts";
import { BIOTOPE_FORMAT, BIOTOPE_VERSION } from "./biotope.ts";
import { DEFAULT_SIZE } from "./habitat.ts";

// The eight biotopes of the original (SampleBiotope01..08), 80 x 80 cells, Game of Life.

function sample(name: string, description: string, colonies: BiotopeColony[], extra: Partial<Biotope> = {}): Biotope {
  return {
    format: BIOTOPE_FORMAT,
    version: BIOTOPE_VERSION,
    name,
    description,
    width: DEFAULT_SIZE,
    height: DEFAULT_SIZE,
    process: { type: "life" },
    edge: "bounded",
    colonies,
    cells: [],
    ...extra,
  };
}

const c = (type: string, x: number, y: number): BiotopeColony => ({ type, x, y });

export const SAMPLES: ReadonlyArray<Biotope> = [
  sample("Sample01", "Clocks & Blinker biotope", [
    c("Blinker", 2, 2),
    c("Blinker", 10, 20),
    c("Blinker", 40, 40),
    c("Clock", 40, 16),
    c("Clock", 20, 66),
  ]),
  sample("Sample02", "Toads & Octogone biotope", [
    c("Blinker", 6, 6),
    c("Clock", 12, 44),
    c("Toad", 36, 24),
    c("Clock", 60, 14),
    c("Octogone", 44, 50),
  ]),
  sample("Sample03", "Bipole, Tripole, Pulsator & Porpoise biotope", [
    c("Bipole", 6, 2),
    c("Tripole", 50, 10),
    c("Blinker", 10, 28),
    c("Toad", 70, 30),
    c("Pulsator", 20, 16),
    c("Porpoise", 28, 50),
  ]),
  sample("Sample04", "Skid biotope", [c("Skid", 6, 6)]),
  sample("Sample05", "The lost biotopes", [c("Lost", 38, 20), c("Lost", 38, 50)]),
  sample("Sample06", "The Pentomino biotope", [c("Pentomino", 38, 32)]),
  sample("Sample07", "The random biotope", [], { random: { min: 200, max: 400 } }),
  sample("Sample08", "Space Invaders", [c("SpaceInvader", 35, 36)]),
];
