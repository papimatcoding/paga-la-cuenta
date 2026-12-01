"""Browser regression checks for La Última Ronda.
Run from repo root: python -m pip install playwright==1.51.0
python -m playwright install chromium; python tests/browser_smoke.py
"""
from pathlib import Path
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from threading import Thread
from playwright.sync_api import sync_playwright, expect
import os, subprocess, sys
from tempfile import TemporaryDirectory
from functools import partial

out = Path("test-results")
out.mkdir(exist_ok=True)
built = TemporaryDirectory()
subprocess.run([sys.executable,"tools/build_release.py",built.name],check=True)
subprocess.run([sys.executable,"tools/build_icons.py",built.name],check=True)
server = ThreadingHTTPServer(("127.0.0.1", 0), partial(SimpleHTTPRequestHandler,directory=built.name))
Thread(target=server.serve_forever, daemon=True).start()
url = f"http://127.0.0.1:{server.server_port}/index.html"
assert (Path(built.name)/"latest.html").read_bytes()==(Path(built.name)/"index.html").read_bytes()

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
    assert page.evaluate("""() => {let boxes=[...document.querySelectorAll("#board .pile")].map(x=>x.getBoundingClientRect());return boxes.length===4 && Math.max(...boxes.map(x=>x.height))-Math.min(...boxes.map(x=>x.height))<=2 && Math.max(...boxes.map(x=>x.top))-Math.min(...boxes.map(x=>x.top))<=2}"""), "Uneven category grid"
    assert page.evaluate("""() => {let boxes=[...document.querySelectorAll("#hand .card")].map(x=>x.getBoundingClientRect());return Math.max(...boxes.map(x=>x.height))-Math.min(...boxes.map(x=>x.height))<=2}"""), "Uneven hand card heights"

with sync_playwright() as pw:
    browser = pw.chromium.launch(headless=True)
    for width,height in [(390,844),(360,640),(393,873),(873,393),(844,390),(1366,768)]:
        context = browser.new_context(viewport={"width":width,"height":height},is_mobile=width<500,has_touch=width<900,reduced_motion="reduce")
        page = context.new_page()
        page.add_init_script("""Object.defineProperty(navigator, 'vibrate', {configurable:true,value:(pattern)=>{window.qaVibration=pattern;return true}});""")
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.goto(url)
        expect(page.locator("#appNav")).to_be_visible()
        expect(page.locator("#nav-play")).to_have_attribute("aria-current","page")
        featured = page.locator("#posterCards .catalog-face")
        expect(featured.locator("strong")).to_have_text(["Gyozas","Nigiri","Edamame"])
        expect(featured.locator(".catalog-price")).to_have_text(["10,00 €","20,00 €","10,00 €"])
        expect(featured.locator(".catalog-art svg")).to_have_count(3)
        for price in featured.locator(".catalog-price").all():
            expect(price).to_be_in_viewport(ratio=0.95)
        assert featured.locator("strong").evaluate_all("""names => names.every(name => {
            const text = document.createRange();
            text.selectNodeContents(name);
            return text.getClientRects().length === 1;
        })"""), "A featured card name wraps onto a second line"
        if page.locator("#installEntry").is_visible():
            assert page.evaluate("""() => {
                const profile=document.getElementById('socialEntry').getBoundingClientRect();
                const install=document.getElementById('installEntry').getBoundingClientRect();
                return install.top >= profile.bottom - 1;
            }"""), "Profile and installation actions overlap"
        page.screenshot(path=str(out / f"{width}x{height}-home.png"))
        for key in ("cards","friends","progress","profile"):
            page.locator("#nav-"+key).click()
            expect(page.locator("#nav-"+key)).to_have_attribute("aria-current","page")
            expect(page.locator("#lobby")).not_to_be_visible()
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth+3")
            assert page.evaluate("document.getElementById('appNav').getBoundingClientRect().bottom <= innerHeight+2")
            if key=="cards":
                expect(page.locator("#libraryGrid .catalog-card")).to_have_count(37)
                expect(page.locator("#libraryGrid .catalog-art .dish-art")).to_have_count(37)
                misaligned = page.locator("#libraryGrid .catalog-face").evaluate_all("""faces => {
                    const inside = (a,b) => a.left >= b.left-1 && a.right <= b.right+1 &&
                        a.top >= b.top-1 && a.bottom <= b.bottom+1;
                    return faces.flatMap(face => {
                        const name=face.querySelector('strong'), price=face.querySelector('.catalog-price');
                        const art=face.querySelector('svg'), range=document.createRange(), view=art.viewBox.baseVal;
                        const painted=art.getBBox();
                        const frame=face.getBoundingClientRect(), amount=price.getBoundingClientRect();
                        range.selectNodeContents(name);
                        const lines=[...range.getClientRects()];
                        const broken=lines.some(line=>!inside(line,frame) ||
                            (line.right>amount.left+1 && line.left<amount.right-1 &&
                             line.bottom>amount.top+1 && line.top<amount.bottom-1));
                        const clipped=painted.x<view.x-1 || painted.y<view.y-1 ||
                            painted.x+painted.width>view.x+view.width+1 ||
                            painted.y+painted.height>view.y+view.height+1;
                        return broken || clipped || !inside(amount,frame) ||
                            !inside(art.getBoundingClientRect(),frame) ? [name.textContent] : [];
                    });
                }""")
                assert not misaligned, f"Card content outside its visual bounds: {misaligned} at {width}x{height}"
                art_height_delta = page.locator("#libraryGrid .catalog-art").evaluate_all("""areas => {
                    const heights=areas.map(area=>area.getBoundingClientRect().height);
                    return Math.max(...heights)-Math.min(...heights);
                }""")
                assert art_height_delta <= 2, f"Uneven catalogue illustration areas at {width}x{height}"
                assert page.evaluate("""() => [...document.querySelectorAll('#posterCards .catalog-face')].every(face =>
                    [...document.querySelectorAll('#libraryGrid .catalog-face')].some(card => face.isEqualNode(card))
                )"""), "The cover showed a different card face from the catalogue"
                meat_filter = page.locator("#libraryFilters button").filter(has_text="Carne")
                meat_filter.focus()
                meat_filter.press("Enter")
                expect(page.locator("#libraryGrid .catalog-card")).to_have_count(8)
                expect(meat_filter).to_be_focused()
                page.locator("#libraryFilters button").filter(has_text="Todas").click()
                expect(page.locator("#libraryGrid .catalog-card")).to_have_count(37)
            elif key=="progress":
                expect(page.locator("#pane-progress")).to_be_visible()
                expect(page.locator("#progressGuest")).to_be_visible()
                expect(page.locator("#journeyRoute .journey-stop")).to_have_count(30)
                expect(page.locator("#journey-stop-5")).to_contain_text("La Taberna")
                expect(page.locator("#journey-stop-12")).to_contain_text("La Trattoria")
                expect(page.locator("#journey-stop-20")).to_contain_text("El Kebab")
                expect(page.locator("#authEmail")).not_to_be_visible()
            else:
                expect(page.locator("#socialDialog")).to_be_visible()
                expect(page.locator("#authEmail")).to_be_visible()
            if key=="profile":
                expect(page.locator("#pushToggle")).to_be_disabled()
                expect(page.locator("#pushTest")).to_be_disabled()
                page.locator("#profileSettings").click()
                expect(page.locator("#feedbackDialog")).to_be_visible()
                page.locator("#vibrateEnabled").check()
                page.locator("#testVibration").click()
                assert page.evaluate("window.qaVibration") == [60,40,60]
                expect(page.locator("#vibrationStatus")).to_contain_text("Se ha solicitado")
                page.locator("#vibrateEnabled").uncheck()
                expect(page.locator("#testVibration")).to_be_disabled()
                page.locator("#feedbackClose").click()
            page.screenshot(path=str(out / f"{width}x{height}-{key}.png"))
        page.locator("#nav-play").click()
        expect(page.locator("#lobby")).to_be_visible()
        expect(page.locator("#solo")).to_be_visible()
        page.locator("#solo").click()
        expect(page.locator("#appNav")).not_to_be_visible()
        expect(page.locator("#hand .card").first).to_be_visible()
        # Freeze offline simulation and set an actual legal test state.
        page.evaluate("""() => {clearTimeout(botTimer); botPaused=true; s.turn=0;
          while(!E.legal(s,0).length){E.act(s,0,{type:'redraw'});}
          s.rev++;publish();hideTip();}""")
        expect(page.locator("#turnline")).to_contain_text("TU TURNO")
        check_layout(page,f"{width}x{height}")
        page.locator("#hand .card.playable").first.focus()
        page.locator("#hand .card.playable").first.press("Enter")
        expect(page.locator("#opts button")).to_be_visible()
        page.locator("#opts button").click()
        expect(page.locator("#latest")).to_contain_text("juega")
        # Exercise every possible hand size, including ten overlapping cards.
        page.evaluate("""() => {
            clearTimeout(botTimer); botPaused=true;
            window.qaHandBackup=JSON.parse(JSON.stringify(s));
            const p=s.players[0];
            p.limit=10;
            while(p.hand.length<10)p.hand.push(s.deck.pop());
            window.qaTen=p.hand.slice();
            selected=null;discardIds.clear();publish();
        }""")
        for count in range(1,11):
            page.evaluate("""n => { s.players[0].hand=qaTen.slice(0,n);selected=null;publish() }""",count)
            expect(page.locator("#hand .card")).to_have_count(count)
            assert page.evaluate("""() => {
              const hand=document.getElementById('hand').getBoundingClientRect();
              return [...document.querySelectorAll('#hand .card')].every(c=>{
                const r=c.getBoundingClientRect();return r.left>=hand.left-2&&r.right<=hand.right+2
              })
            }"""), f"Hand overflow {width}x{height} / {count}"
            page.locator("#handNext").click()
            expect(page.locator("#handPosition")).to_have_text(f"1/{count}")
            expect(page.locator("#hand .card.selected")).to_have_count(1)
            page.locator("#handPrev").click()
            expect(page.locator("#handPosition")).to_have_text(f"{count}/{count}")
        page.screenshot(path=str(out / f"{width}x{height}-ten-cards.png"))
        page.evaluate("s=qaHandBackup;selected=null;publish()")
        # A category pile opens the detailed table.
        page.locator("#board .pile").first.click()
        expect(page.locator("#tableDialog")).to_be_visible()
        page.locator("#tableDialogClose").click()
        expect(page.locator("#appNav")).not_to_be_visible()
        page.evaluate("leaveRoom(false)")
        expect(page.locator("#appNav")).to_be_visible()
        expect(page.locator("#nav-play")).to_have_attribute("aria-current","page")
        assert not errors, errors
        context.close()
    context = browser.new_context(viewport={"width":390,"height":844},is_mobile=True,has_touch=True)
    page = context.new_page()
    page.add_init_script("""localStorage.setItem('rondaAuth7', JSON.stringify({
      access_token:'qa',refresh_token:'qa',expires_at:4102444800,user_id:'me'}))""")
    friend = {"user_id":"friend","display_name":"Álex","handle":"alex","avatar":"maki","status":"accepted","online":True}
    incoming = {"user_id":"incoming","display_name":"Luz","handle":"luz","avatar":"tofu","status":"pending","incoming":True}
    sent = {"user_id":"sent","display_name":"Martín","handle":"martin","avatar":"nigiri","status":"pending"}
    overview = {"profile":{"user_id":"me","display_name":"Eva","handle":"eva","avatar":"sake"},
                "friends":[friend,incoming,sent],"invites":[{"id":"invite","room":"ABC123","sender":"Lola"}]}

    def social_response(route):
        body = route.request.post_data_json
        command = body.get("command",{}) if body.get("type") == "social" else {}
        if command.get("type") == "search":
            result = {"profile":friend if command["handle"] == "alex" else None}
        else:
            if command.get("type") == "accept" and command["target"] == "incoming":
                incoming.update(status="accepted", incoming=False)
            result = overview if command else {"error":"AUTH_UNAVAILABLE"}
        route.fulfill(json=result, headers={"access-control-allow-origin":"*"})

    page.route("**/functions/v1/ronda-game", social_response)
    page.goto(url)
    page.locator("#nav-friends").click()
    expect(page.locator("#friendsList")).to_contain_text("Álex")
    expect(page.locator("#friendsList")).not_to_contain_text("Luz")
    page.get_by_label("Filtrar mis amigos").fill("sin coincidencia")
    expect(page.locator("#friendsList")).to_contain_text("Ningún amigo coincide")
    page.get_by_role("button", name="Bandeja").click()
    expect(page.locator("#invitesList")).to_contain_text("Lola")
    expect(page.locator("#sentRequests")).to_contain_text("Martín")
    page.locator("#incomingRequests").get_by_role("button",name="Aceptar").click()
    expect(page.locator("#incomingRequests")).not_to_contain_text("Luz")
    page.get_by_role("button", name="Añadir").click()
    page.get_by_label("Usuario exacto").fill("@Alex")
    page.locator("#friendForm").get_by_role("button", name="Buscar").click()
    expect(page.locator("#searchResult")).to_contain_text("Ya sois amigos")
    page.screenshot(path=str(out / "390x844-social-add.png"))
    page.get_by_label("Usuario exacto").fill("@Otro")
    expect(page.locator("#searchResult")).not_to_contain_text("Álex")
    page.get_by_role("button", name="Bandeja").click()
    page.screenshot(path=str(out / "390x844-social-inbox.png"))
    context.close()
    browser.close()
server.shutdown()
built.cleanup()
