#!/bin/bash
# film.sh <folder> <W> <H> <quality> <fps> shot shot ...: films one shot after the other. Start it twice, with different shots, and never more than twice.
# SHOTS=another shots file films from that one. Loading a page needs the most memory, so only one loads at a time. A shot that is finished is skipped; one that dies is tried again.
D=$(cd "$(dirname "$0")" && pwd); export NODE_PATH=$(npm root -g); O=$1 W=$2 H=$3 Q=$4 F=$5; shift 5
for n in "$@"; do for try in 1 2 3; do [ -f "$O/$n.json" ] && break
  exec 9>load.lock; flock 9; while [ $(awk '/MemAvailable/{print int($2/1024)}' /proc/meminfo) -lt 7500 ]; do sleep 5; done; ( sleep 80 ) 9>&9 & exec 9>&-
  timeout 5400 node "$D/../film.cjs" "${SHOTS:-$D/shots.js}" "$O" "$n" $W $H $Q film $F 2>&1 | tail -3; done; done
