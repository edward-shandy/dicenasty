#!/bin/zsh
# Builds the world models (islands, boats, sky, the board frame, the Wonders and the corner scenes on it) and the islands' height maps.
# Usage: tools/blender/world/build.sh [name ...]   e.g. build.sh sakura sakura_a
cd ${0:a:h}
OUT=${OUT:-../../../apps/client/public/models/world}
RAW=$(mktemp -d)
mkdir -p $OUT
board=(frame pyramids machu_picchu great_wall moai)
corners=(corner_start corner_island corner_festival corner_jet)
names=($@)
if [[ $# -eq 0 ]]; then
  names=(vehicles gondola $board $corners)
  for t in nusantara sakura mediterranean alpine volcano; do names+=($t ${t}_a ${t}_b); done
fi
logs=$(mktemp -d)
for n in $names; do
  script=islands.py
  [[ ${board[(Ie)$n]} -gt 0 ]] && script=board.py
  [[ ${corners[(Ie)$n]} -gt 0 ]] && script=corners.py
  blender -b --factory-startup --python $script -- $RAW $n > $logs/$n.log 2>&1 &
done
wait
for n in $names; do grep -hE "==|Error|line [0-9]" $logs/$n.log; done
node ../../pack-glb.mjs $RAW $OUT
cp $RAW/*.json(N) $OUT/ 2>/dev/null
rm -r $logs $RAW
