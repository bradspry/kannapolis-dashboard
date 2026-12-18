"""No network or real builders: exercise the same registry used by the refresh CLI."""
import io
import runpy
import sys
import unittest
from contextlib import redirect_stderr
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

ETL = Path(__file__).resolve().parents[1] / "etl"


class RefreshStepsTest(unittest.TestCase):
    def setUp(self):
        self.ran = []
        self.logs = []
        self.errors = io.StringIO()

    def dispatch(self, names, available, **overrides):
        # None models an unavailable module. Never load a real harvester, even
        # if this file is run after another test imported the entire registry.
        modules = {p.stem: None for p in ETL.glob("build_*.py")}
        modules["common"] = SimpleNamespace(log=self.logs.append)
        for name in available:
            modules["build_" + name] = SimpleNamespace(main=lambda n=name: self.ran.append(n))
        modules.update(overrides)
        with patch.dict(sys.modules, modules), redirect_stderr(self.errors):
            runner = runpy.run_path(str(ETL / "run_all.py"))
            return runner["main"](names)

    def test_unavailable_unselected_builder_does_not_block_news(self):
        self.assertEqual(self.dispatch(["news"], ["news"], build_baseball=None), 0)
        self.assertEqual(self.ran, ["news"])
        self.assertEqual(self.errors.getvalue(), "")

    def test_failed_import_is_a_step_failure_and_later_steps_continue(self):
        names = "meetings notices news compass alerts frontpage sky".split()
        available = ["meetings", "notices", "alerts", "news", "sky", "frontpage"]
        self.assertEqual(self.dispatch(names, available, build_compass=None), 1)
        self.assertEqual(self.ran, available)
        self.assertIn("build_compass", self.errors.getvalue())
        self.assertIn("failed steps: compass", self.logs)

    def test_aliases_follow_registry_order_and_run_once(self):
        available = ["school_districts", "legislative_map"]
        self.assertEqual(self.dispatch(["legmap", "districts", "legmap"], available), 0)
        self.assertEqual(self.ran, available)

    def test_step_exit_does_not_stop_siblings(self):
        def stop():
            raise SystemExit(2)

        self.assertEqual(self.dispatch(["news", "sky"], ["sky"], build_news=SimpleNamespace(main=stop)), 1)
        self.assertEqual(self.ran, ["sky"])
        self.assertIn("failed steps: news", self.logs)

    def test_operator_interrupt_is_not_a_step_failure(self):
        def stop():
            raise KeyboardInterrupt

        with self.assertRaises(KeyboardInterrupt):
            self.dispatch(["news", "sky"], ["sky"], build_news=SimpleNamespace(main=stop))
        self.assertEqual(self.ran, [])


if __name__ == "__main__":
    unittest.main()
