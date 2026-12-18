"""Dispatched workflow inputs (Refresh data's steps, Refresh jobs' employers) reach the scripts as words, never as shell. Offline."""
import json
import os
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "etl"))
import run_all  # noqa: E402


def run_script(lines: list[str], i: int) -> str:
    """The script of the run: key on line i, as the runner's bash would get it (no YAML library needed)."""
    key = len(lines[i]) - len(lines[i].lstrip(" -"))
    value = lines[i].strip().removeprefix("- ")[len("run:"):].strip()
    if value != "|":
        return value + "\n"
    body = []
    for more in lines[i + 1:]:
        if more.strip() and len(more) - len(more.lstrip()) <= key:
            break
        body.append(more[key + 2:])
    return "\n".join(body).rstrip() + "\n"


def step_script(workflow: str, name: str) -> str:
    lines = (ROOT / ".github" / "workflows" / workflow).read_text().splitlines()
    start = next(i for i, line in enumerate(lines) if line.strip() == f"- name: {name}")
    keys = len(lines[start]) - len(lines[start].lstrip(" -"))
    for i in range(start + 1, len(lines)):
        if lines[i].strip() and len(lines[i]) - len(lines[i].lstrip()) < keys:
            break
        if lines[i][keys:].startswith("run:"):
            return run_script(lines, i)
    raise AssertionError(f"{workflow}: no run: in step {name!r}")


class WorkflowInputsTest(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.dir = Path(tmp.name)
        stub = self.dir / "bin"
        stub.mkdir()
        (stub / "python").write_text('#!/bin/sh\nexec "$REAL_PYTHON" -c \'import json, sys; json.dump(sys.argv[1:], open("argv.json", "w"))\' "$@"\n')
        (stub / "python").chmod(0o755)
        self.env = {"PATH": f"{stub}{os.pathsep}{os.environ['PATH']}", "REAL_PYTHON": sys.executable}

    def run_step(self, workflow, name, **env):
        script = step_script(workflow, name)
        (self.dir / "argv.json").unlink(missing_ok=True)
        r = subprocess.run(["bash", "--noprofile", "--norc", "-eo", "pipefail", "-c", script], cwd=self.dir, env={**self.env, **env}, capture_output=True, text=True)
        argv = json.loads((self.dir / "argv.json").read_text()) if (self.dir / "argv.json").exists() else None
        return r.returncode, argv

    def test_steps_are_split_into_words(self):
        self.assertEqual(self.run_step("refresh-data.yml", "Run ETL", STEPS="news sky"), (0, ["etl/run_all.py", "news", "sky"]))
        self.assertEqual(self.run_step("refresh-data.yml", "Run ETL", STEPS=""), (0, ["etl/run_all.py"]))

    def test_employers_and_the_daily_flag(self):
        self.assertEqual(self.run_step("refresh-jobs.yml", "Harvest openings", EMPLOYERS="kcs atrium"), (0, ["etl/build_jobs.py", "kcs", "atrium"]))
        self.assertEqual(self.run_step("refresh-jobs.yml", "Harvest openings", EMPLOYERS="--daily"), (0, ["etl/build_jobs.py", "--daily"]))

    def test_shell_in_an_input_never_runs(self):
        for workflow, name, var in (("refresh-data.yml", "Run ETL", "STEPS"), ("refresh-jobs.yml", "Harvest openings", "EMPLOYERS")):
            for value in ("news; touch pwned", "$(touch pwned)", "`touch pwned`", "news && touch pwned", "*"):
                with self.subTest(workflow=workflow, value=value):
                    code, argv = self.run_step(workflow, name, **{var: value})
                    self.assertNotEqual(code, 0)
                    self.assertIsNone(argv)
                    self.assertFalse((self.dir / "pwned").exists())

    def test_no_input_is_pasted_into_a_script(self):
        for path in sorted((ROOT / ".github" / "workflows").glob("*.yml")):
            lines = path.read_text().splitlines()
            for i, line in enumerate(lines):
                if line.strip().removeprefix("- ").startswith("run:"):
                    with self.subTest(workflow=path.name, line=i + 1):
                        self.assertNotRegex(run_script(lines, i), r"\$\{\{[^}]*inputs\.")


class UnknownStepTest(unittest.TestCase):
    def test_a_misspelled_step_fails_instead_of_running_nothing(self):
        ran = []
        steps = [("news", lambda: ran.append("news")), ("sky", lambda: ran.append("sky"))]
        with patch.object(run_all, "STEPS", steps), patch.object(run_all, "log"):
            self.assertEqual(run_all.main(["nwes", "sky"]), 1)
            self.assertEqual(ran, ["sky"])
            ran.clear()
            self.assertEqual(run_all.main(["news"]), 0)
            self.assertEqual(ran, ["news"])


if __name__ == "__main__":
    unittest.main()
