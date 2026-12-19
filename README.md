# Evolution

A rebuild of Bart4223's Java/JavaFX application **Evolution** (2015, https://github.com/bart4223/Evolution) as a single HTML file and Mac app, using the same stack as Grids, Clocks and Classify.

Evolution visualizes cellular automata on a 2D grid, the **habitat**: creatures are born, age and die according to the rules of a **process** (initially Conway's Game of Life). Ready-made patterns (**colonies**) and starting states (**biotopes**) can be placed and loaded.

## Goal and scope

Included:
- Habitat with generation step, start/stop/single step, speed
- Processes: Game of Life and ModuloTwo from the original, plus freely configurable rules (birth/survival as number lists)
- Edge: bounded (as in the original) or torus
- Creatures with color (inherited from a neighbor) and age, statistics (generation, count, maximum count, maximum age)
- The 13 colonies of the original (Simple, Blinker, Toad, Clock, Bipole, Tripole, Skid, Pentomino, Lost, Octogone, Pulsator, Porpoise, SpaceInvader) and biotopes 01–08 from the original (80 x 80 cells)
- New colonies (Block, Beehive, lightweight Spaceship, Pulsar, Pentadecathlon, Acorn, Diehard, Gosper glider gun) and new biotopes 09–16
- **Biotopes as JSON** (instead of hard-coded), load, save, editor with help and live validation
- **Console** with inline suggestion while typing and tab completion, command table as the single source
- "Modern look" checkbox, dark mode automatically following the system setting, restore on start, Mac app

Not included (for now):
- The old `NG*` library and the Ant/IntelliJ files
- Real evolution mechanisms (mutation, selection): planned as optional phase 5, decision after phase 4

## Technology

- TypeScript, esbuild builds a single file `dist/Evolution.html`
- DOM-free core (`src/core`: habitat, rules, colonies, biotopes, samples, colors), tested with `node:test` and checked generation by generation against an independent reference implementation (`test/reference.ts`)
- UI kept separate (`src/ui/*`, `src/page.html`): movable windows, one shared animation loop that runs only while something runs or changes, canvas drawing with devicePixelRatio, palette for light and dark appearance
- The generation step works on two buffers (old/new): births and deaths take effect only at the end of the generation, exactly as in Conway's rules
- Browser check with Playwright against the local file
- Published as an artifact, the Mac app shows the same artifact

## Differences from the original

Decided while reading the old source (all tested):
- Births and deaths are applied together at the end of a generation. The original did exactly this too (it collected them in lists), so Game of Life behaves like Conway's rules
- A habitat without creatures does not count generations (as in the original)
- Survivors age by one in every process. In the original ModuloTwo creatures never aged, because that process forgot to call `Mature()`
- Age colors: 10–19 dark green, 20–29 dark gray, 30 and older gray. The original used "> 30" for the last step, so age 30 exactly kept its color
- Colonies are cut off at the edge of a bounded habitat (the original would have crashed) and wrap around on a torus
- Colonies without a given color get one of three greens (dark, plain, bright) at random, like the original's Color.GREEN with `darker()`/`brighter()`
- ModuloTwo is the life-like rule B1357/S1357, so it shares the engine with Game of Life (B3/S23)
- Skid is a glider and Pentomino is the R-pentomino

## Biotope format (JSON, as built in phase 1)

```json
{
  "format": "evolution-biotope",
  "version": 1,
  "name": "Sample 01",
  "width": 60,
  "height": 40,
  "process": { "type": "life" },
  "edge": "bounded",
  "colonies": [
    { "type": "SpaceInvader", "x": 10, "y": 5, "color": "#2e9e4f" }
  ],
  "cells": [
    { "x": 3, "y": 4, "color": "#c0392b", "age": 12 }
  ]
}
```

Optional fields: `description`, `edge` (default `bounded`), `process` (default Game of Life; `{ "type": "modulo2" }` or `{ "type": "rule", "rule": "B36/S23" }`), `colonies`, `cells` (`color`, `age`), and `random` (`{ "min": 200, "max": 400, "seed": 1 }`, scatters single creatures like the original's random Sample07; without `seed` every load differs). Colonies without `color` get a random green.

## Usage

- The grey bar on top opens windows: **New habitat** (width and height), **Open sample**, **Open file…** (a biotope JSON file), **Editor**, and **Run all / Stop all / Step all**
- Every habitat lives in its own movable window with Start/Stop, Step, Clear, Reset, Edit… (biotope into the editor), Save… (current creatures as a JSON file), speed, zoom, grid, process, edge, sample, and the tool to place things
- Click places a creature, ALT-click removes it, dragging paints or erases
- Choose a colony under **Place** to see a preview under the pointer and click to place it (the clicked cell is its top-left corner)
- **Color**: Auto gives colonies a random green like the original and hand-placed creatures black (shown in the ink color of the appearance)
- **Editor**: a form for every part of the biotope file (name, description, size, process, edge, random scatter, lists of colonies and cells with Up/Down/Copy/Remove). Fields are checked while you type: errors mark the field and block Load/Save, notes (e.g. a colony partly outside the habitat) only inform. *Show text* reveals the JSON, which stays in sync both ways. Load goes into a new window or an existing one.
- **Console** at the bottom (Hide/Show, Save log, Clear). Type `help` for all commands, e.g. `habitat.new 60 40`, `colony.place SpaceInvader 10 5 red`, `biotope.load 9 new`, `process B36/S23`, `edge torus`, `speed 30`, `start`, `step 5`, `look modern`. Commands work on the *current* habitat (the one you clicked last, or `habitat.select <id>`). A grey suggestion follows the typing, **Tab** completes (twice lists the options), **→** accepts the suggestion, **↑ ↓** recall earlier lines, **Esc** clears the line.
- **Modern look**: a checkbox in the grey bar, remembered. **Restore on start**: also a checkbox (default off), reopens the windows with their creatures.
- **Mac app**: install the artifact as an app from the Claude desktop app. It gets a Dock icon and a menu (File, Edit, Simulation, Habitat, View); Cmd+1 New Habitat, Cmd+2 Open File, Cmd+3 Save Biotope, Cmd+4 Editor, Cmd+5/6/7 Run/Stop/Step All, Cmd+8 Modern Look, Cmd+9 Save Log. Restart the app with Cmd+Q after an update.

## Commands

- `npm test` runs the core tests
- `npm run build` writes `dist/Evolution.html`
- `python3 tools/check_page.py` checks the built page in a browser (Playwright)

## Documents

- `ToDo.md`: phases, milestones, status
- `wiki.md` and `wiki/*.gif`: at the end of the project
