"""Compare the five published orders and grounds with the approved source hashes."""
from hashlib import sha256
from html import unescape
from pathlib import Path
import json
import re
import unicodedata
from urllib.request import urlopen


def judgment_digest(url):
    with urlopen(url, timeout=20) as response:
        document = response.read().decode("utf-8")
    bodies = []
    for label in ("주 문", "이 유"):
        section = re.findall(
            rf"<h5[^>]*>【{label}】</h5>\s*<p[^>]*>(.*?)</p>",
            document, re.DOTALL,
        )
        if len(section) != 1:
            raise ValueError(f"Expected one {label} paragraph at {url}")
        lines = re.sub(r"<br\s*/?>", " ", section[0], flags=re.IGNORECASE)
        words = unescape(re.sub(r"<[^>]+>", "", lines)).split()
        if not words:
            raise ValueError(f"Empty {label} paragraph at {url}")
        bodies.append(unicodedata.normalize("NFC", " ".join(words)))
    return sha256("\n".join(bodies).encode("utf-8")).hexdigest()


if __name__ == "__main__":
    manifest = Path(__file__).resolve().parents[1] / "data/official-judgments.v1.json"
    for source in json.loads(manifest.read_text(encoding="utf-8"))["sources"]:
        digest = judgment_digest(source["url"])
        if digest != source["reviewEvidence"]["originalSha256"]:
            raise SystemExit(f"Original changed: {source['id']} ({digest})")
        print(f"{source['id']} {digest}")
