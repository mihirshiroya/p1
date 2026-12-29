"""Run-owned workspaces. Only the fixed template supplies code and build commands."""
import contextlib
import fcntl
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import tempfile

ROOT = Path(__file__).resolve().parent
STORE = ROOT / ".devforge"
SECRET = re.compile(
    r"-----BEGIN [\w ]*PRIVATE KEY-----|(?:sk-|gh[pousr]_|github_pat_)[\w-]{16,}|"
    r"AKIA[A-Z0-9]{16}|(?:Bearer\s+|(?:api[_-]?key|token|password|secret)\s*[:=]\s*)[\w./+_-]{8,}",
    re.I,
)


def identifier(value):
    if not isinstance(value, str) or not re.fullmatch("[a-zA-Z0-9][a-zA-Z0-9_-]{0,63}", value):
        raise ValueError("Invalid identifier")
    return value


@contextlib.contextmanager
def lock(path):
    path.mkdir(parents=True, exist_ok=True, mode=0o700)
    with (path / ".lock").open("a") as handle:
        fcntl.flock(handle, fcntl.LOCK_EX)
        yield


def atomic_json(path, value):
    pending = path.with_suffix(".pending")
    pending.write_text(json.dumps(value, ensure_ascii=False, indent=2))
    pending.replace(path)


def git(src, *args):
    env = {"PATH":os.environ["PATH"], "GIT_CONFIG_GLOBAL":os.devnull, "GIT_CONFIG_NOSYSTEM":"1"}
    return subprocess.check_output([
        "git", "-c", "user.name=DevForge", "-c", "user.email=runner@devforge.invalid",
        "-c", "core.hooksPath=/dev/null", *args,
    ], cwd=src, env=env, timeout=15)


def commit(src, message):
    git(src, "add", "--all")
    git(src, "commit", "-q", "-m", message)
    return git(src, "rev-parse", "HEAD").decode().strip()


def fields(job):
    limits = dict(heading=120, subtitle=300, itemLabel=40, sampleCard=200,
                  descriptionLabel=60, accent=7)
    result = {}
    for key, value in (job.get("fields") or {}).items():
        if key not in limits or not isinstance(value, str):
            raise ValueError("Unknown template field")
        value = value.strip()[:limits[key]]
        if key == "accent" and not re.fullmatch("#[a-fA-F0-9]{6}", value):
            continue
        if value:
            result[key] = SECRET.sub("[REDACTED]",value)
    return result


def generate(job, path):
    # Author in a temporary directory so a restart sees either a complete Git tree or nothing.
    branch = "devforge/" + identifier(job["run"])
    scope = json.dumps({"name":job["name"], "stories":job["stories"]}, ensure_ascii=False, indent=2)
    if len(scope) > 250000 or not job["stories"]:
        raise ValueError("Invalid approved scope")
    scope = SECRET.sub("[REDACTED]", scope)
    fingerprint = hashlib.sha256(scope.encode()).hexdigest()
    project = dict(json.loads(scope), fields=fields(job))
    if not path.exists() and job["attempt"]:
        # Repair only the editable template fields. The QA commit and its
        # protected files are inherited from the original branch.
        previous = path.parent / ("source" + str(job["attempt"] - 1))
        info = json.loads((previous / "source.json").read_text())
        if info["project"] != job["project"] or info["fingerprint"] != fingerprint:
            raise ValueError("Mismatched repair")
        with tempfile.TemporaryDirectory(dir=path.parent) as temp:
            src = Path(temp) / "src"
            shutil.copytree(previous/"src",src)
            before = json.loads(git(src, "show", info["commit"] + ":project.json"))
            if before.get("fields") == project["fields"]:
                project["fields"] = {}
            (src / "project.json").write_text(json.dumps(project,indent=2))
            if git(src,"diff","--","project.json"):
                info["commit"] = commit(src,"Regenerate presentation fields after verification failure")
            git(src,"bundle","create","../branch.bundle","HEAD",branch)
            atomic_json(Path(temp)/"source.json",info)
            Path(temp).rename(path)
    if not path.exists():
        with tempfile.TemporaryDirectory(dir=path.parent) as temp:
            src = Path(temp) / "src"
            shutil.copytree(ROOT / "template", src)
            git(src, "init", "-q", "-b", branch)
            base = commit(src, "Initialize Spring Boot and React starter")
            shutil.copytree(ROOT / "qa", src, dirs_exist_ok=True)
            (src / "criteria.json").write_text(json.dumps(json.loads(scope)["stories"], indent=2))
            qa = commit(src, "Lock approved criteria, JUnit and browser tests")

            # Developer is a template expander, never a free-form shell.
            for source in (ROOT / "developer").rglob("*"):
                if source.is_dir():
                    continue
                relative = source.relative_to(ROOT / "developer")
                target = src / relative
                if not (relative.is_relative_to("src/main") or str(relative) == "web.jsx") or target.exists():
                    raise ValueError("Protected path")
                target.parent.mkdir(parents=True, exist_ok=True)
                shutil.copyfile(source, target)
            (src / "project.json").write_text(json.dumps(project,indent=2))
            head = commit(src, "Implement the reviewed project board")
            if git(src, "diff", qa, head, "--", "src/test", "browser.cjs", "criteria.json",
                   "pom.xml", "package.json", "package-lock.json"):
                raise ValueError("Acceptance or build files were modified")
            git(src, "bundle", "create", "../branch.bundle", "HEAD", branch)
            atomic_json(Path(temp) / "source.json", {
                "project":job["project"], "branch":branch, "base":base, "qa":qa,
                "commit":head, "fingerprint":fingerprint,
            })
            Path(temp).rename(path)
    info = json.loads((path / "source.json").read_text())
    if info["project"] != job["project"] or info["fingerprint"] != fingerprint:
        raise ValueError("Mismatched job")
    return info
