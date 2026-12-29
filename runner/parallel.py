"""Concurrent, path-scoped starter tasks. Their combined tree is built and tested once."""
from concurrent.futures import ThreadPoolExecutor

LANES = {
    "API": ("src/main/java/app/Board.java", "src/main/resources/application.properties"),
    "Database": ("src/main/resources/schema.sql",),
    "React": ("web.jsx", "src/main/resources/static/index.html"),
}


def materialize(root, owner):
    return owner, {name:(root/name).read_bytes() for name in LANES[owner]}


def merge(target, results):
    # No worker can write to the checkout. Resolve identical changes once and
    # fail on incompatible content rather than taking the last writer's version.
    pending = {}
    for owner, files in results:
        for name, data in files.items():
            if name not in LANES[owner] or (target/name).exists():
                raise ValueError("Protected path")
            if name in pending and pending[name] != data:
                raise ValueError("Merge conflict in " + name)
            pending[name] = data
    required = {name for names in LANES.values() for name in names}
    if set(pending) != required:
        raise ValueError("Missing task output")
    for name, data in pending.items():
        path = target / name
        path.parent.mkdir(parents=True, exist_ok=True)
        with path.open("xb") as output:
            output.write(data)


def assemble(root, target):
    if {p.relative_to(root).as_posix() for p in root.rglob("*") if p.is_file()} != {
        name for names in LANES.values() for name in names
    }:
        raise ValueError("Unassigned source file")
    with ThreadPoolExecutor(max_workers=len(LANES)) as pool:
        futures = [pool.submit(materialize,root,owner) for owner in LANES]
        merge(target,[f.result() for f in futures])
