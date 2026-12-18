"""Every package a workflow installs is pinned, so a new release never reaches a harvest untested. Offline."""
import re
import unittest
from pathlib import Path

WORKFLOWS = Path(__file__).resolve().parents[1] / ".github" / "workflows"


class PinsTest(unittest.TestCase):
    def test_every_pip_install_names_a_version(self):
        for path in sorted(WORKFLOWS.glob("*.yml")):
            for n, line in enumerate(path.read_text().splitlines(), 1):
                m = re.search(r"\bpip install\s+([^#\n]+)", line)
                if m:
                    for package in m.group(1).split():
                        with self.subTest(workflow=path.name, line=n, package=package):
                            self.assertRegex(package.strip("\"'"), r"^[A-Za-z0-9_.\[\]-]+==[0-9][0-9A-Za-z.]*$")


if __name__ == "__main__":
    unittest.main()
