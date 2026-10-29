#!/bin/bash
# Backup only: BioCanvas quits by itself when its browser tab is closed. This stops it if it is still running.
PORT="${BC_PORT:-8780}"
if curl -s -m 2 "http://localhost:$PORT/api/health" >/dev/null 2>&1; then
  curl -s -m 2 -X POST -H "X-BioCanvas: 1" "http://localhost:$PORT/api/quit" >/dev/null 2>&1; sleep 1
  lsof -nP -iTCP:"$PORT" -sTCP:LISTEN -t 2>/dev/null | xargs kill 2>/dev/null
  echo "BioCanvas stopped."
else
  echo "BioCanvas was not running."
fi
sleep 1
