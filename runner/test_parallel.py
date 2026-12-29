from pathlib import Path
from tempfile import TemporaryDirectory
from unittest import TestCase

from parallel import materialize, merge, LANES


class ParallelAssemblyTest(TestCase):
    def test_merge_deduplicates_identical_outputs(self):
        root = Path(__file__).resolve().parent / "developer"
        lanes = [materialize(root, owner) for owner in LANES]
        with TemporaryDirectory() as directory:
            target = Path(directory)
            merge(target, lanes + lanes)
            self.assertEqual((target/"web.jsx").read_bytes(), (root/"web.jsx").read_bytes())

    def test_conflict_or_unauthorized_output_stops_merge_before_write(self):
        with TemporaryDirectory() as directory:
            target = Path(directory)
            with self.assertRaisesRegex(ValueError,"Merge conflict"):
                merge(target,[("React",{"web.jsx":b"old"}),("React",{"web.jsx":b"new"})])
            with self.assertRaisesRegex(ValueError,"Protected path"):
                merge(target,[("API",{"browser.cjs":b"change"})])
            self.assertFalse(any(target.iterdir()))
