"""Build the versioned static PWA from the checked-in source."""
from pathlib import Path
import hashlib, shutil, sys
dest=Path(sys.argv[1] if len(sys.argv)>1 else "_site")
dest.mkdir(parents=True,exist_ok=True)
paths=["index.html","theme.css","social.js","manifest.webmanifest","sw.js","icons/icon.svg","tools/build_icons.py","tools/build_release.py"]
build=hashlib.sha256()
for p in paths:
    build.update(p.encode());build.update(Path(p).read_bytes())
release=build.hexdigest()[:16]
for p in paths[:6]:
    target=dest/p
    target.parent.mkdir(parents=True,exist_ok=True)
    target.write_text(Path(p).read_text(encoding="utf-8").replace("__BUILD_ID__",release),encoding="utf-8")
(dest/".nojekyll").touch()
print("App shell build:",release)
