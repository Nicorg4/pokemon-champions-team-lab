#!/usr/bin/env python3
"""Static inspection of a local legacy HTML. No private content is emitted."""
import argparse
import hashlib
import json
import re
import subprocess
import tempfile
from pathlib import Path

HASHES = {
    "i5b": "dfc25687e2f6c7a7206571da565bd594f74b2496efdac4a8e515f1a089455e0d",
    "gk01": "acf4e8d9fe65df6379781d433e89a3c2e2b824f7e54911fb6d4bfa1f39b4774e",
}


def inspect(path, reference):
    raw = path.read_bytes()
    digest = hashlib.sha256(raw).hexdigest()
    scripts = re.findall(r"<script\b[^>]*>(.*?)</script\s*>",
                         raw.decode("utf-8"), re.I | re.S)
    checks = []
    with tempfile.TemporaryDirectory() as tmp:
        for index, source in enumerate(scripts, 1):
            script = Path(tmp) / f"{index}.js"
            script.write_text(source, encoding="utf-8")
            try:
                proc = subprocess.run(["node", "--check", str(script)],
                                      capture_output=True, timeout=30)
                status = "PASS" if proc.returncode == 0 else "FAIL"
            except (OSError, subprocess.TimeoutExpired):
                status = "NOT VERIFIED"
            checks.append({"script": index, "status": status})
    ok = digest == HASHES[reference] and len(scripts) == 2 and all(
        check["status"] == "PASS" for check in checks)
    return {
        "reference": reference,
        "sha256": digest,
        "hashMatches": digest == HASHES[reference],
        "scripts": checks,
        "status": "PASS" if ok else "NOT PASSED",
        "scope": "Static hash and syntax only; no execution or regression claim.",
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("html", type=Path)
    parser.add_argument("--reference", choices=HASHES, required=True)
    args = parser.parse_args()
    result = inspect(args.html, args.reference)
    print(json.dumps(result, indent=2))
    raise SystemExit(0 if result["status"] == "PASS" else 1)
