"""Simulate the interval policy. No real credentials, scheduler, or dispatches."""
import contextlib
import datetime as dt
import io
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "timer"))
import refresh_timer as timer

NEWS, JOBS, DEPLOY = "refresh-news.yml", "refresh-jobs.yml", "deploy.yml"
NOW = dt.datetime(2026, 12, 16, 9, tzinfo=dt.timezone.utc)


def run_at(when, status="completed", conclusion="success"):
    return {"status": status, "conclusion": conclusion, "created_at": when.isoformat()}


class TimerTest(unittest.TestCase):
    def poll(self, now, history, **kwargs):
        actions = []

        def start(workflow, inputs):
            actions.append((workflow, inputs))
            history[workflow] = [run_at(now)]

        with contextlib.redirect_stdout(io.StringIO()):
            result = timer.periodic(now, lambda wf: history.get(wf, []), start, **kwargs)
        self.assertEqual(result, 0)
        return actions

    def test_half_hourly_news_does_not_starve_daily_jobs_backup(self):
        history = {JOBS: [run_at(NOW)]}
        actions = []
        for n in range(1, 97):
            actions.extend(self.poll(NOW + dt.timedelta(minutes=30 * n), history))
        self.assertEqual(actions.count((NEWS, {})), 96)
        self.assertEqual(actions.count((JOBS, {"employers": "--daily"})), 1)
        self.assertNotIn((DEPLOY, {}), actions)

    def test_daily_data_covers_news_but_a_long_harvest_must_not_delay_traffic(self):
        self.assertEqual(self.poll(NOW, {}, covers_news=True), [(JOBS, {"employers": "--daily"}), (DEPLOY, {})])

    def test_a_long_jobs_run_must_not_delay_traffic(self):
        self.assertEqual(self.poll(NOW, {NEWS: [run_at(NOW)]}), [(JOBS, {"employers": "--daily"}), (DEPLOY, {})])

    def test_a_standalone_deploy_still_runs_for_traffic(self):
        history = {NEWS: [run_at(NOW)], JOBS: [run_at(NOW)]}
        self.assertEqual(self.poll(NOW, history), [(DEPLOY, {})])

    def test_failed_news_dispatch_does_not_suppress_the_fallbacks(self):
        calls = []

        def start(workflow, inputs):
            if workflow == NEWS:
                raise OSError("no response")
            calls.append(workflow)

        with contextlib.redirect_stdout(io.StringIO()):
            self.assertEqual(timer.periodic(NOW, lambda _: [], start), 1)
        self.assertEqual(calls, [JOBS, DEPLOY])

    def test_busy_and_cancelled_jobs(self):
        history = {NEWS: [run_at(NOW, conclusion="cancelled")],
                   JOBS: [run_at(NOW - dt.timedelta(days=2), "in_progress", None)]}
        self.assertEqual(self.poll(NOW, history), [(NEWS, {})])
        self.assertEqual(self.poll(NOW, {}, dry=True), [])


if __name__ == "__main__":
    unittest.main()
