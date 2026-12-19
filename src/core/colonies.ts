// Colony catalog, ported from the original Java classes (src/Evolution/Creatures/*Colony.java).
// Points are offsets (dx, dy) from the colony origin; x grows to the right, y grows downwards.

export interface ColonyDef {
  readonly id: string;
  readonly label: string;
  readonly points: ReadonlyArray<readonly [number, number]>;
}

/** The 13 colonies of the original. */
export const ORIGINAL_COLONIES: ReadonlyArray<ColonyDef> = [
  {
    id: "Simple",
    label: "Simple",
    points: [[0, 0]],
  },
  {
    id: "Blinker",
    label: "Blinker",
    points: [[1, 0], [1, 1], [1, 2]],
  },
  {
    id: "Toad",
    label: "Toad",
    points: [[1, 0], [2, 0], [0, 1], [3, 2], [1, 3], [2, 3]],
  },
  {
    id: "Clock",
    label: "Clock",
    points: [[1, 0], [1, 1], [3, 1], [0, 2], [2, 2], [2, 3]],
  },
  {
    id: "Bipole",
    label: "Bipole",
    points: [[0, 0], [1, 0], [0, 1], [3, 2], [2, 3], [3, 3]],
  },
  {
    id: "Tripole",
    label: "Tripole",
    points: [[0, 0], [1, 0], [0, 1], [2, 1], [2, 3], [4, 3], [3, 4], [4, 4]],
  },
  {
    id: "Skid",
    label: "Skid",
    points: [[1, 0], [2, 1], [0, 2], [1, 2], [2, 2]],
  },
  {
    id: "Pentomino",
    label: "Pentomino",
    points: [[1, 0], [2, 0], [0, 1], [1, 1], [1, 2]],
  },
  {
    id: "Lost",
    label: "Lost",
    points: [[0, 0], [1, 0], [2, 0], [0, 1], [2, 1], [0, 2], [2, 2], [0, 4], [2, 4], [0, 5], [2, 5], [0, 6], [1, 6], [2, 6]],
  },
  {
    id: "Octogone",
    label: "Octogone",
    points: [[3, 0], [4, 0], [2, 1], [5, 1], [1, 2], [6, 2], [0, 3], [7, 3], [0, 4], [7, 4], [1, 5], [6, 5], [2, 6], [5, 6], [3, 7], [4, 7]],
  },
  {
    id: "Pulsator",
    label: "Pulsator",
    points: [[2, 0], [3, 0], [4, 0], [5, 0], [6, 0], [7, 0], [1, 1], [8, 1], [0, 2], [9, 2], [1, 3], [8, 3], [2, 4], [3, 4], [4, 4], [5, 4], [6, 4], [7, 4]],
  },
  {
    id: "Porpoise",
    label: "Porpoise",
    points: [[2, 0], [3, 0], [5, 0], [6, 0], [3, 2], [5, 2], [3, 3], [5, 3], [0, 4], [1, 4], [3, 4], [5, 4], [7, 4], [8, 4], [1, 5], [2, 5], [6, 5], [7, 5]],
  },
  {
    id: "SpaceInvader",
    label: "Space Invader",
    points: [[2, 0], [8, 0], [3, 1], [7, 1], [2, 2], [3, 2], [4, 2], [5, 2], [6, 2], [7, 2], [8, 2], [1, 3], [2, 3], [4, 3], [5, 3], [6, 3], [8, 3], [9, 3], [0, 4], [1, 4], [2, 4], [3, 4], [4, 4], [5, 4], [6, 4], [7, 4], [8, 4], [9, 4], [10, 4], [0, 5], [2, 5], [4, 5], [5, 5], [6, 5], [8, 5], [10, 5], [0, 6], [2, 6], [8, 6], [10, 6], [3, 7], [4, 7], [6, 7], [7, 7]],
  },
];

/** Builds a colony from rows of text: "O" is a creature, anything else is empty. */
function fromRows(id: string, label: string, rows: string[]): ColonyDef {
  const points: Array<readonly [number, number]> = [];
  rows.forEach((row, y) => {
    [...row].forEach((ch, x) => {
      if (ch === "O") points.push([x, y]);
    });
  });
  return { id, label, points };
}

/** New colonies that the original did not have: well-known patterns of the Game of Life. */
export const EXTRA_COLONIES: ReadonlyArray<ColonyDef> = [
  fromRows("Block", "Block", ["OO", "OO"]),
  fromRows("Beehive", "Beehive", [".OO.", "O..O", ".OO."]),
  fromRows("Spaceship", "Lightweight spaceship", [".O..O", "O....", "O...O", "OOOO."]),
  fromRows("Pulsar", "Pulsar", [
    "..OOO...OOO..",
    ".............",
    "O....O.O....O",
    "O....O.O....O",
    "O....O.O....O",
    "..OOO...OOO..",
    ".............",
    "..OOO...OOO..",
    "O....O.O....O",
    "O....O.O....O",
    "O....O.O....O",
    ".............",
    "..OOO...OOO..",
  ]),
  fromRows("Pentadecathlon", "Pentadecathlon (seed)", ["OOOOOOOOOO"]),
  fromRows("Acorn", "Acorn", [".O.....", "...O...", "OO..OOO"]),
  fromRows("Diehard", "Diehard", ["......O.", "OO......", ".O...OOO"]),
  fromRows("GliderGun", "Gosper glider gun", [
    "........................O...........",
    "......................O.O...........",
    "............OO......OO............OO",
    "...........O...O....OO............OO",
    "OO........O.....O...OO..............",
    "OO........O...O.OO....O.O...........",
    "..........O.....O.......O...........",
    "...........O...O....................",
    "............OO......................",
  ]),
];

/** All colonies: the originals first, then the new ones. */
export const COLONIES: ReadonlyArray<ColonyDef> = [...ORIGINAL_COLONIES, ...EXTRA_COLONIES];

/** Finds a colony by id, ignoring case and spaces ("Space Invader" finds "SpaceInvader"). */
export function findColony(name: string): ColonyDef | undefined {
  const key = name.replace(/\s+/g, "").toLowerCase();
  return COLONIES.find((c) => c.id.toLowerCase() === key);
}
