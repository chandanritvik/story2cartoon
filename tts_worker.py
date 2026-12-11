"""Long-lived Orpheus TTS worker. Runs under the mlx-audio Python.

Reads one JSON job per line on stdin: {"text", "voice", "out", "seed"}
Writes one JSON reply per line on stdout: {"ok": true, "out", "seconds"} or {"ok": false, "error"}
The model is loaded once, so only the first line pays the load cost.
"""
import json
import os
import sys

os.environ.setdefault("HF_HUB_OFFLINE", "1")

import mlx.core as mx  # noqa: E402
import numpy as np  # noqa: E402
import soundfile as sf  # noqa: E402
from mlx_audio.tts.utils import load_model  # noqa: E402

MODEL = os.environ.get("ORPHEUS_MODEL", "mlx-community/orpheus-3b-0.1-ft-bf16")
real_stdout = sys.stdout
sys.stdout = sys.stderr  # library chatter must not corrupt the protocol


def reply(obj):
    real_stdout.write(json.dumps(obj) + "\n")
    real_stdout.flush()


try:
    model = load_model(MODEL)
except Exception as e:  # pragma: no cover
    reply({"ok": False, "fatal": True, "error": f"model load failed: {e}"})
    sys.exit(1)
reply({"ok": True, "ready": True})

for raw in sys.stdin:
    raw = raw.strip()
    if not raw:
        continue
    try:
        job = json.loads(raw)
        mx.random.seed(int(job.get("seed", 1)) % 100000)
        chunks, rate = [], 24000
        for r in model.generate(text=job["text"], voice=job["voice"], temperature=0.7, top_p=0.9,
                                repetition_penalty=1.1, verbose=False):
            chunks.append(np.array(r.audio))
            rate = getattr(r, "sample_rate", rate)
        audio = np.concatenate(chunks).squeeze() if chunks else np.zeros(2400)
        sf.write(job["out"], audio, rate)
        reply({"ok": True, "out": job["out"], "seconds": len(audio) / rate})
    except Exception as e:
        reply({"ok": False, "error": str(e)})
