"""Build a self-contained, fingerprinted app shell for GitHub Pages."""
from pathlib import Path
import hashlib, sys, json, re
dest=Path(sys.argv[1] if len(sys.argv)>1 else "_site")
dest.mkdir(parents=True,exist_ok=True)
paths=["index.html","theme.css","social.js","manifest.webmanifest","sw.js","icons/icon.svg","tools/build_icons.py","tools/build_release.py"]
build=hashlib.sha256()
for p in paths:
    build.update(p.encode());build.update(Path(p).read_bytes())
release=build.hexdigest()[:16]
def read(p):
    return Path(p).read_text(encoding="utf-8").replace("__BUILD_ID__",release)
html=read("index.html")
css=read("theme.css")
js=read("social.js")
assert "</style" not in css.lower() and "</script" not in js.lower(), "Unsafe inline asset delimiter"
style_link='<link rel="stylesheet" href="./theme.css?v='+release+'">'
script_link='<script src="./social.js?v='+release+'"></script>'
assert html.count(style_link)==1 and html.count(script_link)==1, "Missing source assets"
html=html.replace(style_link,'<style id="rondaTheme">'+css+'</style>')
html=html.replace(script_link,'<script id="rondaSocial">'+js+'</script>')
html=html.replace("<head>",'<head><meta name="ronda-build" content="'+release+'">',1)
assert '<meta name="ronda-build" content="'+release+'">' in html
html_bytes=html.encode("utf-8")
digest=hashlib.sha256(html_bytes).hexdigest()
(dest/"index.html").write_bytes(html_bytes)
# Recovery URL deliberately outside the service worker navigation cache.
(dest/"latest.html").write_bytes(html_bytes)
version=re.search(r'<title>[^<]+ · ([^<]+)</title>',html).group(1)
(dest/"release.json").write_text(json.dumps({"version":version,"build":release,"notes":["Nuevo atlas gastronómico, pasaporte y menús organizados.","Hasta diez cartas en abanico y recibo detallado de cada pago.","Avisos Web Push de nuevas versiones, renovación diaria y recompensas (activación voluntaria por dispositivo).","Prueba de vibración y respuesta háptica diferenciada."],"entry":"latest.html","sha256":digest},ensure_ascii=False),encoding="utf-8")
for p in paths[1:6]:
    target=dest/p
    target.parent.mkdir(parents=True,exist_ok=True)
    target.write_text(read(p).replace("__HTML_SHA__",digest),encoding="utf-8")
(dest/".nojekyll").touch()
print("Self-contained app shell build:",release)
