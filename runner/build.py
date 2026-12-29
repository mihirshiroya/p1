"""A single, disposable gVisor execution. No repository checkout is mounted inside it."""
from pathlib import Path
from tempfile import TemporaryDirectory
import hashlib
import re
import subprocess
from uuid import uuid4

from workspace import ROOT

ISOLATE = ["--runtime=runsc", "--network=none", "--cap-drop=ALL",
           "--security-opt=no-new-privileges", "--user=65534:65534", "--pull=never"]
WORKER = "devforge-worker:1"


def docker(*args, **kwargs):
    return subprocess.run(["docker", *args], capture_output=True, timeout=kwargs.pop("timeout", 30),
                          check=kwargs.pop("check", True), **kwargs)


def run(archive, commit):
    name = "df-build-" + uuid4().hex
    checks = dict.fromkeys(["build", "unit", "integration", "browser"], False)
    try:
        result = docker("run", *ISOLATE, "--name", name, "-i", WORKER, "sh", "-c",
                        (ROOT / "check.sh").read_text(), input=archive, timeout=240, check=False)
        logs, _, jar = result.stdout.partition(b"::artifact::\n")
        output = (logs + result.stderr).decode(errors="replace")
        checks["build"] = "::junit-ok::" in output
        for check, test in [("unit","CardTest"), ("integration","BoardTest")]:
            checks[check] = bool(re.search(
                r"Tests run: 1, Failures: 0, Errors: 0, Skipped: 0, .* -- in app\." + test, output))
        checks["browser"] = result.returncode == 0 and "::browser-ok::" in output
        if not all(checks.values()):
            return checks, "", output

        # gVisor may discard writes on exit. Read the verified JAR through
        # stdout and copy those exact bytes into a new immutable layer.
        if not jar.startswith(b"PK") or hashlib.sha256(jar).hexdigest() + "  target/board.jar" not in output:
            raise ValueError("Missing or corrupted artifact")
        with TemporaryDirectory() as temp:
            context = Path(temp)
            (context/"board.jar").write_bytes(jar)
            (context/"Dockerfile").write_text("""FROM maven:3.9.11-eclipse-temurin-21-noble@sha256:6fdc855a6ed81d288ca7ca37ac6ff5e9308b612485c0801d70b25a858c83d237
COPY --chown=65534:65534 board.jar /opt/board.jar
ENV HOME=/tmp
USER 65534:65534
WORKDIR /tmp
ENTRYPOINT ["java","-jar","/opt/board.jar"]
""")
            image = docker("build", "--network=none", "--quiet",
                           "--label", "org.opencontainers.image.revision=" + commit,
                           temp, timeout=60).stdout.decode().strip()
        if not re.fullmatch("sha256:[0-9a-f]{64}", image):
            raise ValueError("Missing image ID")
        return checks, image, output
    except (OSError, subprocess.SubprocessError, ValueError):
        return checks, "", "gVisor worker unavailable or timed out. Run runner/prepare.sh and inspect Docker."
    finally:
        try:
            docker("rm", "-f", name, check=False)
        except (OSError, subprocess.SubprocessError):
            pass
