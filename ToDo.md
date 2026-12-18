# ToDo

Status: [ ] open, [~] in progress, [x] done. Each phase is tested by Bart4223 before the next one starts.

## Phase 0 – Preparation
- [x] Read the original (README, file tree, CustomHabitat, GameOfLife2D, ModuloTwo2D, SpaceInvaderColony)
- [x] Goal, scope, technology, biotope format (README.md)
- [x] Phases and milestones (this file)
- [ ] Plan confirmed by Bart4223

## Phase 1 – Core
DOM-free core, fully tested.
- [ ] Project skeleton: TypeScript, esbuild, `node:test`, `dist/Evolution.html`
- [ ] Grid with creatures (color, age), two buffers, generation step
- [ ] Game of Life process (Moore neighborhood, birth at 3, survival at 2 or 3)
- [ ] ModuloTwo process (birth at an odd, death at an even neighbor count)
- [ ] Free rules as birth/survival lists (e.g. `B3/S23`)
- [ ] Edge: bounded or torus
- [ ] Color inheritance: newborns take the color of a random living neighbor (random source injectable for testing)
- [ ] Statistics: generation, count, maximum count, maximum age
- [ ] Colony catalog from the original (read coordinates from the old source, not from memory)
- [ ] Tests with known patterns: blinker, toad, block, glider, ModuloTwo replicator
- Milestone: `npm test` green

## Phase 2 – Habitat window
- [ ] Habitat window with canvas, grid on/off, zoom
- [ ] Start, stop, single step, speed, shared ticker
- [ ] Click places a creature, ALT-click removes it
- [ ] Display generation, count, maximum count, maximum age
- [ ] Place colonies from a selection
- [ ] Dark mode automatically following the system setting (including the canvas palette)
- [ ] Several habitat windows side by side
- Milestone: Game of Life runs visibly, a glider travels

## Phase 3 – Biotopes and files
- [ ] Biotope format (JSON) with validation and error messages
- [ ] Load and save (file dialog without filter, download as `.json`)
- [ ] Biotopes 01–08 from the original as samples, plus useful new samples (glider gun, pulsars, ModuloTwo patterns, torus examples)
- [ ] Biotope editor with a hint per field, live validation (errors block, hints are notes only), clicking a sample updates the editor
- Milestone: all samples load and run

## Phase 4 – Console and app
- [ ] Console docked at the bottom, command table as the single source (console, buttons, menu, help)
- [ ] Inline suggestion while typing (gray) and tab completion
- [ ] Save log (`.txt`)
- [ ] "Modern look" checkbox (saved, also in dark mode)
- [ ] Restore on start (default off)
- [ ] Mac app: Dock icon, application menu, shortcuts Cmd+1–9
- Milestone: test in the installed Mac app

## Phase 5 – Extras (scope decided by Bart4223 after phase 4)
- [ ] Step back/forward with history
- [ ] Age coloring (young and old creatures distinguishable)
- [ ] Compare view: two processes on the same starting state
- [ ] More rule sets (HighLife, Seeds, Day and Night)
- [ ] Real evolution: mutation of color/rules, competition between colonies

## Phase 6 – Wiki
- [ ] One GIF per phase (640x480, 4:3 viewport, shared 48-color palette, dark Modern look)
- [ ] `wiki.md` with English headings, recording script `tools/make_gifs.py`
