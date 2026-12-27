"""Gitleaks with redacted output. Historic findings are tracked separately."""
import hashlib
import json
import subprocess
import tempfile
from pathlib import Path

image = "zricethezav/gitleaks:v8.24.3@sha256:e1b35e12a8c6fa8901f060459cfb6b2fc4c484d3afbe3b029733a3bbfab07055"
root = Path.cwd()

def scan(mode, path, *flags):
    with tempfile.TemporaryDirectory() as output:
        run = subprocess.run(
            ["docker", "run", "--rm", "--network", "none", "-v", f"{path}:/src:ro",
             "-v", f"{output}:/out", "-w", "/src", image, mode, "--redact=100",
             "--no-banner", "--report-format", "json", "--report-path", "/out/report.json",
             *flags, "."], capture_output=True)
        if run.returncode not in (0, 1):
            raise SystemExit("Gitleaks could not complete its scan")
        report = Path(output, "report.json")
        if not report.exists():
            if run.returncode:
                raise SystemExit("Gitleaks report unavailable")
            return []
        return json.loads(report.read_text()) or []

with tempfile.TemporaryDirectory() as staging:
    files = subprocess.check_output(
        ["git", "ls-files", "-z", "--cached", "--others", "--exclude-standard"]
    ).decode().split("\0")
    for name in set(filter(None, files)):
        current = root / name
        if current.is_symlink():
            raise SystemExit(f"Symlink in scan input: {name}")
        if current.is_file():
            target = Path(staging, name)
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_bytes(current.read_bytes())
    findings = scan("dir", Path(staging))
known_current = set()
for line in Path("tools/known-gitleaks-current.tsv").read_text().splitlines():
    name, number, digest = line.split("\t")
    known_current.add((name, int(number), digest))

def accepted_fixture(finding):
    path, line = finding["File"], finding["StartLine"]
    if path != "entra-vercel/test/event-notifications.test.js" or finding["RuleID"] != "generic-api-key":
        return False
    fixture = Path(path).read_bytes().splitlines()
    return (path, line, hashlib.sha256(fixture[line - 1]).hexdigest()) in known_current

findings = [finding for finding in findings if not accepted_fixture(finding)]
history = scan("git", root, "--log-opts=--all")
known = set(Path("tools/known-gitleaks.txt").read_text().splitlines())
for finding in history:
    if finding["Fingerprint"] not in known:
        findings.append(finding)
for finding in findings:
    print(f'{finding["RuleID"]}: {finding["File"]}:{finding["StartLine"]}')
print(f"Historical findings reviewed by fingerprint: {len(history)}")
raise SystemExit(bool(findings))
