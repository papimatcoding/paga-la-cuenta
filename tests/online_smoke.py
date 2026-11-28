"""Live Pages smoke test: two independent guest sessions, join and leave.
Does not start a match or leave active test games.
"""
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
import re, time

out = Path("test-results")
out.mkdir(exist_ok=True)
url = "https://papimatcoding.github.io/paga-la-cuenta/"
expected = re.search(r"<title>(.*?)</title>", Path("index.html").read_text(encoding="utf-8")).group(1)

with sync_playwright() as pw:
    browser = pw.chromium.launch(headless=True)
    host_ctx = browser.new_context(viewport={"width":1366,"height":768})
    guest_ctx = browser.new_context(viewport={"width":390,"height":844},is_mobile=True,has_touch=True)
    host, guest = host_ctx.new_page(), guest_ctx.new_page()
    opened = False
    try:
        # Pages CDN can briefly serve the previous revision after publishing.
        for attempt in range(10):
            host.goto(url + "?qa=" + str(time.time()), wait_until="domcontentloaded")
            if host.title() == expected:
                break
            time.sleep(3)
        assert host.title() == expected, (host.title(), expected)
        guest.goto(url + "?qa=" + str(time.time()), wait_until="domcontentloaded")
        expect(guest).to_have_title(expected)
        host.locator("#name").fill("QA Host")
        guest.locator("#name").fill("QA Guest")
        host.locator("#create").click()
        expect(host.locator("#waiting")).to_be_visible(timeout=20000)
        opened = True
        code = host.locator("#roomCode").inner_text().strip()
        assert re.fullmatch(r"[A-Z2-9]{8}", code)
        guest.locator("#code").fill(code)
        guest.locator("#join").click()
        expect(guest.locator("#waiting")).to_be_visible(timeout=20000)
        expect(host.locator("#members")).to_contain_text("QA Guest",timeout=12000)
        expect(guest.locator("#members")).to_contain_text("QA Host")
        host.locator("#addbot").click()
        expect(guest.locator("#members")).to_contain_text("Bot 1",timeout=12000)
        host.screenshot(path=str(out / "online-host.png"))
        guest.screenshot(path=str(out / "online-guest.png"))
        guest.locator("#leaveWaiting").click()
        expect(host.locator("#members")).not_to_contain_text("QA Guest",timeout=12000)
        print("PASS: live Pages, independent guest identities, joining, bot addition, synchronization and leaving.")
    finally:
        if opened and host.locator("#waiting").is_visible():
            host.locator("#leaveWaiting").click(timeout=5000)
            expect(host.locator("#waiting")).not_to_be_visible(timeout=12000)
        browser.close()
