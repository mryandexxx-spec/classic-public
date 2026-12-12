# SPDX-License-Identifier: GPL-2.0-or-later
# Prepare exact source/notice candidates from the actual compiler input.
# Never publishes or certifies rights. No original game data is an input.
import hashlib,json,re,shutil,sys,tarfile,subprocess,zipfile
from pathlib import Path
engine,shell,sdk,ports,out=map(Path,sys.argv[1:])
policy=json.loads((shell/"release-policy.json").read_text())
kit=out/"source-kit"
kit.mkdir()
shutil.copytree(engine,kit/"engine")
(kit/"shell").mkdir()
names=["build.sh","compile.sh","rebuild.sh","source-kit.py","patch-engine.py","package.py","probe.c","probe.mjs","index.html","play.html","play.mjs","import.mjs","save.mjs","input.mjs","offline.mjs","game-sw.template.js","game.webmanifest","game-icon.svg","NOTICES.md","README.md","release.py","release-policy.json","sources.html","mobile-ui.mjs","mobile.css"]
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
# The SDL port recipe compiles no HIDAPI test GUI, HID test utility or SDL
# test-image/sample source. Exclude these exact source subtrees, not any
# linked component. Preserve source-specific license files above them.
excluded=policy["excludedSDLSourcePrefixes"]
for prefix in excluded:
    p=runtime/"SDL2"/prefix
    assert p.is_dir(),p
    shutil.rmtree(p)
recipe=(sdk/"tools/ports/sdl2.py").read_text()
port_sources=re.search(r"srcs = '''(.*?)'''.split\(\)",recipe,re.S).group(1).split()
assert all(not any(("src/"+n).startswith(prefix) for prefix in excluded) and (runtime/"SDL2"/"src"/n).is_file() for n in port_sources),"excluded a compiled SDL input"
print("R3 excludes only unlinked SDL test trees",excluded)
# Ensure the copied SDL tree really matches the checksum-pinned archive.
with zipfile.ZipFile(archive) as z:
    expected={n.removeprefix("SDL-release-2.32.10/") for n in z.namelist()
              if n.startswith("SDL-release-2.32.10/") and not n.endswith("/")
              and (n.startswith("SDL-release-2.32.10/src/") or n.startswith("SDL-release-2.32.10/include/") or n=="SDL-release-2.32.10/LICENSE.txt")}
    expected={n for n in expected if not any(n.startswith(prefix) for prefix in excluded)}
    actual={p.relative_to(runtime/"SDL2").as_posix() for p in (runtime/"SDL2").rglob("*") if p.is_file()}
    assert actual==expected,actual^expected
    for n in actual: assert (runtime/"SDL2"/n).read_bytes()==z.read("SDL-release-2.32.10/"+n),n
    print("R3 exact SDL archive/source match",len(actual))
# SDK's actual source tree, including JS libraries, system libc/rt and port
# recipes. Exclude generated caches and Python bytecode. Full runtime source
# snapshot is a separate companion; no compiler executable is distributed.
(runtime/"emscripten").mkdir()
# Corresponding runtime source for the seven actually linked archives, plus
# the generated-JS inputs and public headers. No unrelated runtime libraries,
# compiler executables, tests, sample game assets, or cached objects.
def copy_sdk(name):
    src=sdk/name
    dest=runtime/"emscripten"/name
    dest.parent.mkdir(parents=True,exist_ok=True)
    assert src.exists(),src
    if src.is_dir():
        # Dereference only links to files within this pinned SDK source tree.
        for p in src.rglob("*"):
            if p.is_symlink():
                assert p.resolve().is_relative_to(sdk.resolve()),p
        shutil.copytree(src,dest,ignore=shutil.ignore_patterns("__pycache__","*.pyc",".git"),symlinks=False)
    else:
        shutil.copy2(src,dest)
for name in ["src","system/include","system/lib/libc","system/lib/pthread","system/lib/gl","system/lib/html5","system/lib/dlmalloc.c","system/lib/compiler-rt/lib/builtins","system/lib/compiler-rt/include","system/lib/compiler-rt/LICENSE.TXT","tools/system_libs.py","tools/ports/sdl2.py","tools/ports/sdl2","tools/js_manipulation.py","LICENSE","AUTHORS","emscripten-version.txt"]:
    copy_sdk(name)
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
assert sorted(p.name for p in (kit/"engine"/"src").iterdir() if p.read_text(errors="replace").startswith("/* "+policy["modificationNotice"]))==policy["modifiedEngineFiles"],"modified source notices"
(kit/"engine-inventory.json").write_text(json.dumps(source_audit,indent=2)+"\n")
counts={}
for row in source_audit: counts[row["headerClass"]]=counts.get(row["headerClass"],0)+1
print("T01C source header inventory",json.dumps(counts,sort_keys=True))
print("T01C source headers requiring manual review",",".join(x["name"] for x in source_audit if x["headerClass"]=="repository-level or manual review"))
# Extract archive basenames from the actual linker map, not a guessed bill
# of materials. Keep full map for exact review.
linked=sorted(set(re.findall(r"[\w.+-]+\.a(?=[:(\s])",(out/"link.map").read_text(errors="replace"))))
assert set(linked)==set(policy["libraries"]),f"unreviewed link inventory {linked}"
assert counts==policy["headerClasses"],counts
assert sorted(x["name"] for x in source_audit if x["headerClass"]=="repository-level or manual review")==sorted(policy["repositoryHeaders"])
archives={}
for name in linked:
    p=sdk/"cache/sysroot/lib/wasm32-emscripten"/name
    assert p.is_file(),p
    objects=subprocess.check_output(["emar","t",str(p)],text=True).splitlines()
    archives[name]={"sha256":hashlib.sha256(p.read_bytes()).hexdigest(),"objects":len(objects),"members":objects}
    assert objects,name
(kit/"linked-archives.json").write_text(json.dumps(archives,indent=2)+"\n")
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
    "SDL-HIDAPI-BSD.txt":sdl/"src/hidapi/LICENSE-bsd.txt",
    "SDL-yuv2rgb-BSD.txt":sdl/"src/video/yuv2rgb/LICENSE",

}.items():
    assert p.is_file(),p
    shutil.copy2(p,notice/name)
# Retain the full engine-specific BSD and LGPL copyright headers, allocator
# declaration, and the actual linked runtime license texts beside the binary.
texts=[(p.name,p.read_text(errors="replace")) for p in sorted(notice.iterdir())]
for n in ["mtrand.c","opl.c","video_scale.c","video_scale_hqNx.c"]:
    c=(engine/"src"/n).read_text()
    texts.append((n,c.split("#include",1)[0]))
c=(sdk/"system/lib/dlmalloc.c").read_text()
assert "Doug Lea and released to the public domain" in c
start=c.index("/*\n This is a version")
texts.append(("dlmalloc.c",c[start:c.index(" * Quickstart",start)]+"\n*/"))
full="CLASSIC / T01C-R3: retained notices. Additional source-specific notices are preserved in both corresponding-source archives.\n\n"+"\n\n".join("===== "+name+" =====\n"+body for name,body in texts)
(out/"site"/"THIRD-PARTY-NOTICES.txt").write_text(full)
(kit/"shell"/"THIRD-PARTY-NOTICES.txt").write_text(full)
(kit/"BUILDING.md").write_text("""# Rebuild / relink this exact source kit
Extract engine-source.tar.gz and runtime-source.tar.gz side by side.
Install the general-purpose Emscripten SDK using the pinned recipe in shell/build.sh:
emsdk checkout d223ae73c6998296e3ab27cf81dc2c2c9fd383de, install and activate 6.0.0
(bundle 772bb4648be4a897ca062d6adc65bc70223d2703), source emsdk_env.sh.
Compiler identity is checked by shell/compile.sh.
Run: bash source-kit/rebuild.sh /path/to/empty/output /path/to/runtime-source
The second argument selects the corresponding SDL2 sources from the companion
archive and checks SDK runtime sources against the installed compiler sources.
The general SDK is independently available; the included runtime source
snapshot is not a standalone compiler distribution. You may edit engine/src/opl.c
before building and replace the SDL or SDK sources in your own build environment.
Serve output/site on localhost HTTPS or HTTP localhost. Rebuilt output is not
automatically a cleared public release. The original Tyrian data is NOT included;
obtain the unmodified freeware archive from the upstream URL in NOTICES.md.
""")
runtime_hashes={}
nontext=[]
for p in sorted(runtime.rglob("*")):
    assert not p.is_symlink(),p
    if p.is_file():
        n=p.relative_to(runtime).as_posix();data=p.read_bytes()
        if b"\0" in data: nontext.append(n)
        runtime_hashes[n]=hashlib.sha256(data).hexdigest()
assert not nontext,f"nontext runtime members: {nontext}"
(runtime/"runtime-inventory.json").write_text(json.dumps(runtime_hashes,sort_keys=True,indent=2)+"\n")
# Do not include any original game archive, binaries, or unrelated upstream
# web assets. Archive only the engine and runtime source snapshots above.
for directory,name in [(kit,"engine-source.tar.gz"),(runtime,"runtime-source.tar.gz")]:
    target=out/name
    with tarfile.open(target,"w:gz",compresslevel=5) as tf:
        tf.add(directory,arcname=directory.name,recursive=True)
    print("T01C source kit",name,target.stat().st_size,hashlib.sha256(target.read_bytes()).hexdigest())
print("T01C source-kit candidate generated; distribution review still required")
