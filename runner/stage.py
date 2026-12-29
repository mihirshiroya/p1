"""Publish only a smoke-tested immutable image. The last good release stays live on failure."""
from base64 import b64encode
import json
import subprocess
import time

from build import ISOLATE, docker
from workspace import STORE, atomic_json, lock
from review import verify


def get(container, resource):
    # No port, network attachment, cookie, environment variable or caller-chosen
    # URL is exposed to the staged application.
    return docker("exec",container,"curl","--max-time","5","-fsS",
                  "http://127.0.0.1:8080/" + resource,timeout=10).stdout


def smoke(container):
    for _ in range(40):
        try:
            if isinstance(json.loads(get(container, "cards")), list):
                if b'id="root"' in get(container, "") and len(get(container, "app.js")) > 100:
                    return True
        except (subprocess.SubprocessError,ValueError):
            pass
        time.sleep(1)
    return False


def ensure_running(job):
    name = "df-stage-" + job["run"]
    info = docker("container","inspect",name,check=False)
    if info.returncode == 0:
        state = json.loads(info.stdout)[0]
        if state["Image"] != job["digest"] or state["HostConfig"]["NetworkMode"] != "none":
            raise ValueError("Unknown staging container")
        if not state["State"]["Running"]:
            docker("start",name)
    else:
        docker("run","-d",*ISOLATE,"--name",name,
               "-e","DATABASE_URL=jdbc:h2:mem:stage",job["digest"],timeout=60)
    return name


def stage(job, path):
    verify(path, job)
    project = STORE / "projects" / job["project"]
    with lock(project):
        current = project / "healthy.json"
        previous = json.loads(current.read_text()) if current.is_file() else None
        result = dict(commit=job["commit"], digest=job["digest"], healthy=False, url="",
                      rollback=previous["digest"] if previous else "")
        try:
            container = ensure_running(job)
            if not smoke(container):
                if previous != job:
                    docker("rm", "-f", container,check=False)
                return result
        except (OSError,subprocess.SubprocessError,ValueError):
            return result
        # The pointer is replaced atomically *after* readiness. No earlier
        # deployment is stopped or overwritten in the failure path.
        atomic_json(current,job)
        atomic_json(path/"deployed.json",job)
        result.update(healthy=True, url="/api/v1/runs/" + job["run"] + "/staging")
        return result


def preview(path):
    job = json.loads((path/"deployed.json").read_text())
    verify(path, job)
    container = ensure_running(job)
    if not smoke(container):
        raise ValueError("Staging server unhealthy")
    data = b64encode(get(container,"cards"))
    bundle = b64encode(get(container,"app.js"))
    return (get(container,"")
            .replace(b'id="root"',b'id="root" data-preview="'+data+b'"')
            .replace(b'src="/app.js"',b'src="data:text/javascript;base64,'+bundle+b'"'))
