import { parseStory } from './parser.js';
import { makeLook, drawCharacter } from './characters.js';
import { compileMovie } from './timeline.js';
import { renderFrame } from './renderer.js';
import { poseAt } from './animate.js';
import { audioCtx, fetchVoice, silentClip, renderSoundtrack, encodeWav, spokenText } from './audio.js';
import { SAMPLES } from './samples.js';
import { hashStr } from './util.js';

const $ = (id) => document.getElementById(id);
const state = { story: null, voices: { orpheus: { available: false, voices: [] }, say: { voices: [] } }, cast: {}, movie: null, soundtrack: null, playing: false, t: 0, startAt: 0, source: null, exporting: false, dirty: true };

const ORPHEUS_F = ['zoe', 'mia', 'jess', 'tara', 'leah'], ORPHEUS_M = ['leo', 'zac', 'dan'];
const SAY_F = ['Samantha', 'Karen', 'Moira', 'Tessa', 'Flo (English (US))', 'Shelley (English (US))', 'Sandy (English (US))'];
const SAY_M = ['Daniel', 'Rishi', 'Eddy (English (US))', 'Reed (English (US))', 'Fred', 'Rocko (English (US))'];
const SPECIES_RE = /\b(cat|kitten|kitty|dog|puppy|pup|doggy|bear|teddy|rabbit|bunny|hare|fox|robot|android|bot|mouse|owl|bird|panda|pig|piglet|frog|lion|tiger|monkey|elephant|wolf|duck|penguin|cow|sheep|horse|squirrel|alien|monster|dragon)\b/i;

// ------------------------------------------------------------------ status / overlay
function status(msg, err = false) { $('status').textContent = msg; $('status').classList.toggle('err', err); }
function overlay(text, frac) {
  if (text == null) return $('overlay').classList.add('hidden');
  $('overlay').classList.remove('hidden'); $('overlayText').textContent = text; $('overlayBar').style.width = `${Math.round((frac || 0) * 100)}%`;
}
const fmt = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

// ------------------------------------------------------------------ voices
async function loadVoices() {
  try { state.voices = await (await fetch('/api/voices')).json(); } catch { status('Server not reachable: start with python3 server.py', true); }
  const eng = $('engine');
  if (!state.voices.orpheus?.available) { eng.querySelector('[value=orpheus]').textContent = 'Orpheus (not found)'; eng.value = 'say'; }
  refreshNarrator();
}
const engine = () => $('engine').value;
function voiceList() {
  if (engine() === 'orpheus') return state.voices.orpheus.voices;
  if (engine() === 'say') return state.voices.say.voices.map((v) => v.name);
  return ['(silent)'];
}
function defaultVoice(c, used) {
  const list = voiceList();
  const L = c.look, d = (c.desc || '').toLowerCase();
  const pick = (prefs) => { const avail = prefs.filter((v) => list.includes(v)); return avail.find((v) => !used.has(v)) || avail[hashStr(c.name) % Math.max(1, avail.length)] || list[0]; };
  if (engine() === 'orpheus') {
    if (L.species === 'robot') return pick(['zac', 'leo', 'dan']);
    if (c.gender === 'f') return pick(L.kid ? ['zoe', 'mia', 'jess', 'tara'] : L.old ? ['leah', 'tara', 'jess'] : ['tara', 'jess', 'mia', 'zoe', 'leah']);
    if (c.gender === 'm') return pick(L.old ? ['dan', 'leo', 'zac'] : ['leo', 'zac', 'dan']);
    return pick(hashStr(c.name) % 2 ? [...ORPHEUS_F, ...ORPHEUS_M] : [...ORPHEUS_M, ...ORPHEUS_F]);
  }
  if (engine() === 'say') {
    if (L.species === 'robot') return pick(['Zarvox', 'Trinoids', 'Fred']);
    if (L.old) return pick(c.gender === 'f' ? ['Grandma (English (US))', 'Grandma (English (UK))', 'Moira'] : ['Grandpa (English (US))', 'Grandpa (English (UK))', 'Ralph']);
    if (L.kid) return pick(c.gender === 'm' ? ['Junior', 'Eddy (English (US))', ...SAY_M] : ['Flo (English (US))', 'Kathy', 'Samantha', ...SAY_F]);
    if (L.species === 'monster') return pick(['Bad News', 'Ralph']);
    if (c.gender === 'f') return pick(SAY_F);
    if (c.gender === 'm') return pick(SAY_M);
    return pick(hashStr(c.name) % 2 ? [...SAY_F, ...SAY_M] : [...SAY_M, ...SAY_F]);
  }
  return '(silent)';
}
function refreshNarrator() {
  const sel = $('narratorVoice'), prev = sel.value, list = voiceList();
  sel.innerHTML = list.map((v) => `<option>${v}</option>`).join('');
  const pref = engine() === 'orpheus' ? 'leah' : engine() === 'say' ? (list.includes('Daniel') ? 'Daniel' : list[0]) : list[0];
  sel.value = list.includes(prev) ? prev : pref;
}

// ------------------------------------------------------------------ story analysis & cast UI
function analyze() {
  const text = $('story').value;
  let story;
  try { story = parseStory(text); } catch (e) { status('Could not read story: ' + e.message, true); return; }
  const used = new Set([$('narratorVoice').value]);
  const prevCast = state.cast;
  state.cast = {};
  for (const c of story.characters) {
    const prev = prevCast[c.key];
    if (prev && prev.descEdited) { c.desc = prev.desc; c.species = prev.species; }
    c.look = makeLook(c);
    c.voice = prev && voiceList().includes(prev.voice) ? prev.voice : defaultVoice(c, used);
    used.add(c.voice);
    state.cast[c.key] = { desc: c.desc, species: c.species, voice: c.voice, descEdited: prev?.descEdited };
  }
  state.story = story;
  state.dirty = true;
  renderCast();
  const lines = story.scenes.reduce((s, sc) => s + sc.beats.filter((b) => b.type === 'line').length, 0);
  $('castInfo').textContent = `${story.scenes.length} scene${story.scenes.length === 1 ? '' : 's'} · ${lines} lines`;
  $('scenes').innerHTML = '';
}
function renderCast() {
  const box = $('cast');
  box.innerHTML = '';
  const list = voiceList();
  for (const c of state.story.characters) {
    const card = document.createElement('div'); card.className = 'card';
    card.innerHTML = `<canvas width="300" height="260"></canvas>
      <div class="name">${c.name}<span class="tag">${c.look.speciesWord}${c.gender === 'f' ? ' · she' : c.gender === 'm' ? ' · he' : ''}</span></div>
      <input type="text" value="${(c.desc || '').replace(/"/g, '&quot;')}" placeholder="looks: e.g. tall, blue shirt, glasses" />
      <select>${list.map((v) => `<option${v === c.voice ? ' selected' : ''}>${v}</option>`).join('')}</select>`;
    const [cv] = card.getElementsByTagName('canvas');
    const input = card.querySelector('input'), sel = card.querySelector('select');
    c._canvas = cv;
    input.addEventListener('change', () => {
      c.desc = input.value;
      const sp = input.value.match(SPECIES_RE); if (sp) c.species = sp[1].toLowerCase(); else if (!SPECIES_RE.test(input.value)) c.species = 'human';
      if (/\b(girl|woman|she|her|lady|princess|queen|mom|grandma)\b/i.test(input.value)) c.gender = 'f'; else if (/\b(boy|man|he|his|prince|king|dad|grandpa)\b/i.test(input.value)) c.gender = 'm';
      c.look = makeLook(c);
      state.cast[c.key] = { ...state.cast[c.key], desc: c.desc, species: c.species, descEdited: true };
      card.querySelector('.tag').textContent = c.look.speciesWord;
      state.dirty = true;
    });
    sel.addEventListener('change', () => { c.voice = sel.value; state.cast[c.key].voice = sel.value; state.dirty = true; previewVoice(c); });
    box.appendChild(card);
  }
}
async function previewVoice(c) {
  if (engine() === 'none') return;
  try {
    status(`Previewing ${c.name}'s voice…`);
    const clip = await fetchVoice({ engine: engine(), voice: c.voice, text: `Hi, I'm ${c.name}!`, emotion: 'happy' });
    const src = audioCtx().createBufferSource(); src.buffer = clip.buffer; src.connect(audioCtx().destination); src.start();
    status('Ready');
  } catch (e) { status('Voice preview failed: ' + e.message, true); }
}
// animated cast thumbnails
const thumbTracks = new Map();
function drawThumbs(now) {
  if (!state.story || state.playing || state.exporting) return;
  const t = now / 1000;
  for (const c of state.story.characters) {
    const cv = c._canvas; if (!cv) continue;
    const ctx = cv.getContext('2d');
    let tr = thumbTracks.get(c);
    if (!tr || tr.look !== c.look) {
      tr = { look: c.look, seed: hashStr(c.name), moves: [], faces: [{ t: 0, dir: 1 }], acts: [], emos: [{ t0: -1, t1: 1e9, emotion: 'happy', k: 0.6 }], talks: [], looks: [{ t0: -1, t1: 1e9, camera: true }], blinkPeriod: 3 + (hashStr(c.name) % 20) / 10, blinkOffset: 0, doubleBlink: true };
      thumbTracks.set(c, tr);
    }
    const cyc = (t + (tr.seed % 7)) % 7;
    tr.acts = cyc < 2 ? [{ t0: t - cyc, t1: t - cyc + 2, type: 'wave' }] : [];
    const p = poseAt(tr, t, null);
    ctx.clearRect(0, 0, cv.width, cv.height);
    ctx.save(); ctx.translate(cv.width / 2, cv.height - 22);
    const sc = Math.min(0.62, (cv.height - 30) / (c.look.height + c.look.headR * 1.2));
    ctx.scale(sc, sc);
    drawCharacter(ctx, c.look, p.P, 1, t);
    ctx.restore();
  }
}

// ------------------------------------------------------------------ generate
async function generate() {
  if (!state.story) analyze();
  const story = state.story;
  if (!story || !story.scenes.length) return status('Write a story first', true);
  stop();
  const eng = engine();
  const beats = story.scenes.flatMap((s) => s.beats.filter((b) => b.type === 'line'));
  const clips = new Map();
  const byName = Object.fromEntries(story.characters.map((c) => [c.name, c]));
  $('generate').disabled = true; $('export').disabled = true;
  try {
    let done = 0;
    const jobs = beats.map((b) => async () => {
      const narrator = b.who === 'Narrator';
      const voice = narrator ? $('narratorVoice').value : byName[b.who]?.voice;
      if (eng === 'none') clips.set(b, silentClip(b.text));
      else {
        try {
          clips.set(b, await fetchVoice({ engine: eng, voice, text: spokenText(b, eng, $('expressive').checked), emotion: b.emotion, narrator }));
        } catch (e) { console.warn(e); clips.set(b, silentClip(b.text)); status(`Voice failed for a line (${e.message}); using silent timing`, true); }
      }
      done++;
      overlay(`Voicing line ${done} / ${beats.length}  ·  ${b.who}${eng === 'orpheus' ? '  (Orpheus is slow the first time; lines are cached)' : ''}`, done / beats.length);
    });
    overlay(`Voicing ${beats.length} lines…`, 0);
    const conc = eng === 'say' ? 4 : 1;
    let idx = 0;
    await Promise.all(Array.from({ length: conc }, async () => { while (idx < jobs.length) await jobs[idx++](); }));
    overlay('Directing scenes…', 1);
    await new Promise((r) => setTimeout(r, 30));
    state.movie = compileMovie(story, clips, { fps: +$('fps').value });
    overlay('Composing music & mixing…', 1);
    state.soundtrack = await renderSoundtrack(state.movie, { music: +$('musicVol').value > 0, musicVol: +$('musicVol').value, sfx: $('sfx').checked, style: $('musicStyle').value });
    state.dirty = false;
    $('seek').max = state.movie.duration; $('seek').disabled = false; $('play').disabled = false; $('export').disabled = false;
    sceneButtons();
    overlay(null);
    status(`Movie ready · ${fmt(state.movie.duration)} · ${state.movie.scenes.length} scenes · ${state.movie.renderedStyle} score · ${$('look').value === 'auto' ? state.movie.look : $('look').value} look`);
    state.t = 0; play();
  } catch (e) {
    console.error(e); overlay(null); status('Generation failed: ' + e.message, true);
  } finally { $('generate').disabled = false; }
}
function sceneButtons() {
  const box = $('scenes'); box.innerHTML = '';
  const add = (label, t) => { const b = document.createElement('button'); b.textContent = label; b.onclick = () => seek(t + 0.01); box.appendChild(b); };
  add('Title', 0);
  state.movie.scenes.forEach((s, i) => add(`Scene ${i + 1}: ${s.setting.place}, ${s.setting.time}`, s.t0));
  add('End', state.movie.endStart);
}

// ------------------------------------------------------------------ player
const screen = $('screen');
function fitCanvas() {
  const r = screen.getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = Math.min(1920, Math.round(r.width * dpr)), h = Math.round(w * 9 / 16);
  if (screen.width !== w) { screen.width = w; screen.height = h; }
}
function currentTime() { return state.playing ? state.t + (audioCtx().currentTime - state.startAt) : state.t; }
function play() {
  if (!state.movie || state.exporting) return;
  const ac = audioCtx(); ac.resume();
  if (state.t >= state.movie.duration - 0.05) state.t = 0;
  stopSource();
  if (state.soundtrack) { const s = ac.createBufferSource(); s.buffer = state.soundtrack; s.connect(ac.destination); s.start(0, state.t); state.source = s; }
  state.startAt = ac.currentTime; state.playing = true; $('play').textContent = '❚❚';
}
function stopSource() { if (state.source) { try { state.source.stop(); } catch {} state.source.disconnect(); state.source = null; } }
function stop() { if (state.playing) state.t = currentTime(); state.playing = false; stopSource(); $('play').textContent = '▶'; }
function seek(t) { const was = state.playing; stop(); state.t = Math.max(0, Math.min(t, state.movie?.duration || 0)); if (was) play(); }
function loop(now) {
  fitCanvas();
  const ctx = screen.getContext('2d');
  if (!state.exporting) {
    let t = currentTime();
    if (state.movie && t >= state.movie.duration) { stop(); state.t = state.movie.duration; t = state.t; }
    if (state.movie) {
      renderFrame(ctx, screen.width, screen.height, t, state.movie, { subtitles: $('subtitles').checked, look: $('look').value });
      $('seek').value = t; $('time').textContent = `${fmt(t)} / ${fmt(state.movie.duration)}`;
    } else drawIdle(ctx, now / 1000);
  }
  drawThumbs(now);
  requestAnimationFrame(loop);
}
function drawIdle(ctx, t) {
  const W = screen.width, H = screen.height;
  const g = ctx.createLinearGradient(0, 0, W, H); g.addColorStop(0, '#2a1f55'); g.addColorStop(1, '#5b2a5a');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  if (state.story?.characters.length) {
    const cs = state.story.characters.slice(0, 5);
    ctx.save(); ctx.translate(W / 2, H * 0.86); ctx.scale(H / 1080 * 0.8, H / 1080 * 0.8);
    cs.forEach((c, i) => {
      const tr = thumbTracks.get(c); if (!tr) return;
      const p = poseAt(tr, t, null);
      ctx.save(); ctx.translate((i - (cs.length - 1) / 2) * 300, 0); drawCharacter(ctx, c.look, p.P, i < cs.length / 2 ? 1 : -1, t); ctx.restore();
    });
    ctx.restore();
  }
  ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.font = `bold ${H * 0.05}px "Chalkboard SE", "Comic Sans MS", sans-serif`;
  ctx.fillText('Press “Generate movie” to make your cartoon', W / 2, H * 0.2);
}

// ------------------------------------------------------------------ export
let cancelExport = false;
async function exportMp4() {
  if (!state.movie) return;
  if (state.exporting) { cancelExport = true; return; }
  if (state.dirty) { status('Story or cast changed: regenerate before exporting', true); return; }
  stop();
  const [W, H] = $('res').value.split('x').map(Number), fps = +$('fps').value;
  const movie = state.movie;
  const total = Math.ceil(movie.duration * fps);
  state.exporting = true; cancelExport = false;
  $('export').textContent = '✖ Cancel export'; $('generate').disabled = true;
  $('exportResult').classList.add('hidden');
  const canvas = new OffscreenCanvas(W, H), ctx = canvas.getContext('2d');
  const preview = screen.getContext('2d');
  let id = null;
  const t0 = performance.now();
  try {
    overlay('Preparing soundtrack…', 0);
    const wav = encodeWav(state.soundtrack);
    const q = `fps=${fps}&w=${W}&h=${H}&quality=${$('quality').value}`;
    const start = await (await fetch(`/api/export/start?${q}`, { method: 'POST', body: wav })).json();
    if (start.error) throw new Error(start.error);
    id = start.id;
    const BATCH = 10;
    let batch = [], pending = null;
    for (let i = 0; i < total; i++) {
      if (cancelExport) throw new Error('cancelled');
      renderFrame(ctx, W, H, i / fps, movie, { subtitles: $('subtitles').checked, look: $('look').value });
      batch.push(await canvas.convertToBlob({ type: 'image/jpeg', quality: 0.93 }));
      if (batch.length === BATCH || i === total - 1) {
        if (pending) await pending;
        const body = new Blob(batch), n = batch.length;
        batch = [];
        pending = fetch(`/api/export/${id}/frames?n=${n}`, { method: 'POST', body }).then((r) => r.json()).then((j) => { if (j.error) throw new Error(j.error); });
        const el = (performance.now() - t0) / 1000, eta = (el / (i + 1)) * (total - i - 1);
        overlay(`Rendering frame ${i + 1} / ${total}  ·  ~${Math.ceil(eta)}s left`, (i + 1) / total);
        preview.drawImage(canvas, 0, 0, screen.width, screen.height);
        await new Promise((r) => setTimeout(r, 0));
      }
    }
    if (pending) await pending;
    overlay('Encoding MP4 with ffmpeg…', 1);
    const res = await (await fetch(`/api/export/${id}/finish`, { method: 'POST' })).json();
    if (res.error) throw new Error(res.error);
    const box = $('exportResult');
    box.innerHTML = `✅ Exported <b>${res.frames}</b> frames at ${W}×${H}, ${fps} fps in ${Math.round((performance.now() - t0) / 1000)}s.<br/>Saved to <code>${res.file}</code><br/><a href="${res.url}" download>Download MP4</a>`;
    box.classList.remove('hidden');
    status('Export complete');
  } catch (e) {
    if (id) fetch(`/api/export/${id}/cancel`, { method: 'POST' }).catch(() => {});
    status(e.message === 'cancelled' ? 'Export cancelled' : 'Export failed: ' + e.message, e.message !== 'cancelled');
  } finally {
    overlay(null); state.exporting = false; $('export').textContent = '⬇ Export MP4'; $('generate').disabled = false;
  }
}

// ------------------------------------------------------------------ wire up
function init() {
  const sel = $('samples');
  for (const k of Object.keys(SAMPLES)) sel.insertAdjacentHTML('beforeend', `<option>${k}</option>`);
  sel.onchange = () => { if (sel.value) { $('story').value = SAMPLES[sel.value]; state.cast = {}; analyze(); } sel.value = ''; };
  $('story').value = localStorage.getItem('story2cartoon.story') || SAMPLES[Object.keys(SAMPLES)[0]];
  let deb;
  $('story').addEventListener('input', () => { clearTimeout(deb); deb = setTimeout(() => { try { localStorage.setItem('story2cartoon.story', $('story').value); } catch {} analyze(); }, 500); });
  $('engine').onchange = () => { refreshNarrator(); state.cast = Object.fromEntries(Object.entries(state.cast).map(([k, v]) => [k, { ...v, voice: null }])); analyze(); };
  $('narratorVoice').onchange = () => { state.dirty = true; };
  for (const id of ['musicVol', 'sfx', 'expressive', 'musicStyle']) $(id).addEventListener('change', () => { state.dirty = true; });
  $('generate').onclick = generate;
  $('play').onclick = () => (state.playing ? stop() : play());
  $('seek').oninput = () => seek(+$('seek').value);
  $('export').onclick = exportMp4;
  document.addEventListener('keydown', (e) => { if (e.code === 'Space' && e.target.tagName !== 'TEXTAREA' && e.target.tagName !== 'INPUT') { e.preventDefault(); state.playing ? stop() : play(); } });
  loadVoices().then(analyze);
  requestAnimationFrame(loop);
}
init();
window.storyApp = { state, seek, generate, play, stop };
