"""Build a portable app using only the runtime dependencies from npm ls."""
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED
import os
import sys

stage = Path(sys.argv[1])
archive = Path(sys.argv[2])
root = Path.cwd().resolve()

def entries():
    for name in ['Cosmox.exe', 'node.exe', 'LICENSE', 'Node-LICENSE.txt', 'Microsoft.Web.WebView2.Core.dll', 'Microsoft.Web.WebView2.WinForms.dll', 'WebView2Loader.dll', 'WebView2-LICENSE.txt', 'WebView2-NOTICE.txt']:
        yield stage / name, name
    for name in (stage / 'manifest.txt').read_text(encoding='ascii').splitlines():
        base = (root / name).resolve()
        if not base.is_relative_to(root) or not base.exists():
            raise ValueError(name)
        if base.is_file():
            yield base, name
            continue
        for folder, dirs, files in os.walk(base):
            dirs[:] = [d for d in dirs if d not in ('node_modules','.bin','.git')]
            for file in files:
                path = Path(folder) / file
                if file.startswith('.env') or file.endswith(('.map','.db','.db-shm','.db-wal')):
                    continue
                if path.is_symlink() or not path.resolve().is_relative_to(root):
                    raise ValueError(path)
                yield path, path.relative_to(root).as_posix()

with ZipFile(archive, 'w', ZIP_DEFLATED, compresslevel=2) as target:
    for path, name in entries():
        target.write(path, name)
with ZipFile(archive) as output:
    assert output.testzip() is None
    for name in ['client/dist/index.html','server/dist/index.js','node_modules/better-sqlite3/build/Release/better_sqlite3.node']:
        assert name in output.namelist(), name
    print(len(output.namelist()), 'files verified')
