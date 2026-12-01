"""Exercise two actual static releases and the service-worker lifecycle locally."""
from pathlib import Path
from tempfile import TemporaryDirectory
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from functools import partial
from threading import Thread
from playwright.sync_api import sync_playwright, expect
import subprocess, sys, re, hashlib, json

class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass
    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

with TemporaryDirectory() as tmp:
    root = Path(tmp)
    subprocess.run([sys.executable, "tools/build_release.py", tmp], check=True)
    subprocess.run([sys.executable, "tools/build_icons.py", tmp], check=True)
    worker = (root/"sw.js").read_text()
    first = re.search(r'const BUILD="([^"]+)"',worker).group(1)
    original_title = re.search(r"<title>(.*?)</title>",(root/"index.html").read_text()).group(1)
    srv = ThreadingHTTPServer(("127.0.0.1",0),partial(Quiet,directory=tmp))
    Thread(target=srv.serve_forever,daemon=True).start()
    try:
        with sync_playwright() as pw:
            browser = pw.chromium.launch(headless=True)
            ctx = browser.new_context(viewport={"width":390,"height":844},is_mobile=True,has_touch=True)
            ctx.add_init_script("localStorage.setItem('rondaTips','0');localStorage.setItem('rondaSound','0')")
            page = ctx.new_page()
            errors = []
            page.on("pageerror",lambda e: errors.append(str(e)))
            page.goto(f"http://127.0.0.1:{srv.server_port}/")
            page.wait_for_function("!!navigator.serviceWorker.controller",timeout=30000)
            expect(page.locator("#nav-play")).to_have_attribute("aria-current","page")
            page.wait_for_function("document.querySelector('#lobbyScene')?.naturalWidth > 0", timeout=2500)
            page.evaluate("localStorage.setItem('rondaUpdateQa','retained')")
            results = Path("test-results")
            results.mkdir(exist_ok=True)
            page.screenshot(path=str(results/"before-update.png"))
            page.locator("#solo").click()
            expect(page.locator("#game")).to_be_visible()
            # Simulate another Pages deployment with a distinct build ID.
            next_build = "0123456789abcdef" if first!="0123456789abcdef" else "fedcba9876543210"
            version = original_title.rsplit("·",1)[1].strip()+".1"
            title = original_title.rsplit("·",1)[0]+"· "+version
            html = (root/"index.html").read_text().replace(first,next_build).replace(original_title,title)
            html = html.replace('<style id="rondaTheme">', '<style id="rondaTheme">:root{--qa-build-marker: updated;}')
            (root/"index.html").write_text(html)
            next_digest = hashlib.sha256((root/"index.html").read_bytes()).hexdigest()
            (root/"sw.js").write_text(re.sub(r'const HTML_SHA="[a-f0-9]{64}"', 'const HTML_SHA="'+next_digest+'"', worker.replace(first,next_build)))
            (root/"release.json").write_text(json.dumps({"version":version,"build":next_build,"sha256":next_digest,"entry":"latest.html","notes":["QA update"]}))
            # Keep latest.html stale deliberately: only the verified worker shell is valid.
            page.evaluate("navigator.serviceWorker.getRegistration().then(r=>r.update()).then(()=>true)")
            page.wait_for_function("navigator.serviceWorker.getRegistration().then(r=>!!r.waiting)",timeout=30000)
            page.wait_for_timeout(1200)
            assert page.title()==original_title
            expect(page.locator("#game")).to_be_visible()
            page.evaluate("leaveRoom(false)")
            assert page.title()==original_title
            page.goto(f"http://127.0.0.1:{srv.server_port}/?progress=update")
            expect(page.locator("#releaseDialog")).to_be_visible()
            expect(page.locator("#releaseVersion")).to_contain_text(version,timeout=10000)
            expect(page.locator("#releaseState")).to_contain_text("Lista para actualizar",timeout=10000)
            page.locator("#releaseApply").click()
            expect(page).to_have_title(title,timeout=30000)
            assert "progress=update" not in page.url
            expect(page.locator("#releaseDialog")).not_to_be_visible()
            assert page.evaluate("localStorage.getItem('rondaUpdateQa')")=="retained"
            page.wait_for_function("!!navigator.serviceWorker.controller",timeout=30000)
            expect(page.locator("#nav-play")).to_have_attribute("aria-current","page")
            assert page.locator("meta[name=ronda-build]").get_attribute("content")==next_build
            expect(page.locator("#appNav")).to_be_in_viewport(ratio=0.99)
            page.locator("#nav-cards").click()
            expect(page.locator("#libraryScreen")).to_be_visible()
            page.locator("#nav-play").click()
            assert page.evaluate("document.documentElement.scrollWidth<=innerWidth+2")
            assert page.locator("#rondaTheme").count()==1 and page.locator("#rondaSocial").count()==1
            assert page.evaluate("getComputedStyle(document.documentElement).getPropertyValue('--qa-build-marker').trim()")== "updated"
            page.screenshot(path=str(results/"first-frame-after-update.png"))
            # Version 8.4.2 supplied a timestamp and persisted the real build in storage.
            page.evaluate("build => sessionStorage.setItem('rondaExpectedBuild', build)", next_build)
            page.goto(f"http://127.0.0.1:{srv.server_port}/?updated=qa42time&progress=update")
            expect(page.locator("#updateStatus")).to_contain_text("Actualizado")
            expect(page.locator("#releaseDialog")).not_to_be_visible(timeout=2500)
            expect(page.locator("#appNav")).to_be_in_viewport(ratio=0.99)
            page.locator("#nav-friends").click()
            expect(page.locator("#socialDialog")).to_be_visible()
            ctx.set_offline(True)
            page.reload()
            expect(page).to_have_title(title)
            expect(page.locator("#nav-play")).to_have_attribute("aria-current","page")
            assert page.locator("meta[name=ronda-build]").get_attribute("content")==next_build
            assert page.locator("#rondaTheme").count()==1 and page.locator("#rondaSocial").count()==1
            assert page.evaluate("getComputedStyle(document.getElementById('appNav')).display")=="grid"
            assert page.evaluate("document.getElementById('appNav').getBoundingClientRect().bottom<=innerHeight+2")
            page.wait_for_function("document.querySelector('#lobbyScene')?.naturalWidth > 0")
            assert page.evaluate("""async () => {
                const scene=document.getElementById('lobbyScene');
                const build=document.querySelector('meta[name=ronda-build]').content;
                const cache=await caches.open('ronda-shell-'+build);
                return Boolean(await cache.match(scene.currentSrc));
            }""")
            page.locator("#solo").click()
            expect(page.locator("#hand .card").first).to_be_visible()
            assert not errors, errors
            print("PASS: active game uninterrupted; notification and legacy update links leave navigation usable; retained storage and offline play.")
            browser.close()
    finally:
        srv.shutdown()
