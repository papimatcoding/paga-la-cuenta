"""Browser regression checks for La Última Ronda.
Run from repo root: python -m pip install playwright==1.51.0
python -m playwright install chromium; python tests/browser_smoke.py
"""
from pathlib import Path
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from threading import Thread
from playwright.sync_api import sync_playwright, expect
import os

out = Path("test-results")
out.mkdir(exist_ok=True)
server = ThreadingHTTPServer(("127.0.0.1", 0), SimpleHTTPRequestHandler)
Thread(target=server.serve_forever, daemon=True).start()
url = f"http://127.0.0.1:{server.server_port}/index.html"

def check_layout(page, tag):
    measurements = page.evaluate("""() => {
      const r = id => document.getElementById(id).getBoundingClientRect();
      return {viewport: [innerWidth, innerHeight],
        hand: [r('hand').left,r('hand').right,r('hand').bottom],
        panel: [r('handPanel').top,r('handPanel').bottom],
        turn: [r('turnline').top,r('turnline').bottom],
        arena: [r('arena').top,r('arena').bottom],
        cards: document.querySelectorAll('#hand .card').length,
        documentWidth: document.documentElement.scrollWidth};
    }""")
    print(tag, measurements, flush=True)
    page.screenshot(path=str(out / f"{tag}.png"))
    assert measurements["cards"] > 0
    assert measurements["documentWidth"] <= measurements["viewport"][0] + 3, measurements
    assert measurements["hand"][0] >= -2, measurements
    assert measurements["hand"][1] <= measurements["viewport"][0] + 3, measurements
    assert measurements["hand"][2] <= measurements["viewport"][1] + 3, measurements

with sync_playwright() as pw:
    browser = pw.chromium.launch(headless=True)
    for width,height in [(390,844),(360,640),(844,390),(1366,768)]:
        context = browser.new_context(viewport={"width":width,"height":height},is_mobile=width<500,has_touch=width<900,reduced_motion="reduce")
        page = context.new_page()
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.goto(url)
        expect(page.locator("#solo")).to_be_visible()
        page.locator("#solo").click()
        expect(page.locator("#hand .card").first).to_be_visible()
        # Freeze offline simulation and set an actual legal test state.
        page.evaluate("""() => {clearTimeout(botTimer); botPaused=true; s.turn=0;
          while(!E.legal(s,0).length){E.act(s,0,{type:'redraw'});}
          s.rev++;publish();hideTip();}""")
        expect(page.locator("#turnline")).to_contain_text("TU TURNO")
        check_layout(page,f"{width}x{height}")
        page.locator("#hand .card.playable").first.click()
        expect(page.locator("#opts button")).to_be_visible()
        page.locator("#opts button").click()
        expect(page.locator("#latest")).to_contain_text("juega")
        # A category pile opens the detailed table.
        page.locator("#board .pile").first.click()
        expect(page.locator("#tableDialog")).to_be_visible()
        page.locator("#tableDialogClose").click()
        assert not errors, errors
        context.close()
    browser.close()
server.shutdown()
