import json
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest import TestCase
from unittest.mock import patch

from workspace import generate, git, identifier
from review import scan, sign, verify
from stage import stage


class RunnerTest(TestCase):
    def setUp(self):
        self.temp = TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.path = Path(self.temp.name)
        self.job = dict(run="example",project="team",name="Demo",attempt=0,
                        stories=[dict(id="US-1",title="Demo",criteria=["Move a card"])])

    def test_snapshot_repair_and_locked_qa(self):
        self.job["fields"] = dict(accent="javascript:alert()",descriptionLabel="Owner")
        first = generate(self.job,self.path/"source0")
        self.assertEqual(generate(self.job,self.path/"source0"),first)
        src = self.path/"source0/src"
        self.assertTrue(all(scan(git(src,"archive",first["commit"]))[0].values()))
        self.assertNotIn("accent",json.loads((src/"project.json").read_text())["fields"])
        self.job["attempt"] = 1
        second = generate(self.job,self.path/"source1")
        self.assertNotEqual(first["commit"],second["commit"])
        self.assertEqual(first["qa"],second["qa"])
        changed = git(self.path/"source1/src","diff","--name-only",first["commit"],second["commit"])
        self.assertEqual(changed,b"project.json\n")

    def test_rejects_path_input_and_unknown_fields(self):
        for name in ["../../etc","../","", "-f", "x/y"]:
            with self.assertRaises(ValueError):
                identifier(name)
        self.job["fields"] = {"../pom.xml":"test"}
        with self.assertRaises(ValueError):
            generate(self.job,self.path/"source0")

    def test_rejects_changes_to_approved_dependencies_and_unsafe_code(self):
        generate(self.job,self.path/"source0")
        src = self.path/"source0/src"
        (src/"pom.xml").write_text("<project/>")
        (src/"web.jsx").write_text("eval('foo'); const key='sk-'")
        (src/"data").write_text("password=" + "test" * 8)
        git(src,"add","--all")
        git(src,"commit","-q","-m","unsafe")
        checks, findings = scan(git(src,"archive","HEAD"))
        self.assertFalse(any(checks.values()))
        self.assertEqual(len(findings),3)

    def test_refuses_changed_release_and_retains_last_good(self):
        source = dict(run="r1",project="demo",commit="a",digest="sha256:1")
        with (patch("review.STORE",self.path),patch("stage.STORE",self.path),
              patch("stage.ensure_running"),patch("stage.docker"),
              patch("stage.smoke",side_effect=[True,False])):
            sign(self.path,source)
            with self.assertRaises(ValueError):
                verify(self.path,dict(source,commit="b"))
            self.assertTrue(stage(source,self.path)["healthy"])
            candidate = dict(source,run="r2",digest="sha256:2")
            sign(self.path,candidate)
            failure = stage(candidate,self.path)
            self.assertFalse(failure["healthy"])
            self.assertEqual(failure["url"],"")
            self.assertEqual(failure["rollback"],source["digest"])
            self.assertEqual(json.loads((self.path/"projects/demo/healthy.json").read_text()),source)
