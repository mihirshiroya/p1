"""Collect DevForge template trials locally or report on existing measurements."""
import argparse
from collections import Counter
from http.client import HTTPConnection
import json
from math import isfinite
from pathlib import Path
from statistics import median
import sys
from time import monotonic, sleep
from uuid import uuid4


BRIEFS = {
    "task": "Build a task board. Editors add and move cards. Save moves across reloads and deny viewer writes.",
    "expense": "Build an expense tracker. Record amounts in cents, edit entries and show the total. Reject negative expenses.",
    "inventory": "Build an inventory app. Track whole units by item and flag low stock at five units or fewer.",
}
REVIEWS = {"SPEC_REVIEW": ("specs", "spec"), "DESIGN_REVIEW": ("designs", "design")}
TERMINAL = {"DELIVERED", "FAILED", "CANCELLED", "BUDGET_STOPPED", "WAITING_FOR_ANSWER", "PAUSED"}


class LocalAPI:
    """Talk directly to loopback, with no redirects, proxy credentials or API tokens."""
    def __init__(self, port):
        self.port = port

    def __call__(self, path, data=None, key=None):
        headers = {"X-DevForge": "dashboard", "Content-Type": "application/json"}
        if key:
            headers["Idempotency-Key"] = key
        conn = HTTPConnection("127.0.0.1", self.port, timeout=30)
        try:
            conn.request("GET" if data is None else "POST", "/api/v1" + path,
                         None if data is None else json.dumps(data), headers)
            reply = conn.getresponse()
            raw = reply.read()
            if reply.status != 200:
                raise RuntimeError(f"{path} returned HTTP {reply.status}")
            if path.endswith("/staging"):
                return b'id="root" data-preview="' in raw and b'data:text/javascript;base64,' in raw
            return json.loads(raw)
        finally:
            conn.close()


def trial(api, app, cap, timeout):
    mode = api("/me")
    if mode.get("local") is not True or mode.get("offline") is not True:
        raise RuntimeError("Use a dedicated local server with the model provider disabled.")
    key = str(uuid4())
    brief = BRIEFS[app]
    project = api("/projects", {"name": f"Benchmark {app}", "brief": brief,
                                "budgetCents": cap})
    start = monotonic()
    run = api(f"/projects/{project['id']}/runs", {}, key)
    run_id = run["id"]
    path = "/runs/" + run_id
    votes = {}
    preview = False
    while True:
        if run["id"] != run_id or run["projectId"] != project["id"] or run["brief"] != brief:
            raise RuntimeError("Unexpected trial identity or scope")
        status = run["status"]
        if status in TERMINAL:
            if status == "DELIVERED":
                evidence = run["evidence"]
                try:
                    preview = (evidence.get("url") == "/api/v1" + path + "/staging"
                               and api(path + "/staging"))
                except (RuntimeError, OSError):
                    preview = False
            break
        if monotonic() - start >= timeout:
            # Preserve the last observed state, even if the server denies cancellation mid-stage.
            status = "TIMEOUT"
            try:
                run = api(path + "/cancel", {})
            except (RuntimeError, OSError):
                print(f"Check timed-out run {run_id} for remaining work", file=sys.stderr)
            break
        if status in REVIEWS:
            field, kind = REVIEWS[status]
            revision = run[field][-1]
            if kind in votes:
                raise RuntimeError("Repeated approval request. Inspect trial " + run_id)
            votes[kind] = revision["id"]
            run = api(f"/{kind}-revisions/{revision['id']}/decision",
                      {"hash": revision["hash"], "approved": True, "comment": "Automated benchmark trial"})
        else:
            sleep(1)
            run = api(path)

    proof = run.get("evidence") or {}
    attempt = proof.get("attempt", 0)
    checks = proof.get("checks", {})
    passed = proof.get("passed") is True
    built = checks.get("build") is True
    staged = (status == "DELIVERED" and preview and built and passed and proof.get("healthy") is True
              and bool(proof.get("digest")) and bool(proof.get("commit")))
    interventions = len(run["answers"]) + sum(v["revisionId"] not in votes.values()
                                               for v in run["decisions"])
    return {
        "approach": "six-agent", "app": app, "brief": brief, "capCents": cap,
        "model": "local-template-v1", "tools": "devforge-runner", "timeoutSeconds": timeout,
        "runId": run_id, "status": status, "commit": proof.get("commit"), "digest": proof.get("digest"),
        "built": built, "staged": staged, "repairAttempts": attempt,
        "initialFailure": attempt > 0 or (bool(checks) and not passed),
        "repaired": 1 <= attempt <= 3 and passed,
        "costCents": run["spentCents"], "seconds": round(monotonic() - start, 3),
        "interventions": interventions, "automatedApprovals": len(votes),
    }


def ratio(count, total):
    return {"count": count, "total": total, "percent": round(100 * count / total, 2) if total else None}


def metrics(rows):
    total = len(rows)
    independent = [r["independentPass"] for r in rows if "independentPass" in r]
    return {
        "trials": total,
        "independentPass": ratio(sum(independent), len(independent)),
        "built": ratio(sum(r["built"] for r in rows), total),
        "healthyStaging": ratio(sum(r["staged"] for r in rows), total),
        "repairedWithinThree": ratio(sum(r["repaired"] for r in rows), sum(r["initialFailure"] for r in rows)),
        "medianCostCents": median(r["costCents"] for r in rows),
        "medianSeconds": median(r["seconds"] for r in rows),
        "interventions": sum(r["interventions"] for r in rows),
        "trialsWithIntervention": ratio(sum(r["interventions"] > 0 for r in rows), total),
        "timeouts": ratio(sum(r["status"] == "TIMEOUT" for r in rows), total),
        "budgetStops": ratio(sum(r["status"] == "BUDGET_STOPPED" for r in rows), total),
        "statuses": dict(Counter(r["status"] for r in rows)),
    }


def report(*datasets):
    seen = set()
    expected = None
    result = {}
    for rows in datasets:
        if not rows:
            raise ValueError("Empty measurement file")
        approach = rows[0]["approach"]
        if not approach or approach in result:
            raise ValueError("Use separate measurements with distinct approach names")
        settings = Counter()
        for row in rows:
            if row["approach"] != approach or not row["runId"] or row["runId"] in seen:
                raise ValueError("Mixed approaches or repeated run ID")
            seen.add(row["runId"])
            if row["app"] not in BRIEFS or BRIEFS[row["app"]] != row["brief"]:
                raise ValueError("Unexpected benchmark brief")
            if any(type(row[k]) is not bool for k in ("built", "staged", "repaired", "initialFailure")):
                raise ValueError("Outcomes must be booleans")
            if row["staged"] and (not row["built"] or row["status"] != "DELIVERED"):
                raise ValueError("Inconsistent staging outcome")
            if row["repaired"] and not (row["initialFailure"] and 1 <= row["repairAttempts"] <= 3):
                raise ValueError("Invalid repair result")
            if any(type(row[k]) is not int or row[k] < 0 for k in ("repairAttempts", "costCents", "interventions")):
                raise ValueError("Invalid count or cost")
            if type(row["seconds"]) not in (int, float) or not isfinite(row["seconds"]) or row["seconds"] < 0:
                raise ValueError("Invalid elapsed time")
            suite = row.get("independentSuite")
            if suite is not None and (not isinstance(suite, str) or not suite.strip()):
                raise ValueError("Invalid independent test suite")
            if "independentPass" in row and (not suite or not row.get("commit") or type(row["independentPass"]) is not bool):
                raise ValueError("Supply the suite, tested commit and measured outcome together")
            settings[(row["app"], row["model"], row["tools"], row["capCents"], row["timeoutSeconds"], suite)] += 1
        if expected is not None and expected != settings:
            raise ValueError("Unmatched counts, models, tools, budgets, time limits or independent tests")
        expected = settings
        result[approach] = {
            "overall": metrics(rows),
            "byApp": {app: metrics(subset) for app in BRIEFS
                      if (subset := [r for r in rows if r["app"] == app])},
        }
    return result


def positive(s):
    value = int(s)
    if value < 1:
        raise argparse.ArgumentTypeError("Expected a positive integer")
    return value


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest="command", required=True)
    collect = commands.add_parser("collect", help="Create local test projects and exercise both review gates")
    collect.add_argument("output", type=Path)
    collect.add_argument("--repetitions", type=positive, default=10, help="trials per app")
    collect.add_argument("--cap-cents", type=positive, default=100)
    collect.add_argument("--timeout", type=positive, default=600, help="polling limit in seconds per trial")
    collect.add_argument("--port", type=positive, default=8080)
    read = commands.add_parser("report", help="Summarize one or compare two measured approaches")
    read.add_argument("input", type=Path)
    read.add_argument("--baseline", type=Path)
    args = parser.parse_args()
    if args.command == "collect":
        api = LocalAPI(args.port)
        measured = []
        with args.output.open("x", encoding="utf-8") as out:
            for _ in range(args.repetitions):
                for app in BRIEFS:
                    row = trial(api, app, args.cap_cents, args.timeout)
                    print(json.dumps(row), file=out, flush=True)
                    measured.append(row)
                    print(app, row["runId"], row["status"], file=sys.stderr)
        datasets = [measured]
    else:
        datasets = [[json.loads(line) for line in path.read_text(encoding="utf-8").splitlines()]
                    for path in (args.input, args.baseline) if path]
    print(json.dumps(report(*datasets), indent=2))


if __name__ == "__main__":
    try:
        main()
    except (ValueError, TypeError, KeyError, RuntimeError, OSError) as exc:
        sys.exit(str(exc))
