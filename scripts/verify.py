"""Stage and verify the runtime files delivered to the deployment runner."""
from pathlib import Path
import hashlib
import hmac
import re
import shutil
import sys

PUBLIC = {'.htaccess','index.php','ui.js','style.css','manifest.webmanifest','icon.svg'}
PRIVATE = {'.htaccess','config.sample.php','core.php','invites.php','login.php',
           'projects.php','view.php','workspace.php','availability.php'}
REQUIRED = {'operations/'+f for f in PUBLIC} | {'operations/private/'+f for f in PRIVATE}
VENDOR = 'operations/private/vendor/'
AUTOLOAD = VENDOR+'autoload.php'
LICENSE = re.compile(r'(composer|firebase/php-jwt|paragonie/(constant_time_encoding|random_compat)|phpseclib/phpseclib)/LICENSE(?:\.txt)?')
RUNTIME = re.compile(r'(composer|firebase/php-jwt/src|paragonie/(constant_time_encoding/src|random_compat/lib)|phpseclib/phpseclib/phpseclib)/[a-zA-Z0-9_/-]+\.php')

def check(ok, message):
    if not ok:
        raise SystemExit(message)

def allowed(name):
    if name in REQUIRED:
        return True
    if not name.startswith(VENDOR) or any(t in name.split('/') for t in ('.','..','','tests','test','fixtures')):
        return False
    suffix = name[len(VENDOR):]
    return (suffix in {'autoload.php','phpseclib/phpseclib/phpseclib/openssl.cnf'}
            or LICENSE.fullmatch(suffix) or RUNTIME.fullmatch(suffix))

def stage(root):
    for name in sorted(REQUIRED | {'operations/private/composer.json','operations/private/composer.lock'}):
        check(Path(name).resolve()==Path(name).absolute() and Path(name).is_file(),
              'Missing or symlinked runtime file: '+name)
        target = root/name
        target.parent.mkdir(parents=True,exist_ok=True)
        shutil.copyfile(name,target)

def manifest(target):
    files = sorted(target.rglob("*"))
    check(not any(p.is_symlink() for p in files), "Symlink in runtime")
    return "".join(
        f"{hashlib.sha256(p.read_bytes()).hexdigest()}  {p.relative_to(target).as_posix()}\n"
        for p in files if p.is_file() and p.name != "SHA256SUMS"
    )

def prepare(source, target):
    target.mkdir(parents=True)
    for f in sorted((source / "operations").rglob("*")):
        name = f.relative_to(source).as_posix()
        check(not f.is_symlink(), "Symlink in staging")
        if f.is_file() and allowed(name):
            dest = target / name
            dest.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(f, dest)
    (target / "SHA256SUMS").write_text(manifest(target), encoding="ascii")

def verify(target):
    content = (target / "SHA256SUMS").read_text(encoding="ascii")
    check(hmac.compare_digest(content, manifest(target)), "SHA-256 mismatch")
    files = [p for p in target.rglob("*") if p.is_file() and p != target / "SHA256SUMS"]
    names = {p.relative_to(target).as_posix() for p in files}
    check(len(names) == len({n.casefold() for n in names}), "Duplicate path")
    check(REQUIRED | {AUTOLOAD, VENDOR + "composer/autoload_real.php",
          VENDOR + "firebase/php-jwt/src/JWT.php",
          VENDOR + "phpseclib/phpseclib/phpseclib/Crypt/PublicKeyLoader.php"} <= names,
          "Missing runtime file")
    check(sum(p.stat().st_size for p in files) < 40_000_000, "Oversize runtime")
    for p in files:
        check(allowed(p.relative_to(target).as_posix()), "Disallowed runtime file")
        check(not re.search(rb"-----BEGIN (?:[A-Z]+ )?PRIVATE KEY-----\s+[A-Za-z0-9+/]{40}",
                            p.read_bytes()), "Private key in runtime")
    check((target / "operations/private/.htaccess").read_bytes().strip() == b"Require all denied",
          "Private directory not denied")
    print(f"Verified {len(names)} runtime files")

if __name__ == "__main__":
    action, path, *extra = sys.argv[1:]
    if action == "stage":
        stage(Path(path))
    elif action == "prepare":
        prepare(Path(path), Path(extra[0]))
    elif action == "verify":
        verify(Path(path))
    else:
        raise SystemExit("Expected stage, prepare or verify")
