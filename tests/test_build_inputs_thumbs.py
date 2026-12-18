"""common.Thumbs reads at most 50 MB of a hotlinked image, so a broken or hostile host can't fill the runner's
memory; a normal picture is still copied. Offline: the image host is a stub."""
import io
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "etl"))
import common  # noqa: E402

try:
    from PIL import Image
except ImportError:  # Pillow is a harvester dependency; without it Thumbs keeps every original link
    Image = None


class Host:
    """A reply of `size` bytes (the start of `body`, then padding); records how much was asked for."""
    def __init__(self, body: bytes, size: int):
        self.body, self.size, self.asked = body, size, []

    def __call__(self, req, timeout=None):
        return self

    def __enter__(self):
        return self

    def __exit__(self, *a):
        return False

    def read(self, n=-1):
        self.asked.append(n)
        if n is None or n < 0:
            n = self.size
            if n > 100_000_000:
                raise MemoryError("read an endless reply whole")
        return (self.body + b"\0" * (min(n, self.size) - len(self.body)))[:min(n, self.size)]


@unittest.skipIf(Image is None, "Pillow not installed")
class ThumbsSizeTest(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.th = common.Thumbs("test", width=100)
        self.th.dir = Path(tmp.name)
        buf = io.BytesIO()
        Image.new("RGB", (300, 200), "red").save(buf, "PNG")
        self.png = buf.getvalue()
        p = patch.object(common, "log")
        p.start()
        self.addCleanup(p.stop)

    def test_a_normal_picture_is_copied(self):
        host = Host(self.png, len(self.png))
        with patch("urllib.request.urlopen", host):
            got = self.th.get("https://example.test/a.png")
        self.assertTrue(got.startswith("thumbs/test-"))
        with Image.open(self.th.dir / got.split("/", 1)[1]) as im:
            self.assertEqual(im.size, (100, 67))

    def test_an_endless_reply_keeps_the_original_link(self):
        host = Host(self.png, 10**12)
        with patch("urllib.request.urlopen", host):
            self.assertEqual(self.th.get("https://example.test/b.png"), "https://example.test/b.png")
        self.assertTrue(host.asked and all(n is not None and 0 <= n <= 50_000_001 for n in host.asked), host.asked)
        self.assertEqual(list(self.th.dir.glob("*")), [])


if __name__ == "__main__":
    unittest.main()
