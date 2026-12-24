#!/bin/bash
# join.sh <film.mp4> <track.wav> <out.mp4> <video bitrate>: loudness measured first, then set in one straight step (no pumping), then picture and sound joined
F=$1 W=$2 O=$3 B=$4; J=$(ffmpeg -hide_banner -i $W -af loudnorm=I=-14:TP=-1.2:LRA=20:print_format=json -f null - 2>&1 | sed -n '/^{/,/^}/p'); g() { echo "$J" | sed -n "s/.*\"$1\" : \"\(.*\)\".*/\1/p"; }
echo "in: $(g input_i) LUFS, peak $(g input_tp), range $(g input_lra)"
ffmpeg -hide_banner -loglevel error -y -i $F -i $W -c:v libx264 -preset slow -b:v $B -maxrate $((${B%M}*3/2))M -bufsize $((${B%M}*2))M -profile:v high -pix_fmt yuv420p -color_primaries bt709 -color_trc bt709 -colorspace bt709 -af "volume=$(python3 -c "print(-14-($(g input_i)))")dB,alimiter=limit=0.87:level=false:attack=3:release=60" -c:a aac -b:a 256k -ar 48000 -movflags +faststart -shortest $O
ffmpeg -hide_banner -i $O -af loudnorm=I=-14:TP=-1.2:LRA=20:print_format=json -f null - 2>&1 | grep '"input_\(i\|tp\|lra\)"'; ffprobe -hide_banner $O 2>&1 | grep "Duration\|Stream" | cut -c1-200; ls -la $O
