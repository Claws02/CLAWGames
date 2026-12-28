#!/usr/bin/env bash
# tools/listing/make.sh OUT_DIR : the three covers and both preview videos. Takes several minutes.
set -e; here=$(cd "$(dirname "$0")" && pwd); out=$(mkdir -p "$1" && cd "$1" && pwd); tmp=$(mktemp -d); cd "$here/../.."
export here tmp; n=$(python3 -c "import json;print(len(json.load(open('$here/scenes.json'))))")
x() { xvfb-run -a -s '-ac -screen 0 1280x1024x24' "$@"; }; export -f x
cover() { x node "$here/cover.mjs" "$tmp/$1.png" $(($2 * 2)) $(($3 * 2)) "$1"; python3 "$here/finish.py" "$tmp/$1.png" "$4" "$2" "$3" "$1"; }
clip() { x python3 "$here/movie.py" "$(python3 -c "import json;print(json.dumps(json.load(open('$here/scenes.json'))[$1]))")" "$2" "$3" "$tmp/$2-$1.mp4"; }; export -f clip
video() { # W H cover out: the cover for half a second, then the scenes
    seq 0 $((n - 1)) | xargs -P 4 -I{} bash -c "clip {} $1 $2"
    local in="" f="[0]scale=$1:$2:out_color_matrix=bt709:out_range=tv,format=yuv420p,setsar=1[c0];" l="[c0]" i
    for i in $(seq 1 $n); do in="$in -i $tmp/$1-$((i - 1)).mp4"; f="$f[$i]setsar=1[c$i];"; l="$l[c$i]"; done
    ffmpeg -y -loglevel error -loop 1 -framerate 30 -t 0.5 -i "$3" $in -filter_complex "$f${l}concat=n=$((n + 1)):v=1:a=0[o]" -map "[o]" -an -r 30 -c:v libx264 -preset medium -crf 19 -maxrate 18M -bufsize 36M -pix_fmt yuv420p -movflags +faststart "$4"
}
cover land 1920 1080 "$out/cover-landscape-1920x1080.png"; cover tall 800 1200 "$out/cover-portrait-800x1200.png"; cover square 800 800 "$out/cover-square-800x800.png"
video 1920 1080 "$out/cover-landscape-1920x1080.png" "$out/video-landscape-1920x1080.mp4"; video 1080 1620 "$out/cover-portrait-800x1200.png" "$out/video-portrait-1080x1620.mp4"
ls -l "$out"; echo "scratch files: $tmp"
