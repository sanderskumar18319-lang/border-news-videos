#!/usr/bin/env python3
"""Border News Short (9:16): short.json + user's recording -> src/short.json timeline.

short.json: {"date_en": "07 DEC 2026", "lines": [
   {"text": "<spoken line>", "label": "<SHORT ENGLISH ON-SCREEN TEXT>", "photo": "<Wikipedia title>",
    "leader": "<Wikipedia title, optional>", "leader_name": "<English name>", "countries": ["Israel"], "cta": false}]}
Usage: BN_AUDIO=voice.mp3 python3 build_short.py short.json
"""
import json, os, sys
import build  # reuse audio splitting + Wikipedia photos

def main(path):
    ep = json.load(open(path, encoding="utf-8"))
    build.MONTAGE = 0.0  # Shorts: voice starts at once (hook in the first second)
    for d in ("img", "tts"):
        os.makedirs(os.path.join(build.PUB, d), exist_ok=True)
        for f in os.listdir(os.path.join(build.PUB, d)):
            os.remove(os.path.join(build.PUB, d, f))
    lines = [l["text"] for l in ep["lines"]]
    starts, total = build.split_user_audio(os.environ["BN_AUDIO"], lines)
    out, cache = [], {}
    for n, l in enumerate(ep["lines"]):
        def pic(title, tag):
            if not title:
                return None
            if title not in cache:
                cache[title] = build.wiki_image(title, f"{tag}{len(cache):02d}")
            return cache[title]
        st, d = starts[n]
        out.append({**l, "start": st, "dur": d, "photoFile": pic(l.get("photo"), "p"), "leaderFile": build.leader_image(l.get("leader"), f"l{n:02d}")})
        print(n, l.get("photo"), out[-1]["photoFile"], l.get("leader"), out[-1]["leaderFile"])
    json.dump({"date_en": ep["date_en"], "total": round(total, 2), "lines": out},
              open(os.path.join(build.HERE, "src", "short.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print(f"OK short {total:.1f}s")

if __name__ == "__main__":
    main(sys.argv[1])
