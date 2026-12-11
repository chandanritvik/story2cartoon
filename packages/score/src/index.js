// Score composer + instruments for grown-up soundtracks (cinematic, jazz, acoustic, lo-fi).
// Instruments are synthesized sample-by-sample in JS (deterministic, cached per note), then
// arranged with chord progressions, voice leading, motifs, swells and cadences.
import { rng, clamp, hashStr } from '@story2cartoon/util';

const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);

// ------------------------------------------------------------------ sample synthesis
const bufCache = new Map();
function makeBuffer(sr, data) {
  const b = new AudioBuffer({ length: data.length, sampleRate: sr, numberOfChannels: 1 });
  b.copyToChannel(data, 0);
  return b;
}
function cached(key, sr, fn) {
  const k = key + '@' + sr;
  if (!bufCache.has(k)) bufCache.set(k, makeBuffer(sr, fn()));
  return bufCache.get(k);
}
function normalize(d, peak = 0.9) {
  let m = 0; for (let i = 0; i < d.length; i++) m = Math.max(m, Math.abs(d[i]));
  if (m > 0) { const k = peak / m; for (let i = 0; i < d.length; i++) d[i] *= k; }
  return d;
}

/** Acoustic piano: inharmonic partials, two-stage decay, a little hammer noise. */
function pianoNote(sr, midi) {
  return cached('piano' + midi, sr, () => {
    const f = mtof(midi), dur = clamp(4.2 * Math.pow(261 / f, 0.35), 1.2, 6), n = Math.floor(dur * sr);
    const d = new Float32Array(n), r = rng('hammer' + midi);
    const B = 0.00035, pitchK = Math.pow(clamp(440 / f, 0.35, 3), 0.5);
    for (let k = 1; k <= 10; k++) {
      const fk = k * f * Math.sqrt(1 + B * k * k);
      if (fk > sr * 0.45) break;
      const amp = (1 / Math.pow(k, 1.25)) * (k === 1 ? 1 : k % 2 ? 0.85 : 0.55) * (f > 1000 ? 1 / k : 1);
      const tau1 = 0.18 * pitchK, tau2 = (2.6 / (1 + k * 0.35)) * pitchK;
      const w = (2 * Math.PI * fk) / sr, ph = r() * 6.28;
      for (let i = 0; i < n; i++) { const t = i / sr; d[i] += amp * Math.sin(w * i + ph) * (0.55 * Math.exp(-t / tau1) + 0.45 * Math.exp(-t / tau2)); }
    }
    let lp = 0;
    for (let i = 0; i < Math.min(n, sr * 0.02); i++) { lp += ((r() * 2 - 1) - lp) * 0.25; d[i] += lp * 0.25 * (1 - i / (sr * 0.02)); }
    for (let i = 0; i < Math.min(n, 120); i++) d[i] *= i / 120;
    for (let i = n - 2000; i < n; i++) if (i > 0) d[i] *= (n - i) / 2000;
    return normalize(d, 0.8);
  });
}
/** Electric piano (FM with a bell-like tine). */
function epNote(sr, midi) {
  return cached('ep' + midi, sr, () => {
    const f = mtof(midi), dur = 3.2, n = Math.floor(dur * sr), d = new Float32Array(n);
    const w = (2 * Math.PI * f) / sr, wt = (2 * Math.PI * f * 14) / sr;
    for (let i = 0; i < n; i++) {
      const t = i / sr, I = 1.6 * Math.exp(-t / 0.4) + 0.25;
      d[i] = Math.sin(w * i + I * Math.sin(w * i)) * Math.exp(-t / 1.5) * Math.min(1, i / 90);
      if (f * 14 < sr * 0.45) d[i] += Math.sin(wt * i) * 0.1 * Math.exp(-t / 0.04);
    }
    for (let i = n - 2000; i < n; i++) d[i] *= (n - i) / 2000;
    return normalize(d, 0.75);
  });
}
/** Plucked string (Karplus–Strong with fractional delay): guitar or upright bass. */
function pluckNote(sr, midi, kind = 'guitar') {
  return cached(kind + midi, sr, () => {
    const f = mtof(midi), dur = kind === 'bass' ? 2.2 : 3.0, n = Math.floor(dur * sr), d = new Float32Array(n);
    const P = sr / f - 0.5, N0 = Math.floor(P), fr = P - N0;
    const r = rng(kind + 'pluck' + midi);
    const bright = kind === 'bass' ? 0.12 : 0.55, damp = kind === 'bass' ? 0.994 : 0.9965;
    let lp = 0;
    for (let i = 0; i <= N0 + 1 && i < n; i++) { lp += ((r() * 2 - 1) - lp) * bright; d[i] = lp; }
    for (let i = N0 + 2; i < n; i++) {
      const a = d[i - N0] * (1 - fr) + d[i - N0 - 1] * fr, b = d[i - N0 - 1] * (1 - fr) + d[i - N0 - 2] * fr;
      d[i] = damp * 0.5 * (a + b);
    }
    // pluck position comb + gentle body
    const out = new Float32Array(n); const off = Math.max(1, Math.floor(P * 0.18));
    for (let i = 0; i < n; i++) out[i] = d[i] - 0.6 * (i >= off ? d[i - off] : 0);
    for (let i = n - 1500; i < n; i++) out[i] *= (n - i) / 1500;
    return normalize(out, kind === 'bass' ? 0.9 : 0.7);
  });
}
function noiseShot(sr, key, dur, shape) {
  return cached(key, sr, () => {
    const n = Math.floor(dur * sr), d = new Float32Array(n), r = rng(key);
    let lp = 0, hp = 0, prev = 0;
    for (let i = 0; i < n; i++) {
      const x = r() * 2 - 1, t = i / sr;
      lp += (x - lp) * shape.lp; hp = shape.hp ? lp - prev : lp; prev = lp;
      d[i] = (shape.hp ? hp : lp) * shape.env(t);
    }
    return normalize(d, shape.peak || 0.8);
  });
}
const DRUMS = {
  brush: (sr) => noiseShot(sr, 'brush', 0.25, { lp: 0.35, env: (t) => Math.min(1, t / 0.03) * Math.exp(-t / 0.07), peak: 0.5 }),
  brushSweep: (sr) => noiseShot(sr, 'sweep', 0.6, { lp: 0.25, env: (t) => Math.sin(Math.PI * Math.min(1, t / 0.6)) * 0.8, peak: 0.35 }),
  hat: (sr) => noiseShot(sr, 'hat', 0.08, { lp: 0.9, hp: true, env: (t) => Math.exp(-t / 0.018), peak: 0.45 }),
  shaker: (sr) => noiseShot(sr, 'shaker', 0.12, { lp: 0.85, hp: true, env: (t) => Math.min(1, t / 0.02) * Math.exp(-t / 0.035), peak: 0.3 }),
  snare: (sr) => cached('snare', sr, () => { const n = Math.floor(0.3 * sr), d = new Float32Array(n), r = rng('sn'); let lp = 0; for (let i = 0; i < n; i++) { const t = i / sr; lp += ((r() * 2 - 1) - lp) * 0.55; d[i] = lp * Math.exp(-t / 0.09) * 0.8 + Math.sin(2 * Math.PI * 185 * t) * Math.exp(-t / 0.05) * 0.5; } return normalize(d, 0.7); }),
  kick: (sr) => cached('kick', sr, () => { const n = Math.floor(0.5 * sr), d = new Float32Array(n); let ph = 0; for (let i = 0; i < n; i++) { const t = i / sr, f = 42 + 80 * Math.exp(-t / 0.04); ph += (2 * Math.PI * f) / sr; d[i] = Math.sin(ph) * Math.exp(-t / 0.22); } return normalize(d, 0.95); }),
  ride: (sr) => cached('ride', sr, () => { const n = Math.floor(1.6 * sr), d = new Float32Array(n); const fs = [523, 702, 837, 1043, 1271, 1580, 2210, 3120]; const r = rng('ride'); let prev = 0; for (let i = 0; i < n; i++) { const t = i / sr; let s = 0; for (const f of fs) s += Math.sign(Math.sin(2 * Math.PI * f * t + f)); const x = s / fs.length + (r() * 2 - 1) * 0.3; d[i] = (x - prev) * (0.3 * Math.exp(-t / 0.9) + 0.7 * Math.exp(-t / 0.08)); prev = x; } return normalize(d, 0.35); }),
  boom: (sr) => cached('boom', sr, () => { const n = Math.floor(2.5 * sr), d = new Float32Array(n), r = rng('boom'); let ph = 0, lp = 0; for (let i = 0; i < n; i++) { const t = i / sr; ph += (2 * Math.PI * (48 + 20 * Math.exp(-t / 0.1))) / sr; lp += ((r() * 2 - 1) - lp) * 0.05; d[i] = Math.sin(ph) * Math.exp(-t / 0.9) + lp * Math.exp(-t / 0.4) * 0.6; } return normalize(d, 0.9); }),
  crackle: (sr) => cached('crackle', sr, () => { const n = Math.floor(4 * sr), d = new Float32Array(n), r = rng('vinyl'); let lp = 0; for (let i = 0; i < n; i++) { lp += ((r() * 2 - 1) - lp) * 0.02; d[i] = lp * 0.25 + (r() < 0.0006 ? (r() * 2 - 1) * 0.9 : 0); } return d; }),
};

function reverbIR(ctx, seconds = 2.6) {
  const n = Math.floor(seconds * ctx.sampleRate), b = ctx.createBuffer(2, n, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = b.getChannelData(c), r = rng('ir' + c); let lp = 0;
    for (let i = 0; i < n; i++) { const t = i / n; lp += ((r() * 2 - 1) - lp) * (0.9 - 0.75 * t); d[i] = lp * Math.pow(1 - t, 2.2) * (i < 200 ? i / 200 : 1); }
  }
  return b;
}

// ------------------------------------------------------------------ harmony
const Q = { maj: [0, 4, 7], m: [0, 3, 7], maj7: [0, 4, 7, 11], m7: [0, 3, 7, 10], 7: [0, 4, 7, 10], maj9: [0, 4, 7, 11, 14], m9: [0, 3, 7, 10, 14], add9: [0, 4, 7, 14], madd9: [0, 3, 7, 14], '7sus': [0, 5, 7, 10], sus2: [0, 2, 7], sus4: [0, 5, 7], 13: [0, 4, 10, 14, 21], 'maj7#11': [0, 4, 7, 11, 18], m11: [0, 3, 7, 10, 14, 17], dim7: [0, 3, 6, 9], '7b9': [0, 4, 7, 10, 13] };
// [semitones from key root, quality]
const PROGS = {
  happy: [[[0, 'maj9'], [5, 'maj7'], [9, 'm7'], [7, '7sus']], [[0, 'add9'], [9, 'm7'], [5, 'maj7'], [7, 'sus4']]],
  calm: [[[0, 'maj7'], [5, 'maj7'], [0, 'maj7'], [5, 'maj9']], [[0, 'maj9'], [4, 'm7'], [5, 'maj7'], [7, 'sus2']]],
  romantic: [[[2, 'm9'], [7, '13'], [0, 'maj9'], [9, 'm7']], [[5, 'maj7'], [4, 'm7'], [2, 'm9'], [7, '7sus']]],
  sad: [[[0, 'm9'], [8, 'maj7'], [3, 'maj7'], [10, 'add9']], [[0, 'madd9'], [5, 'm7'], [8, 'maj7'], [7, 'sus4']]],
  tense: [[[0, 'm'], [1, 'maj'], [0, 'm'], [8, 'maj']], [[0, 'm'], [0, 'm'], [6, 'dim7'], [7, '7b9']]],
  mystery: [[[0, 'm9'], [5, 'm7'], [8, 'maj7#11'], [7, 'sus4']], [[0, 'm11'], [3, 'maj7'], [10, 'add9'], [8, 'maj7#11']]],
  triumphant: [[[0, 'add9'], [7, 'add9'], [9, 'm7'], [5, 'add9']], [[5, 'add9'], [7, 'sus4'], [0, 'add9'], [0, 'add9']]],
};
const MINOR_MOODS = new Set(['sad', 'tense', 'mystery']);
const SCALE = { major: [0, 2, 4, 5, 7, 9, 11], minor: [0, 2, 3, 5, 7, 8, 10] };

/** Close voicing near the previous chord (smooth voice leading). */
function voice(pcs, prevCenter, lo = 52, hi = 74) {
  const out = pcs.map((pc) => {
    let best = null;
    for (let m = lo; m <= hi; m++) if (((m - pc) % 12 + 12) % 12 === 0) { if (best === null || Math.abs(m - prevCenter) < Math.abs(best - prevCenter)) best = m; }
    return best;
  }).filter((m) => m != null);
  return [...new Set(out)].sort((a, b) => a - b);
}

// ------------------------------------------------------------------ style parameters
const STYLE = {
  cinematic: { tempo: { happy: 84, calm: 70, romantic: 66, sad: 62, tense: 96, mystery: 64, triumphant: 88 }, wet: 0.45 },
  jazz: { tempo: { happy: 116, calm: 92, romantic: 68, sad: 66, tense: 132, mystery: 80, triumphant: 120 }, wet: 0.22 },
  acoustic: { tempo: { happy: 100, calm: 84, romantic: 76, sad: 70, tense: 108, mystery: 72, triumphant: 104 }, wet: 0.25 },
  lofi: { tempo: { happy: 86, calm: 78, romantic: 74, sad: 70, tense: 88, mystery: 72, triumphant: 88 }, wet: 0.2 },
};

/**
 * Render the score for every music segment.
 * @param segs [{t0,t1,mood}] where mood ∈ happy|calm|romantic|sad|tense|mystery|triumphant|title
 */
export function scoreMovie(ctx, out, segs, style, seedStr, duck) {
  const sr = ctx.sampleRate, r = rng('score' + seedStr);
  const reverb = ctx.createConvolver(); reverb.buffer = reverbIR(ctx, style === 'cinematic' ? 3.2 : 2.2);
  const wet = ctx.createGain(); wet.gain.value = STYLE[style].wet;
  // level-matched so every style sits at about the same loudness under dialogue
  const bus = ctx.createGain(); bus.gain.value = { cinematic: 1.2, jazz: 0.8, acoustic: 1.7, lofi: 0.8 }[style] || 1;
  const tone = ctx.createBiquadFilter(); tone.type = 'lowpass'; tone.frequency.value = style === 'lofi' ? 5200 : 14000;
  bus.connect(tone); tone.connect(out); tone.connect(reverb); reverb.connect(wet); wet.connect(out);
  // a home key for the whole film keeps scenes related; each mood moves to a related key
  const home = r.pick([0, 2, 5, 7, 9]) + 48;
  const play = (buf, t, gain, dest = bus, rate = 1) => {
    if (t < 0) return;
    const s = ctx.createBufferSource(); s.buffer = buf; s.playbackRate.value = rate;
    const g = ctx.createGain(); g.gain.value = gain; s.connect(g); g.connect(dest); s.start(t);
  };
  const pad = (notes, t, dur, gain, bright = 1600) => {
    for (const m of notes) for (const det of [-7, 6]) {
      const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = mtof(m); o.detune.value = det;
      const lfo = ctx.createOscillator(); lfo.frequency.value = 4.6 + (m % 5) * 0.13; const lg = ctx.createGain(); lg.gain.value = 3; lfo.connect(lg); lg.connect(o.detune);
      const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(bright * 0.5, t); f.frequency.linearRampToValueAtTime(bright, t + dur * 0.5); f.frequency.linearRampToValueAtTime(bright * 0.6, t + dur); f.Q.value = 0.4;
      const g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + Math.min(1.4, dur * 0.4)); g.gain.setValueAtTime(gain, Math.max(t + 0.01, t + dur - 0.6)); g.gain.linearRampToValueAtTime(0, t + dur + 0.6);
      o.connect(f); f.connect(g); g.connect(bus); o.start(t); o.stop(t + dur + 0.7); lfo.start(t); lfo.stop(t + dur + 0.7);
    }
  };
  if (style === 'lofi') { // vinyl bed under everything
    const s = ctx.createBufferSource(); s.buffer = DRUMS.crackle(sr); s.loop = true; const g = ctx.createGain(); g.gain.value = 0.18; s.connect(g); g.connect(out);
    const end = Math.max(...segs.map((x) => x.t1)) + 1; s.start(0); s.stop(end);
  }

  segs.forEach((seg, si) => {
    const mood = seg.mood === 'title' ? (si === 0 ? 'calm' : 'triumphant') : seg.mood;
    const minor = MINOR_MOODS.has(mood);
    // related keys: minor moods use the relative/mediant minor, others the home key or its neighbours
    const key = home + (minor ? (mood === 'sad' ? 9 : 4) : mood === 'romantic' ? 5 : mood === 'triumphant' ? 7 : 0);
    const bpm = STYLE[style].tempo[mood] || 80, beat = 60 / bpm, bar = beat * 4;
    const prog = r.pick(PROGS[mood] || PROGS.calm);
    const scale = SCALE[minor ? 'minor' : 'major'];
    const len = seg.t1 - seg.t0;
    const bars = Math.max(1, Math.ceil(len / bar));
    const segBus = ctx.createGain(); segBus.connect(bus);
    // a motif per segment: rhythm (in eighths) + scale-degree contour, varied A A' B A
    const motif = Array.from({ length: 4 + r.int(0, 3) }, () => ({ at: r.int(0, 7), deg: r.int(-2, 4), len: r.pick([1, 2, 2, 3, 4]) })).sort((a, b) => a.at - b.at);
    let center = 62;
    for (let b = 0; b < bars; b++) {
      const tb = seg.t0 + b * bar;
      if (tb > seg.t1 + 0.1) break;
      const last = b === bars - 1;
      const [root, q] = last && mood !== 'tense' && mood !== 'mystery' ? [0, minor ? 'madd9' : 'maj9'] : prog[b % prog.length];
      const ivs = Q[q] || Q.maj;
      const chordRoot = key + root;
      const pcs = ivs.map((iv) => (chordRoot + iv) % 12);
      const notes = voice(pcs, center); center = notes.reduce((s, m) => s + m, 0) / notes.length;
      const bass = ((chordRoot % 12) + 12) % 12 + 36;
      const fadeIn = b === 0 ? 0.7 : 1;

      if (style === 'cinematic') {
        pad(notes, tb, bar, 0.022 * fadeIn, mood === 'tense' ? 1100 : 1800);
        pad([bass, bass + 12], tb, bar, 0.018, 700);
        play(pianoNote(sr, bass + 12), tb, 0.22);
        if (mood === 'tense') for (let k = 0; k < 8; k++) play(pluckNote(sr, bass, 'bass'), tb + k * beat / 2, 0.3); // ostinato
        if ((b === 0 && seg.mood !== 'title') || (mood === 'tense' && b % 4 === 0)) play(DRUMS.boom(sr), tb, 0.35);
        if (b === 0) play(DRUMS.brushSweep(sr), tb - 0.55, 0.5);
        // sparse piano answering phrase on even bars
        if (b % 2 === 1 || last) for (const [k, i] of [[0, 0], [1.5, 1], [2, 2]]) play(pianoNote(sr, notes[i % notes.length] + 12), tb + k * beat, 0.16);
      } else if (style === 'jazz') {
        const ballad = bpm < 80;
        const swing = (k) => k * beat + (k % 1 ? beat * 0.17 : 0);
        // comping: rootless voicings on 1 and the and-of-2 (ballads: whole notes)
        const comp = ballad ? [0] : [0, 1.5, 3.5];
        for (const k of comp) for (const m of notes) play(epNote(sr, m), tb + swing(k), (ballad ? 0.12 : 0.09) * fadeIn);
        // walking bass (two-feel in ballads)
        const walk = ballad ? [bass, bass + 7] : [bass, bass + ivs[1 % ivs.length], bass + 7, bass + (r() < 0.5 ? 11 : -1)];
        walk.forEach((m, k) => play(pluckNote(sr, m, 'bass'), tb + k * (ballad ? 2 : 1) * beat, 0.55));
        // ride + brushes
        for (let k = 0; k < 4; k++) { play(DRUMS.ride(sr), tb + k * beat, ballad ? 0.1 : 0.16); if (!ballad && k % 2 === 1) play(DRUMS.ride(sr), tb + k * beat + beat * 0.67, 0.1); }
        for (const k of [1, 3]) play(DRUMS.brush(sr), tb + k * beat, 0.35);
        if (ballad) play(DRUMS.brushSweep(sr), tb, 0.35);
      } else if (style === 'acoustic') {
        // fingerpicking: thumb on the bass, fingers through the chord
        const pat = [0, 2, 1, 3, 0, 2, 1, 3];
        const up = notes.map((m) => m + (m < 60 ? 12 : 0));
        for (let k = 0; k < 8; k++) {
          const m = k % 4 === 0 ? bass + 12 : up[pat[k] % up.length];
          play(pluckNote(sr, m, 'guitar'), tb + k * beat / 2 + (k % 2 ? beat * 0.04 : 0), (k % 4 === 0 ? 0.42 : 0.3) * fadeIn);
        }
        if (mood === 'happy' || mood === 'triumphant') for (let k = 0; k < 8; k++) play(DRUMS.shaker(sr), tb + k * beat / 2, k % 2 ? 0.12 : 0.2);
        pad(notes, tb, bar, 0.008, 1200);
      } else { // lofi
        const sw = beat * 0.1;
        for (const m of notes) play(epNote(sr, m - 12 + 12), tb + 0.02, 0.1);
        play(pluckNote(sr, bass, 'bass'), tb, 0.6); play(pluckNote(sr, bass + (r() < 0.5 ? 7 : 12), 'bass'), tb + 2.5 * beat, 0.45);
        play(DRUMS.kick(sr), tb, 0.6); play(DRUMS.kick(sr), tb + 2.5 * beat + sw, 0.45);
        play(DRUMS.snare(sr), tb + beat, 0.38); play(DRUMS.snare(sr), tb + 3 * beat, 0.38);
        for (let k = 0; k < 8; k++) play(DRUMS.hat(sr), tb + k * beat / 2 + (k % 2 ? sw : 0), k % 2 ? 0.12 : 0.2);
      }

      // melody: the motif mapped onto the current chord, A A' B A over 4-bar phrases
      const phraseBar = b % 4;
      const playMel = style === 'lofi' ? phraseBar !== 3 : style === 'jazz' ? phraseBar % 2 === 0 : phraseBar !== 2 || mood === 'happy';
      if (playMel && !last) {
        const shift = phraseBar === 2 ? 2 : phraseBar === 1 ? -1 : 0;
        for (const n of motif) {
          if (phraseBar === 1 && n.at > 5) continue;
          const di = n.deg + shift;
          const pc = scale[((di % 7) + 7) % 7] + 12 * Math.floor(di / 7);
          let m = key + 24 + pc;
          // land strong beats on chord tones
          if (n.at % 4 === 0) { const ct = notes.map((x) => x + 12).sort((a, b) => Math.abs(a - m) - Math.abs(b - m))[0]; if (ct) m = ct + (ct < 64 ? 12 : 0); }
          while (m > 86) m -= 12; while (m < 62) m += 12;
          const tt = tb + n.at * beat / 2 + (style === 'jazz' && n.at % 2 ? beat * 0.17 : 0);
          const inst = style === 'acoustic' ? pianoNote(sr, m) : style === 'cinematic' ? pianoNote(sr, m) : epNote(sr, m);
          play(inst, tt, style === 'cinematic' ? 0.2 : 0.17);
        }
      }
      // cadence: let the last chord ring
      if (last) { for (const m of notes) play(pianoNote(sr, m + 12), tb + 0.05, 0.12); }
    }
  });
  return bus;
}

export const MUSIC_STYLES = ['cinematic', 'jazz', 'acoustic', 'lofi'];
export const _instruments = { pianoNote, epNote, pluckNote };

/** Pure harmony helpers (no audio): chord qualities, progressions per mood, and voice leading. */
export const harmony = { CHORDS: Q, PROGRESSIONS: PROGS, voice, mtof };
/** Same as scoreMovie: schedule a score for [{t0, t1, mood}] sections into an AudioNode. */
export const renderScore = scoreMovie;
