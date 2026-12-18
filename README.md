# Evolution

A rebuild of Bart4223's Java/JavaFX application **Evolution** (2015, https://github.com/bart4223/Evolution) as a single HTML file and Mac app, using the same stack as Grids, Clocks and Classify.

Evolution visualizes cellular automata on a 2D grid, the **habitat**: creatures are born, age and die according to the rules of a **process** (initially Conway's Game of Life). Ready-made patterns (**colonies**) and starting states (**biotopes**) can be placed and loaded.

## Goal and scope

Included:
- Habitat with generation step, start/stop/single step, speed
- Processes: Game of Life and ModuloTwo from the original, plus freely configurable rules (birth/survival as number lists)
- Edge: bounded (as in the original) or torus
- Creatures with color (inherited from a neighbor) and age, statistics (generation, count, maximum count, maximum age)
- Colonies (Simple, Bipole, Blinker, Clock, Lost, Octogone, Pentomino, Porpoise, Pulsator, Skid, SpaceInvader, Toad, Tripole, Protozoa) and biotopes 01–08 from the original
- **Biotopes as JSON** (instead of hard-coded), load, save, editor with help and live validation
- **Console** with inline suggestion while typing and tab completion, command table as the single source
- "Modern look" checkbox, dark mode automatically following the system setting, restore on start, Mac app

Not included (for now):
- The old `NG*` library and the Ant/IntelliJ files
- Real evolution mechanisms (mutation, selection): planned as optional phase 5, decision after phase 4

## Technology

- TypeScript, esbuild builds a single file `dist/Evolution.html`
- DOM-free core (`src/core`: grid, rules, processes, colonies, biotopes, file format), tested with `node:test`
- UI kept separate (`src/ui.ts`, `src/page.html`), drawn on a canvas (only moving parts redrawn, devicePixelRatio respected)
- The generation step works on two buffers (old/new): births and deaths take effect only at the end of the generation, exactly as in Conway's rules
- Browser check with Playwright against the local file
- Published as an artifact, the Mac app shows the same artifact

## Biotope format (draft, JSON)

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
    { "x": 3, "y": 4, "color": "#c0392b" }
  ]
}
```

## Usage (draft)

- Click places a creature, ALT-click removes it (as in the original)
- Console docked at the bottom, e.g. `habitat.new 60 40`, `process life`, `colony.place SpaceInvader 10 5`, `biotope.load Sample01`, `start`, `step`, `help`

## Documents

- `ToDo.md`: phases, milestones, status
- `wiki.md` and `wiki/*.gif`: at the end of the project
