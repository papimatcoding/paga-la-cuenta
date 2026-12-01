"""Pre-deployment integrity checks for the self-contained PWA build."""
from pathlib import Path
from html.parser import HTMLParser
import hashlib, json, re, sys

root=Path(sys.argv[1] if len(sys.argv)>1 else "_site")
raw=(root/"index.html").read_bytes()
meta=json.loads((root/"release.json").read_text(encoding="utf-8"))
digest=hashlib.sha256(raw).hexdigest()
assert re.fullmatch(r"[a-f0-9]{16}",meta["build"])
assert digest==meta["sha256"]
assert (root/"latest.html").read_bytes()==raw
worker=(root/"sw.js").read_text(encoding="utf-8")
assert f'const BUILD="{meta["build"]}"' in worker
assert f'const HTML_SHA="{digest}"' in worker
class Shell(HTMLParser):
    def __init__(self):
        super().__init__(); self.ids=[]; self.build=None; self.external=[]
    def handle_starttag(self,tag,attrs):
        a=dict(attrs)
        if "id" in a: self.ids.append(a["id"])
        if tag=="meta" and a.get("name")=="ronda-build": self.build=a.get("content")
        if tag=="script" and "src" in a: self.external.append(a["src"])
        if tag=="link" and a.get("rel")=="stylesheet": self.external.append(a.get("href"))
p=Shell();p.feed(raw.decode("utf-8"))
assert p.build==meta["build"] and not p.external
assert len(set(p.ids))==len(p.ids)
assert {"rondaTheme","rondaCardArt","rondaSocial","appNav","releaseApply","dailyNotice","journeyRoute"}.issubset(p.ids)
for path in ("manifest.webmanifest","icons/icon.svg","icons/icon-192.png","icons/icon-512.png","icons/maskable-512.png"):
    assert (root/path).is_file(),path
for asset in ("table-night.webp","barlow-condensed-800.woff2"):
    assert (root/"assets"/asset).stat().st_size>0
    assert f"./assets/{asset}?v={meta['build']}" in raw.decode("utf-8")
    assert f'"./assets/{asset}?v="+BUILD' in worker
assert (root/"assets/OFL-Barlow.txt").is_file()
print("PASS release integrity:", meta["version"],meta["build"],len(p.ids),"unique IDs")
