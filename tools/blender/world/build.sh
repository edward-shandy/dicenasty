#!/bin/zsh
# Builds the world models (islands, frame, boats, sky and sea life) and their height maps.
# Usage: tools/blender/world/build.sh [name ...]   e.g. build.sh sakura sakura_a
cd ${0:a:h}
OUT=${OUT:-../../../apps/client/public/models/world}
RAW=$(mktemp -d)
mkdir -p $OUT
names=($@)
if [[ $# -eq 0 ]]; then
  names=(vehicles gondola frame)
  for t in nusantara sakura mediterranean alpine volcano; do names+=($t ${t}_a ${t}_b); done
fi
logs=$(mktemp -d)
for n in $names; do blender -b --factory-startup --python islands.py -- $RAW $n > $logs/$n.log 2>&1 & done
wait
for n in $names; do grep -hE "==|Error|line [0-9]" $logs/$n.log; done
node ../../pack-glb.mjs $RAW $OUT
cp $RAW/*.json $OUT/ 2>/dev/null
rm -r $logs $RAW
