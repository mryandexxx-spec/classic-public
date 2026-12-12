#!/usr/bin/env python3
# SPDX-License-Identifier: GPL-2.0-or-later
"""Assemble/verify a source-complete, data-free candidate. No network or deploy."""
import hashlib,io,json,os,re,shutil,stat,subprocess,sys,tarfile,zipfile,threading,urllib.request,urllib.error,tempfile
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from pathlib import Path,PurePosixPath
ROOT=Path(__file__).resolve().parent
POL=json.loads((ROOT/"release-policy.json").read_text())
LIMIT=25_000_000
def require(ok,msg):
    if not ok: raise ValueError(msg)
def sha(b): return hashlib.sha256(b).hexdigest()
def digest(p): return sha(p.read_bytes())
def write_json(p,x): p.write_text(json.dumps(x,ensure_ascii=False,sort_keys=True,indent=2)+"\n")
def paths(root):
    result={}
    for p in sorted(root.rglob("*")):
        require(not p.is_symlink(),"symlink forbidden: "+str(p))
        if p.is_file(): result[p.relative_to(root).as_posix()]=p
        else: require(p.is_dir(),"nonregular path")
    return result
def inventory(root):
    return {n:{"bytes":p.stat().st_size,"sha256":digest(p)} for n,p in paths(root).items()}
def safe_name(name):
    q=PurePosixPath(name)
    return bool(name) and not q.is_absolute() and ".." not in q.parts and "\\" not in name and not any(ord(c)<32 for c in name)
def source_members(file,root):
    members={}
    total=0
    with tarfile.open(file,"r:gz") as t:
        for m in t:
            require(safe_name(m.name) and PurePosixPath(m.name).parts[0]==root,"unsafe source member: "+m.name)
            if m.isdir(): continue
            require(m.isfile() and m.name not in members,"source member type/duplicate: "+m.name)
            total+=m.size
            require(total<=160_000_000 and len(members)<40000 and m.size<=16_000_000,"source archive limits")
            require(not re.search(r"\.(?:wasm|exe|dll|so|a|o|zip|lvl|snd|shp|mus|sav)$",m.name,re.I),"binary/original-data source member "+m.name)
            b=t.extractfile(m).read()
            require(b"\x00" not in b,"nontext source member: "+m.name)
            members[m.name[len(root)+1:]]=b
    return members
def verify_sources(folder):
    e=source_members(folder/"engine-source.tar.gz","source-kit")
    r=source_members(folder/"runtime-source.tar.gz","runtime-source")
    for n in ["engine/COPYING","engine/src/opl.c","engine/src/opl.h","engine/src/mtrand.c","shell/compile.sh","shell/patch-engine.py","shell/build.sh","shell/release.py","shell/release-policy.json","shell/licenses/LGPL-2.1.txt","shell/THIRD-PARTY-NOTICES.txt","rebuild.sh","BUILDING.md","engine-inventory.json","linked-libraries.json","linked-archives.json","link.map"]:
        require(n in e,"missing corresponding source "+n)
    for n in ["SDL2/LICENSE.txt","SDL2/src/SDL.c","SDL2/include/SDL.h","emscripten/LICENSE","emscripten/AUTHORS","SDL2/src/hidapi/LICENSE-bsd.txt","SDL2/src/video/yuv2rgb/LICENSE","emscripten/src/preamble.js","emscripten/src/lib/libasync.js","emscripten/src/lib/libidbfs.js","emscripten/src/lib/libhtml5.js","emscripten/system/lib/libc/musl/COPYRIGHT","emscripten/system/lib/compiler-rt/LICENSE.TXT","emscripten/system/lib/dlmalloc.c","emscripten/system/lib/html5/callback.c","emscripten/system/lib/gl/gl.c","emscripten/tools/ports/sdl2.py","runtime-inventory.json"]:
        require(n in r,"missing runtime corresponding source "+n)
    require(json.loads(e["shell/release-policy.json"])==POL,"source release policy mismatch")
    authors=r["emscripten/AUTHORS"]
    require(hashlib.sha1(("blob "+str(len(authors))+"\0").encode()+authors).hexdigest()==POL["emscriptenAuthorsBlob"],"author list provenance")
    rows=json.loads(e["engine-inventory.json"])
    require(len(rows)==102 and len({x["name"] for x in rows})==102,"engine source count")
    require(set(x["name"] for x in rows)=={n.split("/")[-1] for n in e if re.fullmatch(r"engine/src/[^/]+\.[ch]",n)},"engine source inventory mismatch")
    for row in rows: require(sha(e["engine/src/"+row["name"]])==row["sha256"],"engine source digest")
    marked=sorted(row["name"] for row in rows if e["engine/src/"+row["name"]].startswith(("/* "+POL["modificationNotice"]).encode()))
    require(marked==POL["modifiedEngineFiles"],"GPL modification notices missing")
    require(set(json.loads(e["linked-libraries.json"]))==set(POL["libraries"]),"unreviewed linked library")
    archives=json.loads(e["linked-archives.json"])
    require(set(archives)==set(POL["libraries"]) and all(x["objects"]>0 and re.fullmatch("[0-9a-f]{64}",x["sha256"]) for x in archives.values()),"missing linked archive evidence")
    require(not any(n.startswith("SDL2/"+p) for n in r for p in POL["excludedSDLSourcePrefixes"]),"unlinked SDL test subtree included")
    ri=json.loads(r["runtime-inventory.json"])
    require(set(ri)==set(r)-{"runtime-inventory.json"},"runtime source manifest mismatch")
    for n,b in r.items():
        if n!="runtime-inventory.json": require(ri[n]==sha(b),"runtime source hash mismatch "+n)
    print("R4 corresponding-source verified",len(rows),"engine files,",len(ri),"runtime files,",len(archives),"linked archives")
    return e
def verify_game(game):
    files=paths(game)
    expected=set(POL["runtimeFiles"])|{"release.json","archive/t01c-r3.zip"}|{"source/"+v+"/"+n for v in [POL["release"],POL["previous"]["release"]] for n in POL["sourceArchives"]}
    require(set(files)==expected,"release game inventory mismatch: "+str(set(files)^expected))
    rel=json.loads((game/"release.json").read_text())
    require(rel["release"]==POL["release"] and rel["originalDataIncluded"] is False,"release policy")
    require(rel["files"]=={k:v for k,v in inventory(game).items() if k!="release.json"},"release file digests")
    manifest=json.loads((game/"package.json").read_text())
    require(manifest["originalDataIncluded"] is False and manifest["id"]=="tyrian21" and manifest["edition"]=="classic","runtime policy")
    rows=manifest["files"]; names=[x["name"] for x in rows]
    require(len(names)==len(set(names)) and set(names)==set(POL["runtimeFiles"])-{"package.json"},"runtime cache inventory")
    for row in rows:
        p=game/row["name"]
        require(p.stat().st_size==row["size"] and digest(p)==row["sha256"],"runtime hash "+row["name"])
    require(rel["cacheVersion"]==manifest["version"],"runtime version")
    require((game/"engine.wasm").read_bytes()[:4]==b"\x00asm","not WASM")
    require(b"Emscripten" in (game/"engine.js").read_bytes()[:12000],"generated JS notice missing")
    for v in [POL["release"],POL["previous"]["release"]]:
        for n in POL["sourceArchives"]:
            require("source/"+v+"/"+n in (game/"sources.html").read_text(),"source link missing")
    verify_previous_archive(game/"archive/t01c-r3.zip")
    for n,h in POL["previous"]["sourceHashes"].items():
        require(digest(game/"source/t01c-r3"/n)==h,"previous corresponding source changed "+n)
    e=verify_sources(game/"source"/POL["release"])
    for n in ["play.html","play.mjs","import.mjs","save.mjs","input.mjs","offline.mjs","game.webmanifest","game-icon.svg","sources.html","NOTICES.md","THIRD-PARTY-NOTICES.txt","mobile-ui.mjs","mobile.css"]:
        require((game/n).read_bytes()==e["shell/"+n],"source/runtime mismatch "+n)
    require((game/"COPYING").read_bytes()==e["engine/COPYING"] and (game/"LGPL-2.1.txt").read_bytes()==e["shell/licenses/LGPL-2.1.txt"],"license mismatch")
    return rel
def verify_http_sources(site):
    class Handler(SimpleHTTPRequestHandler):
        def __init__(self,*a,**kw): super().__init__(*a,directory=str(site),**kw)
        def do_GET(self):
            if not self.path.startswith("/classic-public/"):
                self.send_error(404);return
            self.path=self.path.removeprefix("/classic-public")
            super().do_GET()
        def log_message(self,*a): pass
    server=ThreadingHTTPServer(("127.0.0.1",0),Handler)
    thread=threading.Thread(target=server.serve_forever,daemon=True);thread.start()
    base="http://127.0.0.1:"+str(server.server_port)+"/classic-public/"
    try:
        for n in ["index.html","lab/index.html","tyrian/play.html","tyrian/sources.html","tyrian/release.json","tyrian/engine.wasm","tyrian/source/t01c-r3/engine-source.tar.gz","tyrian/source/t01c-r3/runtime-source.tar.gz","tyrian/source/t01c-r4/engine-source.tar.gz","tyrian/source/t01c-r4/runtime-source.tar.gz","tyrian/archive/t01c-r3.zip"]:
            with urllib.request.urlopen(base+n,timeout=10) as response:
                require(response.status==200 and sha(response.read())==digest(site/n),"static source access "+n)
        try:
            urllib.request.urlopen(base+"tyrian/tyrian21.zip",timeout=10)
            raise ValueError("original archive unexpectedly served")
        except urllib.error.HTTPError as error: require(error.code==404,"unexpected original archive response")
    finally: server.shutdown();server.server_close();thread.join()
    print("R4 same-place HTTP source access PASS (local staged site)")
def git(*args):
    return subprocess.check_output(["git",*args],text=True).strip()
def assemble(out,bundle,previous):
    require(not bundle.exists(),"output already exists")
    site=bundle/"site"
    game=site/"tyrian"
    shutil.copytree(Path("docs"),site)
    game.mkdir()
    for n in POL["runtimeFiles"]: shutil.copy2(out/"site"/n,game/n)
    source=game/"source"/POL["release"]; source.mkdir(parents=True)
    for n in POL["sourceArchives"]: shutil.copy2(out/n,source/n)
    with tempfile.TemporaryDirectory() as tmp:
        old=Path(tmp)/"previous"
        extract_previous(previous,old)
        shutil.copytree(old/"site/tyrian/source/t01c-r3",game/"source/t01c-r3")
    (game/"archive").mkdir()
    shutil.copy2(previous,game/"archive/t01c-r3.zip")
    index=site/"index.html"
    s=index.read_text()
    link='<p><a href="./tyrian/play.html">Tyrian 2.1 · CLASSIC Lab (original ZIP required)</a></p>'
    require(s.count("</html>")==1,"launcher anchor")
    index.write_text(s.replace("</html>",link+"\n</html>"))
    rel={"schema":1,"release":POL["release"],"originalDataIncluded":False,"cacheVersion":json.loads((game/"package.json").read_text())["version"],"sourceTree":git("rev-parse","HEAD^{tree}"),"files":inventory(game)}
    write_json(game/"release.json",rel)
    verify_game(game)
    ev=json.loads(Path(os.environ["GITHUB_EVENT_PATH"]).read_text())
    pr=ev["pull_request"]
    q={"schema":1,"repository":os.environ["GITHUB_REPOSITORY"],"run":int(os.environ["GITHUB_RUN_ID"]),"attempt":int(os.environ["GITHUB_RUN_ATTEMPT"]),"pr":pr["number"],"head":pr["head"]["sha"],"base":pr["base"]["sha"],"preview":git("rev-parse","HEAD"),"tree":rel["sourceTree"],"files":inventory(site)}
    write_json(bundle/"qualification.json",q)
    # Shallow checkout has the parent IDs in the commit object, not parent trees.
    parents=[l.split()[1] for l in git("cat-file","-p","HEAD").split("\n") if l.startswith("parent ")]
    require(parents==[q["base"],q["head"]],"not tested PR merge preview")
    require(sum(v["bytes"] for v in q["files"].values())<LIMIT,"release exceeds 25 MB")
    verify_http_sources(site)
    print("R4 EXACT candidate verified",rel["cacheVersion"],q["tree"],len(q["files"]),"site files",sum(v["bytes"] for v in q["files"].values()),"bytes")
    for n in ["engine.js","engine.wasm","source/t01c-r4/engine-source.tar.gz","source/t01c-r4/runtime-source.tar.gz"]: print("R4 release",n,rel["files"][n])
def unpack_bundle(archive,dest,zip_name):
    require(not dest.exists(),"destination exists")
    dest.mkdir()
    with zipfile.ZipFile(archive) as z:
        entries=z.infolist()
        require(len(entries)==1 and entries[0].filename==zip_name and entries[0].file_size<LIMIT,"unexpected artifact ZIP")
        data=z.read(entries[0])
    with tarfile.open(fileobj=io.BytesIO(data),mode="r:gz") as t:
        seen=set();total=0
        for m in t:
            require(safe_name(m.name) and m.name not in seen and (m.isfile() or m.isdir()),"unsafe artifact member")
            seen.add(m.name);total+=m.size
            require(total<LIMIT and len(seen)<150,"artifact extraction limits")
        t.extractall(dest,filter="data")
    q=json.loads((dest/"qualification.json").read_text())
    require(q["files"]==inventory(dest/"site"),"artifact file digests")
    require(set(paths(dest))=={"qualification.json"}|{"site/"+p for p in q["files"]},"extra artifact members")
    return q
def verify_previous_archive(archive):
    p=POL["previous"]
    require(archive.is_file() and archive.stat().st_size==p["archiveBytes"] and digest(archive)==p["archiveSha256"],"previous qualified artifact digest")
def extract_previous(archive,dest):
    verify_previous_archive(archive)
    q=unpack_bundle(archive,dest,"classic-t01c-r3.tar.gz")
    p=POL["previous"]
    require(all(q[k]==p[k] for k in ["run","attempt","pr","head","base","preview","tree"]),"previous qualification identity")
    game=dest/"site/tyrian"
    rel=json.loads((game/"release.json").read_text())
    require(rel["release"]==p["release"] and rel["cacheVersion"]==p["cacheVersion"] and rel["sourceTree"]==p["tree"] and rel["originalDataIncluded"] is False,"previous release identity")
    require(digest(game/"engine.wasm")==p["wasmSha256"],"previous engine identity")
    for n,h in p["sourceHashes"].items():
        require(digest(game/"source/t01c-r3"/n)==h,"previous source identity")
    return q
def read_bundle(archive,dest):
    q=unpack_bundle(archive,dest,"classic-t01c-r4.tar.gz")
    verify_game(dest/"site"/"tyrian")
    return q
def prepare_rollback(site,dest):
    # Only the exact previously qualified package can replace current runtime.
    # Preserve current and previous source access while old clients may exist.
    verify_game(site/"tyrian")
    require(not dest.exists(),"rollback destination exists")
    with tempfile.TemporaryDirectory() as tmp:
        old=Path(tmp)/"old"
        q=extract_previous(site/"tyrian/archive/t01c-r3.zip",old)
        shutil.copytree(old/"site",dest)
        shutil.copytree(site/"tyrian/source/t01c-r4",dest/"tyrian/source/t01c-r4")
        shutil.copytree(site/"tyrian/archive",dest/"tyrian/archive")
        extra={"tyrian/source/t01c-r4/"+n for n in POL["sourceArchives"]}|{"tyrian/archive/t01c-r3.zip"}
        actual=inventory(dest)
        require(set(actual)==set(q["files"])|extra,"rollback exact inventory")
        require(all(actual[k]==v for k,v in q["files"].items()),"rollback exact previous bytes")
        current=inventory(site)
        require(all(actual[k]==current[k] for k in extra),"rollback corresponding source retention")
    verify_http_sources(dest)
    print("R4 exact R3 rollback payload and both source versions PASS")
def deploy_check(archive,dest,metadata,run,pr,preview,jobs):
    q=read_bundle(archive,dest)
    a,u,p,c,j=[json.loads(Path(x).read_text()) for x in [metadata,run,pr,preview,jobs]]
    repo=os.environ["GITHUB_REPOSITORY"]; current=git("rev-parse","HEAD")
    require(os.environ["GITHUB_REF"]=="refs/heads/main","only main may deploy")
    require(a["name"]=="classic-t01c-r4-site" and a["expired"] is False and a["workflow_run"]["id"]==q["run"] and a["digest"]=="sha256:"+digest(archive),"artifact provenance")
    require(u["id"]==q["run"] and u["run_attempt"]==q["attempt"] and u["event"]=="pull_request" and u["status"]=="completed" and u["conclusion"]=="success" and u["head_sha"]==q["head"] and u["head_repository"]["full_name"]==repo and u["repository"]["full_name"]==repo and u["path"]==".github/workflows/ci.yml","qualified run provenance")
    require(p["number"]==q["pr"] and p["merged"] is True and p["merge_commit_sha"]==current and p["head"]["sha"]==q["head"] and p["head"]["repo"]["full_name"]==repo and p["base"]["ref"]=="main","merged PR provenance")
    require(c["sha"]==q["preview"] and [x["sha"] for x in c["parents"]]==[q["base"],q["head"]] and c["tree"]["sha"]==q["tree"]==git("rev-parse","HEAD^{tree}"),"tested tree mismatch")
    require(j["total_count"]==2 and len(j["jobs"])==2 and all(x["conclusion"]=="success" for x in j["jobs"]) and {x["name"] for x in j["jobs"]}=={"Lab boundary, unit and Chromium smoke","T01A pinned engine build and synthetic browser integration"},"required jobs")
    require(q["repository"]==repo,"candidate repository")
    require(json.loads((dest/"site/tyrian/release.json").read_text())["sourceTree"]==q["tree"],"release source tree")
    print("R4 guarded deployment admission PASS",q["run"],q["attempt"],q["tree"],current)
if __name__=="__main__":
    if sys.argv[1]=="assemble": assemble(Path(sys.argv[2]),Path(sys.argv[3]),Path(sys.argv[4]))
    elif sys.argv[1]=="previous": extract_previous(Path(sys.argv[2]),Path(sys.argv[3]))
    elif sys.argv[1]=="prepare-rollback": prepare_rollback(Path(sys.argv[2]),Path(sys.argv[3]))
    elif sys.argv[1]=="deploy-check": deploy_check(Path(sys.argv[2]),Path(sys.argv[3]),*sys.argv[4:])
    elif sys.argv[1]=="verify-game": verify_game(Path(sys.argv[2]))
    else: raise SystemExit("unknown command")
