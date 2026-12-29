"""No running services, network access or Docker required."""
from io import StringIO
import json
from unittest import TestCase, mock

import benchmark


class LocalTrial(TestCase):
    def setUp(self):
        self.run_data = dict(id="trial", projectId="project", brief=benchmark.BRIEFS["task"],
                             answers={}, decisions=[], spentCents=10)
        self.api = mock.Mock()
        self.mode = {"local": True, "offline": True}
        self.project = {"id": "project"}

    def test_requires_offline_development_before_creating_project(self):
        for mode in ({}, {"local": True}, {"local": True, "offline": False},
                     {"offline": True, "local": False}):
            api = mock.Mock(return_value=mode)
            with self.assertRaises(RuntimeError):
                benchmark.trial(api, "task", 100, 60)
            api.assert_called_once_with("/me")

    def test_approvals_and_preview_are_checked(self):
        for healthy in (True, False):
            api = mock.Mock(side_effect=[
                self.mode, self.project,
                dict(self.run_data, status="SPEC_REVIEW", specs=[{"id": "s", "hash": "sh"}]),
                dict(self.run_data, status="DESIGN_REVIEW", designs=[{"id": "d", "hash": "dh"}]),
                dict(self.run_data, status="DELIVERED", decisions=[{"revisionId": "s"}, {"revisionId": "d"}],
                     evidence={"attempt": 2, "checks": {"build": True}, "passed": True,
                               "healthy": True, "commit": "commit", "digest": "digest",
                               "url": "/api/v1/runs/trial/staging"}),
                healthy,
            ])
            row = benchmark.trial(api, "task", 100, 60)
            self.assertEqual(api.call_args_list[3].args[0], "/spec-revisions/s/decision")
            self.assertEqual(api.call_args_list[3].args[1]["hash"], "sh")
            self.assertEqual(api.call_args_list[4].args[0], "/design-revisions/d/decision")
            self.assertEqual(api.call_args_list[4].args[1]["hash"], "dh")
            self.assertEqual(api.call_args_list[5].args[0], "/runs/trial/staging")
            self.assertEqual(row["staged"], healthy)
            self.assertTrue(row["repaired"])
            self.assertEqual(row["interventions"], 0)
            self.assertEqual(row["automatedApprovals"], 2)

    def test_wrong_project_never_approved(self):
        self.api.side_effect = [self.mode, self.project,
                                dict(self.run_data, projectId="wrong", status="SPEC_REVIEW")]
        with self.assertRaises(RuntimeError):
            benchmark.trial(self.api, "task", 100, 60)
        self.assertEqual(self.api.call_count, 3)

    def test_timeout_attempts_cancellation(self):
        self.api.side_effect = [self.mode, self.project, dict(self.run_data, status="BUILDING"),
                                dict(self.run_data, status="CANCELLED")]
        with mock.patch.object(benchmark, "monotonic", side_effect=[0, 65, 66]):
            row = benchmark.trial(self.api, "task", 100, 60)
        self.api.assert_called_with("/runs/trial/cancel", {})
        self.assertEqual(row["status"], "TIMEOUT")
        self.assertFalse(row["staged"])

    def test_budget_stop_no_repair_denominator(self):
        self.api.side_effect = [self.mode, self.project, dict(self.run_data, status="BUDGET_STOPPED")]
        row = benchmark.trial(self.api, "task", 100, 60)
        stats = benchmark.report([row])["six-agent"]["overall"]
        self.assertIsNone(stats["repairedWithinThree"]["percent"])
        self.assertEqual(stats["budgetStops"]["percent"], 100)
        self.assertEqual(stats["built"]["percent"], 0)


class Reports(TestCase):
    def setUp(self):
        self.record = dict(
            approach="one", runId="1", app="expense", brief=benchmark.BRIEFS["expense"],
            capCents=100, timeoutSeconds=60, model="template", tools="runner",
            built=True, staged=True, status="DELIVERED", repaired=True, initialFailure=True,
            repairAttempts=3, seconds=1, costCents=4, interventions=0)

    def test_counts_include_failures(self):
        failed = dict(self.record, runId="2", built=False, staged=False, status="FAILED",
                      repaired=False, costCents=8, seconds=7, interventions=1)
        stats = benchmark.report([self.record, failed])["one"]["overall"]
        self.assertEqual(stats["trials"], 2)
        self.assertEqual(stats["repairedWithinThree"], {"count": 1, "total": 2, "percent": 50.0})
        self.assertEqual(stats["healthyStaging"]["percent"], 50)
        self.assertEqual(stats["medianCostCents"], 6)
        self.assertEqual(stats["medianSeconds"], 4)
        self.assertEqual(stats["interventions"], 1)

    def test_compare_requires_matched_distinct_observations(self):
        other = dict(self.record, approach="two", runId="2")
        self.assertEqual(set(benchmark.report([self.record], [other])), {"one", "two"})
        for changes in ({"runId": "1"}, {"capCents": 42}, {"model": "other"}, {"tools": "other"},
                        {"brief": "A different scope"}, {"approach": "one"}, {"repairAttempts": 4}):
            with self.assertRaises(ValueError):
                benchmark.report([self.record], [dict(other, **changes)])
        with self.assertRaises(ValueError):
            benchmark.report([])

    def test_independent_results_require_matching_suites_and_commits(self):
        measured = dict(self.record, independentSuite="held-back-v2", independentPass=True, commit="a")
        self.assertEqual(benchmark.report([measured])["one"]["overall"]["independentPass"]["count"], 1)
        with self.assertRaises(ValueError):
            benchmark.report([measured], [dict(measured, approach="two", runId="2", independentSuite="old")])
        with self.assertRaises(ValueError):
            benchmark.report([dict(measured, commit=None)])

    def test_collect_has_one_unique_trial_per_app_per_round(self):
        import tempfile
        from pathlib import Path
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / "results.jsonl"
            counter = iter(range(6))

            def fake_trial(api, app, cap, timeout):
                return dict(self.record, app=app, brief=benchmark.BRIEFS[app], runId=str(next(counter)))

            with mock.patch.object(benchmark, "trial", fake_trial), \
                 mock.patch("sys.argv", ["benchmark", "collect", str(path), "--repetitions", "2"]), \
                 mock.patch("sys.stderr", new_callable=StringIO), \
                 mock.patch("sys.stdout", new_callable=StringIO) as stdout:
                benchmark.main()
                stats = json.loads(stdout.getvalue())["one"]
                self.assertEqual(stats["overall"]["trials"], 6)
                self.assertEqual(set(stats["byApp"]), set(benchmark.BRIEFS))
                with self.assertRaises(FileExistsError):
                    benchmark.main()
