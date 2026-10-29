#!/bin/bash
# Same as double-clicking "BioCanvas.app", but inside a Terminal window so you can see every message.
cd "$(dirname "$0")"
MODE=terminal exec /bin/bash "BioCanvas.app/Contents/Resources/app/launch.sh"
