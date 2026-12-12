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
# Remotion's own headless shell renders cleanly; the system Chrome produced broken (tiled) frames.
# Fall back to the system browser only if the headless shell cannot be downloaded.
BROWSER_ARG=""
if ! (cd "$P" && npx remotion browser ensure >/dev/null 2>&1); then
  CHROME="$(command -v google-chrome || command -v chromium || true)"
  [ -n "$CHROME" ] && BROWSER_ARG="--browser-executable=$CHROME" && export BN_BROWSER="$CHROME"
  echo "headless shell unavailable, using $CHROME"
fi

# 2. voice + photos + timeline (user's own recording in inbox/ wins over the free voice)
AUD="$(ls "$REPO"/inbox/"$DATE".* 2>/dev/null | grep -Ei '\.(mp3|m4a|wav|aac|ogg)$' | head -1 || true)"
if [ -n "$AUD" ]; then echo "using recording $AUD"; export BN_AUDIO="$AUD"; elif [ -n "${GEMINI_API_KEY:-}" ]; then echo "no recording: using Google AI Studio voice ${BN_GEMINI_VOICE:-Charon}"; else echo "no recording and no GEMINI_API_KEY"; fi
(cd "$P" && python3 build.py "$EP")
(cd "$P" && python3 make_sfx.py)   # original news sting under the opening montage

# 3. render 1920x1080
(cd "$P" && npx remotion render src/index.ts Duniya "$OUT/raw.mp4" $BROWSER_ARG --concurrency=2 --crf=23 --log=error)
# re-render any broken frames (exit code 1 = some still broken: stop, don't publish a glitchy video)
(cd "$P" && python3 fix_glitches.py "$OUT/raw.mp4")

# 4. keep under GitHub's 100 MB file limit
SIZE=$(stat -c%s "$OUT/raw.mp4")
if [ "$SIZE" -gt 90000000 ]; then
  # bitrate from duration so the file lands near 85 MB (fixed 2500k overflowed 100 MB on a 6-min video)
  RDUR=$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$OUT/raw.mp4")
  VB=$(python3 -c "print(max(800, min(2500, int(85e6*8/float('$RDUR')/1000) - 200)))")
  ffmpeg -y -loglevel error -i "$OUT/raw.mp4" -c:v libx264 -preset veryfast -b:v ${VB}k -maxrate $((VB*12/10))k -bufsize $((VB*2))k -c:a aac -b:a 128k -movflags +faststart "$OUT/video.mp4"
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
