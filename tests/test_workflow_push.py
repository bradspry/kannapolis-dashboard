"""The refresh workflows' commit steps get their data onto main when someone else pushes in between. Offline: local git repos only."""
import os
import subprocess
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
# (workflow, its commit step, the data file it commits)
COMMIT_STEPS = [
    ("refresh-data.yml", "Commit changed data", "data/generated/budget.json"),
    ("refresh-gas.yml", "Commit changed data", "data/generated/gas.json"),
    ("refresh-jobs.yml", "Commit changed data", "data/generated/jobs.json"),
    ("refresh-news.yml", "Commit changed news", "data/generated/news.json"),
]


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


class CommitStepTest(unittest.TestCase):
    def sandbox(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.dir = Path(tmp.name)
        (self.dir / "gitconfig").write_text("")
        bin_ = self.dir / "bin"
        bin_.mkdir()
        (bin_ / "sleep").write_text("#!/bin/sh\n")  # the retry pause, skipped
        (bin_ / "sleep").chmod(0o755)
        # The maintainer's push, landing between the bot's pull and its first push
        (bin_ / "git").write_text('#!/bin/sh\nif [ "$1" = push ] && [ ! -e "$RACE_DONE" ]; then touch "$RACE_DONE"; (cd "$RACER" && "$REAL_GIT" commit -qm "Brad" --allow-empty && "$REAL_GIT" push -q); fi\nexec "$REAL_GIT" "$@"\n')
        (bin_ / "git").chmod(0o755)
        real_git = subprocess.run(["sh", "-c", "command -v git"], capture_output=True, text=True, check=True).stdout.strip()
        self.env = {"PATH": f"{bin_}{os.pathsep}{os.environ['PATH']}", "HOME": str(self.dir), "GIT_CONFIG_GLOBAL": str(self.dir / "gitconfig"), "GIT_CONFIG_NOSYSTEM": "1",
                    "GIT_AUTHOR_NAME": "t", "GIT_AUTHOR_EMAIL": "t@example.com", "GIT_COMMITTER_NAME": "t", "GIT_COMMITTER_EMAIL": "t@example.com",
                    "REAL_GIT": real_git, "RACER": str(self.dir / "racer"), "RACE_DONE": str(self.dir / "race-done")}

    def git(self, *args, cwd=None):
        return subprocess.run([self.env["REAL_GIT"], *args], cwd=cwd or self.dir, env=self.env, capture_output=True, text=True, check=True).stdout

    def repos(self, data_file, tracked=()):
        self.git("init", "-q", "--bare", "-b", "main", "origin.git")
        self.git("clone", "-q", "origin.git", "seed")
        seed = self.dir / "seed"
        for f in (data_file, *tracked):  # every file the step names is already in the repo, as on main
            (seed / f).parent.mkdir(parents=True, exist_ok=True)
            (seed / f).write_text("{}\n")
        (seed / "README.md").write_text("# Kannapolis\n")
        self.git("add", "-A", cwd=seed)
        self.git("commit", "-qm", "start", cwd=seed)
        self.git("push", "-q", "origin", "main", cwd=seed)
        self.git("clone", "-q", "origin.git", "bot")
        self.git("clone", "-q", "origin.git", "racer")
        bot = self.dir / "bot"
        (bot / data_file).write_text('{"fresh": true}\n')
        return bot

    def run_step(self, workflow, name, bot):
        return subprocess.run(["bash", "--noprofile", "--norc", "-eo", "pipefail", "-c", step_script(workflow, name)], cwd=bot, env=self.env, capture_output=True, text=True)

    def test_a_push_in_between_does_not_lose_the_harvest(self):
        for workflow, name, data_file in COMMIT_STEPS:
            with self.subTest(workflow=workflow):
                self.sandbox()
                named = [w for line in step_script(workflow, name).splitlines() if line.strip().startswith("git add ")
                         for w in line.split()[2:] if w.endswith(".json")]  # refresh-jobs also commits eatcakes.json
                bot = self.repos(data_file, [f for f in named if f != data_file])
                r = self.run_step(workflow, name, bot)
                self.assertEqual(r.returncode, 0, r.stderr)
                log = self.git("--git-dir", str(self.dir / "origin.git"), "log", "--format=%s", "main")
                self.assertIn("Brad", log)
                self.assertIn("Refresh", log.splitlines()[0])
                self.assertEqual(self.git("--git-dir", str(self.dir / "origin.git"), "show", f"main:{data_file}"), '{"fresh": true}\n')


if __name__ == "__main__":
    unittest.main()
