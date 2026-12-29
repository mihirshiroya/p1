"""Commit-bound release reports and local image provenance."""
import hashlib
import io
import json
import re
import subprocess
import tarfile

from workspace import SECRET, STORE, atomic_json, git, lock

# A fail-closed dependency policy. Updating a manifest requires reviewing and
# repinning it. This is a local allowlist, not an advisory service.
PINS = {
    "pom.xml": "7fa5e2c15c55bf215e9a9e0113053e5a5ca3608a57d1b9ddc439f56601c87192",
    "package-lock.json": "430314154734b42ed3e11761ed2f09ae757a6c44f369eb1a29f20aede291a6d0",
    "package.json": "6cfaf0aedbedc916e90cb2a70e389269d2913ae79765ebf283ff63647f3052c0",
}
UNSAFE = re.compile(r"ProcessBuilder\s*\(|Runtime\.getRuntime\(|dangerouslySetInnerHTML|\beval\s*\(|\.innerHTML\s*=")


def scan(archive):
    checks = dict(staticScan=True, secrets=True, dependencies=True)
    findings = []
    with tarfile.open(fileobj=io.BytesIO(archive)) as files:
        for name, pin in PINS.items():
            if hashlib.sha256(files.extractfile(name).read()).hexdigest() != pin:
                checks["dependencies"] = False
                findings.append({"severity":"CRITICAL", "message":name + " differs from approved dependencies"})
        for item in files:
            if not item.isfile():
                continue
            text = files.extractfile(item).read().decode()
            if SECRET.search(text) and not item.name.endswith("package-lock.json"):
                checks["secrets"] = False
                findings.append({"severity":"CRITICAL", "message":"Potential credential in " + item.name})
            if item.name.endswith((".java",".jsx",".js",".cjs")) and UNSAFE.search(text):
                checks["staticScan"] = False
                findings.append({"severity":"CRITICAL", "message":"Unsafe API in " + item.name})
    return checks, findings


def sbom(src, head, output):
    packages = json.loads(git(src, "show", head + ":package-lock.json"))["packages"]
    components = [{"type":"library","name":name.removeprefix("node_modules/"),"version":data["version"]}
                  for name,data in packages.items() if name and not data.get("dev")]
    for name in re.findall(r"^BOOT-INF/lib/(.+)\.jar$", output, re.M):
        match = re.fullmatch(r"(.+?)-(\d.*)", name)
        if match:
            components.append({"type":"library","name":match[1],"version":match[2]})
    return {"bomFormat":"CycloneDX","specVersion":"1.6","version":1,"components":components}


def openssl(*args):
    subprocess.run(["openssl",*args], check=True, capture_output=True, timeout=10)


def sign(path, payload):
    key = STORE / "keys" / "sign.pem"
    with lock(key.parent):
        if not key.exists():
            temp = key.with_suffix(".new")
            openssl("genpkey","-algorithm","Ed25519","-out",temp)
            temp.replace(key)
        openssl("pkey","-in",key,"-pubout","-out",path/"public.pem")
        atomic_json(path/"release.json", payload)
        openssl("pkeyutl","-sign","-inkey",key,"-rawin","-in",path/"release.json",
                "-out",path/"release.sig")
    verify(path, payload)


def verify(path, payload):
    if json.loads((path/"release.json").read_text()) != payload:
        raise ValueError("Release inputs changed")
    # The exported public key is for offline consumers only. The deployment
    # always verifies against the local trust root, never a key in an archive.
    openssl("pkeyutl","-verify","-inkey",STORE/"keys/sign.pem","-rawin",
            "-in",path/"release.json","-sigfile",path/"release.sig")
