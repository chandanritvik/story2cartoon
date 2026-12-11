#!/usr/bin/env python3
"""Story-to-Cartoon local server.

Serves the web app, voices dialogue with local TTS (Orpheus via mlx-audio, or macOS `say`),
and encodes browser-rendered frames + the mixed soundtrack into MP4 with ffmpeg.
Standard library only. Run:  python3 server.py  then open http://localhost:8765
"""
import argparse
import hashlib
import json
import os
import re
import shutil
import subprocess
import sys
import threading
import time
import uuid
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlparse

ROOT = Path(__file__).resolve().parent
STATIC = ROOT / "static"
CACHE = ROOT / "cache" / "tts"
EXPORTS = ROOT / "exports"
WORK = ROOT / "cache" / "export"
for d in (CACHE, EXPORTS, WORK):
    d.mkdir(parents=True, exist_ok=True)

# A Python with mlx-audio installed (see scripts/setup-tts.sh). Override with --mlx-python or MLX_PYTHON.
DEFAULT_MLX_PY = ROOT / ".venv-tts" / "bin" / "python"
ORPHEUS_VOICES = ["tara", "leah", "jess", "leo", "dan", "mia", "zac", "zoe"]
FFMPEG = shutil.which("ffmpeg") or "ffmpeg"
FFPROBE = shutil.which("ffprobe") or "ffprobe"


# ----------------------------------------------------------------------------- TTS
class Orpheus:
    """Keeps one worker process alive so the 3B model is loaded once."""

    def __init__(self, python):
        self.python = python
        self.proc = None
        self.lock = threading.Lock()
        self.error = None

    @property
    def available(self):
        return bool(self.python) and Path(self.python).exists()

    def _start(self):
        env = dict(os.environ, HF_HUB_OFFLINE="1", TOKENIZERS_PARALLELISM="false")
        self.proc = subprocess.Popen([self.python, "-I", str(ROOT / "tts_worker.py")], stdin=subprocess.PIPE,
                                     stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, text=True, bufsize=1, env=env)
        hello = json.loads(self.proc.stdout.readline() or '{"ok":false,"error":"worker died"}')
        if not hello.get("ok"):
            self.proc = None
            raise RuntimeError(hello.get("error", "worker failed to start"))

    def synth(self, text, voice, out, seed):
        with self.lock:
            if self.proc is None or self.proc.poll() is not None:
                self._start()
            self.proc.stdin.write(json.dumps({"text": text, "voice": voice, "out": str(out), "seed": seed}) + "\n")
            self.proc.stdin.flush()
            line = self.proc.stdout.readline()
            if not line:
                self.proc = None
                raise RuntimeError("Orpheus worker exited")
            res = json.loads(line)
            if not res.get("ok"):
                raise RuntimeError(res.get("error", "tts failed"))


def say_voices():
    if not shutil.which("say"):
        return []
    try:
        out = subprocess.run(["say", "-v", "?"], capture_output=True, text=True, timeout=10).stdout
    except Exception:
        return []
    voices = []
    for line in out.splitlines():
        m = re.match(r"^(.+?)\s{2,}([a-z]{2}_[A-Z]{2})\s", line)
        if m and m.group(2).startswith("en_"):
            voices.append({"name": m.group(1).strip(), "lang": m.group(2)})
    return voices


def finish_audio(src, dst):
    """Trim dead air, even out loudness, convert to 44.1k mono wav."""
    trim = "silenceremove=start_periods=1:start_threshold=-50dB:start_silence=0.03"
    filt = f"{trim},areverse,{trim},areverse,loudnorm=I=-17:TP=-1.5:LRA=11"
    subprocess.run([FFMPEG, "-y", "-loglevel", "error", "-i", str(src), "-af", filt, "-ar", "44100", "-ac", "1",
                    "-c:a", "pcm_s16le", str(dst)], check=True)
    dur = subprocess.run([FFPROBE, "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(dst)],
                         capture_output=True, text=True).stdout.strip()
    return float(dur or 0)


ORPHEUS = None


def tts(engine, voice, text, rate):
    key = hashlib.sha1(json.dumps([engine, voice, text, rate]).encode()).hexdigest()[:20]
    out = CACHE / f"{key}.wav"
    meta = CACHE / f"{key}.json"
    if out.exists() and meta.exists():
        return {"url": f"/cache/tts/{key}.wav", **json.loads(meta.read_text()), "cached": True}
    raw = WORK / f"raw-{key}-{uuid.uuid4().hex[:6]}"
    try:
        if engine == "orpheus":
            if not ORPHEUS or not ORPHEUS.available:
                raise RuntimeError("Orpheus (mlx-audio) not configured; start with --mlx-python")
            raw = raw.with_suffix(".wav")
            ORPHEUS.synth(text, voice if voice in ORPHEUS_VOICES else "tara", raw, int(key[:6], 16))
        else:
            raw = raw.with_suffix(".aiff")
            clean = re.sub(r"<[^>]+>", " ", text)
            cmd = ["say", "-o", str(raw)]
            if voice:
                cmd += ["-v", voice]
            if rate:
                cmd += ["-r", str(int(rate))]
            subprocess.run(cmd + ["--", clean], check=True, timeout=120)
        seconds = finish_audio(raw, out)
    finally:
        if raw.exists():
            raw.unlink()
    meta.write_text(json.dumps({"seconds": seconds}))
    return {"url": f"/cache/tts/{key}.wav", "seconds": seconds, "cached": False}


# ----------------------------------------------------------------------------- export
JOBS = {}


class ExportJob:
    def __init__(self, fps, w, h, audio_bytes, quality):
        self.id = uuid.uuid4().hex[:10]
        self.audio = WORK / f"{self.id}.wav"
        self.audio.write_bytes(audio_bytes)
        stamp = time.strftime("%Y%m%d-%H%M%S")
        self.out = EXPORTS / f"cartoon-{stamp}-{self.id[:4]}.mp4"
        self.log = WORK / f"{self.id}.log"
        self.frames = 0
        crf = {"high": "16", "medium": "20", "small": "26"}.get(quality, "18")
        cmd = [FFMPEG, "-y", "-loglevel", "error", "-f", "image2pipe", "-c:v", "mjpeg", "-framerate", str(fps), "-i", "-",
               "-i", str(self.audio), "-map", "0:v", "-map", "1:a",
               "-c:v", "libx264", "-preset", "medium", "-crf", crf, "-pix_fmt", "yuv420p",
               "-vf", f"scale={w}:{h}:flags=lanczos", "-r", str(fps),
               "-c:a", "aac", "-b:a", "192k", "-shortest", "-movflags", "+faststart", str(self.out)]
        self.proc = subprocess.Popen(cmd, stdin=subprocess.PIPE, stderr=open(self.log, "wb"))
        self.lock = threading.Lock()

    def write(self, data, count):
        with self.lock:
            self.proc.stdin.write(data)
            self.frames += count

    def finish(self):
        with self.lock:
            self.proc.stdin.close()
            code = self.proc.wait()
        self.audio.unlink(missing_ok=True)
        if code != 0:
            raise RuntimeError(self.log.read_text(errors="replace")[-800:] or f"ffmpeg exit {code}")
        self.log.unlink(missing_ok=True)
        return {"url": f"/exports/{self.out.name}", "file": str(self.out), "frames": self.frames}


# ----------------------------------------------------------------------------- http
class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *a, **kw):
        super().__init__(*a, directory=str(STATIC), **kw)

    def log_message(self, fmt, *args):
        first = str(args[0]) if args else ""
        if "/api/export" in first and "frames" in first:
            return
        sys.stderr.write("  %s\n" % (fmt % args))

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def translate_path(self, path):
        p = urlparse(path).path
        if p.startswith("/cache/tts/"):
            return str(CACHE / Path(p).name)
        if p.startswith("/exports/"):
            return str(EXPORTS / Path(p).name)
        if p.startswith("/packages/"):
            target = (ROOT / p.lstrip("/")).resolve()
            if (ROOT / "packages") in target.parents and target.suffix == ".js":
                return str(target)
            return str(ROOT / "missing")
        return super().translate_path(path)

    def guess_type(self, path):
        if str(path).endswith(".js"):
            return "text/javascript"
        return super().guess_type(path)

    def _json(self, obj, code=200):
        body = json.dumps(obj).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def _body(self):
        n = int(self.headers.get("Content-Length") or 0)
        return self.rfile.read(n) if n else b""

    def do_GET(self):
        if urlparse(self.path).path == "/api/voices":
            return self._json({
                "orpheus": {"available": bool(ORPHEUS and ORPHEUS.available), "voices": ORPHEUS_VOICES},
                "say": {"available": bool(shutil.which("say")), "voices": say_voices()},
            })
        return super().do_GET()

    def do_POST(self):
        u = urlparse(self.path)
        q = {k: v[0] for k, v in parse_qs(u.query).items()}
        try:
            if u.path == "/api/tts":
                j = json.loads(self._body())
                return self._json(tts(j.get("engine", "say"), j.get("voice", ""), j["text"], j.get("rate")))
            if u.path == "/api/export/start":
                job = ExportJob(int(q.get("fps", 30)), int(q.get("w", 1280)), int(q.get("h", 720)), self._body(),
                                q.get("quality", "high"))
                JOBS[job.id] = job
                return self._json({"id": job.id})
            m = re.match(r"^/api/export/(\w+)/(frames|finish|cancel)$", u.path)
            if m:
                job = JOBS.get(m.group(1))
                if not job:
                    return self._json({"error": "no such export"}, 404)
                if m.group(2) == "frames":
                    job.write(self._body(), int(q.get("n", 1)))
                    return self._json({"frames": job.frames})
                JOBS.pop(job.id, None)
                if m.group(2) == "cancel":
                    job.proc.kill()
                    job.out.unlink(missing_ok=True)
                    return self._json({"cancelled": True})
                return self._json(job.finish())
            return self._json({"error": "not found"}, 404)
        except Exception as e:
            return self._json({"error": str(e)}, 500)


def main():
    global ORPHEUS
    ap = argparse.ArgumentParser()
    ap.add_argument("--port", type=int, default=8765)
    ap.add_argument("--mlx-python", default=os.environ.get("MLX_PYTHON", str(DEFAULT_MLX_PY)),
                    help="Python interpreter that has mlx-audio installed (for Orpheus voices)")
    a = ap.parse_args()
    ORPHEUS = Orpheus(a.mlx_python)
    print(f"Orpheus TTS: {'ready at ' + a.mlx_python if ORPHEUS.available else 'not found (macOS say only)'}")
    srv = ThreadingHTTPServer(("127.0.0.1", a.port), Handler)
    print(f"Story-to-Cartoon running at http://localhost:{a.port}")
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        pass


if __name__ == "__main__":
    main()
