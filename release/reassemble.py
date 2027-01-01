"""Restore the original package entries and verify the complete APK."""
from pathlib import Path
from hashlib import sha256
import sys
release=Path(__file__).parent
root=Path(sys.argv[1])
output=Path("Mithaq-1.7.apk")
with (release/"signature-and-resources.bin").open("rb") as pieces, output.open("wb") as target:
    for s in (release/"sections.txt").read_text().splitlines():
        count,path=s.split()
        target.write(pieces.read(int(count)))
        target.write((root/path).read_bytes())
    target.write(pieces.read())
digest=sha256(output.read_bytes()).hexdigest()
expected=sys.argv[2]
if digest!=expected:
    output.unlink()
    raise SystemExit("Package hash mismatch")
Path("SHA256SUMS").write_text(f"{digest}  {output.name}\n")
print("Signed APK verified",digest)
