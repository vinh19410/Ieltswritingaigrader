#!/usr/bin/env bash
# Rebuild the Mèo Cam pictures in apps/web/public/mascot from the 3D model.
# Needs uv, which fetches Blender's Python module (about 400 MB, cached) on the first run.
# Usage: scripts/mascot/build-mascot-pictures.sh [FRAMES_DIR]   (frames already there are reused)
set -euo pipefail

here="$(cd "$(dirname "$0")" && pwd)"
frames="${1:-$(mktemp -d)}"
out="$here/../../apps/web/public/mascot"
poses=(neutral cheer point strict)
streak=(sleep fire flame)
run=(uv run --no-project --python 3.13 --with bpy==5.2.6 --with pillow==13.0.0 python)

for pose in "${poses[@]}" "${streak[@]}"; do
  [ -f "$frames/$pose/$pose-029.png" ] || "${run[@]}" "$here/meo_cam_render.py" "$pose" "$frames/$pose" --threads 3
done

# Two loops last four seconds, so nothing on the page keeps moving for longer than five.
"${run[@]}" "$here/meo_cam_encode.py" "$frames" "$out" "${poses[@]}" --size 224 --quality 62 --loops 2 --still
"${run[@]}" "$here/meo_cam_encode.py" "$frames" "$out" "${poses[@]}" --size 136 --quality 60 --crop bust --loops 2 --still

# The weekly streak. The fire keeps burning, as a flame that stops looks broken; it is shown larger, so it is encoded larger.
"${run[@]}" "$here/meo_cam_encode.py" "$frames" "$out" sleep --size 280 --quality 60 --loops 2 --still
"${run[@]}" "$here/meo_cam_encode.py" "$frames" "$out" fire --size 340 --quality 56 --still
"${run[@]}" "$here/meo_cam_encode.py" "$frames" "$out" flame --size 80 --still-only
