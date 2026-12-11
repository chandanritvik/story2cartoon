#!/bin/sh
# Creates .venv-tts with mlx-audio for the local Orpheus voices (Apple Silicon only).
# The model (~6 GB) is downloaded from Hugging Face on first use, then works offline.
set -e
cd "$(dirname "$0")/.."
if command -v uv >/dev/null 2>&1; then
  uv venv --python 3.12 .venv-tts
  uv pip install --python .venv-tts/bin/python mlx-audio soundfile
else
  python3 -m venv .venv-tts
  .venv-tts/bin/pip install --upgrade pip
  .venv-tts/bin/pip install mlx-audio soundfile
fi
echo "Downloading the Orpheus model (first time only)…"
.venv-tts/bin/python -c "from mlx_audio.tts.utils import load_model; load_model('mlx-community/orpheus-3b-0.1-ft-bf16')"
echo "Done. Start the app with ./start.sh"
