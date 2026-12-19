# ToDo

Status: [ ] open, [~] in progress, [x] done. Each phase is tested by Bart4223 before the next one starts.

## Phase 0 – Preparation
- [x] Read the original (README, file tree, CustomHabitat, GameOfLife2D, ModuloTwo2D, SpaceInvaderColony)
- [x] Goal, scope, technology, biotope format (README.md)
- [x] Phases and milestones (this file)
- [x] Plan confirmed by Bart4223 (2026-12-18)

## Phase 1 – Core
DOM-free core, fully tested.
- [x] Project skeleton: TypeScript, esbuild, `node:test`, `dist/Evolution.html`
- [x] Habitat with creatures (color, age), two buffers, generation step
- [x] Game of Life process (Moore neighborhood, birth at 3, survival at 2 or 3)
- [x] ModuloTwo process (birth at an odd, death at an even neighbor count)
- [x] Free rules as birth/survival lists (e.g. `B3/S23`)
- [x] Edge: bounded or torus
- [x] Color inheritance: newborns take the color of a random living neighbor (random source injectable for testing)
- [x] Statistics: generation, count, maximum count, maximum age
- [x] Colony catalog: all 13 colonies, coordinates read from the old source
- [x] Biotope format (JSON) with validation, load, save, samples 01–08 (pulled forward from phase 3, the core needs it)
- [x] Tests: 58, including every colony compared with an independent reference for 60 generations, glider, blinker, ModuloTwo replication
- [x] Core check page `dist/Evolution.html` (plain, light/dark), browser check with Playwright
- Milestone: `npm test` green (58 of 58)

## Phase 2 – Habitat window
- [ ] Habitat window with canvas, grid on/off, zoom
- [ ] Start, stop, single step, speed, shared ticker
- [ ] Click places a creature, ALT-click removes it
- [ ] Display generation, count, maximum count, maximum age
- [ ] Age colors as in the original (`ageColor` is ready in the core)
- [ ] Place colonies from a selection
- [ ] Dark mode automatically following the system setting (including the canvas palette)
- [ ] Several habitat windows side by side
- Milestone: Game of Life runs visibly, a glider travels

## Phase 3 – Biotopes and files
- [x] Biotope format (JSON) with validation and error messages (done in phase 1)
- [ ] Load and save (file dialog without filter, download as `.json`)
- [x] Biotopes 01–08 from the original as samples (done in phase 1)
- [ ] Useful new samples (glider gun, pulsars, ModuloTwo patterns, torus examples)
- [ ] Biotope editor dialog like the config editor in Classify:
  - form for name, description, size, process (with rule field), edge, and random scatter, plus a list of colonies and cells with one row each (Up/Down/Copy/Remove, Add)
  - a hint per field with its limits, and a description per row
  - live validation with the existing `validateBiotope` (errors block Load/Save, notes are hints only, shown with the field path)
  - the raw JSON text field stays available and can be collapsed (button at the top with the editor tools); when collapsed, Load takes the form
  - clicking a sample, opening a file, and restore update the open editor
  - preview of the colonies in the habitat on Load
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
- [ ] Compare view: two processes on the same starting state
- [ ] More rule sets (HighLife, Seeds, Day and Night)
- [ ] Real evolution: mutation of color/rules, competition between colonies

## Phase 6 – Wiki
- [ ] One GIF per phase (640x480, 4:3 viewport, shared 48-color palette, dark Modern look)
- [ ] `wiki.md` with English headings, recording script `tools/make_gifs.py`
