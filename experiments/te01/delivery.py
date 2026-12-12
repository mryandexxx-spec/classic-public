#!/usr/bin/env python3
# SPDX-License-Identifier: GPL-2.0-or-later
"""Repackage exact qualified binaries; never execute downloaded payload code."""
import gzip,hashlib,io,json,os,re,shutil,sys,tarfile,zipfile,threading,urllib.request,urllib.error,subprocess
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from pathlib import Path,PurePosixPath
HERE=Path(__file__).resolve().parent
P=json.loads((HERE/"delivery-policy.json").read_text())
LIMIT=P["limit"]
def require(ok,msg):
    if not ok: raise ValueError(msg)
def sha(b):return hashlib.sha256(b).hexdigest()
def digest(p):return sha(p.read_bytes())
def write_json(p,x):p.write_text(json.dumps(x,ensure_ascii=False,sort_keys=True,indent=2)+"\n")
def paths(root):
    out={}
    for p in sorted(root.rglob("*")):
        require(not p.is_symlink(),"symlink "+str(p))
        if p.is_file():out[p.relative_to(root).as_posix()]=p
        else:require(p.is_dir(),"nonregular path")
    return out
def inventory(root):return {n:{"bytes":p.stat().st_size,"sha256":digest(p)} for n,p in paths(root).items()}
def safe(name):
    p=PurePosixPath(name)
    return bool(name) and not p.is_absolute() and ".." not in p.parts and "\\" not in name and not any(ord(c)<32 for c in name)
def archive_check(file,p):
    require(file.is_file() and file.stat().st_size==p["archiveBytes"] and digest(file)==p["sha256"],"qualified artifact digest")
def unpack(file,dest,p):
    archive_check(file,p);require(not dest.exists(),"destination exists");dest.mkdir(parents=True)
    with zipfile.ZipFile(file) as z:
        a=z.infolist();require(len(a)==1 and a[0].filename==p["zipMember"] and a[0].file_size<LIMIT,"artifact ZIP inventory")
        data=z.read(a[0])
    with tarfile.open(fileobj=io.BytesIO(data),mode="r:gz") as t:
        seen=set();total=0
        for m in t:
            require(safe(m.name) and (m.isfile() or m.isdir()),"unsafe artifact member")
            n=PurePosixPath(m.name).as_posix()
            require(n not in seen,"duplicate artifact member");seen.add(n);total+=m.size
            require(total<LIMIT and len(seen)<150,"artifact extraction limits")
            if m.isfile():
                path=dest/n;path.parent.mkdir(parents=True,exist_ok=True)
                path.write_bytes(t.extractfile(m).read())
    return dest
def unpack_previous(file,dest):
    archive_check(file,P["previous"])
    require(not dest.exists(),"previous destination exists")
    dest.mkdir(parents=True)
    total=0;seen=set()
    with tarfile.open(file,"r:gz") as t:
        for m in t:
            require(safe(m.name) and m.isfile(),"unsafe previous member")
            n=PurePosixPath(m.name).as_posix()
            require(n not in seen and (n.startswith("tyrian-enhanced/") or n=="tyrian/source/t01c-r4/runtime-source.tar.gz" or n=="sources/"+P["previous"]["sourceAsset"]),"previous archive inventory")
            seen.add(n);total+=m.size
            require(total<LIMIT and len(seen)<150,"previous archive limits")
            path=dest/n;path.parent.mkdir(parents=True,exist_ok=True)
            path.write_bytes(t.extractfile(m).read())
    game=dest/"tyrian-enhanced"
    r,m=verify_game(game,"enhanced",P["previous"]["tree"])
    require(r["release"]==P["previous"]["release"] and m["version"]==P["previous"]["cacheVersion"],"previous release identity")
    verify_previous_source(dest,r)
    return game
def source_url(kind="enhanced"):
    p=P[kind]
    return "https://github.com/"+P["repository"]+"/releases/download/"+p["tag"]+"/"+p["sourceAsset"]
def verify_previous_source(dest,release):
    p=P["previous"]
    member="sources/"+p["sourceAsset"]
    expected={"url":source_url("previous"),"bytes":p["sourceBytes"],"sha256":p["sourceSha256"],"pairedPath":member}
    require(release.get("engineSource")==expected,"previous corresponding source metadata")
    source=dest/member
    require(source.is_file() and source.stat().st_size==p["sourceBytes"] and digest(source)==p["sourceSha256"],"previous corresponding source hash")
def verify_game(game,edition,tree):
    r=json.loads((game/"release.json").read_text());m=json.loads((game/"package.json").read_text())
    require(r["sourceTree"]==tree and r["originalDataIncluded"] is False and m["originalDataIncluded"] is False and m["edition"]==edition and m["id"]=="tyrian21" and r["cacheVersion"]==m["version"],"game identity")
    require(r["files"]=={k:v for k,v in inventory(game).items() if k!="release.json"},"exact game inventory")
    for row in m["files"]:
        n=row["name"];require(safe(n) and "/" not in n,"runtime file name")
        require((game/n).stat().st_size==row["size"] and digest(game/n)==row["sha256"],"runtime hash "+n)
    require((game/"engine.wasm").read_bytes()[:4]==b"\0asm","WASM magic")
    return r,m
def source_members(file,root):
    rows={};total=0
    with tarfile.open(file,"r:*") as t:
        for m in t:
            require(safe(m.name) and PurePosixPath(m.name).parts[0]==root,"unsafe source member")
            if m.isdir():continue
            require(m.isfile() and m.name not in rows,"source member type/duplicate")
            total+=m.size;require(total<=160_000_000 and len(rows)<40000 and m.size<=16_000_000,"source archive limits")
            require(not re.search(r"\.(?:wasm|exe|dll|so|a|o|zip|lvl|snd|shp|mus|sav)$",m.name,re.I),"binary/original-data source member")
            b=t.extractfile(m).read();require(b"\0" not in b,"nontext source")
            rows[m.name]=b
    return rows
def shared_source(old,new):
    a=source_members(old,"runtime-source");b=source_members(new,"runtime-source")
    require(a.keys()==b.keys(),"runtime source paths differ")
    require(all(a[n]==b[n] for n in a),"runtime source contents differ")
    inv=json.loads(a["runtime-source/runtime-inventory.json"])
    require(set(inv)=={n.removeprefix("runtime-source/") for n in a if n!="runtime-source/runtime-inventory.json"},"runtime source inventory")
    require(all(sha(a["runtime-source/"+n])==h for n,h in inv.items()),"runtime source hashes")
    return len(inv),sha(json.dumps(inv,sort_keys=True,separators=(",",":")).encode())
def write_tar(rows,target,mode):
    # Deterministic output, no links, no user-specific file metadata.
    if mode=="xz":
        with tarfile.open(target,"w:xz",preset=6,format=tarfile.PAX_FORMAT) as t:
            for n,b in sorted(rows.items()):
                i=tarfile.TarInfo(n);i.size=len(b);i.mode=0o755 if n.endswith(".sh") else 0o644;i.mtime=0;t.addfile(i,io.BytesIO(b))
    else:
        with target.open("wb") as out,gzip.GzipFile(filename="",fileobj=out,mode="wb",mtime=0,compresslevel=6) as gz,tarfile.open(fileobj=gz,mode="w",format=tarfile.PAX_FORMAT) as t:
            for n,b in sorted(rows.items()):
                i=tarfile.TarInfo(n);i.size=len(b);i.mode=0o644;i.mtime=0;t.addfile(i,io.BytesIO(b))
def compact(game,classic,output,previous,source_asset):
    r,m=verify_game(game,"enhanced",P["enhanced"]["tree"])
    runtime=classic/"source/t01c-r4/runtime-source.tar.gz"
    version_name=P["enhanced"]["release"]
    require(r["release"]==version_name,"Enhanced release identity")
    eroot=game/"source"/version_name
    count,equivalence=shared_source(runtime,eroot/"runtime-source.tar.gz")
    print("TE01 identical corresponding runtime source members PASS",count,equivalence)
    # Copy only the exact runtime file inventory. No runtime source archives
    # are auto-installed or duplicated. Shared archive remains at old URL.
    output.mkdir()
    for n in [x["name"] for x in m["files"]]+["package.json"]:shutil.copy2(game/n,output/n)
    rows=source_members(eroot/"engine-source.tar.gz","source-kit")
    original_rows=dict(rows)
    require(rows["source-kit/shell/sources.html"]==(game/"sources.html").read_bytes(),"old source page mismatch")
    page=(game/"sources.html").read_text()
    old="source/"+version_name+"/engine-source.tar.gz";new=source_url()
    runtime_link="source/"+version_name+"/runtime-source.tar.gz"
    shared="../tyrian/source/t01c-r4/runtime-source.tar.gz"
    require(page.count(old)==1 and page.count(runtime_link)==1,"source link anchors")
    page=page.replace(old,new).replace(runtime_link,shared)
    page=page.replace("</body>","<p>Исходники движка доступны в версионном GitHub Release; исходники зависимостей совпадают с Classic R4 по каждому файлу. Оба архива доступны бесплатно. В полном парном архиве исходники движка находятся в каталоге sources/. Контрольные суммы — в составе выпуска.</p><p><a href=\""+source_url("previous")+"\">Исходники предыдущей версии E1.3-R1</a></p><p><a href=\"https://github.com/mryandexxx-spec/classic-public/releases/download/classic-tyrian-enhanced-e1.3/te01-e1.3-engine-source.tar.xz\">Исходники E1.3</a></p><p><a href=\"https://github.com/mryandexxx-spec/classic-public/releases/download/classic-tyrian-enhanced-e1.1/te01-e1.1-engine-source.tar.xz\">Исходники E1.1</a></p></body>")
    (output/"sources.html").write_text(page)
    rows["source-kit/shell/sources.html"]=(output/"sources.html").read_bytes()
    rows["source-kit/BUILDING.md"]=rows["source-kit/BUILDING.md"].replace(b"Extract engine-source.tar.gz and runtime-source.tar.gz side by side.",b"Extract engine-source.tar.xz (or engine-source.tar.gz) and the shared runtime-source.tar.gz side by side. The entire runtime snapshot is byte-identical by member to the Enhanced qualification snapshot.")
    rows["source-kit/shell/delivery.py"]=Path(__file__).read_bytes()
    rows["source-kit/shell/delivery-policy.json"]=(HERE/"delivery-policy.json").read_bytes()
    # Keep the old exact E1 URL; publish the new corresponding source directly as a versioned Release asset.
    legacy="source/te01-e1/engine-source.tar.xz"
    (output/legacy).parent.mkdir(parents=True)
    shutil.copy2(previous/legacy,output/legacy)
    require(digest(output/legacy)==digest(previous/legacy),"legacy source changed")
    write_tar(rows,source_asset,"xz")
    check=source_members(source_asset,"source-kit")
    require(check==rows,"repacked source archive")
    changed={n for n in original_rows if original_rows[n]!=check[n]}
    require(changed=={"source-kit/shell/sources.html","source-kit/BUILDING.md"},"unexpected source change")
    # Same package recipe as exact source kit. Do not execute it from the
    # artifact: regenerate hashes and SW using verified template text.
    names=[x["name"] for x in m["files"] if x["name"]!="game-sw.js"]
    items=[{"name":n,"size":(output/n).stat().st_size,"sha256":digest(output/n)} for n in names]
    version=sha(json.dumps(items,sort_keys=True,separators=(",",":")).encode())[:24]
    template=rows["source-kit/shell/game-sw.template.js"].decode()
    require(template.count("__VERSION__")==1 and template.count("__FILES__")==1,"worker template")
    (output/"game-sw.js").write_text(template.replace("__VERSION__",version).replace("__FILES__",json.dumps(items,separators=(",",":"))))
    manifest={**m,"version":version,"files":items+[{"name":"game-sw.js","size":(output/"game-sw.js").stat().st_size,"sha256":digest(output/"game-sw.js")}]}
    (output/"package.json").write_text(json.dumps(manifest,indent=2)+"\n")
    for n in names:
        if n=="sources.html":continue
        require(digest(output/n)==digest(game/n),"qualified runtime changed "+n)
    # Every first-party runtime source file still corresponds to served bytes.
    for n in names:
        if n in ("engine.js","engine.wasm","COPYING","LGPL-2.1.txt"):continue
        require(check["source-kit/shell/"+n]==(output/n).read_bytes(),"corresponding shell "+n)
    require(check["source-kit/engine/COPYING"]==(output/"COPYING").read_bytes() and check["source-kit/shell/licenses/LGPL-2.1.txt"]==(output/"LGPL-2.1.txt").read_bytes(),"license mismatch")
    rel={**r,"cacheVersion":version,"qualifiedCacheVersion":m["version"],"files":inventory(output),"engineSource":{"url":source_url(),"bytes":source_asset.stat().st_size,"sha256":digest(source_asset),"pairedPath":"sources/"+source_asset.name},"sharedRuntime":{"url":shared,"bytes":runtime.stat().st_size,"sha256":digest(runtime),"memberInventorySHA256":equivalence,"members":count,"qualifiedArchiveSHA256":digest(eroot/"runtime-source.tar.gz")}}
    write_json(output/"release.json",rel)
    print("TE01 compact runtime",version,"engine source xz", source_asset.stat().st_size,"unchanged WASM",digest(output/"engine.wasm"))
    return rel
def verify_http(site):
    class Handler(SimpleHTTPRequestHandler):
        def __init__(self,*a,**kw):super().__init__(*a,directory=str(site),**kw)
        def do_GET(self):
            if not self.path.startswith("/classic-public/"):self.send_error(404);return
            self.path=self.path.removeprefix("/classic-public");super().do_GET()
        def log_message(self,*a):pass
    server=ThreadingHTTPServer(("127.0.0.1",0),Handler)
    thread=threading.Thread(target=server.serve_forever,daemon=True);thread.start()
    base="http://127.0.0.1:"+str(server.server_port)+"/classic-public/"
    try:
        for n in ["index.html","lab/index.html","tyrian/play.html","tyrian/engine.wasm","tyrian/sources.html","tyrian/source/t01c-r3/engine-source.tar.gz","tyrian/source/t01c-r3/runtime-source.tar.gz","tyrian/source/t01c-r4/engine-source.tar.gz","tyrian/source/t01c-r4/runtime-source.tar.gz","tyrian/archive/t01c-r3.zip","tyrian-enhanced/play.html","tyrian-enhanced/engine.wasm","tyrian-enhanced/sources.html","tyrian-enhanced/release.json","tyrian-enhanced/source/te01-e1/engine-source.tar.xz"]:
            with urllib.request.urlopen(base+n,timeout=10) as response:
                require(response.status==200 and sha(response.read())==digest(site/n),"static access "+n)
        for route in ["tyrian","tyrian-enhanced"]:
            try:urllib.request.urlopen(base+route+"/tyrian21.zip",timeout=10);raise ValueError("original data served")
            except urllib.error.HTTPError as error:require(error.code==404,"unexpected original response")
    finally:server.shutdown();server.server_close();thread.join()
    print("TE01 staged both editions and all corresponding source URLs PASS")
def assemble(classic_zip,enhanced_zip,previous_archive,work):
    require(not work.exists(),"output already exists");work.mkdir(parents=True)
    old=unpack(classic_zip,work/"classic",P["classic"])
    new=unpack(enhanced_zip,work/"enhanced",P["enhanced"])
    previous=unpack_previous(previous_archive,work/"previous")
    q=json.loads((old/"qualification.json").read_text());p=P["classic"]
    require(all(q[k]==p[k] for k in ["run","attempt","pr","head","base","preview","tree"]),"Classic qualification identity")
    require(q["files"]==inventory(old/"site"),"Classic site inventory")
    verify_game(old/"site/tyrian","classic",p["tree"])
    site=work/"site";shutil.copytree(old/"site",site)
    require(digest(work/"previous/tyrian/source/t01c-r4/runtime-source.tar.gz")==digest(site/"tyrian/source/t01c-r4/runtime-source.tar.gz"),"previous shared runtime changed")
    source_asset=work/P["enhanced"]["sourceAsset"]
    rel=compact(new,site/"tyrian",site/"tyrian-enhanced",previous,source_asset)
    index=site/"index.html";s=index.read_text();require(s.count("</html>")==1,"launcher anchor")
    index.write_text(s.replace("</html>",'<p><a href="./tyrian-enhanced/play.html">Tyrian Enhanced E1.3-R1-U1 · отдельная редакция</a></p>\n</html>'))
    before=inventory(old/"site");after=inventory(site)
    require(all(after[k]==v for k,v in before.items() if k!="index.html"),"Classic or lab payload changed")
    size=sum(v["bytes"] for v in after.values())
    require(size<LIMIT,"combined site exceeds 25 MB "+str(size))
    verify_http(site)
    # Durable independent Enhanced archive: include exact shared source at its
    # actual relative URL, without nesting a complete Classic release.
    rows={"tyrian-enhanced/"+n:p.read_bytes() for n,p in paths(site/"tyrian-enhanced").items()}
    n="tyrian/source/t01c-r4/runtime-source.tar.gz";rows[n]=(site/n).read_bytes()
    rows["sources/"+source_asset.name]=source_asset.read_bytes()
    paired=work/"te01-e1.3-r1-u1-paired.tar.gz";write_tar(rows,paired,"gz")
    require(paired.stat().st_size<LIMIT,"paired archive size")
    # Check compressed Pages payload size using the same no-links tar/gzip
    # structure. Upload action is separately bounded in the publish workflow.
    packed=work/"site.tar.gz";write_tar({n:p.read_bytes() for n,p in paths(site).items()},packed,"gz")
    require(packed.stat().st_size<LIMIT,"compressed site size")
    proof={"schema":1,"classicInput":P["classic"]["sha256"],"enhancedInput":P["enhanced"]["sha256"],"previousInput":P["previous"]["sha256"],"engineSource":rel["engineSource"],"site":after,"siteBytes":size,"packedBytes":packed.stat().st_size,"siteSHA256":digest(packed),"paired":{"bytes":paired.stat().st_size,"sha256":digest(paired)},"cacheVersion":rel["cacheVersion"],"sharedRuntime":rel["sharedRuntime"]}
    write_json(work/"proof.json",proof)
    print("TE01 compact exact Pages site PASS",size,"bytes, compressed",packed.stat().st_size,"proof",digest(work/"proof.json"),"paired",proof["paired"])
def main():
    if sys.argv[1]=="assemble":assemble(*map(Path,sys.argv[2:6]))
    elif sys.argv[1]=="check-input":archive_check(Path(sys.argv[3]),P[sys.argv[2]])
    else:raise SystemExit("unknown command")
if __name__=="__main__":main()
