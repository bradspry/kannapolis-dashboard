"""The Deploy workflow's incidents-and-site step: a DriveNC failure must not keep the site from publishing (Dec. 11,
2026: an HTTP 502 failed the step, so the upload and the deploy were skipped). Runs the step's own commands the way
GitHub does (bash -eo pipefail), with a stand-in python that only records what it was asked to run. Offline."""
import os
import shutil
import subprocess
import tempfile
import unittest
from pathlib import Path

DEPLOY = Path(__file__).resolve().parents[1] / ".github" / "workflows" / "deploy.yml"
STEP = "- name: Fetch NCDOT incidents (DriveNC) and build the site"


def step_script() -> str:
    """The step's run: commands (inline or a | block), read from deploy.yml without a YAML library."""
    lines = DEPLOY.read_text().splitlines()
    start = next(i for i, l in enumerate(lines) if l.strip() == STEP)
    for i in range(start + 1, len(lines)):
        s = lines[i].strip()
        if s.startswith("- "):
            break
        if s.startswith("run:"):
            value = s[4:].strip()
            if value not in ("|", "|-", ">"):
                return value + "\n"
            indent = len(lines[i]) - len(lines[i].lstrip())
            body = []
            for l in lines[i + 1:]:
                if l.strip() and len(l) - len(l.lstrip()) <= indent:
                    break
                body.append(l.strip())
            return "\n".join(body) + "\n"
    raise AssertionError("no run: in the incidents step")


def ran(calls: list[str], step: str) -> int:
    """Which call ran run_all with this step (fails the test if none did)."""
    return next(i for i, c in enumerate(calls) if c.split()[0] == "etl/run_all.py" and step in c.split()[1:])


@unittest.skipUnless(shutil.which("bash"), "needs bash")
class DeployIsolationTest(unittest.TestCase):
    def run_step(self, failing: set[str]) -> tuple[int, list[str]]:
        with tempfile.TemporaryDirectory() as d:
            calls = Path(d) / "calls.txt"
            shim = Path(d) / "bin" / "python"
            shim.parent.mkdir()
            shim.write_text('#!/bin/sh\necho "$*" >> "$CALLS"\nfor a in "$@"; do for s in $FAILING; do [ "$a" = "$s" ] && exit 1; done; done\nexit 0\n')
            shim.chmod(0o755)
            env = {**os.environ, "PATH": f"{shim.parent}:{os.environ.get('PATH', '')}", "CALLS": str(calls), "FAILING": " ".join(failing)}
            r = subprocess.run(["bash", "--noprofile", "--norc", "-eo", "pipefail", "-c", step_script()], cwd=d, env=env, capture_output=True, text=True, timeout=30)
            return r.returncode, calls.read_text().split("\n")[:-1] if calls.exists() else []

    def test_incidents_failure_still_builds_and_passes(self):
        code, calls = self.run_step({"incidents"})
        self.assertEqual(code, 0, "a DriveNC failure must not fail the step (the upload and deploy would be skipped)")
        self.assertLess(ran(calls, "incidents"), ran(calls, "site"), "incidents first, then the site build")

    def test_site_failure_still_fails_the_step(self):
        code, _ = self.run_step({"site"})
        self.assertNotEqual(code, 0)

    def test_all_good(self):
        code, calls = self.run_step(set())
        self.assertEqual(code, 0)
        self.assertLessEqual(ran(calls, "incidents"), ran(calls, "site"))


if __name__ == "__main__":
    unittest.main()
