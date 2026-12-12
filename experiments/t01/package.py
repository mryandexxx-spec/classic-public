# SPDX-License-Identifier: GPL-2.0-or-later
# Candidate only; no upload or publication. Input is a fresh audited build dir.
import hashlib,json,sys
from pathlib import Path
root=Path(sys.argv[1])
site=root/"site"
files=["play.html","play.mjs","import.mjs","save.mjs","input.mjs","offline.mjs","engine.js","engine.wasm","game.webmanifest","game-icon.svg","COPYING","NOTICES.md","LGPL-2.1.txt","THIRD-PARTY-NOTICES.txt","sources.html","mobile-ui.mjs","mobile.css"]
def digest(p):return hashlib.sha256(p.read_bytes()).hexdigest()
inventory=[{"name":n,"size":(site/n).stat().st_size,"sha256":digest(site/n)} for n in files]
version=hashlib.sha256(json.dumps(inventory,sort_keys=True,separators=(",",":")).encode()).hexdigest()[:24]
template=Path(__file__).with_name("game-sw.template.js").read_text()
(site/"game-sw.js").write_text(template.replace("__VERSION__",version).replace("__FILES__",json.dumps(inventory,separators=(",",":"))))
(site/"package.json").write_text(json.dumps({"schema":1,"id":"tyrian21","edition":"classic","version":version,"files":inventory+[{"name":"game-sw.js","size":(site/"game-sw.js").stat().st_size,"sha256":digest(site/"game-sw.js")}],"originalDataIncluded":False},indent=2)+"\n")
assert not (site/"engine.data").exists()
assert sum(x["size"] for x in inventory)<25*1024*1024
print("T01C offline candidate",version,"runtime bytes",sum(x["size"] for x in inventory))
