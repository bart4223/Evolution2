# Browser check of dist/Evolution.html (phase 1 core page). Usage: python3 tools/check_page.py
import pathlib, sys
from playwright.sync_api import sync_playwright

url = pathlib.Path("dist/Evolution.html").resolve().as_uri()
errors = []
with sync_playwright() as p:
    b = p.chromium.launch()
    for scheme in ("light", "dark"):
        pg = b.new_page(color_scheme=scheme)
        pg.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
        pg.on("pageerror", lambda e: errors.append(str(e)))
        pg.clock.install()
        pg.goto(url)
        assert pg.locator("#sample option").count() == 8, "8 samples expected"
        stats = lambda: pg.inner_text("#stats")
        assert "Creatures 21" in stats(), stats()
        pg.click("#step"); assert "Generations 1 " in stats(), stats()
        pg.click("#run"); pg.clock.run_for(1000); pg.click("#run")
        assert "Creatures 21" in stats(), stats()   # blinkers and clocks keep 21
        pg.select_option("#sample", "Sample08"); assert "Creatures 44" in stats(), stats()
        pg.select_option("#process", "modulo2"); pg.click("#step")
        assert "ModuloTwo" in stats() and "Generations 1 " in stats(), stats()
        pg.select_option("#edge", "torus"); assert "torus" in stats(), stats()
        # JSON round trip
        pg.select_option("#sample", "Sample04")
        pg.click("#toText"); text = pg.input_value("#json")
        assert '"format": "evolution-biotope"' in text
        pg.fill("#json", text.replace('"width": 80', '"width": 0'))
        pg.click("#fromText"); assert "width" in pg.inner_text("#msg") and "Must be an integer" in pg.inner_text("#msg")
        pg.fill("#json", text); pg.click("#fromText"); assert "Creatures 5" in stats(), stats()
        pg.click("#clear"); assert "Creatures 0" in stats(), stats()
        # pixel check: canvas background follows the color scheme
        px = pg.evaluate("(()=>{const c=document.getElementById('view');return Array.from(c.getContext('2d').getImageData(1,1,1,1).data)})()")
        print(scheme, "background pixel", px)
        if scheme == "dark": pg.screenshot(path="/tmp/evo_dark.png")
        else: pg.screenshot(path="/tmp/evo_light.png")
        pg.close()
    b.close()
print("console errors:", errors or "none")
sys.exit(1 if errors else 0)
