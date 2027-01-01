"""Fetch the exact QPC1 fonts used for the offline reader and verify each file."""
from hashlib import sha256
from pathlib import Path
import tempfile
from urllib.request import urlopen
from shutil import copyfileobj
from zipfile import ZipFile
from time import sleep

revision = "d826d1b6640483ae02707a050774e6b0665ffce2"
url = "https://codeload.github.com/zonetecde/mushaf-layout/zip/" + revision
root = Path(__file__).resolve().parents[1]
folder = root / "app/src/main/assets/qpc"
folder.mkdir(parents=True, exist_ok=True)
manifest = (root / "tools/fonts.sha256").read_text(encoding="utf-8").splitlines()
hashes = {name: digest for digest, name in (line.split() for line in manifest)}
if set(hashes) != {f"p{i:03}.woff2" for i in range(1,605)}:
    raise SystemExit("Invalid font manifest")

def verified(name):
    file = folder / name
    return file.is_file() and sha256(file.read_bytes()).hexdigest() == hashes[name]

missing = [name for name in hashes if not verified(name)]
if missing:
    with tempfile.TemporaryFile() as tmp:
        for attempt in range(3):
            try:
                tmp.seek(0)
                tmp.truncate()
                with urlopen(url, timeout=120) as source:
                    copyfileobj(source,tmp)
                break
            except OSError:
                if attempt == 2:
                    raise
                sleep(3)
        with ZipFile(tmp) as archive:
            for name in missing:
                data = archive.read(f"mushaf-layout-{revision}/fonts/QPC1/{name}")
                if sha256(data).hexdigest() != hashes[name]:
                    raise SystemExit("Unexpected font content: " + name)
                (folder / name).write_bytes(data)

print("Verified 604 QPC1 fonts for offline use.")
