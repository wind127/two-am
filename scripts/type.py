"""Build a renamed OFL subset for fixed Chinese UI labels. Node zlib provides Brotli."""
import re
import subprocess
from pathlib import Path
from fontTools import subset
from fontTools.ttLib import TTFont, woff2


class Brotli:
    MODE_FONT = 2
    MODE_TEXT = 1

    @staticmethod
    def decompress(data):
        return pipe("brotliDecompressSync", data)

    @staticmethod
    def compress(data, mode):
        return pipe("brotliCompressSync", data)


def pipe(method, data):
    script = "process.stdout.write(require('node:zlib')." + method + "(require('node:fs').readFileSync(0)))"
    return subprocess.run(["node", "-e", script], input=data, stdout=subprocess.PIPE, check=True).stdout


if not woff2.haveBrotli:
    woff2.brotli = Brotli
    woff2.haveBrotli = True

root = Path(__file__).resolve().parents[1] / "public"
chars = set(map(chr, range(32, 127)))
for path in sorted(root.iterdir()):
    if path.suffix in {".html", ".js", ".css"}:
        chars.update(re.findall(r"[^\x00-\x7f]", path.read_text(encoding="utf-8")))
font = TTFont(root / "fusion.woff2", recalcTimestamp=False)
options = subset.Options()
options.name_IDs = ["*"]
options.name_languages = ["*"]
subsetter = subset.Subsetter(options=options)
subsetter.populate(text="".join(sorted(chars)))
subsetter.subset(font)
names = {1: "Night Tenants", 2: "Regular", 3: "NightTenants-Regular", 4: "Night Tenants Regular",
         6: "NightTenants-Regular", 16: "Night Tenants", 17: "Regular"}
for entry in font["name"].names:
    if entry.nameID in names:
        entry.string = names[entry.nameID].encode(entry.getEncoding())
target = root / "night-type.woff2"
font.flavor = "woff2"
font.save(target)
print(len(TTFont(target).getBestCmap()), "characters,", target.stat().st_size, "bytes")
