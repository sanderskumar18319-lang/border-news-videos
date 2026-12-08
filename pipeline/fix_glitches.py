"""Find and repair corrupted frames in a Remotion render.

Headless Chrome occasionally returns a broken screenshot (the frame shows as a tiled/mosaic copy).
Such a frame differs sharply from both neighbours while the neighbours match each other.
This script finds those frames, re-renders them as PNG stills, splices them into the video
(re-encode, audio copied) and checks again.

Usage: python3 fix_glitches.py <video.mp4>     (repairs in place; exit 1 if glitches remain)
"""
import os, subprocess, sys, tempfile
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
W, H = 192, 108          # analysis size
FW, FH = 1920, 1080


def small_frames(video):
    p = subprocess.Popen(["ffmpeg", "-loglevel", "error", "-i", video, "-vf", f"scale={W}:{H},format=gray",
                          "-f", "rawvideo", "-"], stdout=subprocess.PIPE)
    data = p.stdout.read(); p.wait()
    n = len(data) // (W * H)
    return np.frombuffer(data[: n * W * H], np.uint8).reshape(n, H, W).astype(np.int16)


def find_bad(fr):
    bad = []
    for i in range(1, len(fr) - 1):
        a, c, n = fr[i - 1], fr[i], fr[i + 1]
        dpn = np.abs(a - n).mean()
        dc = (np.abs(c - a).mean() + np.abs(c - n).mean()) / 2
        if dc > 12 and dc > 4 * dpn + 3:
            bad.append(i)
    return bad


def png_small(path):
    out = subprocess.run(["ffmpeg", "-loglevel", "error", "-i", path, "-vf", f"scale={W}:{H},format=gray",
                          "-f", "rawvideo", "-"], capture_output=True, check=True).stdout
    return np.frombuffer(out, np.uint8).reshape(H, W).astype(np.int16)


def png_rgb(path):
    return subprocess.run(["ffmpeg", "-loglevel", "error", "-i", path, "-vf", f"scale={FW}:{FH}", "-pix_fmt", "rgb24",
                           "-f", "rawvideo", "-"], capture_output=True, check=True).stdout


def render_stills(frames, outdir):
    for i in range(0, len(frames), 60):
        subprocess.run(["node", "stills.mjs", outdir] + [str(f) for f in frames[i:i + 60]], cwd=HERE, check=True)


def main(video, depth=0):
    fr = small_frames(video)
    bad = find_bad(fr)
    print(f"glitch check: {len(fr)} frames, {len(bad)} broken", (" at " + " ".join(f"{b / 30:.2f}s" for b in bad[:40])) if bad else "")
    if not bad:
        return 0
    tmp = tempfile.mkdtemp(prefix="bn_fix_")
    good = {}
    todo = list(bad)
    for attempt in range(3):
        if not todo:
            break
        render_stills(todo, tmp)
        nxt = []
        badset = set(bad)
        for b in todo:
            p = os.path.join(tmp, f"f{b}.png")
            s = png_small(p)
            # a good still sits close to the nearest unbroken frames on each side
            lo = b - 1
            while lo > 0 and lo in badset and lo not in good:
                lo -= 1
            hi = b + 1
            while hi < len(fr) - 1 and hi in badset and hi not in good:
                hi += 1
            L = png_small(good[lo]) if lo in good else fr[lo]
            R = png_small(good[hi]) if hi in good else fr[hi]
            d = min(np.abs(s - L).mean(), np.abs(s - R).mean())
            dpn = np.abs(L - R).mean()
            if d <= dpn + 8:
                good[b] = p
            else:
                nxt.append(b)
        todo = nxt
    print(f"re-rendered {len(good)} frames, {len(todo)} still bad")

    fixed = video + ".fixed.mp4"
    dec = subprocess.Popen(["ffmpeg", "-loglevel", "error", "-i", video, "-pix_fmt", "rgb24", "-f", "rawvideo", "-"],
                           stdout=subprocess.PIPE)
    enc = subprocess.Popen(["ffmpeg", "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "rgb24",
                            "-s", f"{FW}x{FH}", "-r", "30", "-i", "-", "-i", video, "-map", "0:v", "-map", "1:a?",
                            "-c:v", "libx264", "-preset", "veryfast", "-crf", "21", "-pix_fmt", "yuv420p",
                            "-c:a", "copy", "-movflags", "+faststart", fixed], stdin=subprocess.PIPE)
    size = FW * FH * 3
    i = 0
    while True:
        buf = dec.stdout.read(size)
        if len(buf) < size:
            break
        enc.stdin.write(png_rgb(good[i]) if i in good else buf)
        i += 1
    enc.stdin.close(); enc.wait(); dec.wait()
    if enc.returncode != 0:
        print("re-encode failed"); return 1
    os.replace(fixed, video)
    left = find_bad(small_frames(video))
    print(f"after repair: {len(left)} broken")
    if left and depth < 2:
        return main(video, depth + 1)
    return 1 if left else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1]))
