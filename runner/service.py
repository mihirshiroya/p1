"""One JSON job on stdin. No listener, script arguments, repository URLs or arbitrary commands."""
import io
import json
import os
import subprocess
import sys
from zipfile import ZipFile, ZIP_DEFLATED

from build import run
from review import scan, sbom, sign
from stage import preview, stage
from workspace import STORE, SECRET, atomic_json, generate, git, identifier, lock


def reports(job, checks, output):
    def test(name, key, detail):
        executed = ("::junit-ok::" in output if key == "browser" else "Running app." + name in output)
        state = "PASSED" if checks[key] else ("FAILED" if executed else "NOT_RUN")
        return {"name":name, "status":state, "detail":detail}

    tests = [
        test("CardTest", "unit", "Validates titles and allowed statuses."),
        test("BoardTest", "integration", "Editor updates persist and viewer writes are denied."),
        test("Browser journey", "browser", "Create a card, move, reload and reject a viewer update."),
    ]
    kind = job.get("fields", {}).get("kind", "board")
    if kind == "expense":
        tests.append(test("Expense totals", "browser", "Change cents, move and reload. Check the card and total."))
    if kind == "inventory":
        tests.append(test("Inventory levels", "browser", "Lower stock to five, reload and verify the low-stock count."))
    for story in job["stories"]:
        item = test("Scope · " + story["id"], "browser",
                    "Checks the approved title and criteria render on the project board.")
        tests.append(dict(item, storyId=story["id"]))
    return tests


def progress(marker):
    # The parent accepts only predefined lifecycle markers, never raw output.
    print("progress:" + marker, file=sys.stderr, flush=True)


def build(job, path):
    attempt = job["attempt"]
    if type(attempt) is not int or not 0 <= attempt <= 3:
        raise ValueError("Invalid attempt number")
    report = path/"test-report.json"
    if report.exists():
        last = json.loads(report.read_text())
        if last["attempt"] == attempt or last["passed"]:
            return last
        if not last["repairable"] or attempt != last["attempt"] + 1:
            raise ValueError("Invalid retry")
    elif attempt != 0:
        raise ValueError("First attempt must be zero")

    source = path / ("source" + str(attempt))
    info = generate(job,source)
    src = source/"src"
    head = info["commit"]
    archive = git(src,"archive",head)
    progress("checkout")
    checks, findings = scan(archive)
    logs = ["Initialized " + info["branch"] + " at " + info["base"][:10],
            "Protected acceptance tests at " + info["qa"][:10],
            "Testing clean checkout " + head[:10]]
    if all(checks.values()):
        progress("sandbox")
        result, digest, output = run(archive,head)
        progress("reports")
        checks.update(result)
        logs += ["gVisor · offline Spring Boot / React build"] + [
            line[:300] for line in output.splitlines()
            if line.startswith(("[ERROR]", "[INFO] Tests run:", "[INFO] BUILD ", "::browser-ok::"))
        ][:20]
        reason = "" if digest else "Verification failed. See build.log and README.md in the archive."
        if not digest and "[INFO]" not in output:
            reason = "Worker unavailable. Run runner/prepare.sh and verify Docker with gVisor."
    else:
        checks.update(build=False, unit=False, integration=False, browser=False)
        digest, output, reason = "", "", "Source policy blocked execution. See findings."
    (path/"build.log").write_text(SECRET.sub("[REDACTED]",output)[-256000:])
    atomic_json(path/"sbom.json",sbom(src,head,output))
    tests = [dict(test,commit=head) for test in reports(job, checks, output)]
    checks["reports"] = bool(tests and "[INFO] Tests run: 2," in output and "BOOT-INF/lib/" in output)
    checks["signed"] = False
    if digest and checks["reports"]:
        try:
            progress("sign")
            sign(path, dict(run=job["run"],project=job["project"],commit=head,digest=digest))
            checks["signed"] = True
            logs.append("Signed local image " + digest[:19] + " · Ed25519")
        except (subprocess.SubprocessError,OSError):
            reason = "Could not sign the tested image. Verify OpenSSL 3 and the local keystore."
    if not reason and not all(checks.values()):
        reason = "Required build evidence is incomplete."
    if reason:
        logs.append(reason)
    report_data = dict(
        attempt=attempt, branch=info["branch"], base=info["base"], qa=info["qa"],
        commit=head, digest=digest, passed=all(checks.values()), reason=reason,
        repairable=not digest and "[INFO]" in output,
        diff=git(src,"diff",info["base"],head).decode(),
        logs=logs, checks=checks, tests=tests, findings=findings,
        guide=git(src,"show",head + ":README.md").decode(),
    )
    atomic_json(report,report_data)
    return report_data


def archive(path):
    report = json.loads((path/"test-report.json").read_text())
    source = path/("source" + str(report["attempt"]))
    payload = io.BytesIO(git(source/"src","archive","--format=zip",report["commit"]))
    with ZipFile(payload,"a",compression=ZIP_DEFLATED) as bundle:
        bundle.write(source/"branch.bundle","branch.bundle")
        for name in ("test-report.json","build.log","sbom.json","release.json","release.sig","public.pem","deployed.json"):
            if (path/name).is_file():
                bundle.write(path/name,name)
    return payload.getvalue()


def main(action, job):
    os.umask(0o077)
    path = STORE / "runs" / identifier(job["run"])
    with lock(path):
        if action == "archive":
            return archive(path)
        if action == "preview":
            return preview(path)
        identifier(job["project"])
        if action == "build":
            result = build(job,path)
        elif action == "stage":
            progress("health")
            result = stage(job,path)
        else:
            raise ValueError("Unknown command")
        return json.dumps(result).encode()


if __name__ == "__main__":
    try:
        sys.stdout.buffer.write(main(sys.argv[1], json.load(sys.stdin)))
    except Exception as ex:
        # Never include a job payload, code or command output in control-plane logs.
        print("Runner error:",type(ex).__name__,file=sys.stderr)
        sys.exit(1)
