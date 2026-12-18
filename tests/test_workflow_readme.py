"""Refresh data's commit step still pushes when the site step left README.md rewritten (etl/readme_sources.py). Offline: local git repos only."""
import os
import subprocess
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def step_script(workflow: str, name: str) -> str:
    """The run: script of the step with this name, as the runner's bash would get it (no YAML library needed)."""
    lines = (ROOT / ".github" / "workflows" / workflow).read_text().splitlines()
    start = next(i for i, line in enumerate(lines) if line.strip() == f"- name: {name}")
    keys = len(lines[start]) - len(lines[start].lstrip(" -"))
    i = next(i for i in range(start + 1, len(lines)) if lines[i][keys:].startswith("run: |"))
    body = []
    for more in lines[i + 1:]:
        if more.strip() and len(more) - len(more.lstrip()) <= keys:
            break
        body.append(more[keys + 2:])
    return "\n".join(body).rstrip() + "\n"


class ReadmeRewriteTest(unittest.TestCase):
    def sandbox(self, maintainer_edits_readme):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.dir = Path(tmp.name)
        (self.dir / "gitconfig").write_text("")
        bin_ = self.dir / "bin"
        bin_.mkdir()
        (bin_ / "sleep").write_text("#!/bin/sh\n")  # the retry pause, skipped
        (bin_ / "sleep").chmod(0o755)
        # Optionally the maintainer pushes a README edit between the bot's pull and its first push, so the loop has to retry
        race = 'cd "$RACER" && echo "a hand edit" >> README.md && "$REAL_GIT" commit -qam "Brad" && "$REAL_GIT" push -q' if maintainer_edits_readme else "true"
        (bin_ / "git").write_text(f'#!/bin/sh\nif [ "$1" = push ] && [ ! -e "$RACE_DONE" ]; then touch "$RACE_DONE"; ({race}); fi\nexec "$REAL_GIT" "$@"\n')
        (bin_ / "git").chmod(0o755)
        real_git = subprocess.run(["sh", "-c", "command -v git"], capture_output=True, text=True, check=True).stdout.strip()
        self.env = {"PATH": f"{bin_}{os.pathsep}{os.environ['PATH']}", "HOME": str(self.dir), "GIT_CONFIG_GLOBAL": str(self.dir / "gitconfig"), "GIT_CONFIG_NOSYSTEM": "1",
                    "GIT_AUTHOR_NAME": "t", "GIT_AUTHOR_EMAIL": "t@example.com", "GIT_COMMITTER_NAME": "t", "GIT_COMMITTER_EMAIL": "t@example.com",
                    "REAL_GIT": real_git, "RACER": str(self.dir / "racer"), "RACE_DONE": str(self.dir / "race-done")}
        git = self.git
        git("init", "-q", "--bare", "-b", "main", "origin.git")
        git("clone", "-q", "origin.git", "seed")
        seed = self.dir / "seed"
        (seed / "data" / "generated").mkdir(parents=True)
        (seed / "data" / "generated" / "budget.json").write_text("{}\n")
        (seed / "README.md").write_text("# Kannapolis\n")
        git("add", "-A", cwd=seed)
        git("commit", "-qm", "start", cwd=seed)
        git("push", "-q", "origin", "main", cwd=seed)
        git("clone", "-q", "origin.git", "bot")
        git("clone", "-q", "origin.git", "racer")
        bot = self.dir / "bot"
        (bot / "data" / "generated" / "budget.json").write_text('{"fresh": true}\n')
        (bot / "README.md").write_text("# Kannapolis\n\n| a regenerated sources table |\n")  # what readme_sources.main() leaves behind
        return bot

    def git(self, *args, cwd=None):
        return subprocess.run([self.env["REAL_GIT"], *args], cwd=cwd or self.dir, env=self.env, capture_output=True, text=True, check=True).stdout

    def test_the_week_of_data_still_reaches_main(self):
        for maintainer_edits_readme in (False, True):
            with self.subTest(maintainer_edits_readme=maintainer_edits_readme):
                bot = self.sandbox(maintainer_edits_readme)
                r = subprocess.run(["bash", "--noprofile", "--norc", "-eo", "pipefail", "-c", step_script("refresh-data.yml", "Commit changed data")], cwd=bot, env=self.env, capture_output=True, text=True)
                self.assertEqual(r.returncode, 0, r.stderr)
                origin = ["--git-dir", str(self.dir / "origin.git")]
                self.assertEqual(self.git(*origin, "show", "main:data/generated/budget.json"), '{"fresh": true}\n')
                self.assertNotIn("regenerated", self.git(*origin, "show", "main:README.md"))  # the local rewrite is never committed


if __name__ == "__main__":
    unittest.main()
