"""Shared helpers for the kdash ETL scripts (standard library only — no venv or pip needed)."""
from __future__ import annotations

import datetime as dt
import atexit
import json
import os
import re
import pathlib
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / "data" / "generated"   # JSON the site is built from
MANUAL = ROOT / "data" / "manual"   # machine-parsed inputs (snapshots), each citing its source
SITE = ROOT / "site"                # HTML/JS/CSS source + photos
DIST = ROOT / "dist"                # the finished single-file dashboard


def load_dotenv(path: pathlib.Path = ROOT / ".env") -> None:
    """Minimal .env reader: KEY=value lines, '#' comments, optional quotes.
    Real environment variables win over the file."""
    if not path.exists():
        return
    for raw in path.read_text().splitlines():
        line = raw.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, _, value = line.removeprefix("export ").partition("=")
        key, value = key.strip(), value.strip()
        if len(value) >= 2 and value[0] == value[-1] and value[0] in "\"'":
            value = value[1:-1]
        else:
            value = value.split(" #", 1)[0].strip()
        os.environ.setdefault(key, value)


load_dotenv()

# Every harvester identifies itself with this User-Agent so data publishers know who is calling.
# Set KDASH_CONTACT in .env (or as a GitHub Actions secret), e.g. "Your Name, Kannapolitan, you@example.com".
CONTACT = " ".join(os.environ.get("KDASH_CONTACT", "").split())  # one line: no header injection
USER_AGENT = f"kdash-open-data-etl/1.0 ({CONTACT})" if CONTACT else "kdash-open-data-etl/1.0"


# What counts as a scraper problem (Dec. 8, 2026: "I need to know if any scrapers fail on the live site"):
# a source that couldn't be read, a step that crashed. Not change notices ("posted hours changed; update ...").
PROBLEM_RE = re.compile(r"\bFAILED\b|couldn't (read|check|look up)|\bunreadable\b|\bunreachable\b|\bfailed\b\s*[(:]|; keeping the last|not set; keeping|"
                        r"didn't name one|no name or date of death|isn't usable here|needs updating|needs a look", re.I)  # needs updating: hand-kept data a source has moved past
PROBLEMS: list[str] = []


def log(msg: str) -> None:
    print(f"[{dt.datetime.now():%H:%M:%S}] {msg}", file=sys.stderr, flush=True)
    if PROBLEM_RE.search(msg) and not msg.startswith("failed steps:"):
        PROBLEMS.append(msg)


@atexit.register
def _save_problems() -> None:
    """In a workflow (KDASH_PROBLEMS set), add this run's problems to the file etl/report_problems.py posts from."""
    path = os.environ.get("KDASH_PROBLEMS")
    if path and PROBLEMS:
        with open(path, "a", encoding="utf-8") as f:
            f.write("".join(f"{m}\n" for m in PROBLEMS))


def write_json(name: str, data) -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    if isinstance(data, dict) and not name.endswith(".geojson"):
        data = {"generated": dt.date.today().isoformat(), **data}
    path = OUT / name
    path.write_text(json.dumps(data, separators=(",", ":")))
    log(f"wrote {path.relative_to(ROOT)} ({path.stat().st_size / 1024:.0f} KB)")


def repo_file(repo: str, path: str, branch: str = "main") -> str:
    """A text file from one of the owner's public kannapolis-* repos: a local checkout (.<repo>/) if there is one,
    else raw.githubusercontent.com."""
    import urllib.request

    local = ROOT / f".{repo}" / path
    if local.exists():
        return local.read_text()
    url = f"https://raw.githubusercontent.com/bradspry/{repo}/{branch}/{path}"
    with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": USER_AGENT}), timeout=60) as r:
        return r.read().decode()


def repo_constants(repo: str, path: str, names: set[str], branch: str = "main") -> dict:
    """Read top-level constants (lists, dicts, strings, numbers) from a script in one of the owner's
    kannapolis-* repos without running it: a local checkout (.<repo>/) if there is one, else the file
    on GitHub. ast.literal_eval only, so nothing in the file executes. Keeps a widget in step with the
    script it comes from (its companies, lakes, districts, road types)."""
    import ast

    src = repo_file(repo, path, branch)
    found = {}
    for node in ast.parse(src).body:
        target = node.targets[0] if isinstance(node, ast.Assign) and len(node.targets) == 1 else node.target if isinstance(node, ast.AnnAssign) else None
        if isinstance(target, ast.Name) and target.id in names and node.value is not None:
            v = node.value
            if isinstance(v, ast.Call) and isinstance(v.func, ast.Attribute) and v.func.attr == "compile" and v.args:
                import re  # re.compile("…", re.IGNORECASE | re.DOTALL): the pattern and its flags
                flags = 0
                for flag in ("IGNORECASE", "DOTALL", "MULTILINE", "VERBOSE"):
                    if flag in ast.dump(v):
                        flags |= getattr(re, flag)
                found[target.id] = re.compile(ast.literal_eval(v.args[0]), flags)
            else:
                found[target.id] = ast.literal_eval(v)
    missing = names - found.keys()
    if missing:
        raise RuntimeError(f"{repo}/{path} no longer defines {', '.join(sorted(missing))}")
    return found


class Thumbs:
    """Small copies of hotlinked images that are far bigger than the page shows them (a 4000-pixel farm photo
    drawn 124 px wide, a 10 MB movie poster): saved to data/generated/thumbs/ and published with the site
    (build_site copies them to dist/thumbs/), so phones download and decode a few KB instead of megabytes.

        th = Thumbs("gem", width=360)        # one set per step; the width is about twice the largest display size
        film["poster"] = th.get(url)         # -> "thumbs/gem-<hash>.jpg"
        th.prune()                           # delete this step's thumbnails nothing uses any more

    Each image is fetched once (the file name comes from the URL). Needs Pillow, the one non-standard-library
    package here; without it, or if a download fails, get() returns the original URL so the page still works."""

    def __init__(self, prefix: str, width: int):
        self.prefix, self.width, self.used = prefix, width, set()
        self.dir = OUT / "thumbs"

    def get(self, url):
        if not url or not str(url).startswith(("http://", "https://")):
            if url and str(url).startswith(f"thumbs/{self.prefix}-"):
                self.used.add(str(url).split("/", 1)[1])  # kept from an earlier run (e.g. yesterday's products)
            return url
        import hashlib
        import io
        import urllib.request

        name = f"{self.prefix}-{hashlib.sha1(url.encode()).hexdigest()[:16]}.jpg"
        path = self.dir / name
        if not path.exists():
            try:
                from PIL import Image

                with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": USER_AGENT}), timeout=60) as r:
                    im = Image.open(io.BytesIO(r.read()))
                    im.load()
                if im.mode in ("RGBA", "LA", "P"):  # transparent PNGs: flatten onto white
                    im = im.convert("RGBA")
                    bg = Image.new("RGB", im.size, "white")
                    bg.paste(im, mask=im.getchannel("A"))
                    im = bg
                im = im.convert("RGB")
                if im.width > self.width:
                    im = im.resize((self.width, round(im.height * self.width / im.width)), Image.LANCZOS)
                self.dir.mkdir(parents=True, exist_ok=True)
                im.save(path, "JPEG", quality=82, optimize=True, progressive=True)
            except Exception as e:  # no Pillow, or the image can't be read: keep the original link
                log(f"thumbs: kept the original for {url[:80]} ({type(e).__name__}: {e})")
                return url
        self.used.add(name)
        return f"thumbs/{name}"

    def prune(self) -> None:
        gone = [p for p in self.dir.glob(f"{self.prefix}-*.jpg") if p.name not in self.used]
        for p in gone:
            p.unlink()
        log(f"thumbs: {self.prefix}: {len(self.used)} in use" + (f", removed {len(gone)} old" if gone else ""))


# ---- Where the faces are -------------------------------------------------------------------------------------
# A picture's focal point for cropping (CSS object-position), so a crop keeps people's faces: OpenCV's YuNet face
# detector (etl/models/face_detection_yunet_2023mar.onnx, MIT, from github.com/opencv/opencv_zoo), run on the
# thumbnail. Returns [x%, y%] of the faces' center (weighted by size), or None with no face, no OpenCV or no file.
_yunet = None


def face_focus(path, box: bool = False) -> list[int] | None:
    global _yunet
    try:
        import cv2
    except ImportError:
        return None
    try:
        cv2.utils.logging.setLogLevel(cv2.utils.logging.LOG_LEVEL_ERROR)  # it warns about its graph engine on every run
    except Exception:  # noqa: BLE001
        pass
    img = cv2.imread(str(path))
    if img is None:
        return None
    h, w = img.shape[:2]
    if _yunet is None:
        model = pathlib.Path(__file__).with_name("models") / "face_detection_yunet_2023mar.onnx"
        if not model.exists():
            return None
        _yunet = cv2.FaceDetectorYN.create(str(model), "", (w, h), 0.75, 0.3, 50)
    _yunet.setInputSize((w, h))
    _, faces = _yunet.detect(img)
    if faces is None or not len(faces):
        return None
    if box:  # the largest face: (x, y, width, height) in pixels, for a headshot (face_crop)
        return max(faces, key=lambda f: f[2] * f[3])[:4].tolist()
    if len(faces) >= 4:  # a group: the middle of everyone, not a size-weighted average
        x0, y0 = min(f[0] for f in faces), min(f[1] for f in faces)
        x1, y1 = max(f[0] + f[2] for f in faces), max(f[1] + f[3] for f in faces)
        return [round(50 * (x0 + x1) / w), round(50 * (y0 + y1) / h)]
    area = sum(f[2] * f[3] for f in faces)
    cx = sum((f[0] + f[2] / 2) * f[2] * f[3] for f in faces) / area
    cy = sum((f[1] + f[3] / 2) * f[2] * f[3] for f in faces) / area
    return [round(100 * cx / w), round(100 * cy / h)]


def face_crop(src, out, size: int = 200) -> bool:
    """A square headshot of the largest face in `src` (a column's mug shot), saved to `out`: the face with room for
    hair and shoulders, a little above center. False when there's no face or no OpenCV/Pillow."""
    f = face_focus(src, box=True)
    if not f:
        return False
    from PIL import Image
    im = Image.open(src).convert("RGB")
    x, y, w, h = f
    side = min(im.width, im.height, int(max(w, h) * 1.5))
    cx, cy = x + w / 2, y + h / 2 - h * 0.04
    left = int(min(max(0, cx - side / 2), im.width - side))
    top = int(min(max(0, cy - side / 2), im.height - side))
    im.crop((left, top, left + side, top + side)).resize((size, size), Image.LANCZOS).save(out, "JPEG", quality=85)
    return True



def sun_theme_script() -> str:
    """The front page's light-by-day, dark-by-night script (site/index.html's head), for the site's own standalone pages
    (Privacy, Accessibility, Works Cited; Dec. 28, 2026: "Should those three pages follow the sun like the rest of the
    site? Yes"). Taken from the front page at build time so the two never drift apart; it runs again each minute and when
    the page comes back into view, so a page left open turns at sunrise or sunset too."""
    import re
    html = (SITE / "index.html").read_text()
    m = re.search(r"<script>(\(function \(\) \{ function up\(t\).*?\}\)\(\);)</script>", html, re.S)
    if not m:
        raise ValueError("site/index.html: the sun theme script wasn't found")
    run = m.group(1).rstrip(";")
    return (f"<script>(function () {{ var f = function () {{ {run}; }}; f(); setInterval(f, 6e4);"
            f" document.addEventListener(\"visibilitychange\", f); }})();</script>")
