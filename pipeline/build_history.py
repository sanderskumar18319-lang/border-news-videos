#!/usr/bin/env python3
"""History video: script paragraphs + recording + scenes spec -> src/history.json + public/hist/voice.m4a
Usage: python3 build_history.py <script.txt> <recording> <scenes.json>"""
import json, os, shutil, sys
import build

def main(script, audio, scenes_path):
    paras = [p.strip() for p in open(script, encoding="utf-8").read().split("\n\n") if p.strip()]
    spec = json.load(open(scenes_path, encoding="utf-8"))
    assert len(paras) == len(spec["scenes"]), f"{len(paras)} paragraphs vs {len(spec['scenes'])} scenes"
    build.MONTAGE = 0.0
    os.makedirs(os.path.join(build.PUB, "tts"), exist_ok=True)
    starts, total = build.split_user_audio(audio, paras)
    os.makedirs(os.path.join(build.PUB, "hist"), exist_ok=True)
    shutil.copy(os.path.join(build.PUB, "voice.m4a"), os.path.join(build.PUB, "hist", "voice.m4a"))
    for sc, (st, d) in zip(spec["scenes"], starts):
        sc["start"], sc["dur"] = st, d
    spec["total"] = round(total, 2)
    json.dump(spec, open(os.path.join(build.HERE, "src", "history.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print("scenes", [round(s["start"], 1) for s in spec["scenes"]], "total", spec["total"])

if __name__ == "__main__":
    main(*sys.argv[1:4])
