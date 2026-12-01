"""Build a self-contained, fingerprinted app shell for GitHub Pages."""
from pathlib import Path
import hashlib, sys, json, re
dest=Path(sys.argv[1] if len(sys.argv)>1 else "_site")
dest.mkdir(parents=True,exist_ok=True)
paths=["index.html","theme.css","social.js","manifest.webmanifest","sw.js","icons/icon.svg","tools/build_icons.py","tools/build_release.py"]
art_path="card-art.js"
visual_assets=["assets/table-night.webp","assets/barlow-condensed-800.woff2","assets/OFL-Barlow.txt"]
build=hashlib.sha256()
for p in paths+[art_path]+visual_assets:
    build.update(p.encode());build.update(Path(p).read_bytes())
release=build.hexdigest()[:16]
def read(p):
    return Path(p).read_text(encoding="utf-8").replace("__BUILD_ID__",release)
html=read("index.html")
css=read("theme.css")
js=read("social.js")
art=read(art_path)
assert "</style" not in css.lower() and "</script" not in js.lower() and "</script" not in art.lower(), "Unsafe inline asset delimiter"
style_link='<link rel="stylesheet" href="./theme.css?v='+release+'">'
script_link='<script src="./social.js?v='+release+'"></script>'
art_link='<script src="./card-art.js?v='+release+'"></script>'
assert all(html.count(link)==1 for link in (style_link,script_link,art_link)), "Missing source assets"
html=html.replace(style_link,'<style id="rondaTheme">'+css+'</style>')
html=html.replace(script_link,'<script id="rondaSocial">'+js+'</script>')
html=html.replace(art_link,'<script id="rondaCardArt">'+art+'</script>')
html=html.replace("<head>",'<head><meta name="ronda-build" content="'+release+'">',1)
assert '<meta name="ronda-build" content="'+release+'">' in html
html_bytes=html.encode("utf-8")
digest=hashlib.sha256(html_bytes).hexdigest()
(dest/"index.html").write_bytes(html_bytes)
# Recovery URL deliberately outside the service worker navigation cache.
(dest/"latest.html").write_bytes(html_bytes)
version=re.search(r'<title>[^<]+ · ([^<]+)</title>',html).group(1)
(dest/"release.json").write_text(json.dumps({"version":version,"build":release,"notes":["Las 37 cartas del Izakaya tienen ilustraciones de estilo cartoon.","Portada renovada con cartas reales del juego y apartado de Amigos con bandeja y búsqueda.","La barra inferior permanece operativa al actualizar desde un aviso."],"entry":"latest.html","sha256":digest},ensure_ascii=False),encoding="utf-8")
for p in paths[1:6]:
    target=dest/p
    target.parent.mkdir(parents=True,exist_ok=True)
    target.write_text(read(p).replace("__HTML_SHA__",digest),encoding="utf-8")
for p in visual_assets:
    target=dest/p
    target.parent.mkdir(parents=True,exist_ok=True)
    target.write_bytes(Path(p).read_bytes())
(dest/".nojekyll").touch()
print("Self-contained app shell build:",release)
