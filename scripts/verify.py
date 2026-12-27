"""Clean staging, deterministic ZIP and stand-alone structural validation."""
from pathlib import Path
import hashlib
import hmac
import re
import shutil
import stat
import sys
import zipfile

PUBLIC = {'.htaccess','index.php','ui.js','style.css','manifest.webmanifest','icon.svg'}
PRIVATE = {'.htaccess','config.sample.php','core.php','invites.php','login.php',
           'projects.php','view.php','workspace.php'}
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

def checksum(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()+'  '+path.name+'\n'

def pack(root, path):
    with zipfile.ZipFile(path, 'w', compression=zipfile.ZIP_DEFLATED) as z:
        for f in sorted((root/'operations').rglob('*')):
            name = f.relative_to(root).as_posix()
            check(not f.is_symlink(),'Symlink in staging')
            if f.is_file() and allowed(name):
                info = zipfile.ZipInfo(name, (2020,1,1,0,0,0))
                info.create_system=3
                info.external_attr=(stat.S_IFREG | 0o644) << 16
                z.writestr(info, f.read_bytes(), compress_type=zipfile.ZIP_DEFLATED, compresslevel=9)
    Path(str(path)+'.sha256').write_text(checksum(path), encoding='ascii')

def verify(path):
    sig = Path(str(path)+'.sha256').read_text(encoding='ascii')
    check(hmac.compare_digest(sig,checksum(path)), 'SHA-256 mismatch')
    with zipfile.ZipFile(path) as z:
        names = z.namelist()
        check(len(names)==len(set(n.casefold() for n in names)), 'Duplicate entry')
        check(REQUIRED | {AUTOLOAD,VENDOR+'composer/autoload_real.php', VENDOR+'firebase/php-jwt/src/JWT.php',
                          VENDOR+'phpseclib/phpseclib/phpseclib/Crypt/PublicKeyLoader.php'} <= set(names),'Missing runtime file')
        check(sum(i.file_size for i in z.infolist())<40_000_000,'Oversize package')
        for i in z.infolist():
            check(allowed(i.filename) and stat.S_ISREG(i.external_attr>>16),'Disallowed archive entry')
            check(not re.search(rb'-----BEGIN (?:[A-Z]+ )?PRIVATE KEY-----\s+[A-Za-z0-9+/]{40}',z.read(i)),
                  'Private key in archive')
        check(z.read('operations/private/.htaccess').strip()==b'Require all denied','Private directory not denied')
        check(z.testzip() is None,'ZIP CRC failure')
        print('Verified', len(names), 'entries:',sig.strip())

if __name__ == '__main__':
    args = sys.argv[1:]
    if args[0]=='stage':
        stage(Path(args[1]))
    elif args[0]=='pack':
        pack(Path(args[1]), Path(args[2]))
    else:
        verify(Path(args[0]))
