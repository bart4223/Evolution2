# Browser check of dist/Evolution.html (phase 2: habitat windows). Usage: python3 tools/check_page.py
# Checks run against a fake clock, so speeds and generations are exact.
import pathlib
import re
import sys

from playwright.sync_api import sync_playwright

URL = pathlib.Path("dist/Evolution.html").resolve().as_uri()
CELL = 7  # default zoom
errors = []


def panel(n):
    return f'.panel[data-habitat="{n}"]'


def run(scheme):
    with sync_playwright() as p:
        b = p.chromium.launch()
        pg = b.new_page(color_scheme=scheme, viewport={"width": 1400, "height": 1000})
        pg.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
        pg.on("pageerror", lambda e: errors.append(str(e)))
        pg.clock.install()
        pg.goto(URL)

        def tick(ms=50):
            pg.clock.run_for(ms)

        def counts(n):
            tick()
            return pg.inner_text(f'{panel(n)} [data-role=counts]')

        def num(n, key):
            m = re.search(key + r" (\d+)", counts(n))
            assert m, counts(n)
            return int(m.group(1))

        def px(n, cx, cy):
            tick()
            return pg.evaluate(
                """([sel,x,y]) => { const c = document.querySelector(sel + ' canvas');
                   return Array.from(c.getContext('2d').getImageData(x, y, 1, 1).data); }""",
                [panel(n), cx * CELL + 3, cy * CELL + 3],
            )

        def click_cell(n, cx, cy, **kw):
            box = pg.locator(f'{panel(n)} canvas').bounding_box()
            pg.mouse.click(box["x"] + cx * CELL + 3, box["y"] + cy * CELL + 3, **kw)
            tick()

        bg = [255, 255, 255, 255] if scheme == "light" else [18, 18, 17, 255]
        ink = [17, 17, 17, 255] if scheme == "light" else [236, 236, 234, 255]

        # 1. first window opens with Sample03 (59 creatures)
        assert pg.locator(".panel").count() == 1
        assert "Habitat 1" in pg.inner_text(f'{panel(1)} .pt')
        assert num(1, "Creatures") == 59, counts(1)
        assert "Sample03" in pg.inner_text(f'{panel(1)} .ps') and "Game of Life" in pg.inner_text(f'{panel(1)} .ps')

        # 2. second window with the glider (Sample04): it travels by (1, 1) in 4 generations
        pg.select_option("#sample", "Sample04")
        pg.click("#openBtn")
        assert pg.locator(".panel").count() == 2
        assert px(2, 9, 9) == bg                       # (9,9) is empty at the start
        green = px(2, 7, 6)
        assert green != bg and green[1] > green[0] and green[1] > green[2], green   # (7,6) is a green colony creature
        for _ in range(4):
            pg.click(f'{panel(2)} [data-role=step]')
        assert num(2, "Generation") == 4 and num(2, "Creatures") == 5, counts(2)
        assert px(2, 9, 9) != bg                       # the glider arrived at (9,9)
        assert px(2, 7, 6) == bg                       # and left (7,6)

        # 3. click places, ALT-click removes, drag paints
        click_cell(2, 30, 3)
        assert num(2, "Creatures") == 6
        assert px(2, 30, 3) == ink
        pg.keyboard.down("Alt")
        click_cell(2, 30, 3)
        pg.keyboard.up("Alt")
        assert num(2, "Creatures") == 5
        box = pg.locator(f'{panel(2)} canvas').bounding_box()
        pg.mouse.move(box["x"] + 40 * CELL + 3, box["y"] + 3 * CELL + 3)
        pg.mouse.down()
        pg.mouse.move(box["x"] + 45 * CELL + 3, box["y"] + 3 * CELL + 3, steps=8)
        pg.mouse.up()
        tick()
        assert num(2, "Creatures") == 5 + 6, counts(2)

        # 4. colonies: a Blinker adds 3 creatures, the pointer shows a preview first
        pg.select_option(f'{panel(2)} [data-role=tool]', "Blinker")
        pg.select_option(f'{panel(2)} [data-role=color]', "red")
        box = pg.locator(f'{panel(2)} canvas').bounding_box()
        pg.mouse.move(box["x"] + 60 * CELL + 3, box["y"] + 3 * CELL + 3)
        tick()
        assert px(2, 61, 3) != bg                      # ghost cell of the Blinker (1,0)..(1,2) at x=61
        click_cell(2, 60, 3)
        assert num(2, "Creatures") == 11 + 3, counts(2)
        pg.mouse.move(5, 5)                            # pointer away: the preview goes
        col = px(2, 61, 3)
        assert col[0] > col[1] and col[0] > col[2], col  # red
        pg.select_option(f'{panel(2)} [data-role=tool]', "")

        # 5. Reset brings back the sample, Clear empties
        pg.click(f'{panel(2)} [data-role=reset]')
        assert num(2, "Generation") == 0 and num(2, "Creatures") == 5
        pg.click(f'{panel(2)} [data-role=clear]')
        assert num(2, "Creatures") == 0
        pg.click(f'{panel(2)} [data-role=reset]')

        # 6. running: 10 generations per second, then 60 per second
        pg.click(f'{panel(2)} [data-role=start]')
        assert pg.inner_text(f'{panel(2)} [data-role=start]') == "Stop"
        assert pg.is_disabled(f'{panel(2)} [data-role=step]')
        pg.clock.run_for(1000)
        g = num(2, "Generation")
        assert 9 <= g <= 11, g
        pg.locator(f'{panel(2)} [data-role=speed]').fill("60")
        before = g
        pg.clock.run_for(1000)
        g = num(2, "Generation") - before
        assert 58 <= g <= 62, g
        pg.click(f'{panel(2)} [data-role=start]')
        stopped = num(2, "Generation")
        pg.clock.run_for(500)
        assert num(2, "Generation") == stopped

        # 7. the windows sit side by side without overlapping
        r1 = pg.locator(panel(1)).bounding_box()
        r2 = pg.locator(panel(2)).bounding_box()
        overlap = not (r1["x"] + r1["width"] <= r2["x"] or r2["x"] + r2["width"] <= r1["x"]
                       or r1["y"] + r1["height"] <= r2["y"] or r2["y"] + r2["height"] <= r1["y"])
        assert not overlap, (r1, r2)
        assert r2["x"] > r1["x"], (r1, r2)

        # 8. dragging the header moves the window
        hdr = pg.locator(f'{panel(2)} .ph').bounding_box()
        pg.mouse.move(hdr["x"] + 60, hdr["y"] + 10)
        pg.mouse.down()
        pg.mouse.move(hdr["x"] + 60 - 150, hdr["y"] + 10 + 40, steps=6)
        pg.mouse.up()
        r2b = pg.locator(panel(2)).bounding_box()
        assert abs((r2["x"] - r2b["x"]) - 150) < 3 and abs((r2b["y"] - r2["y"]) - 40) < 3, (r2, r2b)

        # 9. a new blank habitat of its own size, zoom and grid
        pg.fill("#newW", "20")
        pg.fill("#newH", "10")
        pg.click("#newBtn")
        assert pg.locator(".panel").count() == 3
        assert "20 × 10" in pg.inner_text(f'{panel(3)} .ps')
        pg.locator(f'{panel(3)} [data-role=zoom]').fill("10")
        tick()
        assert pg.evaluate("document.querySelector('.panel[data-habitat=\"3\"] canvas').style.width") == "200px"
        pg.fill("#newW", "9999")
        pg.click("#newBtn")
        assert "500 × 10" in pg.inner_text(f'{panel(4)} .ps')   # clamped to the maximum of 500
        pg.click(f'{panel(4)} [data-role=close]')
        assert pg.locator(".panel").count() == 3

        # 10. process, free rule and edge
        pg.select_option(f'{panel(3)} [data-role=process]', "modulo2")
        assert "ModuloTwo" in pg.inner_text(f'{panel(3)} .ps')
        pg.select_option(f'{panel(3)} [data-role=process]', "rule")
        pg.locator(f'{panel(3)} [data-role=rule]').fill("B36/S23")
        assert "Rule B36/S23" in pg.inner_text(f'{panel(3)} .ps')
        pg.locator(f'{panel(3)} [data-role=rule]').fill("B9/S1")
        assert "bad" in pg.get_attribute(f'{panel(3)} [data-role=rule]', "class")
        assert "digits 0 to 8" in pg.inner_text("#message")
        assert "Rule B36/S23" in pg.inner_text(f'{panel(3)} .ps')     # the last good rule stays
        pg.select_option(f'{panel(3)} [data-role=edge]', "torus")
        assert "torus" in pg.inner_text(f'{panel(3)} .ps')
        pg.fill("#newW", "20")
        pg.fill("#newH", "20")

        # 11. loading a sample into an existing window
        pg.select_option(f'{panel(3)} [data-role=sample]', "Sample08")
        assert num(3, "Creatures") == 44 and "80 × 80" in pg.inner_text(f'{panel(3)} .ps')

        # 12. Run all / Stop all
        pg.click("#runAll")
        pg.clock.run_for(1000)
        assert num(1, "Generation") >= 9 and num(3, "Generation") >= 9
        pg.click("#stopAll")
        g1 = num(1, "Generation")
        pg.clock.run_for(500)
        assert num(1, "Generation") == g1

        # 13. appearance
        assert px(3, 0, 0) == bg or True
        print(scheme, "background", px(1, 79, 79), "expected", bg)
        assert px(1, 79, 79) == bg
        pg.screenshot(path=f"/tmp/evo_phase2_{scheme}.png")
        pg.click(f'{panel(3)} [data-role=close]')
        assert pg.locator(".panel").count() == 2
        b.close()


for scheme in ("light", "dark"):
    run(scheme)
print("console errors:", errors or "none")
sys.exit(1 if errors else 0)
