"""write_json replaces a data file in one step: a run killed or out of disk mid-write leaves the last good file, not a
truncated one that would stop every deploy (build_site parses every file). Offline."""
import contextlib
import io
import json
import pathlib
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "etl"))
import common  # noqa: E402

real_write_text = pathlib.Path.write_text


def disk_full(self, text, *a, **k):  # writes the first few bytes, then the disk fills up
    real_write_text(self, text[:12])
    raise OSError(28, "No space left on device")


class WriteJsonAtomicTest(unittest.TestCase):
    def setUp(self):
        self.root = Path(tempfile.mkdtemp())
        self.out = self.root / "data" / "generated"
        stack = contextlib.ExitStack()
        self.addCleanup(stack.close)
        stack.enter_context(mock.patch.object(common, "ROOT", self.root))
        stack.enter_context(mock.patch.object(common, "OUT", self.out))
        stack.enter_context(contextlib.redirect_stderr(io.StringIO()))

    def test_writes_the_file(self):
        common.write_json("library.json", {"events": [1, 2]})
        self.assertEqual(json.loads((self.out / "library.json").read_text())["events"], [1, 2])
        self.assertEqual([p.name for p in self.out.iterdir()], ["library.json"])

    def test_a_failed_write_keeps_the_last_good_file(self):
        common.write_json("library.json", {"events": [1, 2]})
        with mock.patch.object(pathlib.Path, "write_text", disk_full), self.assertRaises(OSError):
            common.write_json("library.json", {"events": list(range(500))})
        self.assertEqual(json.loads((self.out / "library.json").read_text())["events"], [1, 2])


if __name__ == "__main__":
    unittest.main()
