# SPDX-License-Identifier: GPL-2.0-or-later
import importlib.util,tempfile,tarfile,io,json,unittest
from pathlib import Path
p=Path(__file__).resolve().parents[1]/"experiments/te01/delivery.py"
spec=importlib.util.spec_from_file_location("delivery",p);m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
class Boundary(unittest.TestCase):
 def test_unsafe(self):
    for n in ["../secret","/tmp/x","root/../escape","a\\b"]:self.assertFalse(m.safe(n))
 def test_changed_runtime_source_refused(self):
    with tempfile.TemporaryDirectory() as td:
        p=Path(td)
        for i,b in enumerate([b"a",b"b"]):
            rows={"runtime-source/src.c":b,"runtime-source/runtime-inventory.json":json.dumps({"src.c":m.sha(b)}).encode()}
            m.write_tar(rows,p/str(i),"gz")
        with self.assertRaisesRegex(ValueError,"contents differ"):m.shared_source(p/"0",p/"1")
 def test_identical_source_even_with_different_compression(self):
    with tempfile.TemporaryDirectory() as td:
        p=Path(td);b=b"a";rows={"runtime-source/src.c":b,"runtime-source/runtime-inventory.json":json.dumps({"src.c":m.sha(b)}).encode()}
        m.write_tar(rows,p/"old","gz");m.write_tar(rows,p/"new","xz")
        self.assertEqual(m.shared_source(p/"old",p/"new")[0],1)
 def test_deterministic_tar(self):
    with tempfile.TemporaryDirectory() as td:
        p=Path(td);rows={"source-kit/a.c":b"abc","source-kit/rebuild.sh":b"echo x"}
        for mode in ["gz","xz"]:
            m.write_tar(rows,p/"one",mode);m.write_tar(rows,p/"two",mode);self.assertEqual(m.digest(p/"one"),m.digest(p/"two"));self.assertEqual(m.source_members(p/"one","source-kit"),rows)
 def test_wrong_qualified_artifact(self):
    with tempfile.TemporaryDirectory() as td:
        p=Path(td)/"bad.zip";p.write_bytes(b"bad")
        with self.assertRaisesRegex(ValueError,"qualified artifact digest"):m.archive_check(p,m.P["classic"])
 def test_previous_digest_and_versioned_source_url(self):
    with tempfile.TemporaryDirectory() as td:
        p=Path(td)/"bad.tar.gz";p.write_bytes(b"bad")
        with self.assertRaisesRegex(ValueError,"qualified artifact digest"):m.unpack_previous(p,Path(td)/"out")
    self.assertTrue(m.source_url().endswith("/classic-tyrian-enhanced-e1.3-r1-u1/te01-e1.3-r1-u1-engine-source.tar.xz"))
 def test_previous_direct_source_metadata_and_bytes(self):
    from unittest.mock import patch
    with tempfile.TemporaryDirectory() as td:
        root=Path(td);(root/"sources").mkdir()
        data=b"previous exact corresponding source";name="old.tar.xz"
        (root/"sources"/name).write_bytes(data)
        previous={**m.P["previous"],"sourceAsset":name,"sourceBytes":len(data),"sourceSha256":m.sha(data)}
        with patch.dict(m.P,{"previous":previous}):
            meta={"url":m.source_url("previous"),"bytes":len(data),"sha256":m.sha(data),"pairedPath":"sources/"+name}
            m.verify_previous_source(root,{"engineSource":meta})
            with self.assertRaisesRegex(ValueError,"metadata"):
                m.verify_previous_source(root,{"engineSource":{**meta,"url":"https://example.invalid"}})
            (root/"sources"/name).write_bytes(b"X"*len(data))
            with self.assertRaisesRegex(ValueError,"source hash"):
                m.verify_previous_source(root,{"engineSource":meta})
if __name__=="__main__":unittest.main()
