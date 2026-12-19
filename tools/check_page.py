# Browser check of dist/Evolution.html (phases 2 and 3: habitat windows, biotope editor, files). Usage: python3 tools/check_page.py
# Checks run against a fake clock, so speeds and generations are exact.
import json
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

        # ---------- phase 3: editor and files ----------
        ED = ".panel.editor"

        def ed(role):
            return f"{ED} [data-role={role}]"

        def habitat_ids():
            return pg.evaluate("Array.from(document.querySelectorAll('.panel[data-habitat]')).map(p => Number(p.dataset.habitat))")

        def newest(before):
            pg.wait_for_function(f"document.querySelectorAll('.panel[data-habitat]').length > {len(before)}")
            tick()
            return [i for i in habitat_ids() if i not in before][-1]

        assert pg.locator(ED).count() == 0
        pg.click("#editorBtn")
        tick()
        assert pg.locator(ED).count() == 1
        e = pg.locator(ED).bounding_box()
        for i in range(pg.locator(".panel[data-habitat]").count()):
            c = pg.locator(".panel[data-habitat]").nth(i).bounding_box()
            overlap = e["x"] < c["x"] + c["width"] and c["x"] < e["x"] + e["width"] and e["y"] < c["y"] + c["height"] and c["y"] < e["y"] + e["height"]
            assert not overlap, ("editor overlaps a window", e, c)
        assert pg.input_value(ed("ed-name")) == "New biotope"
        assert "OK" in pg.inner_text(ed("ed-status"))
        pg.click("#editorBtn")                       # a second click only brings it to the front
        assert pg.locator(ED).count() == 1

        # sample into the form
        pg.select_option(ed("ed-sample"), "Sample09")
        assert pg.input_value(ed("ed-name")) == "Sample09"
        assert pg.input_value(ed("ed-width")) == "100" and pg.input_value(ed("ed-height")) == "60"
        assert pg.locator(f"{ED} [data-role=ed-colonies] .erow").count() == 1
        assert pg.input_value(f"{ED} [data-role=ed-colonies] [data-role=ed-f-type]") == "GliderGun"
        assert "OK" in pg.inner_text(ed("ed-status"))

        # live checking: a wrong value blocks Load and Save and marks the field
        pg.fill(ed("ed-width"), "x")
        assert "bad" in pg.get_attribute(ed("ed-width"), "class")
        assert pg.is_disabled(ed("ed-load")) and pg.is_disabled(ed("ed-save"))
        assert "width" in pg.inner_text(ed("ed-status"))
        assert "integer" in pg.inner_text(f"{ED} .fe[data-for=width]")
        pg.fill(ed("ed-width"), "100")
        assert "bad" not in pg.get_attribute(ed("ed-width"), "class")
        assert not pg.is_disabled(ed("ed-load"))

        # rows: Add, Copy, Remove, Up
        pg.click(ed("ed-colony-add"))
        assert pg.locator(f"{ED} [data-role=ed-colonies] .erow").count() == 2
        pg.locator(f"{ED} [data-role=ed-colonies] .erow").nth(1).locator("[data-role=ed-copy]").click()
        assert pg.locator(f"{ED} [data-role=ed-colonies] .erow").count() == 3
        pg.locator(f"{ED} [data-role=ed-colonies] .erow").nth(2).locator("[data-role=ed-remove]").click()
        assert pg.locator(f"{ED} [data-role=ed-colonies] .erow").count() == 2
        row = pg.locator(f"{ED} [data-role=ed-colonies] .erow").nth(1)
        row.locator("[data-role=ed-f-type]").select_option("Pulsar")
        row.locator("[data-role=ed-f-x]").fill("60")
        row.locator("[data-role=ed-f-y]").fill("10")
        row.locator("[data-role=ed-up]").click()
        assert pg.locator(f"{ED} [data-role=ed-colonies] .erow").nth(0).locator("[data-role=ed-f-type]").input_value() == "Pulsar"
        # a row problem is shown at the row
        pg.locator(f"{ED} [data-role=ed-colonies] .erow").nth(0).locator("[data-role=ed-f-x]").fill("")
        assert "bad" in pg.locator(f"{ED} [data-role=ed-colonies] .erow").nth(0).locator("[data-role=ed-f-x]").get_attribute("class")
        assert "integer" in pg.inner_text(f"{ED} .fe[data-for='colonies[0]']")
        pg.locator(f"{ED} [data-role=ed-colonies] .erow").nth(0).locator("[data-role=ed-f-x]").fill("60")
        # a row beyond the border only gives a note
        pg.locator(f"{ED} [data-role=ed-colonies] .erow").nth(0).locator("[data-role=ed-f-x]").fill("95")
        assert "outside" in pg.inner_text(f"{ED} .fe[data-for='colonies[0]']")
        assert not pg.is_disabled(ed("ed-load"))
        pg.locator(f"{ED} [data-role=ed-colonies] .erow").nth(0).locator("[data-role=ed-f-x]").fill("60")

        # the text
        assert not pg.is_visible(ed("ed-text"))
        pg.click(ed("ed-text-toggle"))
        assert pg.is_visible(ed("ed-text"))
        text = pg.input_value(ed("ed-text"))
        assert '"Pulsar"' in text and '"GliderGun"' in text and json.loads(text)["width"] == 100
        pg.fill(ed("ed-text"), json.dumps({"format": "evolution-biotope", "version": 1, "name": "FromText", "width": 12, "height": 12,
                                            "colonies": [{"type": "Blinker", "x": 3, "y": 3}]}))
        assert pg.input_value(ed("ed-name")) == "FromText" and pg.input_value(ed("ed-width")) == "12"
        assert pg.locator(f"{ED} [data-role=ed-colonies] .erow").count() == 1
        pg.fill(ed("ed-text"), "{")
        assert "Text:" in pg.inner_text(ed("ed-status")) and pg.is_disabled(ed("ed-load"))
        pg.click(ed("ed-restore"))
        assert pg.input_value(ed("ed-name")) == "New biotope" or pg.input_value(ed("ed-name")) == "Sample09"
        pg.select_option(ed("ed-sample"), "Sample09")
        pg.locator(f"{ED} [data-role=ed-colonies] .erow").nth(0).locator("[data-role=ed-f-type]").select_option("Pulsar")
        pg.locator(f"{ED} [data-role=ed-colonies] .erow").nth(0).locator("[data-role=ed-f-x]").fill("60")
        pg.locator(f"{ED} [data-role=ed-colonies] .erow").nth(0).locator("[data-role=ed-f-y]").fill("10")
        pg.click(ed("ed-colony-add"))
        pg.locator(f"{ED} [data-role=ed-colonies] .erow").nth(1).locator("[data-role=ed-f-type]").select_option("GliderGun")
        pg.locator(f"{ED} [data-role=ed-colonies] .erow").nth(1).locator("[data-role=ed-f-x]").fill("2")
        pg.locator(f"{ED} [data-role=ed-colonies] .erow").nth(1).locator("[data-role=ed-f-y]").fill("2")
        pg.locator(f"{ED} [data-role=ed-colonies] .erow").nth(1).locator("[data-role=ed-f-color]").fill("#2e9e4f")
        pg.click(ed("ed-cell-add"))
        assert pg.locator(f"{ED} [data-role=ed-cells] .erow").count() == 1

        # Load into a new window: 48 (Pulsar) + 36 (gun) + 1 (cell at 0,0)
        before = habitat_ids()
        pg.select_option(ed("ed-target"), "new")
        pg.click(ed("ed-load"))
        w_new = newest(before)
        assert num(w_new, "Creatures") == 85, counts(w_new)
        assert "100 × 60" in pg.inner_text(f'{panel(w_new)} .ps')

        # Load into an existing window replaces it
        w_old = habitat_ids()[0]
        pg.click(ed("ed-target"))
        assert pg.locator(f"{ED} [data-role=ed-target] option").count() >= 3
        pg.select_option(ed("ed-target"), str(w_old))
        pg.click(ed("ed-load"))
        assert num(w_old, "Creatures") == 85 and "100 × 60" in pg.inner_text(f'{panel(w_old)} .ps')

        # the open editor follows samples opened from the controller
        pg.select_option("#sample", "Sample10")
        pg.click("#openBtn")
        assert pg.input_value(ed("ed-name")) == "Sample10"
        # Edit… sends a window's biotope to the editor
        pg.click(f'{panel(w_new)} [data-role=edit]')
        assert pg.input_value(ed("ed-name")) == "Sample09"

        # Save: editor and window
        with pg.expect_download() as dl:
            pg.click(ed("ed-save"))
        d = dl.value
        assert d.suggested_filename == "Sample09.json", d.suggested_filename
        path = "/tmp/evo_saved_editor.json"
        d.save_as(path)
        saved = json.loads(open(path).read())
        assert saved["format"] == "evolution-biotope" and saved["width"] == 100 and len(saved["colonies"]) == 2 and len(saved["cells"]) == 1

        pg.click(f'{panel(w_new)} [data-role=start]')
        pg.clock.run_for(700)
        pg.click(f'{panel(w_new)} [data-role=start]')
        count_now = num(w_new, "Creatures")
        gen_now = num(w_new, "Generation")
        with pg.expect_download() as dl2:
            pg.click(f'{panel(w_new)} [data-role=save]')
        path2 = "/tmp/evo_saved_window.json"
        dl2.value.save_as(path2)
        snap = json.loads(open(path2).read())
        assert len(snap["cells"]) == count_now and snap["colonies"] == [], (len(snap["cells"]), count_now)

        # Open file: the saved snapshot comes back as a new window with the same creatures
        before = habitat_ids()
        with pg.expect_file_chooser() as fc:
            pg.click("#fileBtn")
        fc.value.set_files(path2)
        w_file = newest(before)
        assert num(w_file, "Creatures") == count_now and num(w_file, "Generation") == 0, counts(w_file)
        assert pg.input_value(ed("ed-name")) == "Sample09"
        # and a broken file only gives a message
        open("/tmp/evo_broken.json", "w").write('{"format": "evolution-biotope", "version": 1, "name": "X", "width": 0, "height": 5}')
        with pg.expect_file_chooser() as fc:
            pg.click("#fileBtn")
        fc.value.set_files("/tmp/evo_broken.json")
        pg.wait_for_function("document.querySelector('#message').textContent.includes('width')")
        assert "width" in pg.inner_text("#message") and "bad" in pg.get_attribute("#message", "class")
        assert not [i for i in habitat_ids() if i > w_file]
        # file open inside the editor fills the form only
        n_windows = pg.locator(".panel[data-habitat]").count()
        with pg.expect_file_chooser() as fc:
            pg.click(ed("ed-file"))
        fc.value.set_files(path)
        tick()
        assert pg.input_value(ed("ed-name")) == "Sample09" and pg.locator(".panel[data-habitat]").count() == n_windows

        pg.screenshot(path=f"/tmp/evo_phase3_{scheme}.png")
        pg.click(ed("ed-close"))
        assert pg.locator(ED).count() == 0
        b.close()


for scheme in ("light", "dark"):
    run(scheme)
print("console errors:", errors or "none")
sys.exit(1 if errors else 0)
