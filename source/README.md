# BioCanvas (source)

Local Flask server + browser editor for scientific figures. See `../README-FIRST.txt` for what it does.

| file | role |
|---|---|
| `server.py` | Flask app: projects, icon library API, TIFF export/import, PDF fonts, AI drafts, lifecycle routes |
| `library.py` | downloads Bioicons + Reactome once into `$BC_HOME/library`, sanitises SVGs, search ranking, credits |
| `claude_code.py` | finds and runs the Claude Code CLI headless (`claude -p`) for AI drafts |
| `lifecycle.py`, `childguard.py` | quit when the last window closes / the launcher dies; child processes die with the server |
| `static/` | the editor (Fabric.js 5.3, jsPDF + svg2pdf.js for vector PDF), all vendored, no CDN |
| `launch.sh` | creates the venv, installs requirements, starts the server, opens the browser |
| `build_mac.sh` | refreshes `../BioCanvas.app` from this folder and writes a versioned zip |
| `macos/` | app bundle template and `make_icon.py` |

Environment: `BC_HOME` (data folder), `BC_PORT` (8780; tests and previews use 8781), `BC_NO_CLAUDE_CODE=1`
(AI drafts off), `BC_NO_LIBRARY_BUILD=1` (don't download icons), `BC_NO_LIFECYCLE=1` (don't quit when closed).

Tests (offline, fake Claude CLI, throwaway folders):

    "$HOME/Library/Application Support/BioCanvas/venv/bin/python" -m unittest discover tests -v

Icons keep their own licences (CC0, CC BY, CC BY-SA, MIT, BSD); BioCanvas tracks them per icon and writes credits.
