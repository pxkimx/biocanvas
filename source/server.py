"""BioCanvas: a scientific-figure editor (BioRender / Illustrator style) that runs on this Mac.

The editor runs in the browser (Fabric.js canvas); this small Flask server keeps projects, serves the free icon
library (library.py), converts exports to TIFF, imports images, drafts figures with Claude Code (the user's Claude
plan, no API key) and quits when its window is closed (lifecycle.py).

Normally started by "BioCanvas.app" (launch.sh). For development:
    BC_HOME=/tmp/bc BC_PORT=8781 python server.py      then open http://localhost:8781
"""
from __future__ import annotations

import base64
import binascii
import io
import json
import os
import re
import threading
import time
import uuid
from pathlib import Path

from flask import Flask, jsonify, request, send_file, send_from_directory

import claude_code as cc
import library
import lifecycle

ROOT = Path(__file__).parent
VERSION = (ROOT / "VERSION").read_text().strip() if (ROOT / "VERSION").exists() else "dev"
PORT = int(os.environ.get("BC_PORT", 8780))
HOME = Path(os.environ.get("BC_HOME", Path.home() / "Library/Application Support/BioCanvas"))
PROJECTS = HOME / "projects"
PROJECTS.mkdir(parents=True, exist_ok=True)
LIB = library.Library(HOME)
LIFE_TOKEN = uuid.uuid4().hex

app = Flask(__name__, static_folder="static")
app.config["MAX_CONTENT_LENGTH"] = 200 * 1024 * 1024

LOCAL_HOSTS = {"localhost", "127.0.0.1", "[::1]"}
PID_RE = re.compile(r"^[0-9a-f]{12}$")
_io = threading.RLock()


# ---------- local-only safety (same rules as the other tools) ----------
@app.before_request
def _guard():
    host = (request.host or "").rsplit(":", 1)[0].lower()
    if host not in LOCAL_HOSTS:
        return jsonify(error="BioCanvas only answers requests from this computer."), 403
    if request.path == "/api/closing":      # sendBeacon can't add headers; it carries LIFE_TOKEN instead
        return None
    if request.method not in ("GET", "HEAD", "OPTIONS") and request.headers.get("X-BioCanvas") != "1":
        return jsonify(error="Blocked: request didn't come from the BioCanvas page."), 403
    pid = (request.view_args or {}).get("pid")
    if pid is not None and not PID_RE.match(pid):
        return jsonify(error="Unknown project."), 404


def _write_json(path: Path, data) -> None:
    with _io:
        tmp = path.with_suffix(path.suffix + f".{uuid.uuid4().hex[:6]}.tmp")
        tmp.write_text(json.dumps(data, ensure_ascii=False))
        os.replace(tmp, path)


# ---------- pages ----------
@app.get("/")
def home():
    return send_from_directory(app.static_folder, "index.html")


@app.get("/api/health")
def health():
    st = cc.status()
    return jsonify(app="biocanvas", version=VERSION, life=LIFE_TOKEN, library=LIB.ready(),
                   ai=("claude-code" if st["logged_in"] and not os.environ.get("BC_NO_CLAUDE_CODE") else "off"),
                   claude_code=st)


@app.post("/api/quit")
def quit_app():
    threading.Timer(0.3, lambda: lifecycle.quit_now("Quit was pressed")).start()
    return jsonify(ok=True)


# ---------- quit completely when the window is closed ----------
@app.post("/api/alive")
def page_alive():
    page = str((request.get_json(silent=True) or {}).get("page", ""))
    if page:
        lifecycle.page_alive(page)
    return jsonify(ok=True)


@app.post("/api/closing")
def page_closing():
    try:
        b = json.loads(request.get_data(as_text=True) or "{}")
    except json.JSONDecodeError:
        b = {}
    if b.get("token") != LIFE_TOKEN or not b.get("page"):
        return ("", 403)
    lifecycle.page_closed(str(b["page"]))
    return ("", 204)


@app.get("/api/window")
def page_window():
    page, token = request.args.get("page", ""), request.args.get("token", "")
    if token != LIFE_TOKEN or not page:
        return ("", 403)

    def stream():
        lifecycle.stream_opened(page)
        try:
            yield "retry: 1000\n\n"
            while True:
                time.sleep(1)
                yield ": ping\n\n"
        finally:
            lifecycle.stream_closed(page)

    return app.response_class(stream(), mimetype="text/event-stream", headers={"Cache-Control": "no-cache"})


# ---------- icon library ----------
@app.get("/api/library/status")
def library_status():
    with library._lock:
        p = dict(library.progress)
    LIB._load()
    return jsonify(ready=LIB.ready(), progress=p, count=len(LIB.icons), version=getattr(LIB, "version", "0"))


@app.post("/api/library/build")
def library_build():
    with library._lock:
        running = library.progress["state"] == "running"
    if not running:
        threading.Thread(target=_build_library, daemon=True).start()
    return jsonify(ok=True)


def _build_library():
    try:
        library.build(HOME)
    except Exception:  # reported through library.progress
        app.logger.exception("library build failed")


@app.get("/api/library/search")
def library_search():
    a = request.args
    return jsonify(LIB.search(a.get("q", ""), a.get("source", ""), a.get("category", ""), a.get("license", ""),
                              int(a.get("offset", 0) or 0), min(300, int(a.get("limit", 120) or 120))))


@app.get("/api/library/meta")
def library_meta():
    r = LIB.get(request.args.get("id", ""))
    return jsonify({k: v for k, v in r.items() if k != "_hay"}) if r else (jsonify(error="Unknown icon"), 404)


@app.get("/api/library/categories")
def library_categories():
    return jsonify(LIB.categories())


@app.get("/icon/<source>/<name>.svg")
def icon_svg(source, name):
    p = LIB.path(f"{source}/{name}")
    if not p:
        return ("", 404)
    # URLs carrying the library version (?v=) never change content, so they are cached for good; a rebuilt library
    # gets a new version and therefore fresh URLs. Unversioned requests revalidate (a cheap 304).
    resp = send_file(p, mimetype="image/svg+xml", max_age=0, conditional=True, etag=True)
    LIB._load()
    resp.headers["Cache-Control"] = ("public, max-age=31536000, immutable" if request.args.get("v") == getattr(LIB, "version", None)
                                     else "no-cache")
    resp.headers["Content-Security-Policy"] = "script-src 'none'"     # belt and braces: icons can never run code
    return resp


@app.post("/api/library/credits")
def library_credits():
    ids = (request.get_json(silent=True) or {}).get("ids", [])
    rows = LIB.credits([str(i) for i in ids][:2000])
    groups: dict = {}
    for r in rows:
        groups.setdefault((r["source"], r["author"], r["license"]), []).append(r["name"])
    lines = []
    for (src, author, lic), names in sorted(groups.items()):
        who = "Reactome Icon Library" if src == "Reactome" else f"{author} (Bioicons)"
        lines.append({"text": f"{', '.join(sorted(set(names)))}: {who}, {lic}", "license": lic,
                      "license_url": library.LICENSE_URLS.get(lic, ""), "needs_credit": lic != "CC0",
                      "share_alike": "SA" in lic})
    return jsonify(lines=lines, count=len(rows))


# ---------- projects ----------
def _meta(p: Path) -> dict:
    d = json.loads(p.read_text())
    return {k: d.get(k) for k in ("id", "name", "created", "modified", "width_mm", "height_mm")} | {
        "thumb": (PROJECTS / f"{d['id']}.png").exists()}


@app.get("/api/projects")
def list_projects():
    out = []
    for p in PROJECTS.glob("*.json"):
        try:
            out.append(_meta(p))
        except (json.JSONDecodeError, KeyError):
            continue
    return jsonify(sorted(out, key=lambda r: r.get("modified") or 0, reverse=True))


@app.post("/api/projects")
def create_project():
    b = request.get_json(silent=True) or {}
    pid = uuid.uuid4().hex[:12]
    now = time.time()
    doc = {"id": pid, "name": str(b.get("name") or "Untitled figure")[:120], "created": now, "modified": now,
           "width_mm": float(b.get("width_mm") or 180), "height_mm": float(b.get("height_mm") or 120),
           "background": b.get("background", "#ffffff"), "canvas": b.get("canvas")}
    _write_json(PROJECTS / f"{pid}.json", doc)
    return jsonify(doc)


@app.get("/api/projects/<pid>")
def get_project(pid):
    p = PROJECTS / f"{pid}.json"
    return send_file(p, mimetype="application/json") if p.exists() else (jsonify(error="Not found"), 404)


@app.put("/api/projects/<pid>")
def save_project(pid):
    p = PROJECTS / f"{pid}.json"
    if not p.exists():
        return jsonify(error="Not found"), 404
    b = request.get_json(silent=True)
    if not isinstance(b, dict):
        return jsonify(error="Bad project data"), 400
    doc = json.loads(p.read_text())
    for k in ("name", "width_mm", "height_mm", "background", "canvas"):
        if k in b:
            doc[k] = b[k]
    doc["name"] = str(doc.get("name") or "Untitled figure")[:120]
    doc["modified"] = time.time()
    _write_json(p, doc)
    if isinstance(b.get("thumb"), str) and b["thumb"].startswith("data:image/png;base64,"):
        (PROJECTS / f"{pid}.png").write_bytes(base64.b64decode(b["thumb"].split(",", 1)[1]))
    return jsonify(ok=True, modified=doc["modified"])


@app.delete("/api/projects/<pid>")
def delete_project(pid):
    for ext in ("json", "png"):
        (PROJECTS / f"{pid}.{ext}").unlink(missing_ok=True)
    return jsonify(ok=True)


@app.post("/api/projects/<pid>/duplicate")
def duplicate_project(pid):
    p = PROJECTS / f"{pid}.json"
    if not p.exists():
        return jsonify(error="Not found"), 404
    doc = json.loads(p.read_text())
    doc["id"], doc["name"] = uuid.uuid4().hex[:12], f"{doc['name']} copy"[:120]
    doc["created"] = doc["modified"] = time.time()
    _write_json(PROJECTS / f"{doc['id']}.json", doc)
    if (PROJECTS / f"{pid}.png").exists():
        (PROJECTS / f"{doc['id']}.png").write_bytes((PROJECTS / f"{pid}.png").read_bytes())
    return jsonify(_meta(PROJECTS / f"{doc['id']}.json"))


@app.get("/api/projects/<pid>/thumb.png")
def project_thumb(pid):
    p = PROJECTS / f"{pid}.png"
    return send_file(p, mimetype="image/png", max_age=0) if p.exists() else ("", 404)


# ---------- export / import ----------
# fonts embedded in PDF exports so text keeps its exact face and symbols (µ, α, ↑, ±) come out right.
# Families the text panel offers map onto TrueType files macOS ships; Helvetica is set in its metric twin Arial.
FONT_DIR = Path(os.environ.get("BC_FONT_DIR", "/System/Library/Fonts/Supplemental"))
PDF_FONTS = {"arial": "Arial", "helvetica": "Arial", "helvetica neue": "Arial", "times new roman": "Times New Roman",
             "georgia": "Georgia", "courier new": "Courier New", "verdana": "Verdana", "trebuchet ms": "Trebuchet MS"}
FONT_STYLES = {"normal": "", "bold": " Bold", "italic": " Italic", "bolditalic": " Bold Italic"}


@app.get("/api/pdf-font")
def pdf_font():
    base = PDF_FONTS.get(request.args.get("family", "").strip().lower(), "Arial")
    style = FONT_STYLES.get(request.args.get("style", "normal"), "")
    for name in (base + style, base, "Arial" + style, "Arial"):
        f = FONT_DIR / f"{name}.ttf"
        if f.exists():
            return send_file(f, mimetype="font/ttf", max_age=86400)
    return jsonify(error="no font"), 404


TIFF_MAX_PIXELS = 250_000_000   # ~1200 dpi on a full journal page is 140 MP; far beyond this the Mac runs short of memory


def too_big(w: int, h: int) -> str:
    return (f"That export would be {w:,} × {h:,} pixels ({w * h / 1e6:.0f} megapixels); the largest TIFF BioCanvas writes is "
            f"{TIFF_MAX_PIXELS // 1_000_000} megapixels. Lower the dpi (600 is plenty for journals) or the artboard size.")


@app.post("/api/export/tiff")
def export_tiff():
    """PNG (rendered in the browser at the chosen dpi) -> TIFF with the dpi recorded, LZW-compressed, RGB or CMYK."""
    from PIL import Image, UnidentifiedImageError
    b = request.get_json(silent=True) or {}
    data = str(b.get("png", ""))
    if not data.startswith("data:image/png;base64,"):
        return jsonify(error="No image to convert. Try the export again."), 400
    try:
        dpi = max(72, min(2400, int(float(b.get("dpi") or 300))))
    except (TypeError, ValueError):
        return jsonify(error="The resolution must be a number of dpi between 72 and 2400."), 400
    try:
        raw = base64.b64decode(data.split(",", 1)[1], validate=True)
    except (binascii.Error, ValueError):
        return jsonify(error="The image data arrived damaged. Try the export again, or export PNG."), 400
    Image.MAX_IMAGE_PIXELS = TIFF_MAX_PIXELS
    try:
        img = Image.open(io.BytesIO(raw))   # reads only the header, so the size can be checked before decoding
        if img.width * img.height > TIFF_MAX_PIXELS:
            return jsonify(error=too_big(img.width, img.height)), 413
        img.load()
    except Image.DecompressionBombError:
        return jsonify(error="That export is too large for a TIFF. Lower the dpi or the artboard size."), 413
    except (UnidentifiedImageError, OSError, SyntaxError, ValueError):
        return jsonify(error="The image to convert couldn't be read. Try the export again, or export PNG."), 400
    except MemoryError:
        return jsonify(error="Not enough memory for a TIFF this large. Lower the dpi or the artboard size."), 413
    bg = Image.new("RGB", img.size, "white")
    bg.paste(img, mask=img.split()[-1] if img.mode in ("RGBA", "LA") else None)
    img = bg.convert("CMYK") if b.get("cmyk") else bg
    out = io.BytesIO()
    img.save(out, format="TIFF", dpi=(dpi, dpi), compression="tiff_lzw")
    out.seek(0)
    name = re.sub(r"[^\w\- ]+", "", str(b.get("name") or "figure")).strip() or "figure"
    return send_file(out, mimetype="image/tiff", as_attachment=True, download_name=f"{name}.tiff")


@app.post("/api/import/image")
def import_image():
    """Images the browser can't show (TIFF, e.g. microscopy) come back as PNG; others are returned as they are."""
    from PIL import Image
    f = request.files.get("file")
    if not f:
        return jsonify(error="No file"), 400
    raw = f.read()
    try:
        img = Image.open(io.BytesIO(raw))
        img.load()
    except Exception:
        return jsonify(error="That file isn't an image BioCanvas can read."), 400
    note = ""
    if img.mode in ("I;16", "I;16B", "I;16L", "I", "F"):
        # 16-bit / float (microscopy): map 0..the image's own maximum linearly onto 0..255 — no gamma, no clipping
        img = img.convert("F") if img.mode != "F" else img
        lo, hi = img.getextrema()
        top = hi if hi > 0 else 1.0
        img = img.point(lambda v: v * 255.0 / top + 0.5).convert("L")
        note = f"{f.filename}: high bit-depth image shown linearly, 0–{hi:g} → black–white. Adjust contrast in Fiji first if you need a different display range."
    elif img.mode not in ("RGB", "RGBA", "L", "LA"):
        img = img.convert("RGBA") if "A" in img.mode else img.convert("RGB")
    out = io.BytesIO()
    img.save(out, format="PNG")
    return jsonify(png="data:image/png;base64," + base64.b64encode(out.getvalue()).decode(), width=img.width,
                   height=img.height, name=f.filename, note=note)


# ---------- AI drafts through Claude Code ----------
JOBS: dict[str, dict] = {}
WORK = HOME / "work"

DRAFT_SHAPE = """{
  "title": "short figure title",
  "elements": [
    {"type": "icon", "icon": "<one id from icons.txt>", "x": 0, "y": 0, "w": 30, "label": "optional label"},
    {"type": "text", "text": "label text", "x": 0, "y": 0, "size": 9, "bold": false},
    {"type": "arrow", "from": [x, y], "to": [x, y], "style": "activate | inhibit | dashed | plain", "label": "optional"},
    {"type": "box", "x": 0, "y": 0, "w": 40, "h": 25, "label": "optional", "fill": "#hex or none", "round": true},
    {"type": "circle", "x": 0, "y": 0, "w": 40, "h": 40, "fill": "#hex", "label": "optional"},
    {"type": "membrane", "from": [x, y], "to": [x, y]},
    {"type": "panel", "letter": "A", "x": 0, "y": 0}
  ]
}"""


def _candidates(text: str, limit: int = 220) -> list:
    """Icons whose names match words in the request (so the prompt stays small), plus common basics."""
    words = {w for w in re.findall(r"[a-zA-Z][a-zA-Z0-9\-]{2,}", text.lower())} - {
        "the", "and", "with", "from", "into", "that", "this", "show", "figure", "draw", "make", "then", "for"}
    basics = ["cell", "nucleus", "mouse", "dna", "receptor", "antibody", "mitochondria", "syringe", "tube",
              "microscope", "virus", "bacteria", "protein", "ligand", "kinase"]
    seen, out = set(), []
    for w in list(words) + basics:
        stem = w[:-1] if w.endswith("s") and len(w) > 4 else w
        for r in LIB.search(stem, limit=12)["icons"]:
            if r["id"] not in seen:
                seen.add(r["id"])
                out.append(r)
        if len(out) >= limit:
            break
    return out[:limit]


def draft_prompt(desc: str, w: float, h: float) -> str:
    return f"""You are laying out a scientific figure for a biologist in BioCanvas. The artboard is {w:g} mm wide and \
{h:g} mm tall; coordinates are millimetres from the top-left corner. icons.txt in this folder lists the icons you may \
use (id, name, category), one per line.

The figure to draft:
\"\"\"{desc}\"\"\"

Lay out a clear, uncluttered first draft that a scientist will then polish: group related items, leave margins of at \
least 5 mm, keep text 7-10 pt, use arrows for processes ("activate" = arrowhead, "inhibit" = flat T-bar), use a \
"membrane" element for lipid bilayers, and add panel letters only if the figure has several panels. Only use icon ids \
that appear in icons.txt; if nothing fits, use a box or circle with a label instead. Do not invent data.

Reply with ONE JSON code block and nothing else, in this shape (x, y, w, h in mm; w for icons is their width):

{DRAFT_SHAPE}"""


def _draft_job(jid: str, desc: str, w: float, h: float) -> None:
    job = JOBS[jid]
    try:
        work = WORK / jid
        work.mkdir(parents=True, exist_ok=True)
        cands = _candidates(desc)
        (work / "icons.txt").write_text("\n".join(f"{r['id']}\t{r['name']}\t{r['category']}" for r in cands))
        text = cc.run(draft_prompt(desc, w, h), work, timeout=900)
        try:
            data = cc.extract_json(text)
        except ValueError:
            raise RuntimeError("Claude's reply wasn't in the expected format. Try again or rephrase.")
        allowed = {r["id"] for r in cands}
        els = []
        for e in data.get("elements", [])[:200]:
            if not isinstance(e, dict) or e.get("type") not in ("icon", "text", "arrow", "box", "circle", "membrane", "panel"):
                continue
            if e["type"] == "icon" and e.get("icon") not in allowed:
                e = {"type": "box", "x": e.get("x", 0), "y": e.get("y", 0), "w": e.get("w", 20), "h": e.get("w", 20),
                     "label": e.get("label") or e.get("icon", ""), "fill": "none", "round": True}
            els.append(e)
        job.update(state="done", result={"title": str(data.get("title", ""))[:200], "elements": els})
    except Exception as e:
        app.logger.exception("draft failed")
        job.update(state="error", error=str(e))
    finally:
        job["finished"] = time.time()


@app.post("/api/ai/draft")
def ai_draft():
    b = request.get_json(silent=True) or {}
    desc = str(b.get("description", "")).strip()[:4000]
    if len(desc) < 5:
        return jsonify(error="Describe the figure in a sentence or two."), 400
    if os.environ.get("BC_NO_CLAUDE_CODE") or not cc.status()["logged_in"]:
        return jsonify(error="AI drafts use Claude Code with your Claude plan. Use “Sign in to Claude” in the AI draft window."), 400
    if not LIB.ready():
        return jsonify(error="The icon library is still being prepared. Try again in a minute."), 409
    jid = uuid.uuid4().hex[:12]
    JOBS[jid] = {"state": "running", "started": time.time()}
    threading.Thread(target=_draft_job, args=(jid, desc, float(b.get("width_mm") or 180),
                                             float(b.get("height_mm") or 120)), daemon=True).start()
    return jsonify(job=jid)


@app.get("/api/ai/draft/<jid>")
def ai_draft_status(jid):
    return jsonify(JOBS.get(jid) or {"state": "unknown"})


@app.get("/api/claude/status")
def claude_status():
    return jsonify(cc.status(refresh=True))


@app.post("/api/claude/login")
def claude_login():
    cc.open_terminal(cc.login_command())
    return jsonify(ok=True)


if __name__ == "__main__":
    print(f"BioCanvas {VERSION} running at http://localhost:{PORT}  (data: {HOME})")
    if not LIB.ready() and not os.environ.get("BC_NO_LIBRARY_BUILD"):
        threading.Thread(target=_build_library, daemon=True).start()     # first launch: fetch the icons once
    if not os.environ.get("BC_NO_LIFECYCLE"):
        lifecycle.start()
    app.run(host="127.0.0.1", port=PORT, debug=False, threaded=True)
