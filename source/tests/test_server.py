"""Server tests. Run from source/:   <venv>/bin/python -m unittest discover tests -v
Uses a throwaway data folder, a four-icon library and a fake `claude` CLI: nothing downloads, nothing touches your
figures, and the Claude plan is never used.
"""

import base64
import io
import json
import os
import sys
import tempfile
import time
import unittest
import warnings
from pathlib import Path

HOME = Path(tempfile.mkdtemp(prefix="bc-test-"))
os.environ["BC_HOME"] = str(HOME)
os.environ.pop("BC_NO_CLAUDE_CODE", None)
os.environ.pop("ANTHROPIC_API_KEY", None)
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from PIL import Image  # noqa: E402

import claude_code as cc  # noqa: E402
import library  # noqa: E402
import server  # noqa: E402
from tests.util import fake_cli, make_library  # noqa: E402

H = {"X-BioCanvas": "1"}


def png_data_url(size=(40, 20), color=(255, 0, 0, 255)) -> str:
    out = io.BytesIO()
    Image.new("RGBA", size, color).save(out, format="PNG")
    return "data:image/png;base64," + base64.b64encode(out.getvalue()).decode()


class ServerTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        warnings.simplefilter("ignore", ResourceWarning)   # Flask test client keeps send_file handles open
        server.app.logger.disabled = True                    # the error tests log tracebacks on purpose
        server.app.testing = True
        make_library(HOME)
        cls.c = server.app.test_client()

    def setUp(self):
        cc._status_cache["value"] = None
        self._orig_find = cc.find_cli

    def tearDown(self):
        cc.find_cli = self._orig_find
        cc._status_cache["value"] = None

    def use_cli(self, path):
        cc.find_cli = lambda: path
        cc._status_cache["value"] = None

    def new_project(self, **kw):
        r = self.c.post("/api/projects", json={"name": "Test figure", "width_mm": 85, "height_mm": 60, **kw}, headers=H)
        self.assertEqual(r.status_code, 200)
        return r.get_json()

    # ---------- safety ----------
    def test_mutations_need_header(self):
        self.assertEqual(self.c.post("/api/projects", json={}).status_code, 403)
        self.assertEqual(self.c.post("/api/quit").status_code, 403)
        self.assertEqual(self.c.delete("/api/projects/0123456789ab").status_code, 403)

    def test_foreign_host_blocked(self):
        r = self.c.get("/api/projects", headers={"Host": "evil.example.com"})
        self.assertEqual(r.status_code, 403)

    def test_bad_project_ids_rejected(self):
        for bad in ("..%2f..%2fetc", "ZZZZZZZZZZZZ", "0123"):
            r = self.c.get(f"/api/projects/{bad}")
            self.assertIn(r.status_code, (400, 403, 404), bad)

    def test_health(self):
        d = self.c.get("/api/health").get_json()
        self.assertEqual(d["app"], "biocanvas")
        self.assertEqual(d["version"], (Path(server.__file__).parent / "VERSION").read_text().strip())
        self.assertTrue(d["library"])

    # ---------- projects ----------
    def test_project_roundtrip(self):
        p = self.new_project()
        canvas = {"version": "5.3.0", "objects": [{"type": "bcArrow", "x1": 0, "y1": 0, "x2": 10, "y2": 0, "arrowStyle": "inhibit"}]}
        r = self.c.put(f"/api/projects/{p['id']}", json={"name": "Renamed", "canvas": canvas, "thumb": png_data_url()}, headers=H)
        self.assertEqual(r.status_code, 200)
        d = json.loads(self.c.get(f"/api/projects/{p['id']}").data)
        self.assertEqual(d["name"], "Renamed")
        self.assertEqual(d["canvas"]["objects"][0]["arrowStyle"], "inhibit")
        self.assertEqual(d["width_mm"], 85)
        listed = {x["id"]: x for x in self.c.get("/api/projects").get_json()}
        self.assertTrue(listed[p["id"]]["thumb"])
        self.assertEqual(self.c.get(f"/api/projects/{p['id']}/thumb.png").status_code, 200)

    def test_duplicate_and_delete(self):
        p = self.new_project()
        dup = self.c.post(f"/api/projects/{p['id']}/duplicate", headers=H).get_json()
        self.assertNotEqual(dup["id"], p["id"])
        self.assertTrue(dup["name"].endswith("copy"))
        self.assertEqual(self.c.delete(f"/api/projects/{dup['id']}", headers=H).status_code, 200)
        self.assertEqual(self.c.get(f"/api/projects/{dup['id']}").status_code, 404)

    def test_bad_save_rejected(self):
        p = self.new_project()
        r = self.c.put(f"/api/projects/{p['id']}", data="not json", headers={**H, "Content-Type": "application/json"})
        self.assertEqual(r.status_code, 400)

    # ---------- library ----------
    def test_search_ranks_exact_names_first(self):
        d = self.c.get("/api/library/search?q=cell").get_json()
        self.assertEqual(d["icons"][0]["name"], "Cell-1")
        self.assertEqual(self.c.get("/api/library/search?q=receptor&source=reactome").get_json()["total"], 1)
        self.assertEqual(self.c.get("/api/library/search?q=&license=free").get_json()["total"], 1)

    def test_icon_served_with_strict_csp(self):
        r = self.c.get("/icon/bioicons/animals-test-mouse-svg.svg")
        self.assertEqual(r.status_code, 200)
        self.assertIn("script-src 'none'", r.headers.get("Content-Security-Policy", ""))
        self.assertEqual(self.c.get("/icon/bioicons/..%2f..%2findex.json.svg").status_code, 404)

    def test_icon_urls_are_versioned_by_library_build(self):
        v = self.c.get("/api/library/status").get_json()["version"]
        self.assertTrue(v and v != "0")
        fresh = self.c.get(f"/icon/bioicons/animals-test-mouse-svg.svg?v={v}")
        self.assertIn("immutable", fresh.headers["Cache-Control"])
        self.assertEqual(self.c.get("/icon/bioicons/animals-test-mouse-svg.svg").headers["Cache-Control"], "no-cache")
        self.assertEqual(self.c.get("/icon/bioicons/animals-test-mouse-svg.svg?v=old").headers["Cache-Control"], "no-cache")

    def test_credits_group_by_author_and_flag_share_alike(self):
        ids = ["bioicons/animals-test-mouse-svg", "bioicons/cell-types-test-cell-balance-svg", "reactome/R-ICO-000001"]
        d = self.c.post("/api/library/credits", json={"ids": ids}, headers=H).get_json()
        self.assertEqual(d["count"], 3)
        by_lic = {x["license"]: x for x in d["lines"]}
        self.assertFalse(by_lic["CC0"]["needs_credit"])
        self.assertTrue(by_lic["CC BY-SA 4.0"]["share_alike"])
        self.assertIn("Reactome Icon Library", by_lic["CC BY 4.0"]["text"])

    # ---------- export / import ----------
    def test_tiff_export_records_dpi_and_cmyk(self):
        r = self.c.post("/api/export/tiff", json={"png": png_data_url(), "dpi": 600, "cmyk": True, "name": "fig/../x"}, headers=H)
        self.assertEqual(r.status_code, 200)
        self.assertNotIn("/", r.headers["Content-Disposition"].split("filename=")[1])
        img = Image.open(io.BytesIO(r.data))
        self.assertEqual(img.mode, "CMYK")
        self.assertEqual(round(img.info["dpi"][0]), 600)
        self.assertEqual(img.info.get("compression"), "tiff_lzw")

    def test_tiff_export_rejects_bad_input_clearly(self):
        def post(**body):
            return self.c.post("/api/export/tiff", json={"png": png_data_url(), "dpi": 300, **body}, headers=H)
        r = post(png="data:image/png;base64,@@not base64@@")
        self.assertEqual(r.status_code, 400)
        self.assertIn("damaged", r.get_json()["error"])
        r = post(png="data:image/png;base64," + base64.b64encode(b"definitely not a png").decode())
        self.assertEqual(r.status_code, 400)
        self.assertIn("couldn't be read", r.get_json()["error"])
        r = post(dpi="three hundred")
        self.assertEqual(r.status_code, 400)
        self.assertIn("dpi", r.get_json()["error"])
        self.assertEqual(post(dpi="600").status_code, 200)

    def test_tiff_export_too_large_is_413_with_advice(self):
        import struct
        import zlib
        def chunk(kind, data):
            return struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data) & 0xFFFFFFFF)
        # a PNG header that claims 20,000 × 20,000 pixels (400 megapixels); it is refused before anything is decoded
        png = b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", 20000, 20000, 8, 2, 0, 0, 0)) + chunk(b"IEND", b"")
        r = self.c.post("/api/export/tiff", json={"png": "data:image/png;base64," + base64.b64encode(png).decode(), "dpi": 1200}, headers=H)
        self.assertEqual(r.status_code, 413)
        self.assertIn("megapixels", r.get_json()["error"])

    def test_16bit_tiff_import_is_scaled_linearly(self):
        img = Image.new("I;16", (4, 1))
        for x, v in enumerate((0, 1000, 2000, 4000)):
            img.putpixel((x, 0), v)
        raw = io.BytesIO()
        img.save(raw, format="TIFF")
        r = self.c.post("/api/import/image", data={"file": (io.BytesIO(raw.getvalue()), "cells.tif")}, headers=H,
                        content_type="multipart/form-data")
        d = r.get_json()
        self.assertEqual(r.status_code, 200, d)
        out = Image.open(io.BytesIO(base64.b64decode(d["png"].split(",", 1)[1])))
        self.assertEqual([out.getpixel((x, 0)) for x in range(4)], [0, 64, 128, 255])
        self.assertIn("0–4000", d["note"])

    def test_import_rejects_non_images(self):
        r = self.c.post("/api/import/image", data={"file": (io.BytesIO(b"hello"), "x.tif")}, headers=H,
                        content_type="multipart/form-data")
        self.assertEqual(r.status_code, 400)

    def test_pdf_font_served(self):
        r = self.c.get("/api/pdf-font?family=Helvetica&style=bold")
        if r.status_code == 404:
            self.skipTest("no system TrueType fonts on this machine")
        self.assertEqual(r.mimetype, "font/ttf")

    # ---------- AI drafts (fake Claude Code) ----------
    def run_draft(self, reply):
        self.use_cli(fake_cli(reply))
        r = self.c.post("/api/ai/draft", json={"description": "A mouse next to a cell", "width_mm": 120, "height_mm": 80}, headers=H)
        self.assertEqual(r.status_code, 200, r.get_json())
        jid = r.get_json()["job"]
        for _ in range(100):
            st = self.c.get(f"/api/ai/draft/{jid}").get_json()
            if st["state"] != "running":
                return st
            time.sleep(0.1)
        self.fail("draft never finished")

    def test_draft_places_known_icons_and_replaces_unknown(self):
        reply = "```json\n" + json.dumps({"title": "T", "elements": [
            {"type": "icon", "icon": "bioicons/animals-test-mouse-svg", "x": 10, "y": 10, "w": 20},
            {"type": "icon", "icon": "bioicons/made-up", "x": 40, "y": 10, "w": 20, "label": "Liver"},
            {"type": "arrow", "x1": 30, "y1": 20, "x2": 40, "y2": 20, "style": "activate"},
            {"type": "script", "x": 0}]}) + "\n```"
        st = self.run_draft(reply)
        self.assertEqual(st["state"], "done", st)
        types = [e["type"] for e in st["result"]["elements"]]
        self.assertEqual(types, ["icon", "box", "arrow"])
        self.assertEqual(st["result"]["elements"][1]["label"], "Liver")

    def test_draft_bad_reply_is_an_error_not_a_crash(self):
        st = self.run_draft("Sorry, I can't do that.")
        self.assertEqual(st["state"], "error")

    def test_draft_needs_login_and_description(self):
        self.use_cli(None)
        r = self.c.post("/api/ai/draft", json={"description": "A mouse next to a cell"}, headers=H)
        self.assertEqual(r.status_code, 400)
        self.use_cli(fake_cli("{}"))
        self.assertEqual(self.c.post("/api/ai/draft", json={"description": "x"}, headers=H).status_code, 400)


class LibraryTests(unittest.TestCase):
    def test_clean_svg_removes_active_content(self):
        dirty = ('<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"><script>alert(2)</script>'
                 '<a href="javascript:alert(3)"><rect width="1" height="1" onclick="x()"/></a></svg>')
        clean = library.clean_svg(dirty)
        for bad in ("onload", "<script", "javascript:", "onclick"):
            self.assertNotIn(bad, clean)
        self.assertTrue(library.valid_svg(clean))

    def test_inkscape_namedview_removed_whole(self):
        svg = ('<svg xmlns="http://www.w3.org/2000/svg" xmlns:sodipodi="http://sodipodi.sourceforge.net/DTD/sodipodi-0.dtd" '
               'xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape"><sodipodi:namedview id="n">'
               '<inkscape:page x="0" y="0"/></sodipodi:namedview><circle r="1"/></svg>')
        clean = library.clean_svg(svg)
        self.assertNotIn("namedview", clean)
        self.assertNotIn("inkscape:page", clean)
        self.assertTrue(library.valid_svg(clean))

    def test_invalid_svgs_are_rejected(self):
        self.assertFalse(library.valid_svg(""))
        self.assertFalse(library.valid_svg("<svg><g></svg>"))
        self.assertFalse(library.valid_svg("<html></html>"))


if __name__ == "__main__":
    unittest.main(verbosity=2)
