#!/bin/sh
# Renders the loading screen's pictures from the current islands and packs them into the game.
#   tools/blender/voyage/build.sh [theme …]     (all five when no theme is given; about two minutes each on an M1)
# The renders stay in $VOYAGE_DIR (default: a temporary folder); packing needs all five there to frame the boats alike.
set -e
here=$(cd "$(dirname "$0")" && pwd)
root=$(cd "$here/../../.." && pwd)
work=${VOYAGE_DIR:-$(mktemp -d)}
[ $# -gt 0 ] || set -- nusantara sakura mediterranean alpine volcano
run() { blender -b --factory-startup --python-exit-code 1 --python "$@"; }
for theme; do
  run "$here/../world/islands.py" -- "$work" "$theme"
  for shape in wide tall; do run "$here/voyage.py" -- "$work" "$work" "$theme" "$shape" 1 96; done
done
run "$here/pack.py" -- "$work" "$root/apps/client/src/assets/voyage"
echo "Renders are in $work. If pack.py printed other boat positions, copy them to .voyage__boat in style.css."
