// Parses, directs and renders a story headlessly, then checks every frame for generation bugs.
import { parseStory } from '../static/js/parser.js';
import { makeLook } from '../static/js/characters.js';
import { compileMovie, camAt } from '../static/js/timeline.js';
import { poseAt } from '../static/js/animate.js';
import { silentClip } from '../static/js/audio.js';
import { renderFrame, propState, pointsCache } from '../static/js/renderer.js';
import { strictContext } from './mockcanvas.mjs';

import { PROP_TYPES } from '../static/js/props.js';
// everyone may have their own of these; two at once is only a bug if one person ends up with both
const PERSONAL = new Set(['wineglass', 'cup', 'bottle', 'plate', 'phone', 'ringbox', 'letter', 'bag', 'suitcase', 'briefcase', 'keys', 'ticket', 'laptop', 'newspaper', 'headphones', 'pen']);
const CLOSE = new Set(['hug', 'give', 'take', 'catch', 'enchanted', 'kiss', 'handshake', 'toast']);
const USE = new Set(['eat', 'drink', 'read', 'strum', 'juggle', 'skip', 'dribble', 'magic', 'swing', 'flykite', 'throw']);

export function buildMovie(text) {
  const story = parseStory(text);
  for (const c of story.characters) c.look = makeLook(c);
  const clips = new Map();
  for (const sc of story.scenes) for (const b of sc.beats) if (b.type === 'line') clips.set(b, silentClip(b.text));
  return { story, movie: compileMovie(story, clips, {}) };
}

export function auditStory(text, { fps = 30, renderEvery = 9 } = {}) {
  const issues = [];
  const note = (kind, t, msg) => {
    const last = issues.findLast((i) => i.kind === kind && i.msg === msg);
    if (last && t - last.t1 < 0.25) last.t1 = t; else issues.push({ kind, t0: t, t1: t, msg });
  };
  let story, movie;
  try { ({ story, movie } = buildMovie(text)); } catch (e) { return { issues: [{ kind: 'crash', t0: 0, t1: 0, msg: 'build: ' + (e.stack || e).toString().split('\n').slice(0, 3).join(' | ') }] }; }

  // ---- movie-level sanity
  if (!Number.isFinite(movie.duration) || movie.duration <= 0) note('movie', 0, `bad duration ${movie.duration}`);
  movie.scenes.forEach((sc, i) => {
    if (!(sc.t1 > sc.t0)) note('movie', sc.t0, `scene ${i} has no length`);
    if (i && Math.abs(movie.scenes[i - 1].t1 - sc.t0) > 1e-6) note('movie', sc.t0, `gap between scene ${i - 1} and ${i}`);
  });
  for (const c of movie.cams) for (const k of ['x', 'y', 'z']) if (!Number.isFinite(c.to[k]) || !Number.isFinite(c.from[k])) note('camera', c.t, `camera key ${k} not finite`);
  for (const tr of Object.values(movie.tracks)) {
    for (let i = 1; i < tr.talks.length; i++) if (tr.talks[i].t0 < tr.talks[i - 1].t1 - 1e-6) note('talk', tr.talks[i].t0, `${tr.name} talks over themselves`);
    for (const m of tr.moves) if (![m.t0, m.t1, m.x0, m.x1].every(Number.isFinite)) note('move', m.t0, `${tr.name} has a non-finite move`);
  }
  for (const s of movie.subs) {
    const sc = movie.scenes.find((x) => s.t0 >= x.t0 && s.t0 < x.t1);
    if (s.who && sc && !sc.cast.includes(s.who)) note('cast', s.t0, `${s.who} speaks in a scene they are not in`);
  }

  // ---- per frame
  let frame = 0;
  movie.scenes.forEach((sc, si) => {
    const prev = {};
    for (let t = sc.t0 + 0.04; t < sc.t1 - 0.04; t += 1 / fps, frame++) {
      const byName = {};
      for (const n of sc.cast) {
        const p = poseAt(movie.tracks[n], t, movie);
        byName[n] = { n, ...p };
        for (const [k, v] of Object.entries(p.P)) if (!Number.isFinite(v)) { note('pose', t, `${n}.${k} = ${v}`); break; }
        if (!Number.isFinite(p.x) || !Number.isFinite(p.facing)) note('pose', t, `${n} position/facing not finite`);
      }
      const at = pointsCache(movie, t, byName);
      const cam = camAt(movie.cams, t);
      if (!(cam.z >= 0.9 && cam.z <= 2.6)) note('camera', t, `zoom ${cam.z.toFixed(2)}`);

      // props
      const vis = {};
      for (const p of Object.values(movie.props || {})) {
        let s;
        try { s = propState(movie, p, t, si, at); } catch (e) { note('crash', t, `propState ${p.key}: ${e.message}`); continue; }
        if (!s) {
          if (prev[p.key]) { const g = p.segs.filter((x) => x.t <= t).pop(); if (!g || g.mode !== 'gone') note('vanish', t, `${p.key} disappeared (was ${prev[p.key].mode})`); }
          prev[p.key] = null; continue;
        }
        if (s.who && !sc.cast.includes(s.who)) note('holder', t, `${p.key} held by ${s.who}, not in scene`);
        const pos = s.pos || s.B?.handN;
        if (pos && !pos.every(Number.isFinite)) note('prop', t, `${p.key} position not finite`);
        { const k = p.type + ' ' + (p.color || '') + (PERSONAL.has(p.type) || PROP_TYPES[p.type]?.food ? ' @' + (s.who ? s.who + (s.hand || 'N') : p.key) : ''); vis[k] = (vis[k] || 0) + 1; }
        // a coiled rope becoming a skipping rope (or held balls becoming juggled) changes shape, not position
        const reshaped = ['rope', 'juggle'].includes(s.mode) !== ['rope', 'juggle'].includes(prev[p.key]?.mode);
        if (pos && prev[p.key]?.pos && !reshaped) {
          const d = Math.hypot(pos[0] - prev[p.key].pos[0], pos[1] - prev[p.key].pos[1]);
          const turning = s.who && (Math.abs(byName[s.who]?.facing ?? 1) < 0.99 || movie.tracks[s.who].acts.some((x) => x.type === 'spin' && t >= x.t0 && t < x.t1 + 0.1));
          const lim = ['flight', 'roll', 'dribble'].includes(s.mode) ? 95 : turning ? 140 : 90;
          if (d > lim) note('jump', t, `${p.key} jumped ${d.toFixed(0)}px (${prev[p.key].mode}->${s.mode})`);
        }
        prev[p.key] = { pos, mode: s.mode };
      }
      for (const [ty, n] of Object.entries(vis)) if (n > 1) note('dup', t, `${n} × ${ty} visible`);

      // using an object you are not holding
      for (const n of sc.cast) for (const a of movie.tracks[n].acts) {
        if (!USE.has(a.type) || t < a.t0 + 0.25 || t > a.t0 + 0.25 + 1 / fps) continue;
        const has = Object.values(movie.props || {}).some((p) => { const g = p.segs.filter((x) => x.t <= t).pop(); return g && g.scene === si && g.who === n && g.mode !== 'gone' && g.mode !== 'float'; });
        if (!has) note('notheld', t, `${n} does '${a.type}' holding nothing`);
      }

      // stationary overlaps
      const ns = sc.cast.filter((n) => byName[n].x > 60 && byName[n].x < 1860);
      for (let i = 0; i < ns.length; i++) for (let j = i + 1; j < ns.length; j++) {
        const A = byName[ns[i]], B = byName[ns[j]];
        const sa = movie.tracks[A.n].look.scale, sb = movie.tracks[B.n].look.scale;
        if (Math.abs(A.x - B.x) >= 70 * (sa + sb) || A.moving || B.moving) continue;
        const busy = (n) => movie.tracks[n].acts.some((a) => CLOSE.has(a.type) && t >= a.t0 - 0.2 && t < a.t1 + 0.6);
        if (!(busy(A.n) && busy(B.n))) note('overlap', t, `${A.n} & ${B.n} overlap`);
      }

      // the speaker must be on stage and in shot
      const sub = movie.subs.find((s) => s.who && t >= s.t0 + 0.3 && t < s.t1);
      if (sub && byName[sub.who]) {
        const x = byName[sub.who].x, half = 960 / cam.z;
        if (x < -40 || x > 1960) note('offstage', t, `${sub.who} speaks while off stage`);
        else if (x < cam.x - half + 30 || x > cam.x + half - 30) note('offcam', t, `${sub.who} speaks off camera`);
      }

      // render through the strict canvas
      if (frame % renderEvery === 0) renderCheck(movie, t, note);
    }
  });
  for (const t of [0.5, movie.titleEnd - 0.1, movie.endStart + 1, movie.duration - 0.05]) renderCheck(movie, t, note);

  // overlaps under half a second are just people brushing past each other
  const real = issues.filter((i) => i.kind !== 'overlap' || i.t1 - i.t0 >= 0.5);
  return { issues: real, story, movie };
}

function renderCheck(movie, t, note) {
  const ctx = strictContext();
  try {
    renderFrame(ctx, 1280, 720, t, movie, { subtitles: true });
    if (ctx.depth !== 0) note('render', t, `save/restore unbalanced (${ctx.depth})`);
  } catch (e) { note('render', t, `${e.name}: ${e.message} @ ${(e.stack || '').split('\n')[1]?.trim()}`); }
}

export function summarize(story) {
  if (!story) return '';
  return `${story.characters.length} chars [${story.characters.map((c) => `${c.name}:${c.look?.species}${c.gender !== 'n' ? '/' + c.gender : ''}`).join(', ')}] · ${story.scenes.length} scenes [${story.scenes.map((s) => `${s.setting.place}/${s.setting.time}${s.setting.weather !== 'clear' ? '/' + s.setting.weather : ''}`).join(', ')}]`;
}
