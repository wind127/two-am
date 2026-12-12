"""Build a private source ZIP and a separate press kit from the same Git commit."""
import hashlib
import io
import json
import re
import subprocess
from pathlib import Path, PurePosixPath
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

ROOT = Path(__file__).resolve().parents[1]
MEDIA = {
    "lights.mp4": "01 灯火短片（示例故事）.mp4",
    "observation.png": "02 两点观察（模拟数据）.png",
    "mobile.png": "03 手机公寓.png",
    "lamp.png": "04 接一盏灯.png",
    "radio.png": "05 午夜电台.png",
    "moods.png": "06 情绪地图.png",
    "night-card.png": "07 夜猫卡（示例）.png",
}
FORBIDDEN = re.compile(
    r"(^|/)(?:\.env[^/]*|data|backups?|reports|releases|\.tmp|node_modules|test-results)(?:/|$)"
    r"|\.(?:sqlite.*|db|key|pem|pfx|log|partial)$", re.I
)


def git(*args):
    return subprocess.check_output(["git", *args], cwd=ROOT)


def press_kit(source, commit):
    """Only named sample assets and reviewable channel copy belong here."""
    prefix = "two-am/docs/"
    copy = source.read(prefix + "LAUNCH.md").decode("utf-8")
    copy = copy.split("## 复现素材")[0]
    copy = re.sub(r"^\[16 秒竖屏短片\].*\n|^<p align=.*\n", "", copy, flags=re.M)
    copy = re.sub(r"\[([^\]]+)\]\([^)]+\)", r"\1", copy).rstrip() + "\n"
    items = {"00 试住邀请与四个渠道的文案.md": copy.encode("utf-8")}
    items.update({name: source.read(prefix + asset) for asset, name in MEDIA.items()})
    stamp = source.getinfo(prefix + "LAUNCH.md").date_time
    output = io.BytesIO()
    with ZipFile(output, "w") as kit:
        kit.comment = commit.encode("ascii")
        for name, content in items.items():
            info = ZipInfo("夜猫公寓推广素材/" + name, stamp)
            kit.writestr(info, content, compress_type=ZIP_DEFLATED)
    with ZipFile(output) as kit:
        if kit.testzip() or len(kit.namelist()) != len(items):
            raise ValueError("推广包校验失败")
    return output.getvalue()


def main():
    commit = git("rev-parse", "HEAD").decode().strip()
    if git("diff", "--name-only", commit, "--") or git("diff", "--cached", "--name-only", commit, "--"):
        raise SystemExit("存在未提交的已跟踪文件改动。请先核对版本。")
    paths = git("ls-tree", "-r", "--name-only", "-z", commit).decode().rstrip("\0").split("\0")
    for name in paths:
        if FORBIDDEN.search(name) or ".." in PurePosixPath(name).parts:
            raise SystemExit("发现不应打包的路径 " + name)
    archive = git("archive", "--format=zip", "--prefix=two-am/", commit)
    with ZipFile(io.BytesIO(archive)) as source:
        files = {entry.filename for entry in source.infolist() if not entry.is_dir()}
        if files != {"two-am/" + path for path in paths} or source.testzip():
            raise SystemExit("源码包文件清单或 CRC 校验失败")
        if source.comment.decode("ascii") != commit:
            raise SystemExit("源码包提交号不符")
        version = json.loads(source.read("two-am/package.json"))["version"]
        if not re.fullmatch(r"\d+\.\d+\.\d+", version):
            raise SystemExit("版本号格式无效")
        media = press_kit(source, commit)

    name = "two-am-" + version
    output = ROOT / "releases" / (name + "-" + commit[:12])
    blobs = {name + ".zip": archive, name + "-press.zip": media}
    sums = "".join(f"{hashlib.sha256(data).hexdigest()}  {file}\n" for file, data in blobs.items())
    blobs["SHA256SUMS.txt"] = sums.encode("ascii")
    output.mkdir(parents=True, exist_ok=True)
    for file, data in blobs.items():
        path = output / file
        if not path.exists():
            with path.open("xb") as handle:
                handle.write(data)
        if path.read_bytes() != data:
            raise SystemExit("已有文件不同，未覆盖 " + str(path))
    print(output)
    print(commit, len(paths), "files")
    print(sums, end="")


if __name__ == "__main__":
    main()
