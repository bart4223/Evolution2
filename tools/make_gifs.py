# Records the GIFs for the wiki from the built page (dist/Evolution.html): one pitch per phase.
# Usage: python3 tools/make_gifs.py [--classic] [--light] [--out wiki] [--only phase3]
# Default: Modern look, dark. The page runs on a fake clock, so every frame advances an exact number of generations.
# Every GIF is 640x480 (a 4:3 viewport scaled down) and all share one palette of 48 colors.
import argparse
import io
import pathlib
import sys

from PIL import Image
from playwright.sync_api import sync_playwright

URL = pathlib.Path("dist/Evolution.html").resolve().as_uri()
OUT_SIZE = (640, 480)
FRAME_MS = 80
COLORS = 48
VIEW = (900, 675)  # 4:3, scaled to 640x480: the controller bar and one habitat window of 713 px
WIDE = (1120, 840)  # for pictures with the console or two windows
EDITOR = (1000, 750)  # the editor is 610 px high


class Scene:
    """One browser page on a fake clock, with a list of recorded frames."""

    def __init__(self, browser, scheme, modern, width, height, console):
        self.ctx = browser.new_context(color_scheme=scheme, viewport={"width": width, "height": height})
        self.pg = self.ctx.new_page()
        self.frames = []
        self.pg.clock.install()
        self.pg.goto(URL)
        self.pg.wait_for_selector(".panel[data-habitat]")
        if modern:
            self.pg.check("#modernBox")
        css = "#workspace{min-height:1400px !important}"
        if not console:
            css += "#console{position:fixed !important;top:-2000px !important;bottom:auto !important} body{padding-bottom:0 !important}"
        self.pg.add_style_tag(content=css)
        self.tick(100)

    def tick(self, ms=50):
        self.pg.clock.run_for(ms)

    def cmd(self, line):
        self.pg.fill("#conInput", line)
        self.pg.press("#conInput", "Enter")
        self.tick()

    def place(self, n, x, y):
        """Moves habitat window n (or the editor, n = "editor") to x, y inside the workspace."""
        sel = ".panel.editor" if n == "editor" else f'.panel[data-habitat="{n}"]'
        self.pg.evaluate("([s, x, y]) => { const e = document.querySelector(s); e.style.left = x + 'px'; e.style.top = y + 'px'; }", [sel, x, y])

    def snap(self, hold=1, advance=FRAME_MS):
        """Records the picture now, then lets `advance` ms of the fake clock pass."""
        data = self.pg.screenshot(type="png")
        img = Image.open(io.BytesIO(data)).convert("RGB").resize(OUT_SIZE, Image.LANCZOS)
        self.frames.extend([img] * hold)
        if advance:
            self.tick(advance)

    def run(self, n, advance=FRAME_MS):
        for _ in range(n):
            self.snap(advance=advance)

    def typing(self, selector, text, per=2):
        """Types into a field, one picture for every `per` characters."""
        self.pg.focus(selector)
        for i, ch in enumerate(text):
            self.pg.keyboard.type(ch)
            if i % per == per - 1 or i == len(text) - 1:
                self.snap(advance=30)

    def close(self):
        self.ctx.close()


def phase1_core(b, a):
    """Colonies from the catalog appear one after another, then the habitat runs."""
    s = Scene(b, a.scheme, a.modern, *VIEW, console=False)
    s.cmd("habitat.close 1")
    s.cmd("habitat.new 64 40")
    s.cmd("zoom 8")
    s.cmd("speed 12")
    s.place(2, 0, 0)
    s.snap(hold=6)
    for line in ("colony.place Pulsator 6 6", "colony.place Toad 30 6", "colony.place SpaceInvader 44 4", "colony.place Pentomino 24 22", "colony.place Tripole 6 24", "colony.place Clock 46 26"):
        s.cmd(line)
        s.snap(hold=4)
    s.cmd("start")
    s.run(44)
    return s


def phase2_window(b, a):
    """The habitat window: a glider gun runs, creatures are painted into the gliders' way."""
    s = Scene(b, a.scheme, a.modern, *VIEW, console=False)
    s.cmd("habitat.close 1")
    s.cmd("biotope.load 9 new")
    s.cmd("zoom 5")
    s.cmd("speed 30")
    s.place(2, 0, 0)
    s.cmd("start")
    s.run(14)
    box = s.pg.locator('.panel[data-habitat="2"] canvas').bounding_box()
    cell = 5
    for x, y in ((44, 40), (45, 40), (44, 41), (45, 41), (70, 24), (71, 24), (70, 25), (71, 25)):
        s.pg.mouse.click(box["x"] + x * cell + 2, box["y"] + y * cell + 2)
        s.snap(advance=50)
    s.run(30)
    s.cmd("grid off")
    s.run(12)
    s.cmd("grid on")
    s.cmd("process daynight")
    s.run(16)
    return s


def phase3_files(b, a):
    """The biotope editor: pick a sample, change it, load it into a new window."""
    s = Scene(b, a.scheme, a.modern, *EDITOR, console=False)
    s.cmd("habitat.close 1")
    s.cmd("editor.open")
    s.place("editor", 0, 0)
    s.snap(hold=5)
    s.pg.select_option(".panel.editor [data-role=ed-sample]", index=6)
    s.snap(hold=6)
    s.pg.fill(".panel.editor [data-role=ed-name]", "")
    s.typing(".panel.editor [data-role=ed-name]", "My pentomino", per=3)
    s.snap(hold=3)
    s.pg.click(".panel.editor [data-role=ed-text-toggle]")
    s.snap(hold=10)
    s.pg.click(".panel.editor [data-role=ed-text-toggle]")
    s.pg.select_option(".panel.editor [data-role=ed-edge]", "torus")
    s.snap(hold=6)
    s.pg.click(".panel.editor [data-role=ed-load]")
    s.tick(50)
    s.place(2, 190, 150)
    s.cmd("zoom 4")
    s.cmd("speed 20")
    s.cmd("start")
    s.run(40)
    return s


def phase4_console(b, a):
    """The console: suggestions while typing, Tab completion, history."""
    s = Scene(b, a.scheme, a.modern, *WIDE, console=True)
    s.cmd("habitat.close 1")
    s.cmd("habitat.new 40 18")
    s.cmd("zoom 7")
    s.cmd("speed 16")
    s.cmd("clear")
    s.place(2, 0, 0)
    s.snap(hold=4)
    for text, then in (("colony.pl", "tab"), ("colony.place Pul", "tab"), ("sta", "arrow"), ("look moder", "tab")):
        s.typing("#conInput", text, per=3)
        s.snap(hold=3)
        if then == "tab":
            s.pg.press("#conInput", "Tab")
            s.snap(hold=2)
            if text == "colony.pl":
                s.typing("#conInput", "SpaceInvader 6 4 red", per=5)
                s.pg.press("#conInput", "Enter")
            elif text.startswith("colony.place Pul"):
                s.typing("#conInput", "tor 22 5 blue", per=3)
                s.pg.press("#conInput", "Enter")
            else:
                s.pg.press("#conInput", "Enter")
        elif then == "arrow":
            s.pg.press("#conInput", "ArrowRight")
            s.snap(hold=2)
            s.pg.press("#conInput", "Enter")
        else:
            s.pg.press("#conInput", "Enter")
        s.tick(50)
        s.snap(hold=4)
    s.run(14)
    return s


def phase5_evolution(b, a):
    """Two kingdoms compete: red lives by Life, blue by HighLife."""
    s = Scene(b, a.scheme, a.modern, *VIEW, console=False)
    s.cmd("habitat.close 1")
    s.cmd("biotope.load 17 new")
    s.cmd("zoom 7")
    s.cmd("speed 30")
    s.place(2, 0, 0)
    s.snap(hold=8)
    s.cmd("start")
    s.run(70, advance=100)
    return s


def phase5_compare(b, a):
    """The compare view: the same creatures under Life and under HighLife."""
    s = Scene(b, a.scheme, a.modern, *WIDE, console=False)
    s.cmd("habitat.close 1")
    s.cmd("habitat.new 70 16")
    s.cmd("edge torus")
    s.cmd("zoom 6")
    s.cmd("speed 20")
    s.cmd("colony.place Acorn 18 6")
    s.cmd("colony.place SpaceInvader 46 4")
    s.place(2, 0, 0)
    s.cmd("compare highlife")
    s.place(3, 0, 338)
    s.snap(hold=8)
    s.cmd("start")
    s.run(64, advance=100)
    return s


SCENES = {
    "phase1-core": phase1_core,
    "phase2-habitat-window": phase2_window,
    "phase3-biotopes-and-files": phase3_files,
    "phase4-console-and-app": phase4_console,
    "phase5-evolution": phase5_evolution,
    "phase5-compare": phase5_compare,
}


def shared_palette(all_frames):
    """One palette of 48 colors for every GIF. 20 colors are for the interface (grays, dark greens), found by
    median cut; the other 28 are spread over the hues of the saturated pixels (creatures, accents), two
    lightness steps per hue, because a plain median cut would give them to the most frequent green only."""
    import colorsys

    import numpy as np

    sample = [f for frames in all_frames.values() for f in frames[:: max(1, len(frames) // 8)]]
    px = np.concatenate([np.asarray(f).reshape(-1, 3) for f in sample])
    mx, mn = px.max(axis=1).astype(int), px.min(axis=1).astype(int)
    vivid = (mx - mn) >= 45
    base = px[~vivid]
    side = int(np.ceil(np.sqrt(len(base))))
    sheet = np.zeros((side * side, 3), dtype=np.uint8)
    sheet[: len(base)] = base
    sheet[len(base):] = base[:1]
    n_base = 20
    flat = list(Image.fromarray(sheet.reshape(side, side, 3)).quantize(colors=n_base, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE).getpalette()[: n_base * 3])
    hues = np.array([colorsys.rgb_to_hsv(*(c / 255)) [0] for c in np.unique(px[vivid], axis=0)])
    uniq = np.unique(px[vivid], axis=0)
    chosen = []
    for k in range(14):
        sel = uniq[(hues >= k / 14) & (hues < (k + 1) / 14)]
        if len(sel) == 0:
            continue
        lum = sel.sum(axis=1)
        order = np.argsort(lum)
        lo, hi = sel[order[: max(1, len(sel) // 2)]], sel[order[max(1, len(sel) // 2):]] if len(sel) > 1 else sel[order[:1]]
        chosen.append(lo.mean(axis=0))
        chosen.append(hi.mean(axis=0))
    for c in chosen[: COLORS - n_base]:
        flat += [int(round(v)) for v in c]
    flat += [0] * (768 - len(flat))
    pal = Image.new("P", (1, 1))
    pal.putpalette(flat)
    return pal


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--classic", action="store_true", help="classic look instead of Modern look")
    ap.add_argument("--light", action="store_true", help="light instead of dark")
    ap.add_argument("--out", default="wiki")
    ap.add_argument("--only", default="", help="only the scenes whose name contains this")
    a = ap.parse_args()
    a.modern = not a.classic
    a.scheme = "light" if a.light else "dark"
    out = pathlib.Path(a.out)
    out.mkdir(exist_ok=True)
    frames = {}
    with sync_playwright() as p:
        browser = p.chromium.launch()
        for name, fn in SCENES.items():
            if a.only and a.only not in name:
                continue
            scene = fn(browser, a)
            frames[name] = scene.frames
            scene.close()
            print(name, len(scene.frames), "frames")
        browser.close()
    pal = shared_palette(frames)
    for name, fs in frames.items():
        q = [f.quantize(palette=pal, dither=Image.Dither.NONE) for f in fs]
        path = out / f"{name}.gif"
        q[0].save(path, save_all=True, append_images=q[1:], duration=FRAME_MS, loop=0, optimize=False)
        print(path, round(path.stat().st_size / 1e6, 2), "MB")


if __name__ == "__main__":
    sys.exit(main())
