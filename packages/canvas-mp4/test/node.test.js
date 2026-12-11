import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Mp4Encoder } from '@story2cartoon/canvas-mp4/node';

const hasFfmpeg = (() => { try { execFileSync('ffmpeg', ['-version'], { stdio: 'ignore' }); return true; } catch { return false; } })();

test('encodes piped JPEG frames to an MP4 of the right length', { skip: !hasFfmpeg && 'ffmpeg not installed' }, async () => {
  const dir = mkdtempSync(join(tmpdir(), 'canvas-mp4-'));
  // 24 JPEG frames (1 s at 24 fps), made by ffmpeg itself so the test needs no canvas
  const jpegs = execFileSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'testsrc=size=160x90:rate=24', '-frames:v', '24', '-f', 'image2pipe', '-c:v', 'mjpeg', '-']);
  const enc = new Mp4Encoder({ output: join(dir, 'out.mp4'), fps: 24, width: 160, height: 90 });
  await enc.write(jpegs, 24);
  const res = await enc.finish();
  assert.equal(res.frames, 24); assert.ok(existsSync(res.output));
  const dur = +execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', res.output]).toString();
  assert.ok(Math.abs(dur - 1) < 0.1, `duration ${dur}`);
});
