"""What a downloaded file says, for demo/record.ts to show on screen after the download.

    python peek.py <file> '{"page": 3, "find": "Scope 1"}'

A PDF gives the picture of one page (the one named, or the first that holds `find`) and where the words are on it;
a text file gives its own lines around the first one that holds `find`. Nothing is written or changed.
"""

import base64
import io
import json
import sys
from pathlib import Path


def pdf(path: Path, a: dict) -> dict:
    import pypdfium2 as pdfium

    doc = pdfium.PdfDocument(str(path))
    find, pages = a.get("find"), [a["page"] - 1] if a.get("page") else range(len(doc))
    for i in pages:
        page = doc[i]
        w, h = page.get_size()
        box = None
        if find:
            text = page.get_textpage()
            hit = text.search(find, match_case=True).get_next()
            if hit is None:
                continue
            start, n = hit
            rects = [text.get_charbox(k) for k in range(start, start + n)]
            left, bottom = min(r[0] for r in rects), min(r[1] for r in rects)
            right, top = max(r[2] for r in rects), max(r[3] for r in rects)
            # the spotlight can take in the rest of the line, or the block under it
            right = right + (a.get("right", 0) * w)
            bottom = bottom - (a.get("below", 0) * h)
            box = {"x": left / w, "y": (h - top) / h, "w": (min(right, w) - left) / w, "h": (top - max(bottom, 0)) / h}
        out = io.BytesIO()
        page.render(scale=2.1 * 1060 / w / 1.25).to_pil().convert("RGB").save(out, "PNG")
        return {"name": path.name, "note": f"Page {i + 1} of {len(doc)}", "box": box,
                "image": "data:image/png;base64," + base64.b64encode(out.getvalue()).decode()}
    raise SystemExit(f"'{find}' is not in {path.name}")


def text(path: Path, a: dict) -> dict:
    lines = path.read_text(encoding="utf-8").splitlines()
    find, n = a.get("find"), a.get("lines", 24)
    at = next((i for i, x in enumerate(lines) if find in x), None) if find else 0
    if at is None:
        raise SystemExit(f"'{find}' is not in {path.name}")
    start = max(0, min(at - a.get("before", n // 2), len(lines) - n))
    shown = lines[start:start + n]
    return {"name": path.name, "note": f"Lines {start + 1:,} to {start + len(shown):,} of {len(lines):,}",
            "lines": [{"n": start + 1 + i, "text": x} for i, x in enumerate(shown)], "box": {"line": at + 1} if find else None}


if __name__ == "__main__":
    f, args = Path(sys.argv[1]), json.loads(sys.argv[2])
    print(json.dumps(pdf(f, args) if f.suffix.lower() == ".pdf" else text(f, args)))
