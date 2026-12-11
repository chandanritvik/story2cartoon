// Mouth animation from speech: a loudness envelope (how open) and a zero-crossing track
// (how wide / bright the sound is), sampled at a fixed rate. Pure functions, no Web Audio needed.
import { clamp, rng } from '@story2cartoon/util';

/**
 * Analyse mono speech samples.
 * @param {Float32Array} samples
 * @param {number} sampleRate
 * @param {{fps?: number, gate?: number, attack?: number, release?: number}} [opts]
 * @returns {{fps: number, env: Float32Array, zcr: Float32Array, duration: number}}
 *   env: 0..1 mouth opening; zcr: 0..1 "brightness" (high = s/f/ee, low = oo/aa).
 */
export function envelope(samples, sampleRate, { fps = 100, gate = 0.12, attack = 0.65, release = 0.3 } = {}) {
  const hop = Math.round(sampleRate / fps), win = hop * 2;
  const n = Math.ceil(samples.length / hop);
  const rms = new Float32Array(n), zc = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const a = Math.max(0, i * hop - hop / 2), b = Math.min(samples.length, a + win);
    let s = 0, z = 0;
    for (let j = a; j < b; j++) { s += samples[j] * samples[j]; if (j > a && (samples[j] >= 0) !== (samples[j - 1] >= 0)) z++; }
    rms[i] = Math.sqrt(s / Math.max(1, b - a));
    zc[i] = z / Math.max(1, b - a);
  }
  // normalise to the loud parts of this clip, gate the silence, then smooth with fast attack / slower release
  const q = Array.from(rms).sort((x, y) => x - y)[Math.floor(n * 0.92)] || 1e-4;
  const env = new Float32Array(n);
  let v = 0;
  for (let i = 0; i < n; i++) {
    let x = clamp(rms[i] / q);
    x = x < gate ? 0 : Math.pow((x - gate) / (1 - gate), 0.75);
    v += (x - v) * (x > v ? attack : release);
    env[i] = v;
  }
  const zcr = new Float32Array(n);
  for (let i = 0; i < n; i++) zcr[i] = clamp(zc[i] * 6);
  return { fps, env, zcr, duration: samples.length / sampleRate };
}

/**
 * Fake but plausible mouth movement when there is no audio: timing from the syllables,
 * syllable-shaped openings, short pauses at punctuation. Deterministic for a given text.
 */
export function syntheticEnvelope(text, { fps = 100, secondsPerSyllable = 0.2 } = {}) {
  const clean = String(text).replace(/<[^>]+>/g, '');
  const words = clean.split(/\s+/).filter(Boolean);
  const syll = words.reduce((s, w) => s + Math.max(1, (w.toLowerCase().match(/[aeiouy]+/g) || []).length), 0);
  const duration = Math.max(1.2, syll * secondsPerSyllable + (clean.match(/[,.!?]/g) || []).length * 0.18);
  const n = Math.ceil(duration * fps), env = new Float32Array(n), zcr = new Float32Array(n);
  const r = rng(clean);
  const k = fps / 100;
  let i = 0;
  while (i < n - 8 * k) {
    const len = Math.round((12 + Math.floor(r() * 14)) * k), peak = 0.5 + r() * 0.5;
    for (let j = 0; j < len && i + j < n; j++) env[i + j] = Math.sin((j / len) * Math.PI) * peak;
    for (let j = 0; j < len && i + j < n; j++) zcr[i + j] = r() * 0.4;
    i += len + Math.round((r() < 0.15 ? 10 : 1) * k);
  }
  return { fps, env, zcr, duration };
}

/** Mouth shape at time t (seconds from the start of the clip): {open 0..1, wide 0..1}. */
export function mouthAt(track, t) {
  const i = t * track.fps, j = Math.floor(i), f = i - j;
  const at = (arr) => { const a = arr[clamp(j, 0, arr.length - 1)] || 0, b = arr[clamp(j + 1, 0, arr.length - 1)] || 0; return a + (b - a) * f; };
  if (t < 0 || t > track.duration) return { open: 0, wide: 0.5 };
  const z = at(track.zcr);
  return { open: clamp(at(track.env)), wide: clamp(0.85 - 0.6 * clamp(z * 2)) };
}
