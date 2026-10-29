"""Shared test helpers: a tiny icon library and a fake `claude` CLI, so tests never download or spend the Claude plan."""
import json
import stat
import tempfile
import textwrap
import time
from pathlib import Path

SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><circle cx="5" cy="5" r="4" fill="{c}"/></svg>'
ICONS = [
    ("bioicons", "animals-test-mouse-svg", "Mouse", "Animals", "Bioicons", "CC0", "Test Author"),
    ("bioicons", "cell-types-test-cell-1-svg", "Cell-1", "Cell types", "Bioicons", "CC BY 3.0", "Servier"),
    ("bioicons", "cell-types-test-cell-balance-svg", "Cell balance", "Cell types", "Bioicons", "CC BY-SA 4.0", "Someone"),
    ("reactome", "R-ICO-000001", "Receptor tyrosine kinase", "Receptor", "Reactome", "CC BY 4.0", "Reactome"),
]


def make_library(home: Path) -> None:
    lib = home / "library"
    index = []
    for src, iid, name, cat, source, lic, author in ICONS:
        (lib / "icons" / src).mkdir(parents=True, exist_ok=True)
        (lib / "icons" / src / f"{iid}.svg").write_text(SVG.format(c="#4c6ef5"))
        index.append({"id": f"{src}/{iid}", "name": name, "category": cat, "source": source, "license": lic,
                      "author": author, "author_url": "", "kb": 1})
    (lib / "index.json").write_text(json.dumps({"built": time.time(), "count": len(index), "skipped": 0, "icons": index}))


def fake_cli(reply: str, is_error=False, delay=0.0) -> str:
    """A stand-in for the `claude` binary: answers `auth status` and `-p` like the real one."""
    d = Path(tempfile.mkdtemp(prefix="bc-fakecli-"))
    path = d / "claude"
    payload = json.dumps({"type": "result", "is_error": is_error, "result": reply})
    path.write_text(textwrap.dedent(f"""\
        #!/bin/sh
        if [ "$1" = "auth" ]; then echo '{{"loggedIn": true, "authMethod": "claude.ai"}}'; exit 0; fi
        sleep {delay}
        cat <<'JSON'
        {payload}
        JSON
        """))
    path.chmod(path.stat().st_mode | stat.S_IEXEC)
    return str(path)
