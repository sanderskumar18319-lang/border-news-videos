# Border News — daily auto video

Daily flow (from 12 Dec 2026: one scheduled Claude task at 4:41 IST researches, writes, voices (Google AI Studio TTS, key passed only in the task prompt as GEMINI_API_KEY, never committed), builds and publishes at 6:00 IST; old flow below):
0. Script task (5:30 IST) writes the episode + `inbox/YYYY-MM-DD_script.txt`; Sandeep records it and uploads `inbox/YYYY-MM-DD.mp3`.
1. Write `episodes/YYYY-MM-DD.json` (20 world stories, Hindi voice lines + on-screen metadata). Earlier episode files = covered-story log, never repeat.
2. `bash pipeline/daily.sh YYYY-MM-DD` → Hindi voice (edge-tts), Wikipedia photos, Remotion render 1920x1080, pushes the MP4 to branch `video-YYYY-MM-DD`, prints `RAW_URL`.
3. Upload RAW_URL to YouTube (Zapier YouTube "Upload Video"), then delete the `video-*` branch.

Template: `pipeline/src/Duniya.tsx` (dark navy news style: silent photo montage → logo/title intro → per story map+leader half / photo half, red Hindi headline, English TOP NEWS ticker → follow CTA). Voice + a short synthesized news sting under the opening montage (pipeline/make_sfx.py); no music or captions. Renders use Remotion's headless shell; pipeline/fix_glitches.py re-renders any broken frames and stops the build if some remain.

Layout (11 Dec 2026): left 3D tilted map, every named country border drawn then raised in red with its Hindi name (pulsing ring on small countries); right the person's photo from inbox/leaders (else the place photo); red Hindi headline below.
