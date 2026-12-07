#!/usr/bin/env bash
# Border News daily build: episodes/DATE.json -> video on branch video-DATE (raw URL printed at the end).
# Usage: bash pipeline/daily.sh 2026-12-08
set -euo pipefail
DATE="${1:?date YYYY-MM-DD}"
REPO="$(cd "$(dirname "$0")/.." && pwd)"
P="$REPO/pipeline"
EP="$REPO/episodes/$DATE.json"
OUT="/tmp/bn_$DATE"
mkdir -p "$OUT"
[ -f "$EP" ] || { echo "missing $EP"; exit 1; }

# 1. tools (fresh sessions start clean)
command -v ffmpeg >/dev/null || { apt-get update -qq && apt-get install -y -qq ffmpeg; }
python3 -c "import edge_tts" 2>/dev/null || pip install --break-system-packages -q edge-tts
[ -d "$P/node_modules/remotion" ] || (cd "$P" && npm ci --no-audit --no-fund)
CHROME="$(command -v google-chrome || command -v chromium || true)"
BROWSER_ARG=""; [ -n "$CHROME" ] && BROWSER_ARG="--browser-executable=$CHROME"

# 2. voice + photos + timeline (user's own recording in inbox/ wins over the free voice)
AUD="$(ls "$REPO"/inbox/"$DATE".* 2>/dev/null | grep -Ei '\.(mp3|m4a|wav|aac|ogg)$' | head -1 || true)"
if [ -n "$AUD" ]; then echo "using recording $AUD"; export BN_AUDIO="$AUD"; else echo "no recording in inbox/, using free voice"; fi
(cd "$P" && python3 build.py "$EP")

# 3. render 1920x1080
(cd "$P" && npx remotion render src/index.ts Duniya "$OUT/raw.mp4" $BROWSER_ARG --concurrency=2 --crf=23 --log=error)

# 4. keep under GitHub's 100 MB file limit
SIZE=$(stat -c%s "$OUT/raw.mp4")
if [ "$SIZE" -gt 90000000 ]; then
  ffmpeg -y -loglevel error -i "$OUT/raw.mp4" -c:v libx264 -preset veryfast -b:v 2500k -maxrate 3000k -bufsize 6000k -c:a copy -movflags +faststart "$OUT/video.mp4"
else
  ffmpeg -y -loglevel error -i "$OUT/raw.mp4" -c copy -movflags +faststart "$OUT/video.mp4"
fi
DUR=$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$OUT/video.mp4")
echo "video: $OUT/video.mp4  duration ${DUR}s  size $(du -h "$OUT/video.mp4" | cut -f1)"

# 5. publish the file on its own short-lived branch (deleted after the YouTube upload)
BR="video-upload"
TMP="$(mktemp -d)"
cd "$TMP"
git init -q -b "$BR"
cp "$OUT/video.mp4" video.mp4
git add video.mp4
git -c user.name="Claude" -c user.email="noreply@anthropic.com" commit -q -m "Border News video $DATE"
git remote add origin "$(git -C "$REPO" remote get-url origin)"
git push -q -f origin "$BR"
OWNER_REPO="$(git -C "$REPO" remote get-url origin | sed -E 's#.*github.com[:/]##; s#\.git$##')"
URL="https://raw.githubusercontent.com/$OWNER_REPO/$BR/video.mp4"
for i in 1 2 3 4 5 6; do
  CODE=$(curl -s -o /dev/null -w "%{http_code}" -I "$URL"); [ "$CODE" = "200" ] && break; sleep 10
done
cp "$P/public/chapters.txt" "$OUT/chapters.txt"
echo "CHAPTERS_FILE=$OUT/chapters.txt"
echo "RAW_URL=$URL"
