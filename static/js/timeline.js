// The "director": turns parsed beats + voiced clips into timed tracks for every character,
// camera moves, subtitles, sound effects and music cues.
import { clamp, lerp, rng, easeInOut, hashStr } from './util.js';
import { posAt, ACTION_DUR } from './animate.js';
import { EMOTION_ACTIONS } from './parser.js';
import { PROP_TYPES, restHeight } from './props.js';

export const GROUND = 880;
export const TITLE_DUR = 3.4;
export const END_DUR = 3.6;
const WALK = 230, RUN = 460;

// Which objects make sense for which activity; anything else falls back to the usual object.
const FOOD = Object.keys(PROP_TYPES).filter((k) => PROP_TYPES[k].food);
const FITS = {
  eat: FOOD, drink: ['cup'], read: ['book'], strum: ['guitar'], flykite: ['kite'], umbrella: ['umbrella'], juggle: ['balls'], skip: ['rope'],
  dribble: ['ball'], kick: ['ball', 'rock', 'box', 'balls'], lift: ['box', 'gift', 'rock', 'cake'], push: ['box', 'gift', 'rock'], swing: ['stick', 'sword', 'wand', 'umbrella'],
  magic: ['wand'],
  call: ['phone'], text: ['phone'], type: ['laptop'], photo: ['camera'], water: ['wateringcan'], sweep: ['broom', 'stick'], hammer: ['hammer'],
  toast: ['wineglass', 'cup', 'bottle'], pour: ['bottle', 'cup', 'wineglass', 'wateringcan', 'pot'], cook: ['pot'], write: ['letter', 'clipboard', 'book', 'map', 'newspaper'], propose: ['ringbox'],
  throw: Object.keys(PROP_TYPES).filter((k) => !['box', 'gift', 'guitar', 'umbrella', 'kite', 'rope'].includes(k)),
};
const DEFAULT_FOR = { call: 'phone', text: 'phone', type: 'laptop', photo: 'camera', water: 'wateringcan', sweep: 'broom', hammer: 'hammer', toast: 'wineglass', pour: 'bottle', cook: 'pot', write: 'letter', propose: 'ringbox', eat: 'cookie', drink: 'cup', read: 'book', strum: 'guitar', flykite: 'kite', umbrella: 'umbrella', juggle: 'balls', skip: 'rope', dribble: 'ball', kick: 'ball', lift: 'box', push: 'box', swing: 'stick', magic: 'wand', throw: 'ball' };
const FLOATY = new Set(['balloon', 'kite']);
const PERSONAL = new Set(['wineglass', 'cup', 'bottle', 'plate', 'phone', 'ringbox', 'letter', 'bag', 'suitcase', 'briefcase', 'keys', 'ticket', 'laptop', 'newspaper', 'headphones', 'pen']);
// everyday activities that just need the right thing in hand: [duration, hands, sounds]
const SIMPLE = {
  call: [3.2, 'one', [[0.35, 'beep']]], text: [2.6, 'one', [[0.6, 'tap'], [1.1, 'tap'], [1.5, 'tap']]], type: [3.4, 'both', Array.from({ length: 14 }, (_, k) => [0.4 + k * 0.2, 'tap'])],
  photo: [2.0, 'both', [[1.0, 'shutter']]], water: [3.2, 'one', [[0.7, 'pour']]], sweep: [3.2, 'one', [[0.4, 'swish'], [1.1, 'swish'], [1.8, 'swish'], [2.5, 'swish']]],
  hammer: [2.6, 'one', [[0.55, 'knock'], [1.05, 'knock'], [1.55, 'knock'], [2.05, 'knock']]], pour: [2.2, 'one', [[0.6, 'pour']]],
  cook: [3.6, 'both', [[0.3, 'sizzle']]], write: [3.2, 'both', [[0.5, 'scribble'], [1.6, 'scribble']]],
};
// these also take the object's kinds: read a newspaper or a letter, drink from a bottle or a glass, eat bread or a plate of food
FITS.read = ['book', 'newspaper', 'letter', 'map', 'clipboard'];
FITS.drink = ['cup', 'bottle', 'wineglass'];
DEFAULT_FOR.read = 'book'; DEFAULT_FOR.drink = 'cup';
function fitObject(act, obj, place) {
  // pouring comes out of a bottle (or a watering can / pot), never out of a glass
  if (act === 'pour' && (!obj || ['wineglass', 'cup'].includes(obj.type))) return { type: 'bottle', color: obj?.type === 'wineglass' ? '#6b1f2f' : null };
  // eating at home, in a kitchen or a cafe means a plate of food
  if (act === 'eat' && !obj && PROP_TYPES.plate && ['home', 'kitchen', 'cafe'].includes(place)) return { type: 'plate', color: null };
  const ok = FITS[act];
  if (!ok) return obj;
  if (obj && ok.includes(obj.type)) return obj;
  return { type: DEFAULT_FOR[act], color: null };
}

export function camAt(cams, t) {
  let k = null;
  for (const c of cams) { if (c.t > t) break; k = c; }
  if (!k) return cams.length ? { ...cams[0].to } : { x: 960, y: 540, z: 1 };
  const p = k.dur > 0 ? clamp((t - k.t) / k.dur) : 1;
  const e = easeInOut(p);
  const dt = t - k.t;
  return {
    x: lerp(k.from.x, k.to.x, e) + (k.drift?.x || 0) * dt,
    y: lerp(k.from.y, k.to.y, e) + (k.drift?.y || 0) * dt,
    z: lerp(k.from.z, k.to.z, e) + (k.drift?.z || 0) * dt,
  };
}

const URBAN = new Set(['city', 'street', 'cafe', 'office', 'rooftop', 'station', 'kitchen', 'bedroom', 'home', 'library', 'shop', 'classroom', 'workshop']);
const NATURE = new Set(['lake', 'farm', 'garden', 'forest', 'park', 'beach', 'snow', 'desert']);
const DRAMA = new Set(['hospital', 'castle', 'cave', 'space', 'underwater']);

function moodOf(beats, setting) {
  const w = { happy: 0, sad: 0, tense: 0, calm: 0.6, romantic: 0, mystery: 0, triumphant: 0 };
  const text = beats.map((b) => b.text || '').join(' ').toLowerCase() + ' ' + (setting.text || '').toLowerCase();
  for (const b of beats) {
    for (const a of b.acts || []) { if (a.act === 'hug' || a.act === 'kiss' || a.act === 'propose' || a.act === 'toast') w.romantic += 0.5; if (a.act === 'cheer') w.triumphant += 0.6; }
    if (!b.emotion) continue;
    const k = b.intensity || 0.5;
    if (b.emotion === 'happy' || b.emotion === 'laugh') w.happy += k;
    else if (b.emotion === 'sad') w.sad += k * 1.2;
    else if (b.emotion === 'scared' || b.emotion === 'angry') w.tense += k;
    else w.calm += k * 0.5;
  }
  w.romantic += 0.8 * (text.match(/\b(love|loved|kiss|darling|dear|heart|wine|candle|ring|marry|married|wedding|date|beautiful|miss you|together)\b/g) || []).length;
  w.mystery += 0.7 * (text.match(/\b(secret|strange|shadow|whisper|clue|mystery|hidden|someone|dark|footsteps|who's there|creak)\b/g) || []).length;
  w.triumphant += 0.7 * (text.match(/\b(we did it|won|win|victory|finally|hooray|celebrate|champion|made it)\b/g) || []).length;
  if (setting.time === 'night') { w.calm += 0.4; w.mystery += setting.place === 'cave' || setting.place === 'library' || setting.place === 'forest' ? 0.8 : 0.2; }
  return Object.entries(w).sort((a, b) => b[1] - a[1])[0][0];
}

/** Is this a family/children's story or a grown-up one, and what score suits it? */
function toneOf(story) {
  const all = story.scenes.flatMap((s) => s.beats.map((b) => b.text || '')).join(' ').toLowerCase() + ' ' + story.characters.map((c) => c.desc || '').join(' ').toLowerCase();
  let family = 0, adult = 0;
  for (const c of story.characters) { if (c.look?.species && c.look.species !== 'human') family += 1; if (c.look?.kid) family += 1; else adult += 0.6; }
  family += 1.2 * (all.match(/\b(magic|wizard|fairy|dragon|princess|monster|cookie|toy|teddy|candy|kite|giggl\w*|silly|yay|hooray|bunny|puppy|kitten)\b/g) || []).length;
  adult += 1.2 * (all.match(/\b(office|work|job|boss|coffee|wine|love|marri\w*|divorce|rent|hospital|doctor|memor\w*|years|train|station|cafe|letter|phone|laptop|deadline|money|wedding|husband|wife|father|mother|daughter|son|funeral|career|city|apartment|bills|interview|retire\w*)\b/g) || []).length;
  const tone = adult > family ? 'adult' : 'family';
  const places = story.scenes.map((s) => s.setting.place);
  const count = (set) => places.filter((p) => set.has(p)).length;
  // stories about memory and the passing of time want piano and strings
  const nostalgia = (all.match(/\b(years|remember\w*|memor\w*|used to|the last|last time|grandfather|grandmother|nonna|nonno|grandpa|grandma|forty|fifty|old days|miss (you|him|her)|passed away|funeral|goodbye)\b/g) || []).length;
  return { tone, places, urban: count(URBAN), nature: count(NATURE), drama: count(DRAMA), nostalgia };
}

/**
 * @param story parsed story (characters have .look)
 * @param clips Map(beat -> {duration, env, zcr})
 */
export function compileMovie(story, clips, opts = {}) {
  const tracks = {};
  for (const c of story.characters) {
    const r = rng(c.name + 'blink');
    tracks[c.name] = { name: c.name, look: c.look, seed: hashStr(c.name), moves: [], faces: [], acts: [], emos: [], talks: [], looks: [],
      blinkPeriod: 2.6 + r() * 2.4, blinkOffset: r() * 3, doubleBlink: r() < 0.35, color: c.look.clothed ? c.look.shirt : c.look.fur };
  }
  const tone = toneOf(story);
  const movie = { title: story.title, tone: tone.tone, tracks, scenes: [], cams: [], subs: [], voice: [], sfx: [], music: [], shakes: [], transitions: [], fps: opts.fps || 30 };
  const cams = movie.cams;
  const push = (arr, item) => { arr.push(item); return item; };
  const lastMoveEnd = (tr) => tr.moves.reduce((m, v) => Math.max(m, v.t1), 0);
  const pushMove = (tr, mv) => { let i = tr.moves.length; while (i > 0 && tr.moves[i - 1].t0 > mv.t0) i--; tr.moves.splice(i, 0, mv); };
  const xAt = (name, t) => posAt(tracks[name], t).x;
  const LOCKED = new Set(['push', 'pushPrep', 'kick', 'throw', 'catch', 'swing', 'lift', 'give', 'take', 'fall', 'sit', 'sleep']);
  const face = (name, t, dir, force = false) => {
    const f = tracks[name].faces;
    if (!dir) return;
    // don't turn someone around in the middle of a directional action (e.g. while pushing a box)
    if (!force && tracks[name].acts.some((a) => LOCKED.has(a.type) && t > a.t0 + 0.05 && t < a.t1 - 0.05)) return;
    if (f.length && f[f.length - 1].dir === dir) return;
    while (f.length && f[f.length - 1].t > t) f.pop();
    f.push({ t, dir });
  };
  const faceToward = (name, other, t) => { const d = xAt(other, t) - xAt(name, t); if (Math.abs(d) > 4) face(name, t, Math.sign(d)); };
  const emo = (name, t0, t1, emotion, k) => { if (emotion && emotion !== 'neutral') insertSorted(tracks[name].emos, { t0, t1, emotion, k }); };
  const look = (name, t0, t1, target) => insertSorted(tracks[name].looks, { t0, t1, target });
  /** Earliest time >= t at which `who` has finished whatever they are doing (holding things doesn't count). */
  const freeAt = (who, t) => {
    let f = t;
    for (let changed = true; changed;) {
      changed = false;
      for (const a of tracks[who].acts) if (!a.hold && !['look', 'nod', 'enchanted'].includes(a.type) && a.t0 < f + 0.2 && a.t1 > f) { f = a.t1; changed = true; }
      for (const m of tracks[who].moves) if (m.style !== 'teleport' && m.t0 < f + 0.2 && m.t1 > f) { f = m.t1; changed = true; } // walking counts as busy
    }
    return f;
  };
  let curCast = [];
  const CLOSE_ACTS = new Set(['hug', 'give', 'take', 'catch', 'enchanted', 'kiss', 'handshake', 'toast']);
  const scl = (n) => tracks[n].look.scale;
  /** Bystanders standing where someone is heading step aside as that person approaches. */
  const makeWay = (name, x1, t0, t1, except) => {
    for (const o of curCast) {
      if (o === name || except.includes(o)) continue;
      const otr = tracks[o];
      if (lastMoveEnd(otr) > t1 + 0.3) continue;
      const ox = xAt(o, t1), gap = 100 * (scl(name) + scl(o));
      if (Math.abs(ox - x1) >= gap || ox < 60 || ox > 1860) continue;
      if (otr.acts.some((a) => CLOSE_ACTS.has(a.type) && t1 >= a.t0 - 0.1 && t1 < a.t1 + 0.2)) continue;
      const finals = curCast.filter((q) => q !== o).map((q) => ({ q, x: q === name ? x1 : xAt(q, Math.max(t1, lastMoveEnd(tracks[q]))) }));
      let dest = null;
      for (const tight of [1, 0.85, 0.72]) { // in a crowd, settle for a little less elbow room rather than none
        const clear = (x) => x >= 130 && x <= 1790 && finals.every((f) => Math.abs(f.x - x) >= 100 * (scl(f.q) + scl(o)) * tight - 1);
        const cands = [];
        for (let k = 0; k < 24; k++) for (const sg of [-1, 1]) cands.push(x1 + sg * (gap * tight + 10 + k * 40));
        dest = cands.filter(clear).sort((a, b) => Math.abs(a - ox) - Math.abs(b - ox))[0];
        if (dest != null) break;
      }
      if (dest == null) continue;
      const start = freeAt(o, Math.max(t0 + 0.35 * (t1 - t0), lastMoveEnd(otr)));
      const end = moveTo(o, start, dest, 'walk', [name]);
      faceToward(o, name, end + 0.05);
    }
  };
  const moveTo = (name, t0, x1, style, except = []) => {
    const tr = tracks[name];
    t0 = Math.max(t0, lastMoveEnd(tr));
    // don't walk into a spot where someone is busy and can't make way yet: set off so as to arrive as they finish
    if (curCast.includes(name) && style !== 'push') for (const o of curCast) {
      if (o === name || except.includes(o)) continue;
      const ox = xAt(o, Math.max(t0, lastMoveEnd(tracks[o])));
      if (Math.abs(ox - x1) >= 100 * (scl(name) + scl(o))) continue;
      const travel = Math.abs(x1 - xAt(name, t0)) / (style === 'run' ? RUN : WALK);
      t0 = Math.max(t0, freeAt(o, t0) - travel + 0.3);
    }
    const x0 = xAt(name, t0);
    const dist = Math.abs(x1 - x0);
    if (dist < 8) return t0;
    const speed = style === 'run' ? RUN : style === 'push' ? 130 : WALK;
    const dur = Math.max(0.55, dist / speed + 0.2);
    pushMove(tr, { t0, t1: t0 + dur, x0, x1, style });
    face(name, t0, Math.sign(x1 - x0));
    const stepLen = (style === 'run' ? 108 : style === 'push' ? 60 : 84) * tr.look.scale; // one footfall per half cycle
    for (let d = stepLen; d < dist; d += stepLen) movie.sfx.push({ t: t0 + (d / dist) * dur, type: 'step', gain: style === 'run' ? 0.5 : 0.35 });
    if (curCast.includes(name) && style !== 'push') makeWay(name, x1, t0, t0 + dur, except);
    return t0 + dur;
  };
  const teleport = (name, t, x) => pushMove(tracks[name], { t0: t, t1: t, x0: x, x1: x, style: 'teleport' });
  const facingNow = (name) => (tracks[name].faces[tracks[name].faces.length - 1]?.dir || 1);

  // ------------------------------------------------------------- props: each is a list of time segments
  // modes: held{who,open} ground{x,y} flight{from,to|x1} roll{x0,x1,t1} float{from} kiteFly{who}
  //        dribble{who} juggle{who} rope{who} pushed{who,off} gone
  movie.props = {};
  let propN = 0;
  const getProp = (obj, fresh = false) => {
    if (!fresh) {
      const same = Object.values(movie.props).filter((p) => p.type === obj.type && (!obj.color || !p.color || p.color === obj.color) && !p.retired);
      if (same.length) return same[same.length - 1];
    }
    const p = { key: obj.type + ++propN, type: obj.type, color: obj.color || PROP_TYPES[obj.type]?.color, segs: [], eats: [] };
    movie.props[p.key] = p;
    return p;
  };
  const lastSeg = (p) => p.segs[p.segs.length - 1];
  const addSeg = (p, seg) => {
    // nothing thrown, kicked, dropped or rolled may end up off stage where nobody can reach it
    if (seg.mode === 'ground' && seg.x != null && !seg.high) seg.x = clamp(seg.x, 140, 1780); let i = p.segs.length; while (i > 0 && p.segs[i - 1].t > seg.t) i--; p.segs.splice(i, 0, seg); return seg; };
  /** Anything new that happens to a prop has to come after everything already planned for it. */
  const propReady = (p, t) => { const ls = p.segs[p.segs.length - 1]; return ls ? Math.max(t, ls.t + 0.05, ls.t1 || 0) : t; };
  const segAt = (p, t) => { let s = null; for (const g of p.segs) { if (g.t > t) break; s = g; } return s; };

  // ------------------------------------------------------------- camera helpers
  const avgH = story.characters.length ? story.characters.reduce((s, c) => s + c.look.height, 0) / story.characters.length : 320;
  const frame = (xs, zoomPref, lead = 0) => {
    const on = xs.filter((x) => x > -60 && x < 1980);
    xs = (on.length ? on : xs).map((x) => clamp(x, 120, 1800));
    if (!xs.length) return { x: 960, y: 540, z: 1 };
    const minx = Math.min(...xs), maxx = Math.max(...xs);
    const pad = 230;
    let z = clamp(Math.min(zoomPref, 1920 / (maxx - minx + pad * 2)), 1, 2.3);
    const viewH = 1080 / z, viewW = 1920 / z;
    const x = (minx + maxx) / 2 + lead * viewW * 0.14;
    const yGround = GROUND - viewH * (0.82 - 0.5);
    const yHead = GROUND - avgH * 0.72 + viewH * (0.5 - 0.42);
    let y = lerp(yGround, yHead, clamp((z - 1.15) / 0.6));
    y = Math.min(y, 1080 - viewH / 2 + 60);
    return { x, y, z };
  };
  const shot = (t, target, dur = 0.8, drift = null) => {
    if (cams.length && t < cams[cams.length - 1].t + 0.05) t = cams[cams.length - 1].t + 0.05;
    const from = camAt(cams, t);
    cams.push({ t, from, to: target, dur, drift });
  };

  // ------------------------------------------------------------- title
  let t = TITLE_DUR;
  movie.titleEnd = TITLE_DUR;
  movie.sfx.push({ t: 0.25, type: 'pop', gain: 0.6 }, { t: TITLE_DUR - 0.5, type: 'whoosh', gain: 0.5 });
  movie.music.push({ t0: 0, t1: TITLE_DUR, mood: 'title' });

  story.scenes.forEach((scene, si) => {
    const cast = scene.cast.filter((n) => tracks[n]);
    curCast = []; // no make-way while the scene's blocking is being set up
    const r = rng('scene' + si + story.title);
    const sc = { index: si, t0: t, setting: scene.setting, cast, seed: hashStr(scene.setting.place + si) };
    movie.scenes.push(sc);
    const mood = moodOf(scene.beats, scene.setting);
    const n = cast.length;
    const spacing = n > 1 ? Math.min(380, 1350 / (n - 1)) : 0;
    const slots = {};
    cast.forEach((name, i) => { slots[name] = 960 + (i - (n - 1) / 2) * spacing; });
    const entersLater = new Set();
    for (const b of scene.beats) for (const a of b.acts || []) if (a.act === 'enter' && !entersLater.has(a.who)) {
      // only treat as a late entrance if the character has not spoken before this beat
      const firstSpeak = scene.beats.findIndex((bb) => bb.who === a.who);
      const thisBeat = scene.beats.indexOf(b);
      if (firstSpeak === -1 || firstSpeak > thisBeat) entersLater.add(a.who);
    }
    const sideOf = (x) => (x < 960 ? -1 : 1);
    cast.forEach((name, i) => {
      const x = slots[name];
      if (entersLater.has(name)) { teleport(name, t, 960 + sideOf(x) * 1500); return; }
      if (si === 0) {
        teleport(name, t, x);
        face(name, t, n > 1 ? Math.sign(960 - x) || 1 : 1);
        tracks[name].faces[tracks[name].faces.length - 1].t = t;
      } else {
        const start = x + sideOf(x) * 760;
        teleport(name, t, start);
        tracks[name].faces.push({ t, dir: -sideOf(x) });
        moveTo(name, t + 0.25 + i * 0.18, x, mood === 'sad' ? 'walk' : 'run');
        insertSorted(tracks[name].acts, { t0: lastMoveEnd(tracks[name]), t1: lastMoveEnd(tracks[name]) + 0.5, type: 'look' });
        faceToward(name, cast[(i + 1) % n] === name ? name : (n > 1 ? cast[i === 0 ? 1 : i - 1] : name), lastMoveEnd(tracks[name]) + 0.05);
      }
    });
    curCast = cast;
    if (si > 0) movie.sfx.push({ t: t + 0.1, type: 'whoosh', gain: 0.35 });
    // props carried by characters come along; props listed for the scene are set out
    sc.features = [];
    const taken = Object.values(slots);
    const freeSpot = (pref) => {
      const cands = [];
      for (let x = 240; x <= 1680; x += 40) cands.push(x);
      const ok = cands.filter((x) => taken.every((s) => Math.abs(s - x) > 190));
      const pool = ok.length ? ok : cands;
      return pool.sort((a, b) => Math.abs(a - pref) - Math.abs(b - pref))[0];
    };
    (scene.props || []).forEach((obj, k) => {
      const p = getProp(obj);
      const ls = lastSeg(p);
      if (ls && ls.scene === si) return;
      const x = freeSpot(960 + [-300, 300, -560, 560, -760, 760][k % 6]);
      taken.push(x);
      addSeg(p, { t: sc.t0, scene: si, mode: 'ground', x, y: obj.high ? -340 : 0, high: obj.high });
      if (obj.high) sc.features.push({ type: 'tree', x, y: GROUND - restHeight(obj.type) - 340 });
    });
    // establishing shot
    const present = cast.filter((nm) => !entersLater.has(nm));
    const est = frame(present.map((nm) => slots[nm]), 1.0);
    cams.push({ t, from: { ...est, z: est.z * 1.0 }, to: { ...est, z: est.z * 1.06 }, dur: 2.2, drift: null });
    t += si === 0 ? 1.0 : Math.max(1.4, ...present.map((nm) => lastMoveEnd(tracks[nm]) - t + 0.1));

    let lastSpeaker = null, prevSpeaker = null, shotCount = 0, lastShotKind = 'wide', lastShotWho = null;

    // ---- object helpers (scene scoped)
    const here = (p) => { const ls = lastSeg(p); return ls && ls.scene === si && ls.mode !== 'gone' && ls.mode !== 'float'; };
    const holdingOf = (who) => Object.values(movie.props).filter((p) => { const ls = lastSeg(p); return ls && ls.scene === si && (ls.mode === 'held' || ls.mode === 'kiteFly') && ls.who === who; });
    const S = (who) => tracks[who].look.scale;
    const offstage = (who, t) => { const x = xAt(who, Math.max(t, lastMoveEnd(tracks[who]))); return x < -60 || x > 1980; };
    /** Someone who left (or has not come on yet) walks back in before they speak or act. */
    const comeBack = (who, t) => {
      if (!offstage(who, t)) return t;
      t = Math.max(t, lastMoveEnd(tracks[who]));
      const x = xAt(who, t);
      const others = cast.filter((o) => o !== who && !offstage(o, t)).map((o) => xAt(o, t));
      let dest = clamp(slots[who] ?? 960, 200, 1720);
      for (let k = 0; k < 20 && others.some((ox) => Math.abs(ox - dest) < 200); k++) dest += (x < 960 ? 1 : -1) * 90;
      const end = moveTo(who, t, clamp(dest, 180, 1740), 'walk');
      return end - 0.5;
    };
    /** What is in each hand right now (the item being used always sits in the near hand). */
    const hands = (who) => {
      const h = { N: null, F: null };
      for (const p of holdingOf(who)) h[lastSeg(p).hand === 'F' ? 'F' : 'N'] = p;
      return h;
    };
    /** Free the near hand (or both hands) before taking/using `keep`. Returns the time when ready. */
    const makeRoom = (who, t, need, keep) => {
      const h = hands(who);
      if (need === 'both') {
        for (const q of [h.N, h.F]) if (q && q !== keep) t = doPutdown(who, q, t);
        return t;
      }
      if (h.N && h.N !== keep) {
        if (h.F && h.F !== keep) t = doPutdown(who, h.F, t);
        addSeg(h.N, { t, scene: si, mode: 'held', who, hand: 'F' }); // shift to the other hand
      }
      if (keep && h.F === keep) { addSeg(keep, { t, scene: si, mode: 'held', who, hand: 'N' }); return t + 0.45; } // give the hand switch time to finish
      return t;
    };
    const BOTH_HANDS = new Set(['lift', 'push', 'read', 'strum', 'juggle', 'skip']);
    /** Of the two places to stand next to an object, the one that is free (and nearer, all else equal). */
    const standBy = (who, objX, reach, t) => {
      const x = xAt(who, t);
      const others = cast.filter((o) => o !== who && !offstage(o, t)).map((o) => ({ o, x: xAt(o, Math.max(t, lastMoveEnd(tracks[o]))) }));
      const sides = [Math.sign(objX - x) || facingNow(who), -(Math.sign(objX - x) || facingNow(who))].map((dir) => ({ dir, at: objX - dir * reach }));
      const free = (sp) => sp.at > 100 && sp.at < 1820 && others.every(({ o, x: ox }) => Math.abs(ox - sp.at) >= 100 * (S(o) + S(who)) - 1);
      const room = (sp) => (sp.at > 100 && sp.at < 1820 ? Math.min(1e9, ...others.map(({ o, x: ox }) => Math.abs(ox - sp.at) - 100 * (S(o) + S(who)))) : -1e9);
      const pick = sides.find(free) || [...sides].sort((a, b) => room(b) - room(a))[0];
      // whoever is in the way there, and busy, has to finish before they can make room
      const blockers = others.filter(({ o, x: ox }) => Math.abs(ox - pick.at) < 100 * (S(o) + S(who))).map(({ o }) => o);
      return { ...pick, ready: Math.max(t, ...blockers.map((o) => freeAt(o, t))) };
    };
    const doPickup = (who, p, t0, need = 'one') => {
      t0 = propReady(p, t0);
      t0 = makeRoom(who, t0, need, p);
      const g = lastSeg(p), x = xAt(who, t0);
      const reach = (g.high ? 30 : 108) * S(who);
      const { dir, at: stand, ready } = standBy(who, g.x, reach, t0);
      t0 = ready;
      let s0 = t0;
      if (Math.abs(x - stand) > 14) s0 = moveTo(who, t0, stand, 'walk');
      face(who, s0 - 0.1, dir);
      if (g.high) {
        const L = tracks[who].look;
        const reachUp = (L.thigh + L.shin + L.torsoLen + L.upperArm + L.foreArm) * L.scale;
        const H = clamp(-g.y + 20 - reachUp, 70, 260);
        insertSorted(tracks[who].acts, { t0: s0, t1: s0 + 1.05, type: 'jump', height: H, reach: true });
        addSeg(p, { t: s0 + 0.47, scene: si, mode: 'held', who });
        movie.sfx.push({ t: s0 + 0.2, type: 'boing', gain: 0.5 }, { t: s0 + 0.47, type: 'pop', gain: 0.35 }, { t: s0 + 0.72, type: 'thud', gain: 0.35 });
        return s0 + 1.1;
      }
      insertSorted(tracks[who].acts, { t0: s0, t1: s0 + 1.5, type: 'pickup' });
      addSeg(p, { t: s0 + 0.66, scene: si, mode: 'held', who });
      movie.sfx.push({ t: s0 + 0.66, type: 'pop', gain: 0.3 });
      return s0 + 1.5;
    };
    const doPutdown = (who, p, t0) => {
      t0 = Math.max(propReady(p, t0), freeAt(who, t0));
      insertSorted(tracks[who].acts, { t0, t1: t0 + 1.3, type: 'putdown' });
      addSeg(p, { t: t0 + 0.62, scene: si, mode: 'ground', x: xAt(who, t0) + facingNow(who) * 108 * S(who), y: 0 });
      movie.sfx.push({ t: t0 + 0.62, type: 'thud', gain: 0.2 });
      return t0 + 1.3;
    };
    const doGive = (who, to, p, t0) => {
      t0 = propReady(p, t0);
      // both have to be free: don't take things from, or hand things to, someone in the middle of something
      for (let k = 0; k < 4; k++) { const f = Math.max(freeAt(to, t0), freeAt(who, t0)); if (f === t0) break; t0 = f; }
      t0 = makeRoom(who, t0, 'one', p);
      makeRoom(to, t0, 'one', p);
      const px = xAt(to, t0), x = xAt(who, t0);
      let s0 = t0;
      if (Math.abs(px - x) > 200) s0 = moveTo(who, t0, px - Math.sign(px - x) * 175 * S(who), 'walk', [to]);
      faceToward(who, to, s0 - 0.1); faceToward(to, who, s0 - 0.2);
      look(who, s0, s0 + 1.7, to); look(to, t0, s0 + 1.9, who);
      insertSorted(tracks[who].acts, { t0: s0, t1: s0 + 1.7, type: 'give' });
      insertSorted(tracks[to].acts, { t0: s0 + 0.45, t1: s0 + 1.8, type: 'take' });
      addSeg(p, { t: s0 + 0.95, scene: si, mode: 'held', who: to });
      emo(to, s0 + 0.9, s0 + 2.6, 'happy', 0.8);
      // hand-over done: the giver steps back to a comfortable distance
      const gx = xAt(who, s0 + 1.8), rx = xAt(to, s0 + 1.8), gap = 100 * (S(who) + S(to)) + 10;
      if (Math.abs(gx - rx) < gap) { const back = moveTo(who, s0 + 1.75, clamp(rx - Math.sign(rx - gx || 1) * gap, 150, 1770), 'walk', [to]); faceToward(who, to, back + 0.05); }
      return s0 + 1.8;
    };
    /** Make sure `who` holds a prop of this kind; fetch it, take it, or have it on them. */
    const ensureHeld = (who, obj, t0, need = 'one') => {
      let p = getProp(obj);
      // personal everyday things: use your own rather than taking someone else's
      if (PERSONAL.has(obj.type) || PROP_TYPES[obj.type]?.food) {
        const mine = Object.values(movie.props).find((q) => q.type === obj.type && !q.retired && (!obj.color || !q.color || q.color === obj.color) && here(q) && ((lastSeg(q).mode === 'held' && lastSeg(q).who === who) || lastSeg(q).mode === 'ground'));
        const ls0 = lastSeg(p);
        if (mine) p = mine;
        else if (here(p) && ls0.who && ls0.who !== who) p = getProp(obj, true);
      }
      if (here(p)) t0 = propReady(p, t0);
      const ls = lastSeg(p);
      if (here(p)) {
        if ((ls.mode === 'held' || ls.mode === 'kiteFly') && ls.who === who) return { p, t: makeRoom(who, Math.max(t0, ls.t + 0.15), need, p) };
        if (ls.mode === 'ground') return { p, t: doPickup(who, p, t0, need) };
        if ((ls.mode === 'held' || ls.mode === 'kiteFly') && cast.includes(ls.who)) return { p, t: doGive(ls.who, who, p, t0) };
      }
      if (ls && ls.scene === si && (ls.mode === 'gone' || ls.mode === 'float')) t0 = Math.max(t0, ls.mode === 'float' ? ls.t + 4.8 : ls.t + 0.3);
      t0 = makeRoom(who, t0, need, p);
      if (ls && ls.scene === si) { // used up or lost in this scene: a new one appears in hand
        if (PROP_TYPES[obj.type]?.food || ls.mode === 'gone' || ls.mode === 'float') { p.retired = true; p = getProp(obj, true); }
        addSeg(p, { t: t0, scene: si, mode: 'held', who }); movie.sfx.push({ t: t0, type: 'pop', gain: 0.3 });
        return { p, t: t0 + 0.2 };
      }
      if (ls && ls.scene !== si && lastSeg(p).t > sc.t0) { p.retired = true; p = getProp(obj, true); }
      // already busy with things this scene: take it out of a pocket rather than having held it all along
      const usedBefore = Object.values(movie.props).some((q) => q !== p && q.segs.some((g) => g.scene === si && g.t < t0 && (g.who === who || g.from === who)));
      if (usedBefore) {
        insertSorted(tracks[who].acts, { t0, t1: t0 + 0.9, type: 'fetch' });
        addSeg(p, { t: t0 + 0.42, scene: si, mode: 'held', who });
        movie.sfx.push({ t: t0 + 0.42, type: 'pop', gain: 0.25 });
        return { p, t: t0 + 0.9 };
      }
      // carried since the start of the scene, in whichever hand was free then
      const busyF = Object.values(movie.props).some((q) => q !== p && q.segs.some((g) => g.scene === si && g.who === who && g.t <= sc.t0 + 0.01 && g.hand === 'F'));
      const busyN = Object.values(movie.props).some((q) => q !== p && q.segs.some((g) => g.scene === si && g.who === who && g.t <= sc.t0 + 0.01 && g.hand !== 'F' && g.mode === 'held'));
      addSeg(p, { t: sc.t0, scene: si, mode: 'held', who, hand: busyN && !busyF ? 'F' : 'N' });
      if (busyN && !busyF) addSeg(p, { t: t0, scene: si, mode: 'held', who, hand: 'N' }), makeRoom(who, t0, 'one', p);
      return { p, t: t0 };
    };
    /** Put the prop on the ground just in front of `who` (for kicking, lifting, pushing). */
    const ensureGround = (who, obj, t0, reach) => {
      let p = getProp(obj);
      if (here(p)) t0 = propReady(p, t0);
      let ls = lastSeg(p);
      let s0 = Math.max(t0, here(p) ? ls.t : 0); // e.g. a ball must stop rolling before it is kicked again
      s0 = makeRoom(who, s0, 'both', p);
      if (here(p) && (ls.mode === 'held' || ls.mode === 'kiteFly') && ls.who === who) { s0 = doPutdown(who, p, s0); ls = lastSeg(p); }
      if (!here(p) || ls.mode !== 'ground') {
        if (here(p) && ls.mode === 'held') s0 = doPutdown(ls.who, p, t0);
        else { if (ls && ls.scene === si) { p.retired = true; p = getProp(obj, true); } addSeg(p, { t: ls && ls.scene === si ? t0 : sc.t0, scene: si, mode: 'ground', x: xAt(who, t0) + facingNow(who) * reach * S(who), y: 0 }); }
        ls = lastSeg(p);
      }
      const { dir, at: stand, ready } = standBy(who, ls.x, reach * S(who), s0);
      s0 = ready;
      const x = xAt(who, s0);
      if (Math.abs(stand - x) > 12) s0 = moveTo(who, s0, stand, 'walk');
      face(who, s0 - 0.1, dir);
      return { p, t: s0, dir };
    };
    const partnerOf = (who, target, t0) => target || cast.filter((nm) => nm !== who && !offstage(nm, t0)).sort((p, q) => Math.abs(xAt(p, t0) - xAt(who, t0)) - Math.abs(xAt(q, t0) - xAt(who, t0)))[0] || null;

    const objectAct = (a, t0, target) => {
      const who = a.who, tr = tracks[who];
      const add = (type, s0, d, extra = {}) => insertSorted(tr.acts, { t0: s0, t1: s0 + d, type, ...extra });
      const obj = fitObject(a.act, a.obj?.implied ? null : a.obj, scene.setting.place);
      switch (a.act) {
        case 'pickup': {
          const x = xAt(who, t0);
          const onGround = Object.values(movie.props).filter((q) => here(q) && lastSeg(q).mode === 'ground' && (!obj || (q.type === obj.type && (!obj.color || !q.color || q.color === obj.color))))
            .sort((q1, q2) => Math.abs(lastSeg(q1).x - x) - Math.abs(lastSeg(q2).x - x));
          let p = onGround[0];
          if (!p && obj) {
            const q = getProp(obj), ls = lastSeg(q);
            if (here(q) && (ls.mode === 'held' || ls.mode === 'kiteFly')) return ls.who === who ? t0 : doGive(ls.who, who, q, t0); // someone has it: they hand it over
            if (here(q) && ['flight', 'roll'].includes(ls.mode)) return t0;
            // not lying around yet: it was there all along (or a fresh one if the old one is gone)
            const used = ls && ls.scene === si;
            p = used ? getProp(obj, true) : q;
            if (used) q.retired = true;
            // somewhere nearby where the picker will have room to stand (and not inside anyone else's space)
            const others = cast.filter((o) => o !== who && !offstage(o, t0)).map((o) => ({ o, x: xAt(o, Math.max(t0, lastMoveEnd(tracks[o]))) }));
            const roomy = (sx) => sx >= 200 && sx <= 1720 && others.every(({ o, x: ox }) => Math.abs(ox - sx) > 120 && [-1, 1].every((d) => Math.abs(ox - (sx - d * 108 * S(who))) > 100 * (S(o) + S(who)) || Math.abs(x - (sx - d * 108 * S(who))) > Math.abs(x - (sx + d * 108 * S(who)))));
            const cands = [];
            for (let k = 0; k < 16; k++) for (const d of [facingNow(who), -facingNow(who)]) cands.push(x + d * (220 + k * 60));
            const spot = cands.find(roomy) ?? clamp(x + facingNow(who) * 260, 200, 1720);
            addSeg(p, { t: used ? t0 : sc.t0, scene: si, mode: 'ground', x: spot, y: 0 });
          }
          if (!p) { add('search', t0, ACTION_DUR.search); return t0 + ACTION_DUR.search; }
          return doPickup(who, p, t0);
        }
        case 'putdown': {
          const p = obj ? holdingOf(who).find((q) => q.type === obj.type) : holdingOf(who)[0];
          return p ? doPutdown(who, p, t0) : t0;
        }
        case 'give': {
          const to = partnerOf(who, target, t0);
          if (!to) return t0;
          let p, s0 = t0;
          if (obj) ({ p, t: s0 } = ensureHeld(who, obj, t0)); else p = holdingOf(who)[0];
          if (!p) return null;
          return doGive(who, to, p, s0);
        }
        case 'carry': { if (!obj) return t0; const { t: s0 } = ensureHeld(who, obj, t0); return s0; }
        case 'release': {
          if (obj && !holdingOf(who).some((q) => q.type === obj.type)) t0 = ensureHeld(who, obj, t0).t;
          const held = holdingOf(who);
          const p = (obj && held.find((q) => q.type === obj.type)) || held.find((q) => FLOATY.has(q.type)) || held[0];
          if (!p) return t0;
          if (!FLOATY.has(p.type)) { // it simply drops and bounces
            add('release', t0, 1.0);
            const x = clamp(xAt(who, t0 + 0.3) + facingNow(who) * 70 * S(who), 160, 1720);
            addSeg(p, { t: t0 + 0.3, t1: t0 + 0.75, scene: si, mode: 'flight', from: who, x1: x, h: -10 });
            addSeg(p, { t: t0 + 0.75, t1: t0 + 1.2, scene: si, mode: 'roll', x0: x, x1: x + facingNow(who) * 40, hop: 18 });
            addSeg(p, { t: t0 + 1.2, scene: si, mode: 'ground', x: x + facingNow(who) * 40, y: 0 });
            movie.sfx.push({ t: t0 + 0.75, type: 'bounce', gain: 0.4 });
            return t0 + 1.0;
          }
          add('release', t0, 1.1);
          addSeg(p, { t: t0 + 0.3, scene: si, mode: 'float', from: who });
          addSeg(p, { t: t0 + 0.3 + 4.5, scene: si, mode: 'gone' });
          emo(who, t0 + 0.4, t0 + 2.5, 'surprised', 0.8);
          movie.sfx.push({ t: t0 + 0.3, type: 'whoosh', gain: 0.5 });
          for (const o of cast) if (o !== who) look(o, t0 + 0.3, t0 + 2.5, null);
          return t0 + 1.1;
        }
        case 'throw': {
          const to = target && target !== who ? target : null;
          if (to) t0 = Math.max(t0, freeAt(to, t0) - 0.9); // the catcher must be free when it arrives
          const { p, t: s0 } = ensureHeld(who, obj, t0);
          if (to) { faceToward(who, to, s0 - 0.1); faceToward(to, who, s0); look(to, s0, s0 + 2.5, who); }
          add('throw', s0, 1.3);
          const rel = s0 + 0.5, x = xAt(who, rel), dir = to ? Math.sign(xAt(to, rel) - x) || 1 : facingNow(who);
          movie.sfx.push({ t: rel, type: 'whoosh', gain: 0.35 });
          if (to) {
            const dist = Math.abs(xAt(to, rel) - x), fd = clamp(dist / 620, 0.55, 1.15);
            addSeg(p, { t: rel, t1: rel + fd, scene: si, mode: 'flight', from: who, to, h: 70 + dist * 0.22 });
            makeRoom(to, rel + fd - 0.5, 'one', p);
            insertSorted(tracks[to].acts, { t0: rel + fd - 0.5, t1: rel + fd + 0.55, type: 'catch' });
            addSeg(p, { t: rel + fd, scene: si, mode: 'held', who: to });
            movie.sfx.push({ t: rel + fd, type: 'catch', gain: 0.5 });
            emo(to, rel + fd, rel + fd + 1.5, 'happy', 0.7);
            return Math.max(s0 + 1.3, rel + fd + 0.5);
          }
          const land = clamp(x + dir * 430, 170, 1750), stop = clamp(land + dir * 160, 150, 1770);
          addSeg(p, { t: rel, t1: rel + 0.8, scene: si, mode: 'flight', from: who, x1: land, h: 220 });
          addSeg(p, { t: rel + 0.8, t1: rel + 1.6, scene: si, mode: 'roll', x0: land, x1: stop });
          addSeg(p, { t: rel + 1.6, scene: si, mode: 'ground', x: stop, y: 0 });
          movie.sfx.push({ t: rel + 0.8, type: 'bounce', gain: 0.5 });
          return s0 + 1.3;
        }
        case 'kick': {
          const { p, t: s0, dir } = ensureGround(who, obj, t0, 78);
          add('kick', s0, 1.2);
          const tc = s0 + 0.5, bx = lastSeg(p).x;
          const to = target && target !== who ? target : null;
          let x1 = to ? xAt(to, tc) - dir * 95 * S(to) : bx + dir * 520;
          x1 = clamp(x1, 150, 1770);
          const rd = Math.abs(x1 - bx) / 560 + 0.35;
          addSeg(p, { t: tc, t1: tc + rd, scene: si, mode: 'roll', x0: bx, x1, hop: 40 });
          addSeg(p, { t: tc + rd, scene: si, mode: 'ground', x: x1, y: 0 });
          movie.sfx.push({ t: tc, type: 'kick', gain: 0.6 });
          if (to) { faceToward(to, who, s0); look(to, s0, tc + rd + 0.5, who); }
          return s0 + 1.2;
        }
        case 'catch': add('catch', t0, 1.0); return t0 + 1.0;
        case 'eat': {
          const { p, t: s0 } = ensureHeld(who, obj, t0);
          add('eat', s0, 2.6);
          p.eats.push({ t0: s0, t1: s0 + 2.3 });
          addSeg(p, { t: s0 + 2.35, scene: si, mode: 'gone' });
          for (const k of [0.25, 0.5, 0.75]) movie.sfx.push({ t: s0 + 2.6 * k + 0.05, type: 'crunch', gain: 0.5 });
          return s0 + 2.6;
        }
        case 'drink': {
          const { t: s0 } = ensureHeld(who, obj, t0);
          add('drink', s0, 2.2);
          movie.sfx.push({ t: s0 + 0.8, type: 'gulp', gain: 0.5 }, { t: s0 + 1.25, type: 'gulp', gain: 0.5 });
          return s0 + 2.2;
        }
        case 'read': {
          const { t: s0 } = ensureHeld(who, obj, t0, 'both');
          add('read', s0, 3.4);
          movie.sfx.push({ t: s0 + 1.7, type: 'page', gain: 0.5 });
          return s0 + 3.4;
        }
        case 'strum': {
          const { t: s0 } = ensureHeld(who, obj, t0, 'both');
          add('strum', s0, 3.6);
          for (let k = 0; k < 8; k++) movie.sfx.push({ t: s0 + 0.35 + k * 0.4, type: 'strum', gain: 0.5, chord: k });
          for (const o of cast) if (o !== who) { look(o, s0, s0 + 3.6, who); if (r() < 0.6) insertSorted(tracks[o].acts, { t0: s0 + 0.8, t1: s0 + 3.4, type: 'dance' }); }
          return s0 + 3.6;
        }
        case 'flykite': {
          const cur = Object.values(movie.props).find((q) => q.type === 'kite' && here(q) && lastSeg(q).mode === 'kiteFly' && lastSeg(q).who === who);
          if (cur) { add('flykite', t0, 1.6); return t0 + 1.6; } // already up there: just tug the string
          const { p, t: s0 } = ensureHeld(who, obj, t0);
          add('flykite', s0, 2.0);
          addSeg(p, { t: s0 + 0.35, scene: si, mode: 'kiteFly', who });
          movie.sfx.push({ t: s0 + 0.35, type: 'whoosh', gain: 0.45 });
          for (const o of cast) if (o !== who) look(o, s0 + 0.5, s0 + 3, null);
          return s0 + 2.0;
        }
        case 'umbrella': {
          const { p, t: s0 } = ensureHeld(who, obj, t0);
          add('umbrellaUp', s0, 0.9);
          addSeg(p, { t: s0 + 0.35, scene: si, mode: 'held', who, open: true });
          movie.sfx.push({ t: s0 + 0.35, type: 'pop', gain: 0.5 });
          return s0 + 0.9;
        }
        case 'juggle': {
          const { p, t: s0 } = ensureHeld(who, obj, t0, 'both');
          add('juggle', s0, 3.4);
          addSeg(p, { t: s0 + 0.15, scene: si, mode: 'juggle', who });
          addSeg(p, { t: s0 + 3.2, scene: si, mode: 'held', who });
          for (let k = 0; k < 10; k++) movie.sfx.push({ t: s0 + 0.3 + k * 0.31, type: 'pop', gain: 0.12 });
          return s0 + 3.4;
        }
        case 'skip': {
          const { p, t: s0 } = ensureHeld(who, obj, t0, 'both');
          add('skip', s0, 3.3);
          addSeg(p, { t: s0, scene: si, mode: 'rope', who, t0: s0 });
          addSeg(p, { t: s0 + 3.3, scene: si, mode: 'held', who });
          for (let k = 0; k < 6; k++) movie.sfx.push({ t: s0 + 0.275 + k * 0.55, type: 'swish', gain: 0.3 }, { t: s0 + 0.55 + k * 0.55, type: 'step', gain: 0.6 });
          return s0 + 3.3;
        }
        case 'dribble': {
          const { p, t: s0 } = ensureHeld(who, obj, t0);
          add('dribble', s0, 3.0);
          addSeg(p, { t: s0, scene: si, mode: 'dribble', who, t0: s0 });
          addSeg(p, { t: s0 + 3.0, scene: si, mode: 'held', who });
          for (let k = 0; k < 6; k++) movie.sfx.push({ t: s0 + 0.25 + k * 0.5, type: 'bounce', gain: 0.45 });
          return s0 + 3.0;
        }
        case 'lift': {
          const { p, t: s0 } = ensureGround(who, obj, t0, 70);
          add('lift', s0, 3.2);
          addSeg(p, { t: s0 + 0.8, scene: si, mode: 'held', who });
          emo(who, s0 + 0.6, s0 + 2.4, 'angry', 0.35);
          movie.sfx.push({ t: s0 + 1.6, type: 'grunt', gain: 0.4 });
          return s0 + 3.2;
        }
        case 'push': {
          const { p, t: s0, dir } = ensureGround(who, obj, t0, 92);
          const to = target && target !== who ? target : null;
          let dest = clamp(to ? xAt(to, s0) - dir * 260 : xAt(who, s0) + dir * 340, 200, 1720);
          // stop before running the box into anyone standing in the way
          const lead = 92 * S(who) + 46 + 70;
          for (const o of cast) {
            if (o === who || o === to || offstage(o, s0)) continue;
            const ox = xAt(o, Math.max(s0, lastMoveEnd(tracks[o])));
            if ((ox - xAt(who, s0)) * dir > 0 && (dest + dir * lead - ox) * dir > 0) dest = ox - dir * (lead + 60 * S(o));
          }
          const blocked = (dest - xAt(who, s0)) * dir < 40;
          if (blocked) dest = xAt(who, s0); // no room: push and strain, but it won't budge
          add('pushPrep', s0, 0.5);
          addSeg(p, { t: s0 + 0.3, scene: si, mode: 'pushed', who, off: 92 * S(who), dir });
          const end = blocked ? s0 + 2.0 : moveTo(who, s0 + 0.45, dest, 'push');
          face(who, s0 + 0.4, dir);
          add('push', s0 + 0.3, end - s0);
          addSeg(p, { t: end + 0.1, scene: si, mode: 'ground', x: dest + dir * 92 * S(who), y: 0 });
          movie.sfx.push({ t: s0 + 0.5, type: 'slide', gain: 0.5 }, { t: (s0 + end) / 2, type: 'slide', gain: 0.4 });
          emo(who, s0, end, 'angry', 0.3);
          return end + 0.3;
        }
        case 'swing': {
          const { t: s0 } = ensureHeld(who, obj, t0);
          add('swing', s0, 1.3);
          movie.sfx.push({ t: s0 + 0.55, type: 'swish', gain: 0.6 });
          if (target) emo(target, s0 + 0.5, s0 + 2, 'surprised', 0.7);
          return s0 + 1.3;
        }
        case 'magic': {
          const to0 = partnerOf(who, target, t0);
          if (to0) t0 = Math.max(t0, freeAt(to0, t0) - 0.9);
          const { t: s0 } = ensureHeld(who, obj, t0);
          const to = partnerOf(who, target, s0);
          if (to) { faceToward(who, to, s0 - 0.1); look(who, s0, s0 + 2.2, to); look(to, s0, s0 + 2.6, who); insertSorted(tracks[to].acts, { t0: s0 + 0.9, t1: s0 + 2.8, type: 'enchanted' }); emo(to, s0 + 0.9, s0 + 3, 'surprised', 0.8); }
          add('magic', s0, 2.2, { target: to });
          movie.sfx.push({ t: s0 + 0.5, type: 'magic', gain: 0.6 });
          return s0 + 2.2;
        }
        case 'call': case 'text': case 'type': case 'photo': case 'water': case 'sweep': case 'hammer': case 'pour': case 'cook': case 'write': {
          const [dur, need, sounds] = SIMPLE[a.act];
          const { p, t: s0 } = ensureHeld(who, obj, t0, need);
          add(a.act, s0, dur, { prop: p.key });
          for (const [k, type] of sounds) movie.sfx.push({ t: s0 + k, type, gain: 0.45 });
          if (a.act === 'photo') { const to = partnerOf(who, target, s0); if (to) { faceToward(who, to, s0 - 0.1); look(to, s0, s0 + dur, who); insertSorted(tracks[to].acts, { t0: s0 + 0.2, t1: s0 + dur - 0.2, type: 'pose' }); } }
          if (a.act === 'call' || a.act === 'text' || a.act === 'type' || a.act === 'write') look(who, s0, s0 + dur, null);
          return s0 + dur;
        }
        case 'toast': {
          const { p, t: s0 } = ensureHeld(who, obj, t0, 'one');
          add('toast', s0, 2.2, { prop: p.key });
          // everyone nearby with a glass joins in
          for (const o of cast) {
            if (o === who || offstage(o, s0)) continue;
            const has = holdingOf(o).find((q) => ['wineglass', 'cup', 'bottle'].includes(q.type));
            if (!has || Math.abs(xAt(o, s0) - xAt(who, s0)) > 420) continue;
            faceToward(o, who, s0); faceToward(who, o, s0 - 0.1);
            insertSorted(tracks[o].acts, { t0: Math.max(s0, freeAt(o, s0)), t1: Math.max(s0, freeAt(o, s0)) + 2.2, type: 'toast', prop: has.key });
          }
          movie.sfx.push({ t: s0 + 0.75, type: 'clink', gain: 0.6 });
          return s0 + 2.2;
        }
        case 'propose': {
          const { p, t: s0p } = ensureHeld(who, obj, t0, 'one');
          let s0 = s0p;
          const to = partnerOf(who, target, s0);
          if (to) {
            const px = xAt(to, s0), x = xAt(who, s0);
            if (Math.abs(px - x) > 210) s0 = moveTo(who, s0, px - Math.sign(px - x) * 180 * S(who), 'walk', [to]);
            faceToward(who, to, s0 - 0.1); faceToward(to, who, s0 - 0.3); look(to, s0, s0 + 4.5, who); look(who, s0, s0 + 4.5, to);
            emo(to, s0 + 0.8, s0 + 2.4, 'surprised', 0.9); emo(to, s0 + 2.4, s0 + 6, 'happy', 1);
          }
          add('propose', s0, 4.2, { prop: p.key });
          movie.sfx.push({ t: s0 + 1.4, type: 'sparkle', gain: 0.35 });
          return s0 + 4.2;
        }
        case 'exercise': add('exercise', t0, 3.0); for (let k = 0; k < 4; k++) movie.sfx.push({ t: t0 + 0.35 + k * 0.7, type: 'step', gain: 0.7 }); return t0 + 3.0;
      }
      return undefined;
    };

    /** Nobody should end up standing inside somebody else: the latest arrival steps aside. */
    const CLOSE = new Set(['hug', 'give', 'take', 'catch', 'enchanted', 'kiss', 'handshake', 'toast']);
    const settle = (tNow) => {
      for (let pass = 0; pass < 4; pass++) {
        const fin = (nm) => Math.max(tNow, lastMoveEnd(tracks[nm]));
        const people = cast.map((nm) => ({ nm, x: xAt(nm, fin(nm)), t: fin(nm) })).filter((p) => p.x > 60 && p.x < 1860);
        const gapOf = (a, b) => 100 * (S(a) + S(b));
        const busy = (p) => tracks[p.nm].acts.some((a) => CLOSE.has(a.type) && p.t >= a.t0 - 0.1 && p.t < a.t1 + 0.2);
        let moved = false;
        outer: for (let i = 0; i < people.length; i++) for (let j = i + 1; j < people.length; j++) {
          const A = people[i], B = people[j];
          if (Math.abs(A.x - B.x) >= gapOf(A.nm, B.nm)) continue;
          if (busy(A) && busy(B)) continue;
          // move whoever is free; if both are, whoever arrived last
          let mover = busy(A) ? B : busy(B) ? A : lastMoveEnd(tracks[A.nm]) >= lastMoveEnd(tracks[B.nm]) ? A : B;
          const other = mover === A ? B : A;
          // nearest spot on either side that is clear of everyone
          let dest = null;
          for (const tight of [1, 0.85, 0.72]) {
            const clear = (x) => x >= 130 && x <= 1790 && people.every((q) => q === mover || Math.abs(q.x - x) >= gapOf(q.nm, mover.nm) * tight - 1);
            const cands = [];
            for (let k = 0; k < 24; k++) for (const sgn of [-1, 1]) cands.push(other.x + sgn * (gapOf(other.nm, mover.nm) * tight + 10 + k * 40));
            dest = cands.filter(clear).sort((a, b) => Math.abs(a - mover.x) - Math.abs(b - mover.x))[0];
            if (dest != null) break;
          }
          if (dest == null) continue;
          const t0 = freeAt(mover.nm, Math.max(tNow, lastMoveEnd(tracks[mover.nm])) + 0.15);
          const end = moveTo(mover.nm, t0, dest, 'walk');
          faceToward(mover.nm, other.nm, end + 0.05);
          moved = true;
          break outer;
        }
        if (!moved) break;
      }
    };

    const scheduleAct = (a, t0) => {
      const tr = tracks[a.who];
      if (!tr) return t0;
      if (a.act !== 'look') t0 = freeAt(a.who, t0); // one thing at a time: finish the current action first
      if (a.act !== 'exit' && a.act !== 'enter') t0 = comeBack(a.who, t0);
      if (a.target && tracks[a.target] && offstage(a.target, t0)) a = { ...a, target: null };
      const dur = ACTION_DUR[a.act] || 1.2;
      const target = a.target && tracks[a.target] && cast.includes(a.target) ? a.target : null;
      const add = (type, s0, d, extra = {}) => insertSorted(tr.acts, { t0: s0, t1: s0 + d, type, ...extra });
      if (EMOTION_ACTIONS[a.act]) emo(a.who, t0, t0 + dur + 0.4, EMOTION_ACTIONS[a.act], 0.8);
      if ((a.obj && a.act !== 'walk' && a.act !== 'run') || ['catch', 'exercise', 'release', 'pickup', 'putdown'].includes(a.act) || (a.act === 'give' && holdingOf(a.who).length)) {
        const end = objectAct(a, t0, target);
        if (end !== undefined && end !== null) return end;
      }
      switch (a.act) {
        case 'walk': case 'run': {
          let dest;
          if (target) { const tx = xAt(target, t0), x = xAt(a.who, t0); dest = tx - Math.sign(tx - x || 1) * (150 + 55 * (tr.look.scale + tracks[target].look.scale)); }
          else { const x = xAt(a.who, t0); dest = Math.abs(x - 960) > 200 ? x + Math.sign(960 - x) * 280 : x + (r() < 0.5 ? -1 : 1) * 280; }
          const end = moveTo(a.who, t0, clamp(dest, 180, 1740), a.act, target ? [target] : []);
          if (target) { faceToward(target, a.who, end - 0.3); look(target, t0, end + 1, a.who); }
          return end;
        }
        case 'enter': {
          const x = slots[a.who] ?? 960;
          if (Math.abs(xAt(a.who, t0) - x) < 400) return t0 + 0.2;
          const end = moveTo(a.who, t0, x, 'walk');
          add('wave', end - 0.1, ACTION_DUR.wave);
          return end + 0.6;
        }
        case 'exit': {
          for (const tk of tr.talks) if (tk.t1 > t0) t0 = Math.max(t0, tk.t1); // finish the sentence before walking off
          const x = xAt(a.who, t0);
          if (offstage(a.who, t0)) return t0;
          const end = moveTo(a.who, t0, x < 960 ? -260 : 2180, 'walk');
          for (const o of cast) if (o !== a.who) look(o, t0, end, a.who);
          return end - 0.5;
        }
        case 'hug': case 'give': case 'point': case 'kiss': case 'handshake': {
          let s0 = t0;
          const partner = target || cast.filter((nm) => nm !== a.who).sort((p, q) => Math.abs(xAt(p, t0) - xAt(a.who, t0)) - Math.abs(xAt(q, t0) - xAt(a.who, t0)))[0];
          if (partner && (a.act === 'hug' || a.act === 'kiss' || a.act === 'handshake')) s0 = t0 = freeAt(partner, t0);
          if (partner && a.act !== 'point') {
            const px = xAt(partner, t0), x = xAt(a.who, t0);
            const want = a.act === 'hug' ? 112 : a.act === 'kiss' ? 104 : a.act === 'handshake' ? 185 : 175;
            if (Math.abs(px - x) > want + 20) s0 = moveTo(a.who, t0, px - Math.sign(px - x) * want * tr.look.scale, 'walk', [partner]);
            faceToward(partner, a.who, s0 - 0.25);
            look(partner, t0, s0 + dur, a.who);
          }
          if (partner) { faceToward(a.who, partner, s0 - 0.05); look(a.who, s0, s0 + dur, partner); }
          add(a.act, s0, dur);
          if ((a.act === 'kiss' || a.act === 'handshake') && partner) { insertSorted(tracks[partner].acts, { t0: s0 + 0.1, t1: s0 + dur, type: a.act }); emo(partner, s0, s0 + dur + 0.8, 'happy', 0.8); if (a.act === 'kiss') emo(partner, s0, s0 + dur + 1, 'happy', 0.9); }
          if (a.act === 'hug' && partner) { insertSorted(tracks[partner].acts, { t0: s0 + 0.12, t1: s0 + dur, type: 'hug' }); emo(partner, s0, s0 + dur + 0.5, 'happy', 0.9); movie.sfx.push({ t: s0 + 0.2, type: 'pop', gain: 0.3 }); }
          if ((a.act === 'hug' || a.act === 'kiss' || a.act === 'handshake') && partner) { // let go and step back to a comfortable distance
            const px = xAt(partner, s0 + dur), x = xAt(a.who, s0 + dur), gap = 100 * (tr.look.scale + tracks[partner].look.scale) + 10;
            const back = moveTo(a.who, s0 + dur + 0.05, clamp(px - Math.sign(px - x || 1) * gap, 150, 1770), 'walk', [partner]);
            faceToward(a.who, partner, back + 0.05);
          }
          return s0 + dur;
        }
        case 'pace': {
          let x = xAt(a.who, t0), tt = t0;
          for (let k = 0; k < 3; k++) { const dir = k % 2 ? 1 : -1; tt = moveTo(a.who, tt + 0.15, clamp(x + dir * 210, 160, 1760), 'walk'); x = xAt(a.who, tt); }
          emo(a.who, t0, tt + 0.5, 'scared', 0.4);
          insertSorted(tr.acts, { t0, t1: tt, type: 'worry' });
          return tt;
        }
        case 'sit': case 'sleep': {
          // indoors and in town people sit on a chair or bench; outdoors in nature, on the ground
          const seat = ['home', 'kitchen', 'office', 'cafe', 'classroom', 'bedroom', 'library', 'station', 'hospital', 'shop', 'workshop', 'street', 'city', 'rooftop', 'castle'].includes(scene.setting.place) ? scene.setting.place : null;
          add(a.act, t0, dur, { seat });
          return t0 + dur;
        }
        case 'look': {
          if (target) { faceToward(a.who, target, t0); look(a.who, t0, t0 + 2.5, target); }
          else face(a.who, t0, -(tr.faces[tr.faces.length - 1]?.dir || 1));
          return t0 + 0.5;
        }
        case 'jump':
          add('jump', t0, dur, { height: 110 + r() * 50 });
          movie.sfx.push({ t: t0 + 0.2, type: 'boing', gain: 0.55 }, { t: t0 + 0.72, type: 'thud', gain: 0.35 });
          return t0 + dur;
        case 'fall':
          add('fall', t0, dur);
          movie.sfx.push({ t: t0 + 0.05, type: 'slide', gain: 0.4 }, { t: t0 + 0.34, type: 'thud', gain: 0.8 });
          movie.shakes.push({ t0: t0 + 0.34, t1: t0 + 0.75, amp: 10 });
          emo(a.who, t0, t0 + dur + 0.6, 'surprised', 0.9);
          return t0 + dur;
        case 'stomp':
          add('stomp', t0, dur);
          for (let k = 0; k < 4; k++) movie.sfx.push({ t: t0 + 0.42 + k * 0.21, type: 'thud', gain: 0.45 });
          movie.shakes.push({ t0: t0 + 0.3, t1: t0 + dur, amp: 5 });
          return t0 + dur;
        case 'clap':
          add('clap', t0, dur);
          for (let k = 0; k < 9; k++) movie.sfx.push({ t: t0 + 0.25 + k / 6, type: 'clap', gain: 0.45 });
          return t0 + dur;
        case 'spin':
          add('spin', t0, dur, { dir: tr.faces[tr.faces.length - 1]?.dir || 1 });
          movie.sfx.push({ t: t0, type: 'whoosh', gain: 0.4 });
          return t0 + dur;
        case 'think':
          add('think', t0, dur); movie.sfx.push({ t: t0 + 0.3, type: 'ding', gain: 0.25 });
          return t0 + dur;
        case 'cheer': case 'dance':
          add(a.act, t0, dur); movie.sfx.push({ t: t0 + 0.1, type: 'sparkle', gain: 0.3 });
          return t0 + dur;
        default:
          add(a.act, t0, dur);
          return t0 + dur;
      }
    };

    for (const b of scene.beats) {
      if (b.type === 'pause') { t += b.seconds; continue; }
      if (b.type === 'act') {
        const start = t + 0.12;
        let end = start;
        const actors = new Set();
        const busyUntil = {};
        b.acts.forEach((a, i) => {
          const e = scheduleAct(a, Math.max(start + i * 0.12, busyUntil[a.who] ?? 0)); // one thing at a time per character
          busyUntil[a.who] = e; end = Math.max(end, e);
          actors.add(a.who); if (a.target && cast.includes(a.target)) actors.add(a.target);
        });
        const names = [...actors].filter((nm) => tracks[nm]);
        if (names.length) {
          const xs = names.flatMap((nm) => [xAt(nm, start), xAt(nm, end)]);
          const jumpy = b.acts.some((a) => a.act === 'jump' || a.act === 'cheer' || a.act === 'dance');
          shot(start - 0.1, frame(xs, names.length === cast.length ? 1.05 : jumpy ? 1.2 : 1.4), 0.7);
          lastShotKind = 'act';
        }
        // bystanders watch the action
        for (const other of cast) if (!actors.has(other) && names[0]) { look(other, start, end, names[0]); faceToward(other, names[0], start + 0.15); }
        t = end + 0.15;
        settle(t);
        continue;
      }
      // spoken line
      const clip = clips.get(b);
      const D = clip ? clip.duration : 2;
      if (b.who !== 'Narrator' && tracks[b.who] && cast.includes(b.who)) t = Math.max(t, comeBack(b.who, t + 0.22) - 0.22);
      const start = t + 0.22;
      const end = start + D;
      const text = b.text.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
      movie.voice.push({ t: start, clip });
      if (b.who === 'Narrator') {
        movie.subs.push({ t0: start, t1: end, who: '', text, narrator: true });
        const mentioned = cast.filter((nm) => new RegExp(`\\b${nm}\\b`, 'i').test(b.text));
        if (b.emotion !== 'neutral') for (const nm of (mentioned.length ? mentioned : cast)) emo(nm, start + 0.2, end + 0.5, b.emotion, (b.intensity || 0.6) * 0.75);
        let k = 0;
        const acts = b.acts || [];
        let latest = end;
        const busyUntil = {};
        for (const a of acts) { const e = scheduleAct(a, Math.max(start + 0.3 + (D * 0.6 * k++) / Math.max(1, acts.length), busyUntil[a.who] ?? 0)); busyUntil[a.who] = e; latest = Math.max(latest, e); }
        for (const nm of cast) if (!acts.some((a) => a.who === nm)) look(nm, start, end, null);
        const focus = acts.length ? [...new Set(acts.map((a) => a.who))] : (mentioned.length && mentioned.length < cast.length ? mentioned : cast);
        const xs = focus.flatMap((nm) => [xAt(nm, start), xAt(nm, latest)]);
        const target = frame(xs, acts.length ? 1.25 : 1.08);
        shot(start - 0.2, target, 1.0, { x: 0, y: 0, z: 0.012 });
        lastShotKind = 'wide';
        t = Math.max(end, latest - 0.3);
        settle(t);
        continue;
      }
      const who = b.who;
      if (!tracks[who]) { t = end; continue; }
      const others = cast.filter((nm) => nm !== who && !offstage(nm, start)); // only people actually on stage can listen
      let listener = prevSpeaker && prevSpeaker !== who && others.includes(prevSpeaker) ? prevSpeaker : lastSpeaker && lastSpeaker !== who && others.includes(lastSpeaker) ? lastSpeaker : null;
      const mentioned = others.find((nm) => new RegExp(`\\b${nm}\\b`, 'i').test(b.text));
      if (mentioned) listener = mentioned;
      if (!listener && others.length) listener = others.slice().sort((p, q) => Math.abs(xAt(p, start) - xAt(who, start)) - Math.abs(xAt(q, start) - xAt(who, start)))[0];

      // acts that belong to the line
      let actEnd = start;
      const acts = [...(b.acts || [])];
      const auto = autoGesture(b, text, rng(text + who));
      if (auto && !acts.length) acts.push({ who, act: auto, target: auto === 'point' ? listener : null });
      const busyUntil = {};
      for (const a of acts) {
        const at0 = a.act === 'exit' && a.who === who ? end : a.act === 'walk' || a.act === 'run' || a.act === 'hug' ? start - 0.1 : start + 0.15; // a speaker leaves after the line
        const e = scheduleAct(a, Math.max(at0, busyUntil[a.who] ?? 0)); busyUntil[a.who] = e; actEnd = Math.max(actEnd, e);
      }

      if (listener) {
        faceToward(who, listener, start - 0.25);
        look(who, start - 0.2, end, listener);
      } else look(who, start - 0.2, end, null);
      for (const o of others) {
        if (b.acts?.some((a) => a.who === o)) continue;
        faceToward(o, who, start + 0.1 + (hashStr(o) % 5) * 0.06);
        look(o, start, end + 0.3, who);
      }
      insertSorted(tracks[who].talks, { t0: start, t1: end, clip });
      emo(who, start - 0.3, end + 0.7, b.emotion, b.intensity || 0.6);
      const strong = (b.intensity || 0) >= 0.7;
      if (strong && ['surprised', 'scared', 'happy', 'sad', 'laugh'].includes(b.emotion)) for (const o of others) emo(o, start + 0.35, end + 0.5, b.emotion === 'laugh' ? 'happy' : b.emotion, 0.4);
      if (b.emotion === 'angry' && strong) for (const o of others) emo(o, start + 0.3, end + 0.4, 'scared', 0.35);
      if (listener && !acts.length && (hashStr(text) % 4 === 0)) insertSorted(tracks[listener].acts, { t0: end - 0.3, t1: end - 0.3 + ACTION_DUR.nod, type: 'nod' });

      movie.subs.push({ t0: start, t1: end, who, text, color: tracks[who].color });

      // camera
      const keep = who === lastSpeaker && D < 3 && lastShotKind !== 'act' && lastShotKind !== 'wide';
      if (!keep) {
        const dir = Math.sign((tracks[who].faces[tracks[who].faces.length - 1] || { dir: 1 }).dir);
        let kind;
        const emotional = strong && ['surprised', 'scared', 'angry', 'sad', 'laugh'].includes(b.emotion);
        if (others.length === 0) kind = 'single';
        else if (emotional) kind = 'close';
        else kind = ['two', 'single', 'two', 'over'][shotCount % 4];
        if (acts.some((a) => ['walk', 'run', 'hug', 'jump', 'dance', 'cheer', 'fall', 'give'].includes(a.act))) kind = 'two';
        shotCount++;
        let target;
        const travel = Math.abs(xAt(who, end) - xAt(who, start));
        if (travel > 120) kind = 'two';
        const onStage = (x) => clamp(x, 120, 1800);
        if (travel > 120) target = frame([xAt(who, start), xAt(who, end), ...(listener ? [xAt(listener, start)] : [])].map(onStage), 1.3);
        else if (kind === 'two' && listener) target = frame([xAt(who, start), xAt(listener, start), xAt(who, actEnd), xAt(listener, actEnd)], 1.45);
        else if (kind === 'over' && listener) target = frame([xAt(who, start), xAt(listener, start) * 0.55 + xAt(who, start) * 0.45], 1.75);
        else if (kind === 'close') target = frame([xAt(who, start)], 2.0, dir);
        else target = frame([xAt(who, start)], 1.6, dir);
        const cut = (kind === 'close' || kind === 'single' || kind === 'over') && (lastShotKind === 'single' || lastShotKind === 'close' || lastShotKind === 'over') && lastShotWho !== who;
        shot(start - (cut ? 0.12 : 0.35), target, cut ? 0 : 0.75, kind === 'close' ? { x: 0, y: 0, z: 0.03 } : { x: 0, y: 0, z: 0.01 });
        lastShotKind = kind; lastShotWho = who;
      }
      prevSpeaker = lastSpeaker !== who ? lastSpeaker : prevSpeaker;
      lastSpeaker = who;
      t = Math.max(end, actEnd - 0.2);
      settle(t - 0.4);
    }
    t = Math.max(t, ...cast.map((nm) => lastMoveEnd(tracks[nm]) + 0.3));
    t += 1.1;
    sc.t1 = t;
    movie.music.push({ t0: sc.t0, t1: sc.t1, mood });
  });

  // transitions between scenes
  movie.scenes.forEach((sc, i) => {
    const type = ['iris', 'fade', 'wipe'][i % 3];
    if (i < movie.scenes.length - 1) movie.transitions.push({ t: sc.t1, type, dur: 0.55, scene: i });
  });
  movie.endStart = t;
  movie.transitions.push({ t: t, type: 'fade', dur: 0.5, scene: movie.scenes.length - 1 });
  movie.transitions.unshift({ t: TITLE_DUR, type: 'iris', dur: 0.5, scene: -1 });
  movie.music.push({ t0: t, t1: t + END_DUR, mood: 'title' });
  movie.sfx.push({ t: t + 0.4, type: 'sparkle', gain: 0.5 });
  movie.duration = t + END_DUR;
  // pick a score: playful for family stories; for grown-up ones it follows the settings and moods
  const moods = movie.music.filter((m) => m.mood !== 'title').map((m) => m.mood);
  const heavy = moods.filter((m) => m === 'sad' || m === 'tense' || m === 'mystery').length;
  if (tone.tone === 'family') movie.musicStyle = 'playful';
  else if (tone.drama > tone.places.length / 2 || heavy > moods.length / 2 || tone.nostalgia >= 3) movie.musicStyle = 'cinematic';
  else if (tone.urban >= tone.nature) movie.musicStyle = moods.includes('romantic') || movie.scenes.some((s) => s.setting.time === 'night') ? 'jazz' : 'lofi';
  else movie.musicStyle = 'acoustic';
  movie.look = tone.tone === 'adult' ? 'cinematic' : 'storybook';

  // holding poses come from what each character is holding at each moment
  const sceneEnd = (si) => movie.scenes[si]?.t1 ?? movie.endStart;
  for (const p of Object.values(movie.props)) {
    p.segs.forEach((g, i) => {
      if (g.mode !== 'held' && g.mode !== 'kiteFly') return;
      const next = p.segs[i + 1];
      const t1 = Math.min(next ? next.t : Infinity, sceneEnd(g.scene));
      if (!tracks[g.who] || t1 <= g.t) return;
      const HANG = ['bag', 'suitcase', 'briefcase', 'toolbox'];
      let kind = g.mode === 'kiteFly' ? 'holdKite' : PROP_TYPES[p.type]?.grip === 'both' ? 'holdBoth' : (g.open || p.type === 'lantern' || p.type === 'candle') ? 'holdUp' : p.type === 'balloon' ? 'holdBalloon' : HANG.includes(p.type) ? 'holdHang' : 'holdOne';
      if (g.hand === 'F' && kind !== 'holdBoth') kind = kind === 'holdBalloon' || kind === 'holdUp' ? 'holdUpF' : kind === 'holdHang' ? 'holdHangF' : 'holdOneF';
      tracks[g.who].acts.push({ t0: g.t, t1, type: kind, hold: true });
    });
  }

  // turns that were planned before a falling/sitting/kneeling/pushing action was added wait until it is over
  for (const tr of Object.values(tracks)) {
    const locks = tr.acts.filter((x) => LOCKED.has(x.type) || x.type === 'propose' || x.type === 'kneel');
    for (const f of tr.faces) {
      const body = (x) => ['fall', 'sit', 'sleep', 'kneel', 'propose'].includes(x.type); // whole-body actions: no turn may still be in progress
      const l = locks.find((x) => (body(x) ? f.t > x.t0 - 0.33 : f.t > x.t0 + 0.05) && f.t < x.t1 - 0.05);
      if (l) f.t = l.t1;
    }
  }

  // keep every track sorted / bounded
  for (const tr of Object.values(tracks)) {
    tr.moves.sort((a, b) => a.t0 - b.t0);
    tr.faces.sort((a, b) => a.t - b.t);
    for (const k of ['acts', 'emos', 'talks', 'looks']) tr[k].sort((a, b) => a.t0 - b.t0);
  }
  movie.sfx.sort((a, b) => a.t - b.t);
  return movie;
}

function insertSorted(arr, item) {
  let i = arr.length;
  while (i > 0 && arr[i - 1].t0 > item.t0) i--;
  arr.splice(i, 0, item);
  return item;
}

/** Pick an expressive gesture from what the line says, so that characters act while they talk. */
function autoGesture(b, text, r) {
  const s = text.toLowerCase();
  if (/^(hi|hello|hey|hiya|howdy|good morning|goodbye|bye)\b/.test(s)) return 'wave';
  if (/^(yes|yeah|yep|okay|ok|sure|of course|right|alright)\b/.test(s)) return 'nod';
  if (/^(no|nope|never|nah)\b/.test(s) && b.emotion !== 'scared') return 'headshake';
  if (/\b(hmm+|i wonder|maybe|let me think|what if|i think)\b/.test(s)) return 'think';
  if (/\b(look|over there|up there|that one|there it is|see that)\b/.test(s)) return 'point';
  if (/\b(hooray|yay|we did it|woohoo|yippee|hurray|you did it)\b/.test(s)) return 'cheer';
  if (/\b(i don't know|who knows|whatever|i guess)\b/.test(s)) return 'shrug';
  if (/\b(thank you|thanks)\b/.test(s) && r() < 0.6) return 'bow';
  if (b.emotion === 'sad' && /\b(cry|crying|tears|sob\w*|miss\w*|gone|died|dead|lost|alone|never again|heartbroken)\b/.test(s) && r() < 0.6) return 'cry';
  if (b.emotion === 'sad' && r() < 0.35) return 'sigh';
  if (b.emotion === 'angry' && b.intensity > 0.85 && r() < 0.5) return 'stomp';
  if (b.emotion === 'happy' && b.intensity > 0.85 && /!/.test(s) && r() < 0.4) return 'jump';
  if (b.emotion === 'scared' && b.intensity > 0.8 && r() < 0.5) return 'tremble';
  if (/\?$/.test(s) && r() < 0.25) return 'shrug';
  return null;
}
