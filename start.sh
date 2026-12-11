#!/bin/sh
# Starts Story-to-Cartoon and opens it in the browser.
# Orpheus voices use the mlx-audio Python in .venv-tts (create it with scripts/setup-tts.sh);
# override with MLX_PYTHON=/path/to/python
cd "$(dirname "$0")"
PORT="${PORT:-8765}"
( sleep 1.5; open "http://localhost:$PORT" ) &
exec python3 server.py --port "$PORT" "$@"
