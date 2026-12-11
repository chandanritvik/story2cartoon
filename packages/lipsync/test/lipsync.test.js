import { test } from 'node:test';
import assert from 'node:assert/strict';
import { envelope, syntheticEnvelope, mouthAt } from '@story2cartoon/lipsync';

test('envelope opens on sound and closes on silence', () => {
  const sr = 16000, s = new Float32Array(sr * 2);
  for (let i = 0; i < s.length; i++) { const t = i / sr; if ((t > 0.2 && t < 0.6) || (t > 1.2 && t < 1.6)) s[i] = Math.sin(2 * Math.PI * 220 * t) * 0.5; }
  const tr = envelope(s, sr);
  assert.equal(tr.fps, 100); assert.ok(Math.abs(tr.duration - 2) < 1e-9);
  assert.ok(mouthAt(tr, 0.45).open > 0.6, 'open while speaking');
  assert.ok(mouthAt(tr, 0.95).open < 0.05, 'closed in the gap');
  assert.ok(tr.env.every((v) => v >= 0 && v <= 1));
});
test('bright sounds read as wide mouths', () => {
  const sr = 16000, lo = new Float32Array(sr), hi = new Float32Array(sr);
  for (let i = 0; i < sr; i++) { lo[i] = Math.sin(2 * Math.PI * 150 * i / sr); hi[i] = Math.sin(2 * Math.PI * 3000 * i / sr); }
  assert.ok(mouthAt(envelope(hi, sr), 0.5).wide < mouthAt(envelope(lo, sr), 0.5).wide);
});
test('synthetic envelope: deterministic, longer for longer text', () => {
  const a = syntheticEnvelope('Hello there, how are you today?'), b = syntheticEnvelope('Hello there, how are you today?');
  assert.deepEqual(Array.from(a.env), Array.from(b.env));
  assert.ok(syntheticEnvelope('A much longer sentence with many more syllables in it than before.').duration > syntheticEnvelope('Hi.').duration);
});
