"""BioCanvas icon library: free, properly licensed scientific icons, downloaded once and kept offline.

Sources (each icon keeps its own licence, author and source so figures can credit them):
* Bioicons (https://bioicons.com, github.com/duerrsimon/bioicons): ~2,800 icons, licences per icon
  (CC0, CC BY 3.0/4.0, CC BY-SA 3.0/4.0, MIT, BSD).
* Reactome Icon Library (https://reactome.org/icon-lib): ~2,500 icons of proteins, receptors, compounds, cells,
  tissues and arrows, CC BY 4.0.
Icons heavier than MAX_BYTES (almost always an embedded photo) are skipped. Scripts and event handlers are stripped
from every SVG. The result lives in <home>/library: icons/<source>/<id>.svg and index.json.
"""
from __future__ import annotations

import html
import io
import json
import re
import shutil
import ssl
import tarfile
import threading
import time
import urllib.request
import zipfile
import xml.etree.ElementTree as ET
from pathlib import Path

try:
    import certifi
    _SSL = ssl.create_default_context(cafile=certifi.where())
except ImportError:  # pragma: no cover
    _SSL = ssl.create_default_context()

UA = "Mozilla/5.0 (Macintosh) BioCanvas/1.0 (personal figure tool)"
BIOICONS_ZIP = "https://codeload.github.com/duerrsimon/bioicons/zip/refs/heads/main"
REACTOME_TGZ = "https://reactome.org/icon/icon-lib-svg.tgz"
REACTOME_PAGE = "https://reactome.org/icon-lib/{}"
REACTOME_CATS = ["arrow", "background", "cell_element", "cell_type", "compound", "human_tissue", "protein",
                 "receptor", "therapeutic", "transporter"]
MAX_BYTES = 600_000
LICENSES = {"cc-0": "CC0", "cc-by-3.0": "CC BY 3.0", "cc-by-4.0": "CC BY 4.0", "cc-by-sa-3.0": "CC BY-SA 3.0",
            "cc-by-sa-4.0": "CC BY-SA 4.0", "mit": "MIT", "bsd": "BSD"}
LICENSE_URLS = {"CC0": "https://creativecommons.org/publicdomain/zero/1.0/",
                "CC BY 3.0": "https://creativecommons.org/licenses/by/3.0/",
                "CC BY 4.0": "https://creativecommons.org/licenses/by/4.0/",
                "CC BY-SA 3.0": "https://creativecommons.org/licenses/by-sa/3.0/",
                "CC BY-SA 4.0": "https://creativecommons.org/licenses/by-sa/4.0/",
                "MIT": "https://opensource.org/licenses/MIT", "BSD": "https://opensource.org/licenses/BSD-3-Clause"}

progress = {"state": "idle", "step": "", "done": 0, "total": 0, "error": None, "started": None}
_lock = threading.Lock()


def _get(url: str, timeout: int = 300) -> bytes:
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    with urllib.request.urlopen(req, timeout=timeout, context=_SSL) as r:
        return r.read()


_SCRIPT = re.compile(r"<script\b.*?</script\s*>", re.S | re.I)
_ON = re.compile(r"\s+on[a-z]+\s*=\s*(\"[^\"]*\"|'[^']*')", re.I)
_JSHREF = re.compile(r"(href\s*=\s*[\"'])\s*javascript:[^\"']*", re.I)
_META = re.compile(r"<metadata\b.*?</metadata\s*>|<sodipodi:namedview\b[^>]*/>|<sodipodi:namedview\b[^>]*>.*?</sodipodi:namedview\s*>",
                   re.S | re.I)


def clean_svg(text: str) -> str:
    """Remove anything that could run (scripts, on* handlers, javascript: links) and editor-only metadata."""
    text = _SCRIPT.sub("", text)
    text = _ON.sub("", text)
    text = _JSHREF.sub(r"\1#", text)
    return _META.sub("", text)


def valid_svg(text: str) -> bool:
    """Only keep icons that are well-formed SVG (empty or broken files would show as blank tiles)."""
    try:
        root = ET.fromstring(text.encode("utf-8"))
    except ET.ParseError:
        return False
    return root.tag.rsplit("}", 1)[-1] == "svg"


def pretty(name: str) -> str:
    name = re.sub(r"\.(drawio\.)?svg$", "", name)
    name = re.sub(r"[_]+", " ", name).strip()
    return name[:1].upper() + name[1:]


def safe_id(text: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", text.lower()).strip("-")[:80] or "icon"


def _set(**kw):
    with _lock:
        progress.update(kw)


def build(home: Path, sources: tuple = ("bioicons", "reactome")) -> dict:
    """Download and index the libraries into home/library (atomically: a failed build keeps the old library)."""
    lib, tmp = home / "library", home / "library.tmp"
    shutil.rmtree(tmp, ignore_errors=True)
    (tmp / "icons").mkdir(parents=True)
    index, skipped = [], 0
    _set(state="running", step="Starting", done=0, total=0, error=None, started=time.time())
    try:
        if "bioicons" in sources:
            _set(step="Downloading Bioicons (about 230 MB)")
            z = zipfile.ZipFile(io.BytesIO(_get(BIOICONS_ZIP)))
            meta_names = [n for n in z.namelist() if n.endswith("static/icons/icons.json")]
            authors_names = [n for n in z.namelist() if n.endswith("static/icons/authors.json")]
            authors = json.loads(z.read(authors_names[0])) if authors_names else {}
            files = [i for i in z.infolist() if "/static/icons/" in i.filename and i.filename.endswith(".svg")]
            _set(step="Preparing Bioicons", total=len(files), done=0)
            out = tmp / "icons" / "bioicons"
            out.mkdir()
            seen = set()
            for k, info in enumerate(files):
                parts = info.filename.split("/static/icons/", 1)[1].split("/")
                if len(parts) < 4:
                    continue
                lic, cat, author, fname = parts[0], parts[1], parts[2], "/".join(parts[3:])
                if info.file_size > MAX_BYTES:
                    skipped += 1
                    continue
                svg = clean_svg(z.read(info).decode("utf-8", "replace"))
                if not valid_svg(svg):
                    skipped += 1
                    continue
                base = safe_id(f"{cat}-{author}-{fname}")
                iid, n = base, 2
                while iid in seen:
                    iid, n = f"{base}-{n}", n + 1
                seen.add(iid)
                (out / f"{iid}.svg").write_text(svg)
                license_ = LICENSES.get(lic, lic.upper())
                index.append({"id": f"bioicons/{iid}", "name": pretty(fname.split("/")[-1]),
                              "category": cat.replace("_", " "), "source": "Bioicons", "license": license_,
                              "author": author.replace("-", " ").title() if author.islower() else author,
                              "author_url": authors.get(author, ""), "kb": round(info.file_size / 1024)})
                if k % 50 == 0:
                    _set(done=k)
        if "reactome" in sources:
            _set(step="Reading Reactome icon names", done=0, total=len(REACTOME_CATS))
            names = {}
            for k, cat in enumerate(REACTOME_CATS):
                page = _get(REACTOME_PAGE.format(cat), timeout=60).decode("utf-8", "replace")
                for rid, alt in re.findall(r'<img src="/icon/(R-ICO-\d+)\.svg" alt="([^"]*)"', page):
                    names[rid] = (html.unescape(alt).strip(), cat.replace("_", " ").title())
                _set(done=k + 1)
            _set(step="Downloading Reactome icons (about 8 MB)")
            t = tarfile.open(fileobj=io.BytesIO(_get(REACTOME_TGZ)), mode="r:gz")
            members = [m for m in t.getmembers() if m.isfile() and m.name.endswith(".svg")]
            _set(step="Preparing Reactome icons", total=len(members), done=0)
            out = tmp / "icons" / "reactome"
            out.mkdir()
            for k, m in enumerate(members):
                rid = re.search(r"(R-ICO-\d+)", m.name)
                if not rid or m.size > MAX_BYTES:
                    skipped += 1
                    continue
                rid = rid.group(1)
                name, cat = names.get(rid, (rid, "Other"))
                svg = clean_svg(t.extractfile(m).read().decode("utf-8", "replace"))
                if not valid_svg(svg):
                    skipped += 1
                    continue
                (out / f"{rid}.svg").write_text(svg)
                index.append({"id": f"reactome/{rid}", "name": name, "category": cat, "source": "Reactome",
                              "license": "CC BY 4.0", "author": "Reactome", "author_url": "https://reactome.org/icon-lib",
                              "kb": round(m.size / 1024)})
                if k % 100 == 0:
                    _set(done=k)
        index.sort(key=lambda r: (r["name"].lower(), r["source"]))
        (tmp / "index.json").write_text(json.dumps({"built": time.time(), "count": len(index), "skipped": skipped,
                                                    "icons": index}))
        shutil.rmtree(lib, ignore_errors=True)
        tmp.rename(lib)
        _set(state="done", step=f"{len(index)} icons ready", done=len(index), total=len(index))
        return {"count": len(index), "skipped": skipped}
    except Exception as e:
        shutil.rmtree(tmp, ignore_errors=True)
        _set(state="error", error=f"{type(e).__name__}: {e}")
        raise


# what a biologist reaches for first: shown when the library opens with no search
FEATURED = ["cell", "mouse", "nucleus", "mitochondri", "dna", "antibody", "receptor", "virus", "bacteri", "neuron", "macrophage",
            "t cell", "red blood", "heart", "liver", "kidney", "lung", "brain", "petri", "pipette", "tube", "flask", "syringe",
            "microscope", "western", "gel", "sequenc", "crispr", "plasmid", "protein", "enzyme", "membrane", "vesicle", "rat",
            "zebrafish", "drosophila", "yeast", "human", "tumor", "stem cell", "blood vessel", "muscle", "adipo", "chromosome"]


class Library:
    """Loaded index with search. Reloads itself when index.json changes."""

    def __init__(self, home: Path):
        self.home, self._mtime, self.icons, self.by_id = home, None, [], {}

    @property
    def index_path(self) -> Path:
        return self.home / "library" / "index.json"

    def ready(self) -> bool:
        return self.index_path.exists()

    def _load(self):
        if not self.ready():
            self.icons, self.by_id, self.version = [], {}, "0"
            return
        m = self.index_path.stat().st_mtime
        if m != self._mtime:
            data = json.loads(self.index_path.read_text())
            self.icons = data["icons"]
            self.version = str(int(data.get("built") or m))   # icon URLs carry this, so a rebuilt library is never stale
            for r in self.icons:
                r["_hay"] = f"{r['name']} {r['category']} {r['author']} {r['source']}".lower()
            self.by_id = {r["id"]: r for r in self.icons}
            self._mtime = m

    def _featured_rank(self) -> dict:
        """Up to three icons per everyday term (word-start match, smallest files first), interleaved across terms."""
        if getattr(self, "_feat_mtime", None) == self._mtime:
            return self._feat
        per = []
        for f in FEATURED:
            pat = re.compile(r"(^|[\s\-_(])" + re.escape(f))
            picks = sorted((r for r in self.icons if pat.search(r["name"].lower())), key=lambda r: (len(r["name"]), r["kb"]))[:3]
            per.append(picks)
        order, seen = [], set()
        for k in range(3):
            for picks in per:
                if k < len(picks) and picks[k]["id"] not in seen:
                    seen.add(picks[k]["id"]); order.append(picks[k]["id"])
        self._feat, self._feat_mtime = {iid: i for i, iid in enumerate(order)}, self._mtime
        return self._feat

    def categories(self) -> list:
        self._load()
        counts: dict = {}
        for r in self.icons:
            counts[(r["source"], r["category"])] = counts.get((r["source"], r["category"]), 0) + 1
        return [{"source": s, "category": c, "count": n} for (s, c), n in sorted(counts.items())]

    def search(self, q: str = "", source: str = "", category: str = "", license_: str = "", offset: int = 0,
               limit: int = 120) -> dict:
        self._load()
        words = [w for w in re.split(r"\s+", q.lower().strip()) if w]
        hits = []
        for r in self.icons:
            if source and r["source"].lower() != source.lower() or category and r["category"] != category:
                continue
            if license_ == "free" and r["license"] not in ("CC0", "MIT", "BSD"):
                continue
            if words and not all(w in r["_hay"] for w in words):
                continue
            score = 0
            if words:   # exact name, then "cell-1"-style variants, whole-word starts, prefixes, anywhere in the name, tags only
                n, w0 = r["name"].lower(), words[0]
                base = re.sub(r"[\s\-_]*\d+$", "", n)
                score = (0 if n == q.lower().strip() else 1 if base == q.lower().strip()
                         else 2 if re.match(re.escape(w0) + r"($|[\s\-_(])", n) else 3 if n.startswith(w0)
                         else 4 if re.search(r"(^|[\s\-_(])" + re.escape(w0), n) else 5 if w0 in n else 6)
            hits.append((score, r))
        if not words and not category:     # no search: a varied mix of everyday biology icons first
            rank = self._featured_rank()
            hits = [(rank.get(r["id"], 10_000), r) for _, r in hits]
        hits.sort(key=lambda t: (t[0], len(t[1]["name"]) if words else 0, t[1]["name"].lower()))
        page = [{k: v for k, v in r.items() if k != "_hay"} for _, r in hits[offset:offset + limit]]
        return {"total": len(hits), "offset": offset, "icons": page}

    def get(self, iid: str):
        self._load()
        return self.by_id.get(iid)

    def path(self, iid: str):
        r = self.get(iid)
        if not r:
            return None
        src, name = iid.split("/", 1)
        p = (self.home / "library" / "icons" / src / f"{name}.svg").resolve()
        return p if (self.home / "library").resolve() in p.parents and p.exists() else None

    def credits(self, ids: list) -> list:
        self._load()
        return [self.by_id[i] for i in ids if i in self.by_id]
