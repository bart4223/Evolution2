import type { Biotope, BiotopeCell, BiotopeColony } from "./biotope.ts";
import { BIOTOPE_FORMAT, BIOTOPE_VERSION } from "./biotope.ts";
import { DEFAULT_SIZE } from "./habitat.ts";
import { createRng } from "./rng.ts";

// Biotopes 01–08 are the ones of the original (SampleBiotope01..08), 80 x 80 cells, Game of Life.
// Biotopes 09 and up are new.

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

const c = (type: string, x: number, y: number, color?: string): BiotopeColony => (color ? { type, x, y, color } : { type, x, y });

/** A rectangle of creatures with the given density, scattered with a fixed seed so that the sample is always the same. */
function patch(x0: number, y0: number, w: number, h: number, density: number, color: string, seed: number): BiotopeCell[] {
  const rng = createRng(seed);
  const cells: BiotopeCell[] = [];
  for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) if (rng.next() < density) cells.push({ x, y, color });
  return cells;
}

/** The eight biotopes of the original. */
export const ORIGINAL_SAMPLES: ReadonlyArray<Biotope> = [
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

/** New biotopes: well-known patterns, other processes and edges. */
export const NEW_SAMPLES: ReadonlyArray<Biotope> = [
  sample("Sample09", "Gosper glider gun: a new glider every 30 generations", [c("GliderGun", 2, 2, "#2e9e4f")], { width: 100, height: 60 }),
  sample(
    "Sample10",
    "Five pulsars: period 3, until they start to disturb each other",
    [c("Pulsar", 4, 4, "#2a6fdb"), c("Pulsar", 28, 4, "#c0392b"), c("Pulsar", 52, 4, "#2e9e4f"), c("Pulsar", 16, 22, "#e67e22"), c("Pulsar", 40, 22, "#8e44ad")],
    { width: 70, height: 40 },
  ),
  sample(
    "Sample11",
    "Spaceships on a torus: they leave on one side and return on the other",
    [c("Spaceship", 4, 4, "#2a6fdb"), c("Spaceship", 20, 14, "#c0392b"), c("Spaceship", 6, 24, "#2e9e4f")],
    { width: 60, height: 32, edge: "torus" },
  ),
  sample(
    "Sample12",
    "Oscillator zoo",
    [c("Block", 3, 3), c("Beehive", 10, 3), c("Blinker", 20, 3), c("Toad", 28, 3), c("Clock", 38, 3), c("Pulsar", 4, 15), c("Pentadecathlon", 26, 28)],
    { width: 70, height: 40 },
  ),
  sample("Sample13", "The Acorn: seven creatures, thousands of generations, on a torus", [c("Acorn", 46, 48, "#2e9e4f")], { width: 100, height: 100, edge: "torus" }),
  sample("Sample14", "ModuloTwo replicator: after 2^n generations, 8 copies at distance 2^n", [], {
    width: 81,
    height: 81,
    process: { type: "modulo2" },
    cells: [{ x: 40, y: 40, color: "#2e9e4f" }],
  }),
  sample("Sample15", "Seeds (B2/S): three creatures in an L explode into a growing cloud", [], {
    width: 100,
    height: 100,
    process: { type: "rule", rule: "B2/S" },
    cells: [
      { x: 50, y: 50, color: "#c0392b" },
      { x: 51, y: 50, color: "#2a6fdb" },
      { x: 50, y: 51, color: "#2e9e4f" },
    ],
  }),
  sample("Sample16", "Diehard: vanishes after exactly 130 generations", [c("Diehard", 45, 48, "#8e44ad")], { width: 100, height: 100 }),
  sample("Sample17", "Two kingdoms: red lives by Life, blue by HighLife; the species with most neighbors claims a newborn cell", [], {
    width: 80,
    height: 48,
    edge: "torus",
    cells: [...patch(6, 8, 28, 32, 0.4, "#c0392b", 17), ...patch(46, 8, 28, 32, 0.4, "#2a6fdb", 71)],
    evolution: {
      mutation: 0,
      species: [
        { color: "#c0392b", rule: "B3/S23" },
        { color: "#2a6fdb", rule: "B36/S23" },
      ],
    },
  }),
  sample("Sample18", "Evolution: the Acorn grows on a torus, 0.5% of all births mutate color and rule", [c("Acorn", 46, 48, "#2e9e4f")], {
    width: 100,
    height: 100,
    edge: "torus",
    evolution: { mutation: 0.005, species: [] },
  }),
];

/** All samples: the originals first, then the new ones. */
export const SAMPLES: ReadonlyArray<Biotope> = [...ORIGINAL_SAMPLES, ...NEW_SAMPLES];
