#!/bin/sh
# Renders the pictures for the popups of the four corner tiles and packs them into the game.
#   tools/blender/landmarks/corners.sh [start island festival jet]     (all four when none is named; about a minute each on an M1)
# Add DRAFT=1 for a quick small render only. The renders stay in $CORNER_DIR (default: a temporary folder).
set -e
here=$(cd "$(dirname "$0")" && pwd)
root=$(cd "$here/../../.." && pwd)
work=${CORNER_DIR:-$(mktemp -d)}
[ $# -gt 0 ] || set -- start island festival jet
run() { blender -b --factory-startup --python-exit-code 1 --python "$@"; }
mkdir -p "$work/raw"
FINE=1 blender -b --factory-startup --python-exit-code 1 --python "$here/../world/corners.py" -- "$work/raw"
run "$here/../world/islands.py" -- "$work/raw" vehicles sakura sakura_a nusantara nusantara_b
if [ -n "$DRAFT" ]; then
  run "$here/corners.py" -- "$work/raw" "$work" draft "$@"
else
  run "$here/corners.py" -- "$work/raw" "$work" final "$@"
  run "$here/pack.py" -- "$work" "$root/apps/client/src/assets/corners" "$@"
fi
echo "Renders are in $work"
