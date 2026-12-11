#!/usr/bin/env python3
"""Border News daily build: episode.json -> voice + photos + src/data.json (then render with Remotion).

episode.json format:
{
  "date_hi": "7 दिसंबर 2026", "date_en": "07 DEC 2026",
  "intro": "<spoken intro line>",
  "outro": "<spoken outro line>",
  "items": [
    {"text": "<spoken line>", "headline": "<short Hindi headline, <= 6 words>",
     "ticker": "<short English headline>", "place": "<Hindi place name>",
     "countries": ["Israel", "Palestine"],          # world-atlas English names to highlight
     "leader": "Gadi_Eisenkot",                       # Wikipedia title for person photo (optional)
     "leader_name": "गादी आइज़नकोट",                   # Hindi caption for the person (optional)
     "photo": "Knesset"}                              # Wikipedia title for the story photo
  ]
}
Usage: python3 build.py episode.json
"""
import asyncio, json, os, subprocess, sys, time, urllib.error, urllib.parse, urllib.request

import certifi
CA = os.environ.get("SSL_CERT_FILE") or ("/root/.ccr/ca-bundle.crt" if os.path.exists("/root/.ccr/ca-bundle.crt") else certifi.where())
certifi.where = lambda: CA  # edge-tts pins certifi; trust the session proxy CA
import edge_tts, ssl

HERE = os.path.dirname(os.path.abspath(__file__))
PUB = os.path.join(HERE, "public")
VOICE = os.environ.get("BN_VOICE", "hi-IN-MadhurNeural")
RATE = os.environ.get("BN_RATE", "+6%")
UA = {"User-Agent": "BorderNewsVideoBot/1.0 (automated daily news video)"}
GAP = 0.45          # silence between items (s)
MONTAGE = 3.0       # silent opening montage (s)
CTX = ssl.create_default_context(cafile=CA)

def sh(*a):
    return subprocess.run(a, check=True, capture_output=True, text=True).stdout

def duration(path):
    return float(sh("ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", path))

GEMINI_MODEL = os.environ.get("BN_GEMINI_MODEL", "gemini-3.8-flash-tts")
GEMINI_VOICE = os.environ.get("BN_GEMINI_VOICE", "Charon")

def gemini_one(text, out):
    """Sandeep's Google AI Studio voice (key in GEMINI_API_KEY): one line -> mp3."""
    import base64
    body = {"contents": [{"parts": [{"text": text}]}],
            "generationConfig": {"responseModalities": ["AUDIO"],
                                 "speechConfig": {"voiceConfig": {"prebuiltVoiceConfig": {"voiceName": GEMINI_VOICE}}}}}
    for attempt in range(10):
        # busy/rate-limited: after 5 tries fall back to the older TTS model with the same voice
        model = GEMINI_MODEL if attempt < 5 else "gemini-2.5-flash-preview-tts"
        url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
        try:
            req = urllib.request.Request(url, data=json.dumps(body).encode(),
                                         headers={"x-goog-api-key": os.environ["GEMINI_API_KEY"], "Content-Type": "application/json"})
            r = json.load(urllib.request.urlopen(req, timeout=180, context=CTX))
            pcm = base64.b64decode(r["candidates"][0]["content"]["parts"][0]["inlineData"]["data"])
            subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-f", "s16le", "-ar", "24000", "-ac", "1", "-i", "-",
                            "-af", "silenceremove=start_periods=1:start_threshold=-45dB,areverse,silenceremove=start_periods=1:start_threshold=-45dB,areverse",
                            "-b:a", "160k", out], input=pcm, check=True)
            if os.path.getsize(out) > 1000:
                return
        except Exception as e:
            print("gemini tts retry", attempt, type(e).__name__, str(e)[:120])
        time.sleep(min(60, 8 + attempt * 10))
    raise RuntimeError("Gemini TTS failed for: " + text[:40])

async def tts_one(text, out):
    # free service sometimes rate-limits: retry with growing waits, keep the same voice for the whole video
    for attempt in range(8):
        try:
            await edge_tts.Communicate(text, VOICE, rate=RATE).save(out)
            if os.path.getsize(out) > 1000:
                return
        except Exception as e:
            print("tts retry", attempt, type(e).__name__)
        await asyncio.sleep(10 + attempt * 15)
    raise RuntimeError("TTS failed for: " + text[:40])

def get(url, binary=False):
    for attempt in range(5):
        try:
            req = urllib.request.Request(url, headers=UA)
            with urllib.request.urlopen(req, timeout=40, context=CTX) as r:
                data = r.read()
            return data if binary else json.loads(data)
        except urllib.error.HTTPError as e:
            if e.code in (429, 503) and attempt < 4:
                time.sleep(4 + attempt * 6)  # Wikimedia rate limit: back off
                continue
            raise

def wiki_image(title, dest):
    """Download the lead image of a Wikipedia article (en, then hi). Returns filename or None."""
    if not title:
        return None
    for lang in ("en", "hi"):
        try:
            s = get(f"https://{lang}.wikipedia.org/api/rest_v1/page/summary/" + urllib.parse.quote(title.replace(" ", "_")))
            src = (s.get("thumbnail") or {}).get("source") or (s.get("originalimage") or {}).get("source")
            if not src:
                continue
            # ask for a ~1600px rendition (thumbnail URLs contain /NNNpx-)
            import re
            src = re.sub(r"/\d+px-", "/1280px-", src) if "/thumb/" in src else src
            ext = ".png" if src.lower().split("?")[0].endswith(".png") else ".jpg"
            name = dest + ext
            open(os.path.join(PUB, "img", name), "wb").write(get(src, binary=True))
            # normalise to jpg <= 1600px wide (svg/png/webp safe)
            out = dest + ".jpg"
            sh("ffmpeg", "-y", "-loglevel", "error", "-i", os.path.join(PUB, "img", name),
               "-vf", "scale='min(1600,iw)':-2", "-q:v", "3", os.path.join(PUB, "img", out))
            if name != out:
                os.remove(os.path.join(PUB, "img", name))
            # small pre-blurred copy for background fill (CSS blur is too slow to render)
            sh("ffmpeg", "-y", "-loglevel", "error", "-i", os.path.join(PUB, "img", out),
               "-vf", "scale=480:-2,boxblur=18:3,eq=brightness=-0.08", "-q:v", "5",
               os.path.join(PUB, "img", dest + "_b.jpg"))
            time.sleep(0.4)
            return out
        except Exception as e:
            print("image miss", lang, title, e)
            time.sleep(1)
    return None


def tts_track(lines):
    print(f"TTS {len(lines)} lines with {VOICE}")
    async def all_tts():
        for i, t in enumerate(lines):
            await tts_one(t, os.path.join(PUB, "tts", f"{i:02d}.mp3"))
    if not os.environ.get("BN_KEEP_TTS"):
        if os.environ.get("GEMINI_API_KEY"):
            print(f"Gemini TTS {GEMINI_MODEL} voice {GEMINI_VOICE}")
            for i, t in enumerate(lines):
                gemini_one(t, os.path.join(PUB, "tts", f"{i:02d}.mp3"))
        elif os.environ.get("BN_ALLOW_FREE_VOICE"):
            asyncio.run(all_tts())
        else:
            raise SystemExit("No recording, no GEMINI_API_KEY: refusing to use the free computer voice")
    starts, t = [], MONTAGE
    listfile = os.path.join(PUB, "tts", "list.txt")
    sil = os.path.join(PUB, "tts", "gap.wav")
    lead = os.path.join(PUB, "tts", "lead.wav")
    sh("ffmpeg", "-y", "-loglevel", "error", "-f", "lavfi", "-i", "anullsrc=r=24000:cl=mono", "-t", str(GAP), sil)
    sh("ffmpeg", "-y", "-loglevel", "error", "-f", "lavfi", "-i", "anullsrc=r=24000:cl=mono", "-t", str(MONTAGE), lead)
    with open(listfile, "w") as lf:
        lf.write(f"file '{lead}'\n")
        for i in range(len(lines)):
            p = os.path.join(PUB, "tts", f"{i:02d}.mp3")
            wav = p.replace(".mp3", ".wav")
            sh("ffmpeg", "-y", "-loglevel", "error", "-i", p, "-ar", "24000", "-ac", "1", wav)
            d = duration(wav)
            starts.append((round(t, 3), round(d, 3)))
            lf.write(f"file '{wav}'\nfile '{sil}'\n")
            t += d + GAP
    total = t + 1.5
    sh("ffmpeg", "-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", listfile,
       "-af", "loudnorm=I=-14:TP=-1.5:LRA=7,apad", "-t", f"{total:.2f}", "-ar", "48000", "-ac", "2",
       "-c:a", "aac", "-b:a", "192k", os.path.join(PUB, "voice.m4a"))
    return starts, total

def split_user_audio(path, lines):
    """User's own recording (e.g. ElevenLabs): find where each script line starts from the pauses."""
    import re
    clean = os.path.join(PUB, "tts", "user.wav")
    # trim leading/trailing silence, mono 48k
    sh("ffmpeg", "-y", "-loglevel", "error", "-i", path, "-af",
       "silenceremove=start_periods=1:start_threshold=-45dB,areverse,silenceremove=start_periods=1:start_threshold=-45dB,areverse",
       "-ar", "48000", "-ac", "1", clean)
    dur = duration(clean)
    log = subprocess.run(["ffmpeg", "-i", clean, "-af", "silencedetect=n=-35dB:d=0.2", "-f", "null", "-"],
                         capture_output=True, text=True).stderr
    ss = [float(x) for x in re.findall(r"silence_start: ([\d.]+)", log)]
    se = [float(x) for x in re.findall(r"silence_end: ([\d.]+)", log)]
    pauses = [((a + b) / 2, b - a) for a, b in zip(ss, se) if 0.5 < (a + b) / 2 < dur - 0.5]
    # choose one pause per line boundary with dynamic programming:
    # each line's length should match its share of the script, longer pauses preferred
    n = len(lines); chars = [len(l) for l in lines]; r = dur / sum(chars); exp = [c * r for c in chars]
    pts = [(0.0, 0.0)] + pauses + [(dur, 0.0)]
    m = len(pts); INF = 1e18; W = 3.0
    dp = [[INF] * m for _ in range(n + 1)]; bk = [[0] * m for _ in range(n + 1)]
    dp[0][0] = 0.0
    for k in range(1, n + 1):
        for j in range(1, m):
            if k == n and j != m - 1:
                continue
            best, arg = INF, 0
            for i in range(j):
                if dp[k - 1][i] >= INF:
                    continue
                seg = pts[j][0] - pts[i][0]; e = exp[k - 1]
                c = dp[k - 1][i] + (seg - e) ** 2 / e - (W * pts[j][1] if j != m - 1 else 0)
                if c < best:
                    best, arg = c, i
            dp[k][j], bk[k][j] = best, arg
    j = m - 1; ends = []
    for k in range(n, 0, -1):
        ends.append(pts[j][0]); j = bk[k][j]
    bounds = ends[::-1][:-1]
    edges = [0.0] + bounds + [dur]
    starts = []
    for k in range(len(lines)):
        st = edges[k] + (0.0 if k == 0 else 0.15)
        starts.append((round(MONTAGE + st, 3), round(edges[k + 1] - st, 3)))
    total = MONTAGE + dur + 1.5
    # delay the voice by the silent montage (adelay is safe when MONTAGE is 0)
    ms = int(MONTAGE * 1000)
    sh("ffmpeg", "-y", "-loglevel", "error", "-i", clean, "-af",
       f"adelay={ms}:all=1,loudnorm=I=-14:TP=-1.5:LRA=7,apad", "-t", f"{total:.2f}",
       "-ar", "48000", "-ac", "2", "-c:a", "aac", "-b:a", "192k", os.path.join(PUB, "voice.m4a"))
    print(f"user audio {dur:.1f}s, {len(pauses)} pauses, line starts:", [s for s, _ in starts])
    return starts, total

def leader_image(title, dest):
    """Photos of real people are never downloaded from the web: use only a photo Sandeep put in inbox/leaders/<title>.jpg|png."""
    if not title:
        return None
    base = os.path.join(os.path.dirname(HERE), "inbox", "leaders")
    for ext in (".jpg", ".jpeg", ".png", ".webp"):
        src = os.path.join(base, title + ext)
        if os.path.exists(src):
            out = dest + ".jpg"
            sh("ffmpeg", "-y", "-loglevel", "error", "-i", src, "-vf", "scale='min(1600,iw)':-2", "-q:v", "3", os.path.join(PUB, "img", out))
            sh("ffmpeg", "-y", "-loglevel", "error", "-i", os.path.join(PUB, "img", out),
               "-vf", "scale=480:-2,boxblur=18:3,eq=brightness=-0.08", "-q:v", "5", os.path.join(PUB, "img", dest + "_b.jpg"))
            return out
    return None

def main(ep_path):
    ep = json.load(open(ep_path, encoding="utf-8"))
    os.makedirs(os.path.join(PUB, "img"), exist_ok=True)
    os.makedirs(os.path.join(PUB, "tts"), exist_ok=True)
    for d in (("img",) if os.environ.get("BN_KEEP_TTS") else ("img", "tts")):
        for f in os.listdir(os.path.join(PUB, d)):
            os.remove(os.path.join(PUB, d, f))

    lines = [ep["intro"]] + [it["text"] for it in ep["items"]] + [ep["outro"]]
    user_audio = os.environ.get("BN_AUDIO")
    if user_audio:
        starts, total = split_user_audio(user_audio, lines)
    else:
        starts, total = tts_track(lines)

    print("Fetching photos")
    items = []
    for n, it in enumerate(ep["items"], 1):
        photo = wiki_image(it.get("photo"), f"p{n:02d}")
        leader = leader_image(it.get("leader"), f"l{n:02d}")
        st, d = starts[n]
        items.append({**it, "n": n, "start": st, "dur": d, "photoFile": photo, "leaderFile": leader})
        print(n, it.get("photo"), "->", photo, "|", it.get("leader"), "->", leader)

    data = {
        "date_hi": ep["date_hi"], "date_en": ep["date_en"],
        "montage": MONTAGE, "introStart": starts[0][0], "introDur": starts[0][1],
        "outroStart": starts[-1][0], "total": round(total, 2), "items": items,
    }
    json.dump(data, open(os.path.join(HERE, "src", "data.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    # YouTube chapters (first must be 0:00, each >= 10 s)
    def ts(sec):
        sec = max(0, int(sec)); return f"{sec // 60}:{sec % 60:02d}"
    ch = ["0:00 आज की बड़ी ख़बरें"]
    last = 0
    for it in items:
        t0 = it["start"] - 0.3
        if t0 - last >= 10:
            ch.append(f"{ts(t0)} {it['headline']}"); last = t0
    open(os.path.join(PUB, "chapters.txt"), "w", encoding="utf-8").write("\n".join(ch) + "\n")
    missing = [i["n"] for i in items if not i["photoFile"]]
    print(f"OK total {total:.1f}s; items without photo: {missing}")

if __name__ == "__main__":
    main(sys.argv[1])
