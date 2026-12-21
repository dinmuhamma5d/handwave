#!/usr/bin/env bash
# Builds a looping fake-camera video from MediaPipe's public hand photos:
# point (2.5 s) → fist (3 s) → still palm, then a fast upward palm sweep (5 s) → point (2.5 s).
# Usage: tests/e2e/make-video.sh <out-dir>
set -euo pipefail
OUT=${1:-/tmp/hwvid}; mkdir -p "$OUT/img"; cd "$OUT"
for f in pointing_up fist right_hands; do curl -sSf -o img/$f.jpg https://storage.googleapis.com/mediapipe-assets/$f.jpg; done
PAD="scale=-2:400,pad=640:480:(ow-iw)/2:(oh-ih)/2:color=0xd6d6d6,format=yuv420p"
ffmpeg -v error -y -loop 1 -t 2.5 -r 30 -i img/pointing_up.jpg -vf "$PAD" a.mp4
ffmpeg -v error -y -loop 1 -t 3 -r 30 -i img/fist.jpg -vf "$PAD" b.mp4
ffmpeg -v error -y -f lavfi -t 5 -r 30 -i color=c=0xd6d6d6:s=640x480 -loop 1 -r 30 -i img/right_hands.jpg -filter_complex \
  "[1]crop=360:382:360:0,scale=-2:300[h];[0][h]overlay=x=(W-w)/2:y='if(lt(t,3.6),170,if(lt(t,3.85),170-(t-3.6)/0.25*165,5))':shortest=1,format=yuv420p" cd.mp4
printf "file a.mp4\nfile b.mp4\nfile cd.mp4\nfile a.mp4\n" > list.txt
ffmpeg -v error -y -f concat -i list.txt -pix_fmt yuv420p -r 30 seq.y4m
echo "$OUT/seq.y4m"
