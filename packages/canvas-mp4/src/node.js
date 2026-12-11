// Node side: pipe concatenated JPEG frames into ffmpeg and mux them with a WAV/AAC soundtrack.
import { spawn } from 'node:child_process';

export class Mp4Encoder {
  /**
   * @param {object} o
   * @param {string} o.output  path of the .mp4 to write
   * @param {number} o.fps
   * @param {number} o.width
   * @param {number} o.height
   * @param {string} [o.audio]  path of a soundtrack file (wav, m4a, mp3…)
   * @param {number} [o.crf=18]  x264 quality (lower = better)
   * @param {string} [o.preset='medium']
   * @param {string} [o.ffmpeg='ffmpeg']
   */
  constructor({ output, fps, width, height, audio, crf = 18, preset = 'medium', ffmpeg = 'ffmpeg' }) {
    const args = ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-c:v', 'mjpeg', '-framerate', String(fps), '-i', '-'];
    if (audio) args.push('-i', audio, '-map', '0:v', '-map', '1:a', '-c:a', 'aac', '-b:a', '192k', '-shortest');
    args.push('-c:v', 'libx264', '-preset', preset, '-crf', String(crf), '-pix_fmt', 'yuv420p', '-vf', `scale=${width}:${height}:flags=lanczos`, '-r', String(fps), '-movflags', '+faststart', output);
    this.frames = 0;
    this.stderr = '';
    this.proc = spawn(ffmpeg, args, { stdio: ['pipe', 'ignore', 'pipe'] });
    this.proc.stderr.on('data', (d) => { this.stderr += d; });
    this.done = new Promise((resolve, reject) => {
      this.proc.on('error', reject);
      this.proc.on('close', (code) => (code === 0 ? resolve({ output, frames: this.frames }) : reject(new Error(this.stderr.slice(-800) || `ffmpeg exited with ${code}`))));
    });
  }
  /** Write one or more concatenated JPEG frames. Resolves when ffmpeg has accepted them (back-pressure). */
  write(data, count = 1) {
    this.frames += count;
    return new Promise((resolve) => { if (this.proc.stdin.write(data)) resolve(); else this.proc.stdin.once('drain', resolve); });
  }
  /** Close the stream and wait for the finished file. */
  finish() { this.proc.stdin.end(); return this.done; }
  cancel() { this.proc.kill('SIGKILL'); }
}
