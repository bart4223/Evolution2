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
- [x] Habitat window (movable, like the panels in Classify) with canvas, grid on/off, zoom 2–24 (default 7)
- [x] Start/Stop, single step, Clear, Reset (back to the biotope the window was opened with), speed 1–60 generations per second, one shared animation loop, speed independent of the screen's frame rate (`Pacer` in the core)
- [x] Click places a creature, ALT-click removes it, dragging paints or erases
- [x] Display of generation, count, maximum count, maximum age
- [x] Age colors as in the original (10, 20, 30), with their own tones in dark mode
- [x] Place colonies from a list of 12 (without the single cell), with a preview under the pointer, origin is the top-left cell, color Auto (random green like the original) or a named color
- [x] Process per window: Game of Life, ModuloTwo, or a free rule (B36/S23) with live check; edge bounded/torus per window; load a sample into a window
- [x] Dark mode automatically following the system setting, black creatures stay visible (drawn as ink)
- [x] Several habitat windows side by side, new windows are placed to the right or in a new row; header drags the window; New habitat (3–500 per side), Open sample, Run all, Stop all, Step all
- [x] Tests: 72 unit tests, browser check with a fake clock (glider travels, click/ALT-click/drag, colonies, speeds, windows, dragging, process/rule/edge, light and dark)
- Milestone: Game of Life runs visibly, a glider travels
- Note: the JSON text box of the phase 1 core page is gone, the editor dialog in phase 3 replaces it

## Phase 3 – Biotopes and files
- [x] Biotope format (JSON) with validation and error messages (done in phase 1)
- [x] Load and save (file dialog without filter, download as `.json`; in the artifact via the `downloads` capability, otherwise a normal download link)
- [x] Biotopes 01–08 from the original as samples (done in phase 1)
- [x] Useful new samples 09–16 (glider gun, pulsars, torus spaceships, oscillator zoo, Acorn, ModuloTwo replicator, Seeds, Diehard) and 9 new colonies (Block, Beehive, Spaceship, Pulsar, Pentadecathlon, Acorn, Diehard, GliderGun)
- [x] Biotope editor dialog like the config editor in Classify:
  - form for name, description, size, process (with rule field), edge, and random scatter, plus a list of colonies and cells with one row each (Up/Down/Copy/Remove, Add)
  - a hint per field with its limits, and a description per row
  - live validation with the existing `validateBiotope` (errors block Load/Save, notes are hints only, shown with the field path)
  - the raw JSON text field stays available and can be collapsed (button at the top with the editor tools); when collapsed, Load takes the form
  - clicking a sample, opening a file, and restore update the open editor
  - on Load the biotope goes into a new window or an existing one (choice next to the button)
- [x] Window buttons **Edit…** (biotope into the editor) and **Save…** (creatures as they are now), controller buttons **Open file…** and **Editor**
- Milestone: all samples load and run ✔ (101 tests, browser check with editor, save and open)

## Phase 4 – Console and app
- [x] Console docked at the bottom, command table as the single source (`src/core/commands.ts`: console, help, menu; a start-up check makes sure every command has an implementation)
- [x] Inline suggestion while typing (gray, also a hint of the arguments to come) and Tab completion (extends as far as unambiguous, second Tab lists the options), arrow keys recall the history
- [x] Save log (`Evolution log.txt`, button and `log.save`), clear log
- [x] "Modern look" checkbox (saved, also in dark mode; classic stays the default)
- [x] Restore on start (default off): windows with position, zoom, speed, grid and their creatures; stored in the viewer's private db document, localStorage as fallback; nothing is saved before the stored state has been read
- [x] Mac app: Dock icon (drawn glider), application menu from the command table with Cmd+1–9 (File, Edit, Simulation, Habitat, View), no Cmd+Q
- [x] Window buttons and controller buttons run the same commands
- Milestone: test in the installed Mac app (the menu and the Dock icon cannot be tried in the sandbox; the browser check uses a fake `desktop` capability)

## Phase 5 – Extras
- [x] Step back/forward with history (◀ button, `back`, edits can be taken back too, exact replay incl. the random generator)
- [x] Compare view: two processes on the same starting state (paired windows, same steps and edits, difference counter)
- [x] More rule sets (HighLife, Seeds, Day and Night, Diamoeba, Maze, Coral, 34 Life, Anneal), usable by name
- [x] Real evolution: species with their own rules, competition (most neighbors claim a newborn), mutation of rule and color; `evolution` in the biotope file; samples 17 and 18
- Milestone: test phase 5 in the browser and the Mac app
- Ideas for later: compare more than two processes, a species chart over time, saving a pair as one file

## Phase 6 – Wiki
- [x] One GIF per phase (640x480, 4:3 viewport, shared 48-color palette, dark Modern look)
- [x] `wiki.md` with English headings, recording script `tools/make_gifs.py`
