# SPDX-License-Identifier: GPL-2.0-or-later
import importlib.util,tempfile,tarfile,io,unittest
from pathlib import Path
p=Path(__file__).resolve().parents[1]/"experiments/t01/release.py"
spec=importlib.util.spec_from_file_location("release",p)
m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
class Boundary(unittest.TestCase):
 def test_traversal(self):
    for n in ["../secret","/tmp/file","root/../escape","root\\other"]:
        self.assertFalse(m.safe_name(n))
    self.assertTrue(m.safe_name("source-kit/engine/src/config.c"))
 def test_source_forbidden_members(self):
    for name in ["source-kit/data/tyrian1.lvl","source-kit/a.wasm","source-kit/../secret","source-kit/shell/script.py"]:
        with tempfile.TemporaryDirectory() as td:
            p=Path(td)/"test.tar.gz"
            b=b"\0" if name.endswith(".py") else b"fake"
            with tarfile.open(p,"w:gz") as t:
                a=tarfile.TarInfo(name);a.size=len(b);t.addfile(a,io.BytesIO(b))
            with self.assertRaises(ValueError): m.source_members(p,"source-kit")
 def test_unreviewed_game_file(self):
    with tempfile.TemporaryDirectory() as td:
        p=Path(td);(p/"tyrian1.lvl").write_bytes(b"fake")
        with self.assertRaisesRegex(ValueError,"inventory mismatch"): m.verify_game(p)
 def test_source_manifest_and_missing_sources(self):
    with tempfile.TemporaryDirectory() as td:
        p=Path(td)
        for root,n in [("source-kit","engine-source.tar.gz"),("runtime-source","runtime-source.tar.gz")]:
            with tarfile.open(p/n,"w:gz") as t:
                a=tarfile.TarInfo(root+"/README");a.size=1;t.addfile(a,io.BytesIO(b"x"))
        with self.assertRaisesRegex(ValueError,"missing corresponding source"): m.verify_sources(p)
 def test_previous_artifact_rejects_unqualified_bytes(self):
    with tempfile.TemporaryDirectory() as td:
        p=Path(td)/"fake.zip";p.write_bytes(b"not the approved previous artifact")
        with self.assertRaisesRegex(ValueError,"previous qualified artifact digest"): m.verify_previous_archive(p)
if __name__=="__main__":unittest.main()
