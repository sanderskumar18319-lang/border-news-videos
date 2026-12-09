# Border News — daily auto video

Daily flow (run by a scheduled Claude task):
0. Script task (5:30 IST) writes the episode + `inbox/YYYY-MM-DD_script.txt`; Sandeep records it and uploads `inbox/YYYY-MM-DD.mp3`.
1. Write `episodes/YYYY-MM-DD.json` (20 world stories, Hindi voice lines + on-screen metadata). Earlier episode files = covered-story log, never repeat.
2. `bash pipeline/daily.sh YYYY-MM-DD` → Hindi voice (edge-tts), Wikipedia photos, Remotion render 1920x1080, pushes the MP4 to branch `video-YYYY-MM-DD`, prints `RAW_URL`.
3. Upload RAW_URL to YouTube (Zapier YouTube "Upload Video"), then delete the `video-*` branch.

Template: `pipeline/src/Duniya.tsx` (dark navy news style: silent photo montage → logo/title intro → per story map+leader half / photo half, red Hindi headline, English TOP NEWS ticker → follow CTA). Voice + a short synthesized news sting under the opening montage (pipeline/make_sfx.py); no music or captions. Renders use Remotion's headless shell; pipeline/fix_glitches.py re-renders any broken frames and stops the build if some remain.
