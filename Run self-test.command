#!/bin/bash
# Checks the BioCanvas installation offline (about 40 seconds). Uses a throwaway folder; your figures are untouched,
# nothing is downloaded and your Claude plan is not used (a stand-in for Claude Code answers instead).
cd "$(dirname "$0")/BioCanvas.app/Contents/Resources/app" || exit 1
PY="$HOME/Library/Application Support/BioCanvas/venv/bin/python"
if [ ! -x "$PY" ]; then echo "Open BioCanvas once first (it installs its packages), then run this again."; read -r -p "Press Enter to close."; exit 1; fi
echo ">> Running the BioCanvas self-test…"
"$PY" -W ignore -m unittest discover tests -v 2>&1 | grep -E "ok$|FAIL|ERROR|Ran |^OK|FAILED|skipped"
echo; read -r -p "Press Enter to close."
