"""Turn rendered frames into animated WebP loops and still pictures.

python meo_cam_encode.py FRAMES_DIR OUT_DIR STATE... --size 224 --crop bust --loops 2 --still
"""
import argparse
import os
from glob import glob

from PIL import Image

FRAME_MS = 67  # 15 fps, the rate the loops were timed for
# Part of the square picture kept in the head-and-shoulders crop: left, top, side.
BUST = {"neutral": (.14, .03, .70), "cheer": (.16, .09, .68), "point": (.18, .04, .76), "strict": (.14, .03, .70)}


# The frame a loop starts and rests on: the cheering cat is best seen in the air.
START = {"cheer": 5}


def load(state, frames_dir, size, crop):
    for path in sorted(glob(os.path.join(frames_dir, state, "*.png"))):
        im = Image.open(path).convert("RGBA")
        if crop == "bust":
            x, y, s = (round(v * im.width) for v in BUST[state])
            im = im.crop((x, y, x + s, y + s))
        yield im.resize((size, size), Image.LANCZOS)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("frames")
    ap.add_argument("out")
    ap.add_argument("states", nargs="+")
    ap.add_argument("--size", type=int, default=224)
    ap.add_argument("--crop", choices=("full", "bust"), default="full")
    ap.add_argument("--loops", type=int, default=0, help="0 repeats for ever")
    ap.add_argument("--quality", type=int, default=78)
    ap.add_argument("--still", action="store_true", help="also write the resting frame on its own")
    ap.add_argument("--still-only", action="store_true", help="write nothing but the resting frame")
    a = ap.parse_args()
    os.makedirs(a.out, exist_ok=True)
    for state in a.states:
        ims = list(load(state, a.frames, a.size, a.crop))
        k = START.get(state, 0)
        ims = ims[k:] + ims[:k]
        name = os.path.join(a.out, f"meo-cam-{state}" + ("-bust" if a.crop == "bust" else ""))
        if a.still or a.still_only:
            ims[0].save(name + "-still.webp", quality=88, method=6)
        if a.still_only:
            print(name, "still", os.path.getsize(name + "-still.webp") // 1024, "KB")
            continue
        # The loop ends on its first frame, so a loop that stops rests on the still.
        ims_out = ims + [ims[0]] if a.loops else ims
        ims_out[0].save(name + ".webp", save_all=True, append_images=ims_out[1:], duration=FRAME_MS,
                        loop=a.loops, quality=a.quality, alpha_quality=a.quality, method=4)
        print(name, len(ims), "frames", os.path.getsize(name + ".webp") // 1024, "KB")


main()
