# SPDX-License-Identifier: GPL-2.0-or-later
# Appended after the existing qualified source archive verification functions.
def verify_enhanced(out,dest):
    require(not dest.exists(),"candidate already exists")
    dest.mkdir(parents=True)
    for n in POL["runtimeFiles"]: shutil.copy2(out/"site"/n,dest/n)
    source=dest/"source"/POL["release"];source.mkdir(parents=True)
    for n in POL["sourceArchives"]:shutil.copy2(out/n,source/n)
    expected=set(POL["runtimeFiles"])|{"source/te01-e1.3-r1-u1/"+n for n in POL["sourceArchives"]}
    require(set(paths(dest))==expected,"exact Enhanced runtime inventory")
    manifest=json.loads((dest/"package.json").read_text())
    require(manifest["edition"]=="enhanced" and manifest["id"]=="tyrian21" and manifest["originalDataIncluded"] is False,"edition manifest")
    rows=manifest["files"]
    require(len(rows)==len({x["name"] for x in rows}) and {x["name"] for x in rows}==set(POL["runtimeFiles"])-{"package.json"},"cache inventory")
    for row in rows:
        p=dest/row["name"]
        require(p.stat().st_size==row["size"] and digest(p)==row["sha256"],"cache hash "+row["name"])
    require((dest/"engine.wasm").read_bytes()[:4]==b"\x00asm","WASM")
    require(b"Emscripten" in (dest/"engine.js").read_bytes()[:12000],"generated JS notice")
    e=verify_sources(source)
    for n in ["play.html","play.mjs","import.mjs","save.mjs","input.mjs","offline.mjs","game.webmanifest","game-icon.svg","mobile-ui.mjs","mobile.css","enhanced.mjs","enhanced.css","edition.json","sources.html","NOTICES.md","THIRD-PARTY-NOTICES.txt"]:
        require((dest/n).read_bytes()==e["shell/"+n],"source/runtime mismatch "+n)
    require((dest/"COPYING").read_bytes()==e["engine/COPYING"] and (dest/"LGPL-2.1.txt").read_bytes()==e["shell/licenses/LGPL-2.1.txt"],"license mismatch")
    for n in POL["sourceArchives"]:require("source/te01-e1.3-r1-u1/"+n in (dest/"sources.html").read_text(),"source link")
    ed=json.loads((dest/"edition.json").read_text())
    require(ed["edition"]=="enhanced" and ed["nativeSave"]=="/classic-tyrian21-enhanced-v1" and ed["checkpointDB"]=="classic-tyrian21-enhanced-checkpoints-v1","edition contract")
    require(ed["nativeSave"].encode() in e["engine/src/config.c"] and ed["nativeSave"].encode() in (dest/"save.mjs").read_bytes(),"native save namespace")
    require(ed["archiveDB"].encode() in (dest/"import.mjs").read_bytes() and ed["cachePrefix"].encode() in (dest/"game-sw.js").read_bytes() and ed["prefs"].encode() in (dest/"mobile-ui.mjs").read_bytes(),"edition namespace")
    inv=inventory(dest)
    require(sum(v["bytes"] for v in inv.values())<LIMIT,"candidate exceeds limit")
    rel={"schema":1,"release":"te01-e1.3-r1-u1","edition":"enhanced","originalDataIncluded":False,"cacheVersion":manifest["version"],"files":inv,"sourceTree":subprocess.check_output(["git","rev-parse","HEAD^{tree}"],text=True).strip()}
    write_json(dest/"release.json",rel)
    print("TE01 exact separate source-complete candidate PASS",manifest["version"],len(inv),sum(v["bytes"] for v in inv.values()))
    for n in ["engine.js","engine.wasm","source/te01-e1.3-r1-u1/engine-source.tar.gz","source/te01-e1.3-r1-u1/runtime-source.tar.gz"]:print("TE01 candidate",n,inv[n])
if __name__=="__main__":
    assert sys.argv[1]=="assemble"
    verify_enhanced(Path(sys.argv[2]),Path(sys.argv[3]))
