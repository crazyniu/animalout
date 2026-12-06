#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")"
if [[ -n "${BLENDER_BIN:-}" ]]; then
    blender="$BLENDER_BIN"
elif [[ -x /Applications/Blender.app/Contents/MacOS/Blender ]]; then
    blender=/Applications/Blender.app/Contents/MacOS/Blender
else
    blender=blender
fi
for script in export_models.py render_previews.py render_level2.py scene_meadow.py; do
    "$blender" -b --factory-startup --python-exit-code 1 -P "$script"
done
