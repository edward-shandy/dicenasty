#!/bin/sh
# Renders the Buy popup's landmark pictures and packs them into the game.
#   tools/blender/landmarks/build.sh name …      (names as in ALL in landmarks.py; one to two minutes each on an M1)
# Add DRAFT=1 for a quick small render only. The renders stay in $LANDMARK_DIR (default: a temporary folder).
set -e
here=$(cd "$(dirname "$0")" && pwd)
root=$(cd "$here/../../.." && pwd)
work=${LANDMARK_DIR:-$(mktemp -d)}
[ $# -gt 0 ] || { sed -n 2,4p "$0"; exit 1; }
run() { blender -b --factory-startup --python-exit-code 1 --python "$@"; }
if [ -n "$DRAFT" ]; then
  run "$here/landmarks.py" -- "$work" draft "$@"
else
  run "$here/landmarks.py" -- "$work" final "$@"
  run "$here/pack.py" -- "$work" "$root/apps/client/src/assets/landmarks" "$@"
fi
echo "Renders are in $work"
