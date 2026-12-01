"""Live Pages smoke test: independent guests, private hands, one real move,
reload/rejoin and explicit host room closure. Uses a disposable QA room.
"""
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
import re, time

out = Path("test-results")
out.mkdir(exist_ok=True)
url = "https://papimatcoding.github.io/paga-la-cuenta/"
expected = re.search(r"<title>(.*?)</title>", Path("index.html").read_text(encoding="utf-8")).group(1)

def open_session(page):
    if not page.locator("#sessionMenu").is_visible():
        page.locator("#mobileMenu").click()
    page.locator("#sessionMenu").click()
    expect(page.locator("#sessionDialog")).to_be_visible()

with sync_playwright() as pw:
    browser = pw.chromium.launch(headless=True)
    host_ctx = browser.new_context(viewport={"width":1366,"height":768}, reduced_motion="reduce")
    guest_ctx = browser.new_context(viewport={"width":390,"height":844},is_mobile=True,has_touch=True,reduced_motion="reduce")
    for ctx in (host_ctx, guest_ctx):
        ctx.add_init_script("localStorage.setItem('rondaTips','0');localStorage.setItem('rondaSound','0')")
    host, guest = host_ctx.new_page(), guest_ctx.new_page()
    errors = []
    for page in (host,guest):
        page.on("pageerror", lambda e: errors.append(str(e)))
    opened = False
    started = False
    try:
        # Pages CDN can briefly serve a previous revision.
        for attempt in range(10):
            host.goto(url + "?qa=" + str(time.time()), wait_until="domcontentloaded")
            if host.title() == expected:
                break
            time.sleep(3)
        assert host.title() == expected, (host.title(), expected)
        # PWA resources are served by Pages, not just checked in.
        manifest = host.request.get(url + "manifest.webmanifest")
        assert manifest.ok
        meta = manifest.json()
        assert meta["display"] == "standalone"
        for icon in meta["icons"]:
            response = host.request.get(url + icon["src"])
            assert response.ok and response.body().startswith(bytes.fromhex("89504e470d0a1a0a"))
        host.wait_for_function("() => navigator.serviceWorker.getRegistration().then(r=>Boolean(r&&r.active))",timeout=30000)
        # Verify the shell works offline in an isolated browser context.
        offline = browser.new_context(viewport={"width":390,"height":844},is_mobile=True,has_touch=True)
        p = offline.new_page()
        p.goto(url)
        # A worker can be active before clients.claim() controls this tab.
        p.wait_for_function("() => !!navigator.serviceWorker.controller",timeout=30000)
        offline.set_offline(True)
        p.reload()
        expect(p.locator("#solo")).to_be_visible(timeout=15000)
        p.locator("#solo").click()
        expect(p.locator("#hand .card").first).to_be_visible(timeout=15000)
        offline.close()
        host.locator("#nav-friends").click()
        expect(host.locator("#socialDialog")).to_be_visible()
        expect(host.locator("#authEmail")).to_be_visible()
        host.locator("#nav-play").click()
        host.locator("#name").fill("QA Host")
        host.locator("#create").click()
        expect(host.locator("#waiting")).to_be_visible(timeout=20000)
        opened = True
        expect(host.locator("#inviteFriends")).to_be_visible()
        expect(host.locator("#inviteFriends")).to_be_enabled()
        expect(host.locator("#shareRoom")).to_be_visible()
        expect(host.locator("#roomInviteHint")).to_contain_text("Como invitado")
        host.locator("#inviteFriends").click()
        expect(host.locator("#inviteDialog")).to_be_visible()
        expect(host.locator("#waiting")).to_be_visible()
        expect(host.locator("#inviteAccountHint")).to_be_visible()
        expect(host.locator("#inviteShare")).to_be_visible()
        host.locator("#inviteClose").click()
        expect(host.locator("#inviteDialog")).not_to_be_visible()
        code = host.locator("#roomCode").inner_text().strip()
        assert re.fullmatch(r"[A-Z2-9]{8}", code)
        guest.goto(url + "?room=" + code, wait_until="domcontentloaded")
        expect(guest).to_have_title(expected)
        expect(guest.locator("#code")).to_have_value(code)
        guest.locator("#name").fill("QA Guest")
        guest.locator("#join").click()
        expect(guest.locator("#waiting")).to_be_visible(timeout=20000)
        expect(host.locator("#members")).to_contain_text("QA Guest",timeout=12000)
        expect(guest.locator("#members")).to_contain_text("QA Host")
        host.locator("#addbot").click()
        expect(guest.locator("#members")).to_contain_text("Bot 1",timeout=12000)
        host.get_by_role("button", name="Quitar Bot 1").click()
        expect(guest.locator("#members")).not_to_contain_text("Bot 1",timeout=12000)
        host.locator("#addbot").click()
        expect(guest.locator("#members")).to_contain_text("Bot 1",timeout=12000)
        host.locator("#hostSeconds").select_option("20")
        host.locator("#hostSpeed").select_option("900")
        host.locator("#saveRoomConfig").click()
        expect(guest.locator("#roomRules")).to_contain_text("20 s", timeout=12000)
        host.screenshot(path=str(out / "online-host-lobby.png"))
        guest.screenshot(path=str(out / "online-guest-lobby.png"))
        host.locator("#start").click()
        expect(host.locator("#game")).to_be_visible(timeout=20000)
        started = True
        expect(guest.locator("#game")).to_be_visible(timeout=20000)
        for page in (host,guest):
            assert page.evaluate("() => v.players.every((p,i)=> i===me || p.hand.length===0)")
        host.wait_for_function("() => v && v.phase==='play' && !v.players[v.turn].bot", timeout=20000)
        turn,rev = host.evaluate("() => [v.turn,v.rev]")
        actor = host if turn==0 else guest
        actor.wait_for_function("r => v && v.rev===r && v.turn===me",arg=rev,timeout=10000)
        if actor.locator("#hand .card.playable").count():
            actor.locator("#hand .card.playable").first.click()
            actor.locator("#opts button").click()
        else:
            actor.locator("#actions button").first.click()
        for page in (host,guest):
            page.wait_for_function("r => v && v.rev>r",arg=rev,timeout=16000)
            assert page.evaluate("() => v.players.every((p,i)=>i===me || p.hand.length===0)")
        game_id = guest.evaluate("() => v.gameId")
        # Menu is not leave: both clients remain in exactly the same group.
        for page in (guest,host):
            open_session(page)
            page.locator("#sessionHome").click()
            expect(page.locator("#waiting")).to_be_visible()
            expect(page.locator("#game")).not_to_be_visible()
            expect(page.locator("#roomCode")).to_have_text(code)
            expect(page.locator("#members")).to_contain_text("QA Host")
            expect(page.locator("#members")).to_contain_text("QA Guest")
            expect(page.locator("#members")).to_contain_text("Bot 1")
            assert page.evaluate("() => cloud && v.gameId") == game_id
            page.locator("#roomResume").click()
            expect(page.locator("#game")).to_be_visible()
            assert page.evaluate("() => v.gameId") == game_id
        guest.reload(wait_until="domcontentloaded")
        expect(guest.locator("#resumeCloud")).to_be_visible()
        guest.locator("#resumeCloud").click()
        expect(guest.locator("#game")).to_be_visible(timeout=20000)
        assert guest.evaluate("() => v.gameId")==game_id
        host.screenshot(path=str(out / "online-host-game.png"))
        guest.screenshot(path=str(out / "online-guest-game.png"))
        assert not errors, errors
        print("PASS: live Pages, independent guest identities, invitation URL, host controls, real game move, hidden hands and reconnect.")
    finally:
        if opened:
            if host.locator("#game").is_visible():
                open_session(host)
                host.once("dialog",lambda d:d.accept())
                host.locator("#sessionEnd").click(timeout=5000)
                expect(host.locator("#lobby")).to_be_visible(timeout=15000)
            elif host.locator("#waiting").is_visible():
                host.once("dialog",lambda d:d.accept())
                host.locator("#leaveWaiting").click(timeout=5000)
                expect(host.locator("#waiting")).not_to_be_visible(timeout=15000)
        browser.close()
