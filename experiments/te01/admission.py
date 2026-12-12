# SPDX-License-Identifier: GPL-2.0-or-later
"""Pin preflight proof to the actual PR merge tree and successful run."""
import json,sys,os,subprocess,re,hashlib,zipfile
from pathlib import Path
ROOT=Path(__file__).resolve().parent
P=json.loads((ROOT/"delivery-policy.json").read_text())
def require(ok,msg):
    if not ok: raise ValueError(msg)
def read(p):return json.loads(Path(p).read_text())
def git(*a):return subprocess.check_output(["git",*a],text=True).strip()
def sha(p):return hashlib.sha256(Path(p).read_bytes()).hexdigest()
def record(proof,out):
    event=read(os.environ["GITHUB_EVENT_PATH"]);pr=event["pull_request"]
    require(pr["head"]["repo"]["full_name"]==P["repository"] and pr["base"]["ref"]=="main","local PR only")
    q={"schema":1,"repository":P["repository"],"run":int(os.environ["GITHUB_RUN_ID"]),"attempt":int(os.environ["GITHUB_RUN_ATTEMPT"]),"pr":pr["number"],"head":pr["head"]["sha"],"base":pr["base"]["sha"],"preview":git("rev-parse","HEAD"),"tree":git("rev-parse","HEAD^{tree}"),"proofSHA256":sha(proof)}
    require([l.split()[1] for l in git("cat-file","-p","HEAD").splitlines() if l.startswith("parent ")]==[q["base"],q["head"]],"preview parents")
    out.mkdir()
    (out/"admission.json").write_text(json.dumps(q,sort_keys=True,indent=2)+"\n")
    (out/"proof.json").write_bytes(Path(proof).read_bytes())
def extract(archive,dest):
    require(Path(archive).stat().st_size<200000,"proof zip size")
    dest.mkdir()
    with zipfile.ZipFile(archive) as z:
        a=z.infolist();require(len(a)==2 and {x.filename for x in a}=={"admission.json","proof.json"} and sum(x.file_size for x in a)<200000,"proof contents")
        for x in a:(dest/x.filename).write_bytes(z.read(x))
    q=read(dest/"admission.json")
    require(q["repository"]==P["repository"] and q["schema"]==1 and type(q["pr"]) is int and type(q["attempt"]) is int and type(q["run"]) is int,"proof identity")
    require(all(re.fullmatch("[a-f0-9]{40}",q[k]) for k in ["head","base","preview","tree"]) and sha(dest/"proof.json")==q["proofSHA256"],"proof hash")
def check(folder,archive,metadata,run,pr,preview,jobs,proof):
    folder=Path(folder);q=read(folder/"admission.json");a,u,p,c,j=map(read,[metadata,run,pr,preview,jobs])
    require(os.environ["GITHUB_REF"]=="refs/heads/main" and git("rev-parse","HEAD:experiments/t01")==P["classicTree"],"main or Classic tree")
    require(a["name"]=="te01-e1.3-r1-u1-publication-proof" and not a["expired"] and a["workflow_run"]["id"]==q["run"] and a["digest"]=="sha256:"+sha(archive),"proof artifact provenance")
    require(u["id"]==q["run"] and u["run_attempt"]==q["attempt"] and u["event"]=="pull_request" and u["status"]=="completed" and u["conclusion"]=="success" and u["head_sha"]==q["head"] and u["head_repository"]["full_name"]==P["repository"] and u["repository"]["full_name"]==P["repository"] and u["path"]==".github/workflows/ci.yml","qualified publication run")
    require(p["number"]==q["pr"] and p["merged"] is True and p["merge_commit_sha"]==git("rev-parse","HEAD") and p["head"]["sha"]==q["head"] and p["head"]["repo"]["full_name"]==P["repository"] and p["base"]["ref"]=="main","merged publication PR")
    require(c["sha"]==q["preview"] and [x["sha"] for x in c["parents"]]==[q["base"],q["head"]] and c["tree"]["sha"]==q["tree"]==git("rev-parse","HEAD^{tree}"),"tested publication tree")
    names={"Lab boundary, unit and Chromium smoke","T01A pinned engine build and synthetic browser integration","TE01 E1 isolated Enhanced cockpit and source gate"}
    require(j["total_count"]==3 and len(j["jobs"])==3 and {x["name"] for x in j["jobs"]}==names and all(x["conclusion"]=="success" for x in j["jobs"]),"required jobs")
    e=next(x for x in j["jobs"] if x["name"]=="TE01 E1 isolated Enhanced cockpit and source gate")
    require(any(s["name"]=="Qualify compact publication from exact E1.3-R1-U1 and R4 artifacts" and s["conclusion"]=="success" for s in e["steps"]) and any(s["name"]=="Retain compact publication proof" and s["conclusion"]=="success" for s in e["steps"]),"publication step missing")
    require(Path(proof).read_bytes()==(folder/"proof.json").read_bytes(),"prepared site differs from qualified proof")
    print("TE01 guarded exact compact publication admission PASS",q["run"],q["attempt"],q["tree"],q["proofSHA256"])
if __name__=="__main__":
    if sys.argv[1]=="record":record(Path(sys.argv[2]),Path(sys.argv[3]))
    elif sys.argv[1]=="extract":extract(Path(sys.argv[2]),Path(sys.argv[3]))
    elif sys.argv[1]=="check":check(*sys.argv[2:])
    else:raise SystemExit("unknown command")
