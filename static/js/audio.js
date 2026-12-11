// Voices (local TTS via the server), lip-sync analysis, procedural music + SFX, and the final mix.
import { clamp, rng, hashStr } from './util.js';
import { scoreMovie, MUSIC_STYLES } from './music.js';
import { envelope, syntheticEnvelope } from '@story2cartoon/lipsync';

export const SR = 44100;
let _ctx = null;
export const audioCtx = () => (_ctx ||= new AudioContext({ sampleRate: SR }));

// ------------------------------------------------------------------ voices
const EMO_RATE = { happy: 200, laugh: 200, surprised: 205, scared: 212, angry: 196, sad: 150, neutral: 182 };

export function spokenText(b, engine, expressive) {
  let txt = b.text;
  if (engine !== 'orpheus') return txt.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  if (expressive && !/<\w+>/.test(txt)) {
    const k = b.intensity || 0;
    if (b.emotion === 'laugh') txt = '<laugh> ' + txt;
    else if (b.emotion === 'sad' && k > 0.75) txt = '<sigh> ' + txt;
    else if (b.emotion === 'surprised' && k > 0.8) txt = '<gasp> ' + txt;
    else if (b.emotion === 'happy' && k > 0.9 && /\b(haha|hehe|funny)\b/i.test(txt)) txt = '<chuckle> ' + txt;
  }
  return txt;
}

export async function fetchVoice({ engine, voice, text, emotion, narrator }) {
  const rate = engine === 'say' ? (narrator ? 172 : EMO_RATE[emotion] || 182) : null;
  const res = await fetch('/api/tts', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ engine, voice, text, rate }) });
  const j = await res.json();
  if (!res.ok || j.error) throw new Error(j.error || 'TTS failed');
  const buf = await (await fetch(j.url)).arrayBuffer();
  const audio = await audioCtx().decodeAudioData(buf);
  return { buffer: audio, duration: audio.duration, ...analyze(audio), cached: j.cached };
}

/** Mouth-opening envelope and a brightness (zero-crossing) track at 100 Hz (see @story2cartoon/lipsync). */
export function analyze(buffer) {
  const { env, zcr } = envelope(buffer.getChannelData(0), buffer.sampleRate, { fps: 100 });
  return { env, zcr };
}

/** Without TTS: estimate timing from the words and fake a syllable envelope. */
export function silentClip(text) {
  const { duration, env, zcr } = syntheticEnvelope(text, { fps: 100 });
  return { buffer: null, duration, env, zcr };
}

// ------------------------------------------------------------------ music
const MOODS = {
  title: { root: 60, scale: 'major', bpm: 118, prog: [0, 4, 5, 3], drums: true, arp: 8, lead: true },
  happy: { root: 67, scale: 'major', bpm: 108, prog: [0, 3, 4, 0, 5, 3, 4, 4], drums: true, arp: 8, lead: true },
  calm: { root: 65, scale: 'major', bpm: 84, prog: [0, 2, 3, 4], drums: false, arp: 4, lead: false },
  sad: { root: 57, scale: 'minor', bpm: 68, prog: [0, 5, 2, 6], drums: false, arp: 4, lead: false },
  tense: { root: 62, scale: 'minor', bpm: 126, prog: [0, 0, 5, 6], drums: true, arp: 16, lead: false, pulse: true },
};
const SCALES = { major: [0, 2, 4, 5, 7, 9, 11], minor: [0, 2, 3, 5, 7, 8, 10] };
const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
const chordNotes = (m, deg) => { const sc = SCALES[m.scale]; return [0, 2, 4].map((k) => { const d = deg + k; return m.root + sc[d % 7] + 12 * Math.floor(d / 7); }); };

function noiseBuffer(ctx) {
  const b = ctx.createBuffer(1, ctx.sampleRate * 1, ctx.sampleRate), d = b.getChannelData(0);
  const r = rng(99); for (let i = 0; i < d.length; i++) d[i] = r() * 2 - 1;
  return b;
}
function tone(ctx, out, { t, f, f2, dur, type = 'sine', gain = 0.2, attack = 0.005, release, detune = 0, filter }) {
  const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur); o.detune.value = detune;
  const g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + (release || dur));
  let node = o;
  if (filter) { const fl = ctx.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = filter; o.connect(fl); node = fl; }
  node.connect(g); g.connect(out); o.start(t); o.stop(t + (release || dur) + 0.05);
}
function noiseHit(ctx, out, nb, { t, dur, gain, type = 'highpass', freq = 6000, q = 0.7, f2 }) {
  const s = ctx.createBufferSource(); s.buffer = nb; s.loop = true;
  const fl = ctx.createBiquadFilter(); fl.type = type; fl.frequency.setValueAtTime(freq, t); if (f2) fl.frequency.exponentialRampToValueAtTime(f2, t + dur); fl.Q.value = q;
  const g = ctx.createGain(); g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(fl); fl.connect(g); g.connect(out); s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.05);
}
function pad(ctx, out, t, notes, dur, gain) {
  for (const n of notes) for (const det of [-8, 7]) {
    const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = mtof(n - 12); o.detune.value = det;
    const fl = ctx.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = 900; fl.Q.value = 0.3;
    const g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + Math.min(0.6, dur * 0.3)); g.gain.setValueAtTime(gain, t + dur - 0.3); g.gain.linearRampToValueAtTime(0, t + dur + 0.2);
    o.connect(fl); fl.connect(g); g.connect(out); o.start(t); o.stop(t + dur + 0.3);
  }
}

function music(ctx, out, nb, seg, seed) {
  const m = MOODS[seg.mood] || MOODS.calm;
  const beat = 60 / m.bpm, bar = beat * 4;
  const bus = ctx.createGain(); bus.connect(out);
  const len = seg.t1 - seg.t0;
  bus.gain.setValueAtTime(0, seg.t0); bus.gain.linearRampToValueAtTime(1, seg.t0 + 0.6);
  bus.gain.setValueAtTime(1, Math.max(seg.t0 + 0.6, seg.t1 - 0.6)); bus.gain.linearRampToValueAtTime(0, seg.t1 + 0.4);
  const r = rng(seed);
  let melodyDeg = 7;
  for (let b = 0; b * bar < len + bar; b++) {
    const tb = seg.t0 + b * bar;
    if (tb > seg.t1 + 0.3) break;
    const deg = m.prog[b % m.prog.length];
    const ch = chordNotes(m, deg);
    pad(ctx, bus, tb, ch, bar, 0.018);
    // bass
    for (let k = 0; k < 4; k++) {
      if (!m.pulse && k % 2) continue;
      const tt = tb + k * beat;
      tone(ctx, bus, { t: tt, f: mtof(ch[0] - 24), dur: beat * (m.pulse ? 0.5 : 1.6), type: 'triangle', gain: 0.16, release: beat * (m.pulse ? 0.45 : 1.6) });
    }
    // arpeggio
    const steps = m.arp, stepDur = bar / steps;
    for (let k = 0; k < steps; k++) {
      if (m.arp === 4 && r() < 0.15) continue;
      const n = ch[k % 3] + (k % 6 >= 3 ? 12 : 0);
      tone(ctx, bus, { t: tb + k * stepDur, f: mtof(n), dur: stepDur * 2, type: 'triangle', gain: m.arp === 16 ? 0.035 : 0.05, release: stepDur * (m.arp === 4 ? 3 : 1.6), filter: 3000 });
    }
    // little lead melody (pentatonic random walk on chord tones)
    if (m.lead) {
      const sc = SCALES[m.scale];
      for (let k = 0; k < 8; k++) {
        if (r() < 0.45) continue;
        melodyDeg = clamp(melodyDeg + Math.round((r() - 0.5) * 3), 4, 12);
        const d = melodyDeg; const note = m.root + 12 + sc[d % 7] + 12 * Math.floor(d / 7) - 12;
        tone(ctx, bus, { t: tb + k * beat / 2, f: mtof(note), dur: beat * 0.6, type: 'square', gain: 0.022, release: beat * 0.7, filter: 2400 });
      }
    }
    // drums
    if (m.drums) for (let k = 0; k < 8; k++) {
      const tt = tb + (k * beat) / 2;
      if (k % 4 === 0) tone(ctx, bus, { t: tt, f: 150, f2: 45, dur: 0.22, gain: 0.32 });
      if (k % 4 === 2) noiseHit(ctx, bus, nb, { t: tt, dur: 0.14, gain: 0.08, type: 'bandpass', freq: 1800, q: 0.8 });
      noiseHit(ctx, bus, nb, { t: tt, dur: 0.04, gain: k % 2 ? 0.025 : 0.04, freq: 8000 });
    }
  }
}

function sfx(ctx, out, nb, e) {
  const t = e.t, g = e.gain ?? 0.5;
  switch (e.type) {
    case 'boing': tone(ctx, out, { t, f: 180, f2: 620, dur: 0.32, type: 'sine', gain: 0.35 * g }); tone(ctx, out, { t, f: 360, f2: 1240, dur: 0.25, type: 'triangle', gain: 0.1 * g }); break;
    case 'thud': tone(ctx, out, { t, f: 110, f2: 40, dur: 0.25, gain: 0.6 * g }); noiseHit(ctx, out, nb, { t, dur: 0.12, gain: 0.25 * g, type: 'lowpass', freq: 600 }); break;
    case 'whoosh': noiseHit(ctx, out, nb, { t, dur: 0.6, gain: 0.35 * g, type: 'bandpass', freq: 400, f2: 3500, q: 1.2 }); break;
    case 'slide': noiseHit(ctx, out, nb, { t, dur: 0.3, gain: 0.25 * g, type: 'bandpass', freq: 2500, f2: 500, q: 1.5 }); break;
    case 'pop': tone(ctx, out, { t, f: 600, f2: 1400, dur: 0.08, gain: 0.35 * g }); break;
    case 'clap': noiseHit(ctx, out, nb, { t, dur: 0.07, gain: 0.5 * g, type: 'bandpass', freq: 1500, q: 1 }); break;
    case 'step': noiseHit(ctx, out, nb, { t, dur: 0.05, gain: 0.12 * g, type: 'lowpass', freq: 900 }); tone(ctx, out, { t, f: 90, f2: 60, dur: 0.06, gain: 0.08 * g }); break;
    case 'ding': tone(ctx, out, { t, f: 1320, dur: 0.8, gain: 0.18 * g }); tone(ctx, out, { t: t + 0.12, f: 1760, dur: 0.8, gain: 0.12 * g }); break;
    case 'sparkle': for (let k = 0; k < 6; k++) tone(ctx, out, { t: t + k * 0.05, f: 1500 + k * 260, dur: 0.25, type: 'sine', gain: 0.07 * g }); break;
    case 'kick': tone(ctx, out, { t, f: 160, f2: 60, dur: 0.15, gain: 0.7 * g }); noiseHit(ctx, out, nb, { t, dur: 0.08, gain: 0.4 * g, type: 'bandpass', freq: 900, q: 1 }); break;
    case 'catch': noiseHit(ctx, out, nb, { t, dur: 0.06, gain: 0.45 * g, type: 'bandpass', freq: 1100, q: 1.2 }); tone(ctx, out, { t, f: 140, f2: 80, dur: 0.1, gain: 0.3 * g }); break;
    case 'bounce': tone(ctx, out, { t, f: 220, f2: 120, dur: 0.12, gain: 0.45 * g }); noiseHit(ctx, out, nb, { t, dur: 0.04, gain: 0.15 * g, type: 'lowpass', freq: 800 }); break;
    case 'crunch': for (let k = 0; k < 4; k++) noiseHit(ctx, out, nb, { t: t + k * 0.035, dur: 0.04, gain: 0.3 * g, type: 'bandpass', freq: 2500 + k * 600, q: 2 }); break;
    case 'gulp': tone(ctx, out, { t, f: 300, f2: 140, dur: 0.12, gain: 0.35 * g }); break;
    case 'page': noiseHit(ctx, out, nb, { t, dur: 0.25, gain: 0.25 * g, type: 'bandpass', freq: 4000, f2: 1500, q: 0.8 }); break;
    case 'swish': noiseHit(ctx, out, nb, { t, dur: 0.22, gain: 0.35 * g, type: 'bandpass', freq: 900, f2: 4000, q: 2 }); break;
    case 'magic': for (let k = 0; k < 10; k++) tone(ctx, out, { t: t + k * 0.06, f: 900 + ((k * 7) % 10) * 180, dur: 0.35, type: 'sine', gain: 0.08 * g }); break;
    case 'grunt': tone(ctx, out, { t, f: 140, f2: 110, dur: 0.3, type: 'sawtooth', gain: 0.08 * g, filter: 600 }); break;
    case 'beep': tone(ctx, out, { t, f: 1180, dur: 0.12, gain: 0.12 * g }); tone(ctx, out, { t: t + 0.16, f: 1180, dur: 0.12, gain: 0.12 * g }); break;
    case 'tap': noiseHit(ctx, out, nb, { t, dur: 0.025, gain: 0.18 * g, type: 'bandpass', freq: 3200, q: 3 }); break;
    case 'shutter': noiseHit(ctx, out, nb, { t, dur: 0.03, gain: 0.5 * g, type: 'bandpass', freq: 2500, q: 2 }); noiseHit(ctx, out, nb, { t: t + 0.07, dur: 0.04, gain: 0.4 * g, type: 'bandpass', freq: 1800, q: 2 }); break;
    case 'pour': noiseHit(ctx, out, nb, { t, dur: 1.2, gain: 0.18 * g, type: 'bandpass', freq: 900, f2: 1600, q: 4 }); break;
    case 'knock': tone(ctx, out, { t, f: 320, f2: 180, dur: 0.08, gain: 0.5 * g }); noiseHit(ctx, out, nb, { t, dur: 0.05, gain: 0.35 * g, type: 'bandpass', freq: 1400, q: 1.5 }); break;
    case 'sizzle': noiseHit(ctx, out, nb, { t, dur: 3.0, gain: 0.07 * g, type: 'highpass', freq: 5000 }); break;
    case 'scribble': for (let k = 0; k < 6; k++) noiseHit(ctx, out, nb, { t: t + k * 0.11, dur: 0.08, gain: 0.08 * g, type: 'bandpass', freq: 3500 + (k % 3) * 400, q: 2 }); break;
    case 'clink': tone(ctx, out, { t, f: 2637, dur: 0.9, gain: 0.12 * g }); tone(ctx, out, { t: t + 0.004, f: 3520, dur: 0.6, gain: 0.08 * g }); tone(ctx, out, { t: t + 0.01, f: 4186, dur: 0.4, gain: 0.05 * g }); break;
    case 'strum': {
      const chords = [[52, 59, 64, 67, 71], [48, 55, 60, 64, 67], [55, 59, 62, 67, 71], [57, 60, 64, 69, 72]];
      const ch = chords[(e.chord || 0) % 4];
      ch.forEach((n, k) => tone(ctx, out, { t: t + k * 0.018, f: mtof(n), dur: 0.9, type: 'triangle', gain: 0.07 * g, attack: 0.003, release: 0.9, filter: 2600 }));
      break;
    }
    default:
  }
}

/** Render the complete soundtrack offline so preview and export are identical. */
export async function renderSoundtrack(movie, { music: withMusic = true, musicVol = 0.6, sfx: withSfx = true, style = 'auto' } = {}, onProgress) {
  const len = Math.ceil((movie.duration + 0.5) * SR);
  const ctx = new OfflineAudioContext(2, len, SR);
  const nb = noiseBuffer(ctx);
  const master = ctx.createDynamicsCompressor();
  master.threshold.value = -12; master.ratio.value = 3; master.attack.value = 0.01; master.release.value = 0.2;
  master.connect(ctx.destination);
  const musicBus = ctx.createGain(); musicBus.gain.value = musicVol; musicBus.connect(master);
  const sfxBus = ctx.createGain(); sfxBus.gain.value = 0.8; sfxBus.connect(master);
  const voiceBus = ctx.createGain(); voiceBus.gain.value = 1.0; voiceBus.connect(master);

  if (withMusic) {
    const chosen = style === 'auto' ? movie.musicStyle || 'playful' : style;
    movie.renderedStyle = chosen;
    if (MUSIC_STYLES.includes(chosen)) scoreMovie(ctx, musicBus, movie.music, chosen, movie.title);
    else movie.music.forEach((seg, i) => music(ctx, musicBus, nb, seg, hashStr(movie.title) + i));
    // duck the music under dialogue
    const g = musicBus.gain; g.setValueAtTime(musicVol, 0);
    let last = 0;
    for (const v of movie.voice) {
      if (!v.clip) continue;
      const a = Math.max(last + 0.01, v.t - 0.2), b = v.t + v.clip.duration + 0.25;
      g.setValueAtTime(musicVol, a);
      g.linearRampToValueAtTime(musicVol * 0.32, Math.max(a + 0.01, v.t));
      g.setValueAtTime(musicVol * 0.32, b);
      g.linearRampToValueAtTime(musicVol, b + 0.45);
      last = b + 0.45;
    }
  }
  if (withSfx) for (const e of movie.sfx) sfx(ctx, sfxBus, nb, e);
  for (const v of movie.voice) {
    if (!v.clip?.buffer) continue;
    const s = ctx.createBufferSource(); s.buffer = v.clip.buffer;
    const pan = ctx.createStereoPanner(); pan.pan.value = 0;
    s.connect(pan); pan.connect(voiceBus); s.start(v.t);
  }
  onProgress?.('Mixing soundtrack…');
  return await ctx.startRendering();
}

export function encodeWav(buffer) {
  const ch = buffer.numberOfChannels, n = buffer.length, sr = buffer.sampleRate;
  const ab = new ArrayBuffer(44 + n * ch * 2), dv = new DataView(ab);
  const w = (o, s) => { for (let i = 0; i < s.length; i++) dv.setUint8(o + i, s.charCodeAt(i)); };
  w(0, 'RIFF'); dv.setUint32(4, 36 + n * ch * 2, true); w(8, 'WAVE'); w(12, 'fmt ');
  dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, ch, true); dv.setUint32(24, sr, true);
  dv.setUint32(28, sr * ch * 2, true); dv.setUint16(32, ch * 2, true); dv.setUint16(34, 16, true); w(36, 'data'); dv.setUint32(40, n * ch * 2, true);
  const chans = []; for (let c = 0; c < ch; c++) chans.push(buffer.getChannelData(c));
  let o = 44;
  for (let i = 0; i < n; i++) for (let c = 0; c < ch; c++) { const s = clamp(chans[c][i], -1, 1); dv.setInt16(o, s < 0 ? s * 0x8000 : s * 0x7fff, true); o += 2; }
  return ab;
}
