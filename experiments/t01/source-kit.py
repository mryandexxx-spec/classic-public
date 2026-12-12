# SPDX-License-Identifier: GPL-2.0-or-later
# Prepare exact source/notice candidates from the actual compiler input.
# Never publishes or certifies rights. No original game data is an input.
import hashlib,json,re,shutil,sys,tarfile
from pathlib import Path
engine,shell,sdk,ports,out=map(Path,sys.argv[1:])
kit=out/"source-kit"
kit.mkdir()
shutil.copytree(engine,kit/"engine")
(kit/"shell").mkdir()
names=["build.sh","compile.sh","rebuild.sh","source-kit.py","patch-engine.py","package.py","probe.c","probe.mjs","index.html","play.html","play.mjs","import.mjs","save.mjs","input.mjs","offline.mjs","game-sw.template.js","game.webmanifest","game-icon.svg","NOTICES.md","README.md"]
for name in names:
    shutil.copy2(shell/name,kit/"shell"/name)
shutil.copytree(shell/"licenses",kit/"shell"/"licenses")
shutil.copy2(shell/"rebuild.sh",kit/"rebuild.sh")
# The source is from the actual checksum-verified SDL port extraction, not
# from a moving ref. Include actual src/include and all license files there.
sdl=ports/"sdl2"/"SDL-release-2.32.10"
assert (sdl/"LICENSE.txt").is_file()
# Emscripten 6.0.0 fetch_port_artifact splits the download basename at
# its FIRST dot, so the exact cached file is sdl2.32.10.zip, not sdl2.zip.
port_url="https://github.com/libsdl-org/SDL/archive/release-2.32.10.zip"
archive=ports/("sdl2."+port_url.rsplit("/",1)[1].split(".",1)[1])
assert archive.is_file(),f"missing exact SDL archive {archive}; port entries: {[p.name for p in ports.iterdir()]}"
assert hashlib.sha512(archive.read_bytes()).hexdigest()=="001738b610b42a8f8badfd6af3402f0a1a8601034adef0b8c702dd2b1951dc1b71b733a6779d97499b6f7314d226ec0c8dcffeb753f35a5c51e995ca20bdd459"
runtime=out/"runtime-source"
(runtime/"SDL2").mkdir(parents=True)
for name in ["src","include"]:
    shutil.copytree(sdl/name,runtime/"SDL2"/name)
shutil.copy2(sdl/"LICENSE.txt",runtime/"SDL2"/"LICENSE.txt")
# SDK's actual source tree, including JS libraries, system libc/rt and port
# recipes. Exclude generated caches and Python bytecode. Full runtime source
# snapshot is a separate companion; no compiler executable is distributed.
(runtime/"emscripten").mkdir()
for name in ["src","system","tools"]:
    shutil.copytree(sdk/name,runtime/"emscripten"/name,ignore=shutil.ignore_patterns("__pycache__","*.pyc",".git"),symlinks=True)
for name in ["LICENSE","AUTHORS","AUTHORS.txt","emscripten-version.txt","emcc.py","em++.py","emcc","em++","emconfigure","emmake"]:
    if (sdk/name).is_file():
        shutil.copy2(sdk/name,runtime/"emscripten"/name)
assert (runtime/"emscripten"/"LICENSE").is_file()
assert (runtime/"emscripten"/"system/lib/libc/musl/COPYRIGHT").is_file()
assert (runtime/"emscripten"/"system/lib/compiler-rt/LICENSE.TXT").is_file()
assert (runtime/"emscripten"/"tools/ports/sdl2.py").is_file()
shutil.copy2(out/"link.map",kit/"link.map")
# Classify source headers as evidence for human review, never automatic license
# clearance. All 102 source/header files, including unclassified headers.
source_audit=[]
for p in sorted((kit/"engine"/"src").iterdir()):
    content=p.read_text(errors="replace")
    header=content[:6000]
    if "Lesser General Public License" in header: kind="LGPL"
    elif "GNU General Public License" in header: kind="GPL"
    elif "Redistribution and use in source and binary forms" in header: kind="BSD"
    elif "Permission is hereby granted" in header: kind="permissive"
    else: kind="repository-level or manual review"
    source_audit.append({"name":p.name,"sha256":hashlib.sha256(p.read_bytes()).hexdigest(),"headerClass":kind})
assert len(source_audit)==102
(kit/"engine-inventory.json").write_text(json.dumps(source_audit,indent=2)+"\n")
counts={}
for row in source_audit: counts[row["headerClass"]]=counts.get(row["headerClass"],0)+1
print("T01C source header inventory",json.dumps(counts,sort_keys=True))
print("T01C source headers requiring manual review",",".join(x["name"] for x in source_audit if x["headerClass"]=="repository-level or manual review"))
# Extract archive basenames from the actual linker map, not a guessed bill
# of materials. Keep full map for exact review.
linked=sorted(set(re.findall(r"[\w.+-]+\.a(?=[:(\s])",(out/"link.map").read_text(errors="replace"))))
assert "libSDL2.a" in linked,linked
(kit/"linked-libraries.json").write_text(json.dumps(linked,indent=2)+"\n")
print("T01C actual link map libraries",json.dumps(linked))
# Mirror the directly relevant license texts into the runtime notice directory.
notice=kit/"runtime-notices"
notice.mkdir()
for name,p in {
    "SDL2.txt":sdl/"LICENSE.txt",
    "Emscripten.txt":sdk/"LICENSE",
    "musl.txt":sdk/"system/lib/libc/musl/COPYRIGHT",
    "compiler-rt.txt":sdk/"system/lib/compiler-rt/LICENSE.TXT",
    "libcxx.txt":sdk/"system/lib/libcxx/LICENSE.TXT",
    "libcxxabi.txt":sdk/"system/lib/libcxxabi/LICENSE.TXT",
}.items():
    assert p.is_file(),p
    shutil.copy2(p,notice/name)
# Do not include any original game archive, binaries, or unrelated upstream
# web assets. Archive only the engine and runtime source snapshots above.
for directory,name in [(kit,"engine-source.tar.gz"),(runtime,"runtime-source.tar.gz")]:
    target=out/name
    with tarfile.open(target,"w:gz",compresslevel=5) as tf:
        tf.add(directory,arcname=directory.name,recursive=True)
    print("T01C source kit",name,target.stat().st_size,hashlib.sha256(target.read_bytes()).hexdigest())
print("T01C source-kit candidate generated; distribution review still required")
