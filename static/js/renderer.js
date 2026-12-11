// Draws one frame of the movie at time t. Deterministic: same t, same picture.
import { clamp, lerp, easeOutBack, easeOut, noise1, rng, rgba, shade, smooth, TAU, hexToRgb } from './util.js';
import { drawCharacter, star, bodyPoints } from './characters.js';
import { drawProp, restHeight, PROP_TYPES } from './props.js';
import { poseAt } from './animate.js';
import { camAt, GROUND } from './timeline.js';
import { drawBackground, drawForeground } from './backgrounds.js';

export const FONT = '"Chalkboard SE", "Comic Sans MS", "Marker Felt", "Arial Rounded MT Bold", system-ui, sans-serif';
export const SERIF = '"Iowan Old Style", "Baskerville", "Palatino", "Georgia", serif';
const lookOf = (movie, opts) => (opts.look && opts.look !== 'auto' ? opts.look : movie.look || 'storybook');

export function renderFrame(ctx, W, H, t, movie, opts = {}) {
  const view = { W, H, s: H / 1080 };
  ctx.save();
  ctx.clearRect(0, 0, W, H);
  if (!movie) { ctx.fillStyle = '#1d1a2b'; ctx.fillRect(0, 0, W, H); ctx.restore(); return; }
  const cine = lookOf(movie, opts) === 'cinematic';
  view.cine = cine;
  if (t < movie.titleEnd) (cine ? drawTitleCine : drawTitle)(ctx, view, t, movie);
  else if (t >= movie.endStart) (cine ? drawEndCine : drawEnd)(ctx, view, t - movie.endStart, movie);
  else {
    const sc = movie.scenes.find((s) => t >= s.t0 && t < s.t1) || movie.scenes[movie.scenes.length - 1];
    let cam = camAt(movie.cams, t);
    // handheld drift + shakes
    cam = { x: cam.x + noise1(t * 0.4, 3) * 6, y: cam.y + noise1(t * 0.33, 9) * 4, z: cam.z };
    for (const sh of movie.shakes) if (t >= sh.t0 && t < sh.t1) { const k = 1 - (t - sh.t0) / (sh.t1 - sh.t0); cam.x += Math.sin(t * 71) * sh.amp * k; cam.y += Math.cos(t * 57) * sh.amp * k; }
    drawBackground(ctx, view, cam, sc, t);
    ctx.save();
    ctx.translate(W / 2, H / 2); ctx.scale(view.s * cam.z, view.s * cam.z); ctx.translate(-cam.x, -cam.y);
    const poses = sc.cast.map((n) => ({ n, tr: movie.tracks[n], ...poseAt(movie.tracks[n], t, movie) }));
    const byName = Object.fromEntries(poses.map((p) => [p.n, p]));
    const at = pointsCache(movie, t, byName);
    const sceneIdx = movie.scenes.indexOf(sc);
    const props = Object.values(movie.props || {}).map((p) => ({ p, s: propState(movie, p, t, sceneIdx, at) })).filter((x) => x.s);
    drawFeatures(ctx, sc);
    for (const x of props) if (x.s.layer === 'back') drawWorldProp(ctx, x.p, x.s, t, at);
    // draw characters by cast order with the talker in front of overlaps
    poses.sort((a, b) => (a.talking > 0.05) - (b.talking > 0.05));
    for (const p of poses) {
      const sit = p.tr.acts.find((a) => (a.type === 'sit' || a.type === 'sleep') && a.seat && t >= a.t0 && t < a.t1);
      if (sit) drawSeat(ctx, p.x, sit.seat, p.facing, p.tr.look.scale, smooth(Math.min((t - sit.t0) / 0.35, (sit.t1 - t) / 0.35, 1)));
    }
    for (const p of poses) {
      const items = heldItems(movie, p, props, t);
      ctx.save(); ctx.translate(p.x, GROUND);
      drawCharacter(ctx, p.tr.look, p.P, p.facing, t, items);
      ctx.restore();
    }
    for (const x of props) if (x.s.layer === 'front') drawWorldProp(ctx, x.p, x.s, t, at);
    for (const p of poses) drawEffects(ctx, p, t, at, byName, cine);
    ctx.restore();
    drawForeground(ctx, view, cam, sc, t);
  }
  if (cine) filmLook(ctx, view, t);
  if (opts.subtitles !== false) (cine ? drawSubsCine : drawSubs)(ctx, view, t, movie);
  drawTransitions(ctx, view, t, movie);
  if (cine) letterbox(ctx, view);
  ctx.restore();
}

// ------------------------------------------------------------------ effects
const CARTOONY = new Set(['exclaim', 'anger', 'sparkle', 'dizzy']);
function drawEffects(ctx, p, t, at, byName, cine) {
  const L = p.tr.look, S = L.scale;
  const hx = p.x + p.facing * 10, hy = GROUND + p.head.y;
  const R = L.headR * S;
  ctx.save();
  for (const f of new Set(p.fx)) {
    if (cine && CARTOONY.has(f)) continue; // grown-up films keep it subtle
    if (f === 'think') {
      const bx = hx + p.facing * R * 1.4, by = hy - R * 1.9;
      ctx.fillStyle = '#fff'; ctx.strokeStyle = '#26222e'; ctx.lineWidth = 4;
      for (const [dx, dy, r] of [[-0.5, 1.3, 0.1], [-0.25, 0.85, 0.16]]) { ctx.beginPath(); ctx.arc(bx + p.facing * dx * R, by + dy * R, r * R, 0, TAU); ctx.fill(); ctx.stroke(); }
      ctx.beginPath(); ctx.ellipse(bx + p.facing * R * 0.3, by, R * 0.75, R * 0.5, 0, 0, TAU); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#26222e'; ctx.font = `bold ${R * 0.6}px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      const dots = Math.floor((t * 3) % 4);
      ctx.fillText(dots === 3 ? '?' : '.'.repeat(dots + 1), bx + p.facing * R * 0.3, by);
    } else if (f === 'sleep') {
      ctx.fillStyle = '#ffffff'; ctx.strokeStyle = '#26222e'; ctx.lineWidth = 3; ctx.textAlign = 'center';
      for (let k = 0; k < 3; k++) { const ph = (t * 0.6 + k / 3) % 1; ctx.globalAlpha = Math.sin(ph * Math.PI); ctx.font = `bold ${R * (0.3 + ph * 0.4)}px ${FONT}`; const x = hx + p.facing * (R * 0.8 + ph * R * 0.8) + Math.sin(ph * 6) * 10, y = hy - R * 0.8 - ph * R * 1.6; ctx.strokeText('Z', x, y); ctx.fillText('Z', x, y); }
      ctx.globalAlpha = 1;
    } else if (f === 'notes') {
      ctx.fillStyle = '#26222e'; ctx.textAlign = 'center';
      for (let k = 0; k < 3; k++) { const ph = (t * 0.7 + k / 3) % 1; ctx.globalAlpha = Math.sin(ph * Math.PI); ctx.font = `bold ${R * 0.55}px ${FONT}`; ctx.fillStyle = ['#e0403a', '#3a86d6', '#9b59d0'][k]; ctx.fillText(k % 2 ? '♫' : '♪', hx + (k - 1) * R * 0.9 + Math.sin(ph * 7 + k) * 14, hy - R * 1.0 - ph * R * 1.4); }
      ctx.globalAlpha = 1;
    } else if (f === 'hearts') {
      for (let k = 0; k < 3; k++) { const ph = (t * 0.6 + k / 3) % 1; ctx.globalAlpha = Math.sin(ph * Math.PI); heart(ctx, hx + (k - 1) * R * 0.7 + Math.sin(ph * 6 + k) * 10, hy - R * 1.1 - ph * R * 1.3, R * 0.22 * (0.7 + ph * 0.5)); }
      ctx.globalAlpha = 1;
    } else if (f === 'sparkle') {
      ctx.fillStyle = '#ffe066';
      for (let k = 0; k < 5; k++) { const a = k * 1.3 + t * 0.8; const tw = Math.max(0, Math.sin(t * 6 + k * 2)); ctx.globalAlpha = tw; sparkle(ctx, hx + Math.cos(a) * R * 1.5, hy + Math.sin(a) * R * 1.2 - R * 0.3, R * 0.16 * (0.5 + tw)); }
      ctx.globalAlpha = 1;
    } else if (f === 'dizzy') {
      ctx.fillStyle = '#ffe066'; ctx.strokeStyle = '#26222e'; ctx.lineWidth = 2;
      for (let k = 0; k < 4; k++) { const a = t * 6 + (k * TAU) / 4; star(ctx, hx + Math.cos(a) * R * 1.1, hy - R * 0.6 + Math.sin(a) * R * 0.3, R * 0.16); }
    } else if (f === 'sweat') {
      const x = hx - p.facing * R * 0.85, y = hy - R * 0.5 + ((t * 0.8) % 1) * R * 0.3;
      ctx.fillStyle = '#9fdcff'; ctx.strokeStyle = '#26222e'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(x, y - R * 0.22); ctx.quadraticCurveTo(x + R * 0.14, y + R * 0.02, x, y + R * 0.1); ctx.quadraticCurveTo(x - R * 0.14, y + R * 0.02, x, y - R * 0.22); ctx.fill(); ctx.stroke();
    } else if (f === 'anger') {
      const x = hx + p.facing * R * 0.7, y = hy - R * 0.85, s = R * 0.22 * (1 + Math.sin(t * 10) * 0.12);
      ctx.strokeStyle = '#e0303a'; ctx.lineWidth = 6; ctx.lineCap = 'round';
      for (const [a, b] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) { ctx.beginPath(); ctx.moveTo(x + a * s * 0.3, y + b * s); ctx.quadraticCurveTo(x + a * s * 0.3, y + b * s * 0.3, x + a * s, y + b * s * 0.3); ctx.stroke(); }
    } else if (f === 'magic') {
      const a = p.tr.acts.find((x) => x.type === 'magic' && t >= x.t0 && t < x.t1);
      const B = at(p.n, t); if (!B) continue;
      const v = [B.handN[0] - B.elbowN[0], B.handN[1] - B.elbowN[1]], len = Math.hypot(v[0], v[1]) || 1;
      const tip = [B.handN[0] + (v[0] / len) * 75, B.handN[1] + (v[1] / len) * 75];
      const T = a?.target && byName[a.target] ? at(a.target, t)?.head : null;
      ctx.fillStyle = '#ffe066';
      for (let k = 0; k < 14; k++) {
        const ph = (t * 1.4 + k / 14) % 1;
        const x = T ? lerp(tip[0], T[0], ph) : tip[0] + Math.cos(k * 2.4) * ph * 120;
        const y = T ? lerp(tip[1], T[1], ph) - Math.sin(ph * Math.PI) * 80 : tip[1] + Math.sin(k * 2.4) * ph * 120;
        ctx.globalAlpha = Math.sin(ph * Math.PI); sparkle(ctx, x + Math.sin(k * 7 + t * 9) * 10, y + Math.cos(k * 5 + t * 8) * 10, 5 + (k % 3) * 2.5);
      }
      ctx.globalAlpha = 1;
    } else if (f === 'exclaim') {
      const k = 1;
      ctx.font = `bold ${R * 0.9 * k}px ${FONT}`; ctx.textAlign = 'center'; ctx.fillStyle = '#ffe066'; ctx.strokeStyle = '#26222e'; ctx.lineWidth = 6;
      ctx.strokeText('!', hx + p.facing * R * 0.9, hy - R * 1.15); ctx.fillText('!', hx + p.facing * R * 0.9, hy - R * 1.15);
    }
  }
  ctx.restore();
}
function heart(ctx, x, y, s) {
  ctx.fillStyle = '#ff5d7d'; ctx.strokeStyle = '#26222e'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(x, y + s * 0.9); ctx.bezierCurveTo(x - s * 1.6, y - s * 0.2, x - s * 0.7, y - s * 1.4, x, y - s * 0.5); ctx.bezierCurveTo(x + s * 0.7, y - s * 1.4, x + s * 1.6, y - s * 0.2, x, y + s * 0.9); ctx.fill(); ctx.stroke();
}
function sparkle(ctx, x, y, s) {
  ctx.beginPath(); ctx.moveTo(x, y - s * 2); ctx.quadraticCurveTo(x, y, x + s * 2, y); ctx.quadraticCurveTo(x, y, x, y + s * 2); ctx.quadraticCurveTo(x, y, x - s * 2, y); ctx.quadraticCurveTo(x, y, x, y - s * 2); ctx.fill();
}

// ------------------------------------------------------------------ subtitles
function wrap(ctx, text, maxW) {
  const words = text.split(' '); const lines = []; let cur = '';
  for (const w of words) { const test = cur ? cur + ' ' + w : w; if (ctx.measureText(test).width > maxW && cur) { lines.push(cur); cur = w; } else cur = test; }
  if (cur) lines.push(cur);
  return lines;
}
function drawSubs(ctx, view, t, movie) {
  const sub = movie.subs.find((s) => t >= s.t0 - 0.05 && t < s.t1 + 0.25);
  if (!sub) return;
  const { W, H, s } = view;
  const a = clamp(Math.min((t - sub.t0 + 0.05) / 0.15, (sub.t1 + 0.25 - t) / 0.2));
  const fs = 40 * s;
  ctx.save();
  ctx.globalAlpha = a;
  ctx.font = `${sub.narrator ? 'italic ' : ''}600 ${fs}px ${FONT}`;
  const lines = wrap(ctx, sub.text, W * 0.72);
  const lh = fs * 1.25, boxH = lines.length * lh + 26 * s, boxW = Math.max(...lines.map((l) => ctx.measureText(l).width)) + 60 * s;
  const y = H - boxH - 40 * s;
  ctx.fillStyle = 'rgba(15,12,30,0.66)';
  ctx.beginPath(); ctx.roundRect(W / 2 - boxW / 2, y, boxW, boxH, 18 * s); ctx.fill();
  if (sub.who) {
    ctx.font = `bold ${fs * 0.7}px ${FONT}`;
    const nw = ctx.measureText(sub.who).width + 30 * s;
    ctx.fillStyle = sub.color || '#e8524a';
    ctx.beginPath(); ctx.roundRect(W / 2 - boxW / 2 + 16 * s, y - fs * 0.55, nw, fs * 0.95, 12 * s); ctx.fill();
    ctx.lineWidth = 3 * s; ctx.strokeStyle = 'rgba(15,12,30,0.8)'; ctx.stroke();
    const [cr, cg, cb] = hexToRgb(sub.color || '#e8524a'); const light = 0.299 * cr + 0.587 * cg + 0.114 * cb > 170;
    ctx.fillStyle = light ? '#26222e' : '#fff'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.lineWidth = 4 * s; ctx.strokeStyle = light ? 'rgba(255,255,255,0.4)' : 'rgba(0,0,0,0.5)'; ctx.strokeText(sub.who, W / 2 - boxW / 2 + 31 * s, y - fs * 0.07); ctx.fillText(sub.who, W / 2 - boxW / 2 + 31 * s, y - fs * 0.07);
  }
  ctx.font = `${sub.narrator ? 'italic ' : ''}600 ${fs}px ${FONT}`;
  ctx.fillStyle = sub.narrator ? '#ffe9b0' : '#ffffff'; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
  lines.forEach((l, i) => ctx.fillText(l, W / 2, y + 16 * s + i * lh));
  ctx.restore();
}

// ------------------------------------------------------------------ transitions
function drawTransitions(ctx, view, t, movie) {
  const { W, H } = view;
  if (t < 0.5) { ctx.fillStyle = `rgba(0,0,0,${1 - t / 0.5})`; ctx.fillRect(0, 0, W, H); }
  for (const tr of movie.transitions) {
    const d = t - tr.t;
    if (Math.abs(d) >= tr.dur) continue;
    const k = 1 - Math.abs(d) / tr.dur; // 0 -> 1 (fully covered at tr.t)
    ctx.save(); ctx.fillStyle = '#0b0818';
    if (tr.type === 'fade') { ctx.globalAlpha = smooth(k); ctx.fillRect(0, 0, W, H); }
    else if (tr.type === 'iris') {
      const r = Math.hypot(W, H) * 0.55 * (1 - smooth(k));
      ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.arc(W / 2, H * 0.45, Math.max(0, r), 0, TAU, true); ctx.fill('evenodd');
      ctx.strokeStyle = '#ffe066'; ctx.lineWidth = 6 * view.s; if (r > 2) { ctx.beginPath(); ctx.arc(W / 2, H * 0.45, r, 0, TAU); ctx.stroke(); }
    } else if (tr.type === 'wipe') {
      const e = smooth(k);
      if (d < 0) ctx.fillRect(0, 0, W * e, H); else ctx.fillRect(W * (1 - e), 0, W * e, H);
    }
    ctx.restore();
  }
  const total = movie.duration;
  if (t > total - 0.6) { ctx.fillStyle = `rgba(0,0,0,${clamp((t - (total - 0.6)) / 0.6)})`; ctx.fillRect(0, 0, W, H); }
}

// ------------------------------------------------------------------ title & end cards
function cardBackground(ctx, view, t, c1, c2) {
  const { W, H } = view;
  const g = ctx.createLinearGradient(0, 0, W, H); g.addColorStop(0, c1); g.addColorStop(1, c2);
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  ctx.save(); ctx.translate(W / 2, H * 0.42); ctx.rotate(t * 0.15);
  ctx.fillStyle = 'rgba(255,255,255,0.09)';
  for (let i = 0; i < 16; i++) { ctx.rotate(TAU / 16); ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(W, -W * 0.1); ctx.lineTo(W, W * 0.1); ctx.fill(); }
  ctx.restore();
  const r = rng(7);
  for (let i = 0; i < 40; i++) {
    const x = r() * W, sp = 40 + r() * 80, y = ((r() * H + t * sp * view.s) % (H + 40)) - 20;
    ctx.save(); ctx.translate(x + Math.sin(t * 2 + i) * 20 * view.s, y); ctx.rotate(t * (1 + r()) + i);
    ctx.fillStyle = ['#ffe066', '#ff6b8b', '#6fe3ff', '#7dffb0', '#c47cff'][i % 5];
    ctx.fillRect(-6 * view.s, -3 * view.s, 12 * view.s, 6 * view.s); ctx.restore();
  }
}
function bouncyText(ctx, view, text, cx, cy, size, t, delay = 0) {
  ctx.save();
  ctx.font = `bold ${size}px ${FONT}`; ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
  const letters = [...text];
  const widths = letters.map((ch) => ctx.measureText(ch).width);
  let total = widths.reduce((a, b) => a + b, 0);
  let maxW = view.W * 0.9;
  let sc = total > maxW ? maxW / total : 1;
  ctx.translate(cx, cy); ctx.scale(sc, sc);
  let x = -total / 2;
  letters.forEach((ch, i) => {
    const k = easeOutBack(clamp((t - delay - i * 0.045) / 0.45));
    const wob = Math.sin(t * 3 + i * 0.6) * size * 0.04;
    ctx.save(); ctx.translate(x + widths[i] / 2, wob); ctx.scale(k, k); ctx.rotate(Math.sin(t * 2 + i) * 0.04);
    ctx.lineJoin = 'round'; ctx.lineWidth = size * 0.16; ctx.strokeStyle = '#26222e'; ctx.strokeText(ch, -widths[i] / 2, 0);
    ctx.fillStyle = ['#ffe066', '#ff8fab', '#7fe7ff', '#9dff9a', '#ffb366'][i % 5]; ctx.fillText(ch, -widths[i] / 2, 0);
    ctx.restore();
    x += widths[i];
  });
  ctx.restore();
}
function lineup(ctx, view, t, movie, wave = true) {
  const names = Object.keys(movie.tracks).slice(0, 6);
  if (!movie._cardTracks) {
    movie._cardTracks = {};
    for (const n of names) {
      const tr = movie.tracks[n];
      movie._cardTracks[n] = { ...tr, moves: [], faces: [{ t: 0, dir: 1 }], acts: [{ t0: 0.7 + names.indexOf(n) * 0.15, t1: 2.8 + names.indexOf(n) * 0.15, type: 'wave' }], emos: [{ t0: -1, t1: 999, emotion: 'happy', k: 0.9 }], talks: [], looks: [{ t0: -1, t1: 999, camera: true }] };
    }
  }
  const { W, H, s } = view;
  const n = names.length; if (!n) return;
  ctx.save(); ctx.translate(W / 2, H); ctx.scale(s * 0.75, s * 0.75);
  names.forEach((nm, i) => {
    const tr = movie._cardTracks[nm];
    const x = (i - (n - 1) / 2) * Math.min(300, 1800 / n);
    const rise = easeOutBack(clamp((t - 0.3 - i * 0.12) / 0.6));
    const p = poseAt(tr, t, null);
    p.P.lookX = 0; p.P.headTurn = 0;
    ctx.save(); ctx.translate(x, -40 + (1 - rise) * 500);
    drawCharacter(ctx, tr.look, p.P, i < n / 2 ? 1 : -1, t);
    ctx.restore();
  });
  ctx.restore();
}
function drawTitle(ctx, view, t, movie) {
  cardBackground(ctx, view, t, '#5b3cc4', '#ff6f91');
  lineup(ctx, view, t, movie);
  bouncyText(ctx, view, movie.title, view.W / 2, view.H * 0.3, 120 * view.s, t, 0.2);
}
function drawEnd(ctx, view, t, movie) {
  cardBackground(ctx, view, t + 10, '#1f6fd1', '#5be0b3');
  lineup(ctx, view, t, movie);
  bouncyText(ctx, view, 'The End', view.W / 2, view.H * 0.3, 150 * view.s, t, 0.1);
}


// ------------------------------------------------------------------ props
function pointsCache(movie, t, byName) {
  const memo = new Map();
  return (name, tt) => {
    const key = name + '@' + tt.toFixed(4);
    if (memo.has(key)) return memo.get(key);
    const tr = movie.tracks[name];
    if (!tr) return null;
    const ps = Math.abs(tt - t) < 1e-6 && byName[name] ? byName[name] : poseAt(tr, tt, movie);
    const b = bodyPoints(tr.look, ps.P, ps.facing, ps.x, GROUND);
    b.facing = ps.facing; b.x = ps.x;
    memo.set(key, b);
    return b;
  };
}
const balloonAt = (h, t) => [h[0] + Math.sin(t * 1.4) * 14, h[1] - 175 + Math.sin(t * 1.9) * 6];
const actsAt = (tr, t) => tr.acts.filter((a) => t >= a.t0 && t < a.t1);

function evalSeg(movie, p, g, t, at, prev) {
  const rest = GROUND - restHeight(p.type);
  switch (g.mode) {
    case 'held': {
      const B = at(g.who, t); if (!B) return null;
      const two = p.type === 'box' || p.type === 'gift';
      const hand = two ? B.both : g.hand === 'F' ? B.handF : B.handN;
      return { mode: 'held', who: g.who, open: g.open, hand: g.hand, grip: hand, pos: p.type === 'balloon' ? balloonAt(hand, t) : hand, layer: 'front' };
    }
    case 'ground': return { mode: 'ground', pos: [g.x, rest + (g.y || 0)], high: g.high, layer: 'back' };
    case 'flight': {
      // starts from wherever the object really was (one hand, both hands, the other hand...)
      const before = prev && prev.mode === 'held' ? evalSeg(movie, p, prev, g.t, at, null) : null;
      const A = before?.pos || at(g.from, g.t)?.handN || [960, 600];
      const B = g.to ? at(g.to, g.t1)?.handN || A : [g.x1, rest];
      const u = clamp((t - g.t) / (g.t1 - g.t));
      return { mode: 'flight', pos: [lerp(A[0], B[0], u), lerp(A[1], B[1], u) - g.h * 4 * u * (1 - u)], rot: u * 9, layer: 'front' };
    }
    case 'roll': {
      const u = clamp((t - g.t) / (g.t1 - g.t)), e = easeOut(u);
      const x = lerp(g.x0, g.x1, e), hop = g.hop ? Math.abs(Math.sin(u * Math.PI * 2.5)) * g.hop * (1 - u) : 0;
      return { mode: 'roll', pos: [x, rest - hop], rot: (x - g.x0) / 24, layer: 'back' };
    }
    case 'float': {
      // start exactly where the prop was when it was let go, so it never jumps
      const dt = Math.max(0, t - g.t), dir = Math.sign(at(g.from, g.t)?.facing || 1);
      let A = at(g.from, g.t)?.handN || [960, 500], rot0 = 0;
      const before = prev ? evalSeg(movie, p, prev, g.t, at, null) : null;
      if (before?.pos) { A = before.pos; rot0 = before.rot || 0; }
      if (p.type === 'kite') return { mode: 'float', pos: [A[0] + dir * (dt * 230 + 120 * smooth(dt / 1.2)) + Math.sin(dt * 2) * 40 * smooth(dt), A[1] - 140 * smooth(dt / 1.2) - dt * 60], rot: rot0 + Math.sin(dt * 3) * 0.5 * smooth(dt) + dt * 0.5 * dir, dangling: true, layer: 'front' };
      return { mode: 'float', pos: [A[0] + Math.sin(dt * 1.3) * 35 + dt * 30, A[1] - dt * 150], layer: 'front' };
    }
    case 'kiteFly': {
      const B = at(g.who, t); if (!B) return null;
      // the wind decides where the kite flies: fixed at launch, not flipped when the flyer turns around.
      // The kite trails the hand with inertia (averaged over the last second) instead of being rigidly attached.
      const k = smooth((t - g.t) / 1.4), f = Math.sign(at(g.who, g.t)?.facing || 1);
      let ax = 0, ay = 0, ws = 0;
      for (let i = 0; i < 6; i++) { const tt = Math.max(g.t, t - i * 0.18), w = Math.exp(-i * 0.45), h = at(g.who, +tt.toFixed(3))?.handN || B.handN; ax += h[0] * w; ay += h[1] * w; ws += w; }
      const anchor = [lerp(B.handN[0], ax / ws, k), lerp(B.handN[1], ay / ws, k)];
      return { mode: 'kiteFly', hand: B.handN, pos: [anchor[0] + f * 300 * k + Math.sin(t * 0.9) * 30 * k, anchor[1] - 450 * k + Math.sin(t * 1.3) * 18 * k], rot: Math.sin(t * 1.1) * 0.15 + f * 0.25 * k, layer: 'front' };
    }
    case 'dribble': {
      const B = at(g.who, t); if (!B) return null;
      const q = (((t - g.t0) / 0.5) % 1 + 1) % 1, sgl = 1 - Math.pow(Math.abs(2 * q - 1), 1.3);
      return { mode: 'dribble', pos: [B.handN[0], lerp(B.handN[1] + 22, GROUND - 24, sgl)], rot: t * 6, layer: 'front' };
    }
    case 'juggle': { const B = at(g.who, t); return B ? { mode: 'juggle', B, g, layer: 'front' } : null; }
    case 'rope': {
      const B = at(g.who, t); if (!B) return null;
      const q = (((t - g.t0) / 0.55) % 1 + 1) % 1;
      return { mode: 'rope', B, q, layer: Math.sin(TAU * q) > 0 ? 'back' : 'front' };
    }
    case 'pushed': { const B = at(g.who, t); return B ? { mode: 'pushed', pos: [B.x + (g.dir || Math.sign(B.facing || 1)) * g.off, rest], layer: 'back' } : null; }
    default: return null;
  }
}

function propState(movie, p, t, sceneIdx, at) {
  let i = -1;
  for (let k = 0; k < p.segs.length; k++) { if (p.segs[k].t <= t) i = k; else break; }
  if (i < 0) return null;
  const g = p.segs[i];
  if (g.scene !== sceneIdx) return null;
  const cur = evalSeg(movie, p, g, t, at, p.segs[i - 1]);
  if (!cur) return null;
  // grabs and hand-offs glide from the previous position instead of jumping
  const prev = p.segs[i - 1];
  if (prev && prev.scene === g.scene && t - g.t < 0.5 && cur.pos && !['flight', 'float', 'kiteFly'].includes(g.mode) && prev.mode !== 'flight') {
    const pv = evalSeg(movie, p, prev, t, at, p.segs[i - 2]);
    // the further it has to travel (e.g. from one hand to the other), the longer the glide
    const startGap = pv?.pos && evalSeg(movie, p, prev, g.t, at, p.segs[i - 2])?.pos;
    const cur0 = startGap && evalSeg(movie, p, g, g.t, at, prev)?.pos;
    const bt = cur0 ? clamp(Math.hypot(cur0[0] - startGap[0], cur0[1] - startGap[1]) / 380, 0.18, 0.45) : 0.18;
    if (pv?.pos && t - g.t < bt) { const k = smooth((t - g.t) / bt); cur.pos = [lerp(pv.pos[0], cur.pos[0], k), lerp(pv.pos[1], cur.pos[1], k)]; cur.blend = true; cur.layer = 'front'; }
  }
  return cur;
}

/** Props in a character's hands, drawn by the rig so the hand wraps around them. */
function heldItems(movie, pose, props, t) {
  const out = [];
  const acts = actsAt(pose.tr, t);
  const act = (type) => acts.find((a) => a.type === type);
  for (const { p, s } of props) {
    if (s.mode !== 'held' || s.who !== pose.n || s.blend || p.type === 'balloon') continue;
    const st = { t };
    let grip = PROP_TYPES[p.type]?.grip === 'both' ? 'both' : s.hand === 'F' ? 'F' : 'N';
    const rd = act('read'), sm = act('strum'), dr = act('drink'), mg = act('magic');
    if (p.type === 'book' && rd) { grip = 'both'; st.open = true; const u = (t - rd.t0) / (rd.t1 - rd.t0); st.flip = clamp((u - 0.45) / 0.15); }
    if (p.type === 'guitar' && sm) { grip = 'torso'; st.play = true; }
    const prog = (a) => (a ? clamp((t - a.t0) / (a.t1 - a.t0)) : 0);
    const bump = (u, a0, a1) => smooth(Math.min((u - a0) / 0.12, (a1 - u) / 0.12, 1));
    if (['cup', 'bottle', 'wineglass'].includes(p.type) && dr) { const u = prog(dr); st.tilt = -1.0 * smooth(Math.min(u / 0.25, (1 - u) / 0.25, 1)); }
    const tst = act('toast'), pr = act('pour'), ck = act('cook'), wt = act('water'), ph = act('photo'), ty = act('type'), wr = act('write'), cl = act('call'), tx = act('text'), pp = act('propose');
    if (tst && ['cup', 'bottle', 'wineglass'].includes(p.type)) st.tilt = -0.9 * bump(prog(tst), 0.62, 0.86);
    if (pr) st.tilt = 1.2 * bump(prog(pr), 0.25, 0.8);
    if (p.type === 'pot' && ck) { grip = 'both'; st.stir = true; }
    if (p.type === 'wateringcan' && wt) { st.tilt = 0.7; st.pour = true; }
    if (p.type === 'camera' && ph) { grip = 'both'; st.flash = prog(ph) > 0.48 && prog(ph) < 0.56; }
    if (p.type === 'laptop') { st.open = !!ty; st.typing = !!ty; }
    if (['newspaper', 'letter', 'map', 'clipboard'].includes(p.type) && (rd || wr)) { grip = 'both'; st.open = true; }
    if (p.type === 'phone') { st.on = !!(cl || tx); st.call = !!cl; }
    if (p.type === 'ringbox' && pp) st.open = prog(pp) > 0.45;
    if (p.type === 'umbrella') st.open = !!s.open;
    if (p.type === 'kite') st.small = true;
    if (p.type === 'wand' && mg) st.glow = true;
    const e = p.eats.find((x) => t >= x.t0);
    if (e) st.stage = clamp((t - e.t0) / (e.t1 - e.t0));
    out.push({ grip, st, drawFn: (ctx, st2) => drawProp(ctx, p.type, p.color, st2) });
  }
  return out;
}

function drawWorldProp(ctx, p, s, t, at) {
  if (s.mode === 'held' && !s.blend && p.type !== 'balloon') return; // drawn by the character
  ctx.save();
  if (s.mode === 'held' && p.type === 'balloon' || (s.mode === 'held' && s.blend)) {
    if (p.type === 'balloon') {
      const h = s.grip || s.pos, b = s.pos;
      ctx.strokeStyle = '#26222e'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(h[0], h[1]); ctx.quadraticCurveTo(h[0] + 10, (h[1] + b[1]) / 2, b[0], b[1] + 46); ctx.stroke();
      ctx.translate(b[0], b[1]); drawProp(ctx, p.type, p.color, { t, centered: true });
    } else { ctx.translate(s.pos[0], s.pos[1]); drawProp(ctx, p.type, p.color, { t, small: true }); }
    ctx.restore(); return;
  }
  if (s.mode === 'juggle') {
    const { B, g } = s, hs = [B.handF, B.handN];
    for (let i = 0; i < 3; i++) {
      const ph = (((t - g.t) * 1.6 + i / 3) % 1 + 1) % 1, half = ph < 0.5, u = (ph % 0.5) / 0.5;
      const A = half ? hs[0] : hs[1], C = half ? hs[1] : hs[0];
      const x = lerp(A[0], C[0], u), y = lerp(A[1], C[1], u) - 4 * u * (1 - u) * 190;
      ctx.beginPath(); ctx.arc(x, y - 10, 14, 0, TAU); ctx.lineWidth = 3; ctx.strokeStyle = '#26222e'; ctx.stroke(); ctx.fillStyle = ['#e0403a', '#3a86d6', '#f2c230'][i]; ctx.fill();
    }
    ctx.restore(); return;
  }
  if (s.mode === 'rope') {
    const { B, q } = s, a = B.handF, b = B.handN;
    const midY = B.hip[1] - Math.cos(TAU * q) * 230 + 40;
    const cx = (a[0] + b[0]) / 2, cy = 2 * midY - (a[1] + b[1]) / 2;
    ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.quadraticCurveTo(cx, cy, b[0], b[1]);
    ctx.strokeStyle = '#26222e'; ctx.lineWidth = 8; ctx.stroke(); ctx.strokeStyle = p.color; ctx.lineWidth = 4; ctx.stroke();
    ctx.restore(); return;
  }
  if (s.mode === 'kiteFly') {
    const h = s.hand, k = s.pos;
    ctx.strokeStyle = 'rgba(38,34,46,0.85)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(h[0], h[1]); ctx.quadraticCurveTo((h[0] + k[0]) / 2, (h[1] + k[1]) / 2 + 60, k[0], k[1] + 50); ctx.stroke();
  }
  if (s.mode === 'float' && p.type === 'kite') { const k = s.pos; ctx.strokeStyle = 'rgba(38,34,46,0.85)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(k[0], k[1] + 50); ctx.quadraticCurveTo(k[0] - 40 + Math.sin(t * 4) * 30, k[1] + 160, k[0] - 20 + Math.sin(t * 3) * 50, k[1] + 280); ctx.stroke(); }
  if (s.mode === 'float' && p.type === 'balloon') { ctx.strokeStyle = '#26222e'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(s.pos[0], s.pos[1] + 46); ctx.quadraticCurveTo(s.pos[0] + Math.sin(t * 3) * 14, s.pos[1] + 100, s.pos[0] - 4, s.pos[1] + 150); ctx.stroke(); }
  if (!s.pos) { ctx.restore(); return; }
  // ground shadow for things near the floor
  if (s.mode !== 'held') {
    const lift = Math.max(0, GROUND - s.pos[1]);
    ctx.fillStyle = `rgba(20,16,40,${0.18 / (1 + lift / 120)})`; ctx.beginPath(); ctx.ellipse(s.pos[0], GROUND + 2, 26 / (1 + lift / 300), 7, 0, 0, TAU); ctx.fill();
  }
  ctx.translate(s.pos[0], s.pos[1]);
  drawProp(ctx, p.type, p.color, { t, centered: true, spin: s.rot || 0, tilt: p.type === 'kite' ? s.rot : 0, open: p.type === 'umbrella' });
  ctx.restore();
}

/** Scene set pieces (e.g. the tree a kite is stuck in). They stay put whatever happens to the prop. */
function drawFeatures(ctx, sc) {
  for (const f of sc.features || []) {
    if (f.type !== 'tree') continue;
    const { x, y } = f;
    ctx.save();
    ctx.strokeStyle = '#26222e'; ctx.lineWidth = 5; ctx.fillStyle = '#8a5a3b';
    ctx.beginPath(); ctx.moveTo(x + 10, GROUND - 60); ctx.lineTo(x + 30, y + 40); ctx.lineTo(x + 70, y + 40); ctx.lineTo(x + 70, GROUND - 60); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.beginPath(); for (const [dx, dy, r] of [[50, -10, 120], [-60, 30, 90], [150, 40, 95], [40, -110, 95]]) { ctx.moveTo(x + dx + r, y + dy); ctx.arc(x + dx, y + dy, r, 0, TAU); }
    ctx.lineWidth = 8; ctx.stroke(); ctx.fillStyle = '#4caf50'; ctx.fill();
    ctx.fillStyle = '#5cbf4a'; ctx.beginPath(); ctx.arc(x + 10, y - 60, 40, 0, TAU); ctx.fill();
    ctx.restore();
  }
}
export { propState, pointsCache };


// ------------------------------------------------------------------ cinematic look
function letterbox(ctx, view) {
  const h = Math.round(view.H * 0.075);
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, view.W, h); ctx.fillRect(0, view.H - h, view.W, h);
}
function filmLook(ctx, view, t) {
  const { W, H } = view;
  ctx.save();
  // warm highlights / cool shadows grade
  ctx.globalCompositeOperation = 'soft-light';
  const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, 'rgba(255,190,130,0.22)'); g.addColorStop(1, 'rgba(40,70,110,0.22)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  ctx.globalCompositeOperation = 'source-over';
  // film grain (changes every frame at 24 fps, deterministic)
  const r = rng(Math.floor(t * 24) + 7);
  for (let i = 0; i < 260; i++) { ctx.fillStyle = r() < 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.06)'; const s = (1 + r() * 2) * view.s; ctx.fillRect(r() * W, r() * H, s, s); }
  ctx.restore();
}
function drawSubsCine(ctx, view, t, movie) {
  const sub = movie.subs.find((s) => t >= s.t0 - 0.05 && t < s.t1 + 0.25);
  if (!sub) return;
  const { W, H, s } = view;
  const a = clamp(Math.min((t - sub.t0 + 0.05) / 0.2, (sub.t1 + 0.25 - t) / 0.25));
  const fs = 36 * s, bottom = H - H * 0.075 - 26 * s;
  ctx.save(); ctx.globalAlpha = a;
  ctx.font = `${sub.narrator ? 'italic ' : ''}${fs}px ${SERIF}`;
  const lines = wrap(ctx, sub.text, W * 0.7);
  const lh = fs * 1.3;
  ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
  ctx.shadowColor = 'rgba(0,0,0,0.85)'; ctx.shadowBlur = 8 * s; ctx.shadowOffsetY = 2 * s;
  ctx.fillStyle = sub.narrator ? '#efe6d2' : '#ffffff';
  lines.forEach((l, i) => ctx.fillText(l, W / 2, bottom - (lines.length - 1 - i) * lh));
  if (sub.who) {
    ctx.font = `${fs * 0.55}px ${SERIF}`; ctx.fillStyle = '#d9c9a3';
    ctx.fillText(sub.who.toUpperCase().split('').join(' '), W / 2, bottom - lines.length * lh - fs * 0.05);
  }
  ctx.restore();
}
function sceneStill(ctx, view, movie, t, darken) {
  const sc = movie.scenes[0];
  if (!sc) { ctx.fillStyle = '#0b0a12'; ctx.fillRect(0, 0, view.W, view.H); return; }
  const cam = { x: 960 + Math.sin(t * 0.15) * 40, y: 540, z: 1.05 + t * 0.01 };
  drawBackground(ctx, view, cam, sc, t);
  ctx.fillStyle = `rgba(8,6,14,${darken})`; ctx.fillRect(0, 0, view.W, view.H);
  const v = ctx.createRadialGradient(view.W / 2, view.H / 2, view.H * 0.2, view.W / 2, view.H / 2, view.H);
  v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,0.75)'); ctx.fillStyle = v; ctx.fillRect(0, 0, view.W, view.H);
}
function spaced(ctx, text, x, y, spacing) {
  const chars = [...text]; const widths = chars.map((c) => ctx.measureText(c).width);
  const total = widths.reduce((a, b) => a + b, 0) + spacing * (chars.length - 1);
  let cx = x - total / 2;
  ctx.textAlign = 'left';
  chars.forEach((c, i) => { ctx.fillText(c, cx, y); cx += widths[i] + spacing; });
}
function drawTitleCine(ctx, view, t, movie) {
  const { W, H, s } = view;
  sceneStill(ctx, view, movie, t, 0.55);
  const a = smooth((t - 0.4) / 1.2), b = smooth((t - 1.3) / 1.0);
  ctx.save();
  ctx.fillStyle = `rgba(246,238,222,${a})`; ctx.textBaseline = 'middle';
  ctx.shadowColor = 'rgba(0,0,0,0.6)'; ctx.shadowBlur = 18 * s;
  let fs = 92 * s; ctx.font = `${fs}px ${SERIF}`;
  while (ctx.measureText(movie.title).width + movie.title.length * 6 * s > W * 0.85 && fs > 30 * s) { fs *= 0.92; ctx.font = `${fs}px ${SERIF}`; }
  spaced(ctx, movie.title, W / 2, H * 0.46 - (1 - a) * 10 * s, 6 * s * (1 + (1 - a)));
  ctx.shadowBlur = 0;
  ctx.strokeStyle = `rgba(217,201,163,${b})`; ctx.lineWidth = 1.5 * s; ctx.beginPath(); ctx.moveTo(W / 2 - 120 * s * b, H * 0.46 + fs * 0.62); ctx.lineTo(W / 2 + 120 * s * b, H * 0.46 + fs * 0.62); ctx.stroke();
  ctx.font = `italic ${26 * s}px ${SERIF}`; ctx.fillStyle = `rgba(217,201,163,${b})`;
  spaced(ctx, 'a short film', W / 2, H * 0.46 + fs * 0.62 + 34 * s, 3 * s);
  ctx.restore();
  // dust motes drifting in the light
  const r = rng(11);
  for (let i = 0; i < 40; i++) { const x = (r() * W + t * 12 * s * (0.5 + r())) % W, y = (r() * H - t * 6 * s * r() + H) % H; ctx.fillStyle = `rgba(255,240,210,${0.08 + 0.12 * Math.sin(t * 1.3 + i) ** 2})`; ctx.beginPath(); ctx.arc(x, y, (1 + r() * 2) * s, 0, TAU); ctx.fill(); }
}
function drawEndCine(ctx, view, t, movie) {
  const { W, H, s } = view;
  ctx.fillStyle = '#07060c'; ctx.fillRect(0, 0, W, H);
  const a = smooth((t - 0.3) / 1.0), b = smooth((t - 1.2) / 1.0);
  ctx.save(); ctx.textBaseline = 'middle';
  ctx.fillStyle = `rgba(246,238,222,${a})`; ctx.font = `${64 * s}px ${SERIF}`;
  spaced(ctx, 'The End', W / 2, H * 0.4, 5 * s);
  const cast = Object.keys(movie.tracks);
  if (cast.length) {
    ctx.fillStyle = `rgba(217,201,163,${b})`; ctx.font = `italic ${24 * s}px ${SERIF}`;
    spaced(ctx, 'starring', W / 2, H * 0.53, 2 * s);
    ctx.fillStyle = `rgba(246,238,222,${b})`; ctx.font = `${30 * s}px ${SERIF}`;
    const line = cast.slice(0, 6).join('   ·   ');
    spaced(ctx, line, W / 2, H * 0.6, 2 * s);
  }
  ctx.restore();
}


/** A chair or bench under a seated character, in the style of the place. */
function drawSeat(ctx, x, place, facing, S, k) {
  if (k <= 0.01) return;
  const OLc = '#26222e', back = -Math.sign(facing || 1);
  const seatY = GROUND - 60 * S, w = 70 * S;
  ctx.save(); ctx.globalAlpha = k; ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.strokeStyle = OLc; ctx.lineWidth = 4;
  const box = (x0, y0, ww, hh, c, r = 4) => { ctx.beginPath(); ctx.roundRect(x0, y0, ww, hh, r); ctx.fillStyle = c; ctx.fill(); ctx.stroke(); };
  if (place === 'station' || place === 'street' || place === 'city' || place === 'rooftop') { // bench
    box(x - 120 * S, seatY, 240 * S, 12 * S, '#8a5a3b');
    box(x - 120 * S, seatY - 46 * S, 240 * S, 10 * S, '#8a5a3b'); box(x - 120 * S, seatY - 26 * S, 240 * S, 10 * S, '#8a5a3b');
    for (const dx of [-95, 95]) { box(x + dx * S - 5 * S, seatY - 50 * S, 10 * S, 50 * S + 60 * S, '#3b3b48', 2); }
  } else if (place === 'office') { // office chair on wheels
    box(x + back * 30 * S - 8 * S, seatY - 95 * S, 16 * S, 95 * S, '#2f3440', 4);
    box(x + back * 30 * S - 30 * S, seatY - 120 * S, 60 * S, 70 * S, '#3a4252', 14);
    box(x - w, seatY - 4 * S, w * 2, 18 * S, '#3a4252', 8);
    box(x - 5 * S, seatY + 14 * S, 10 * S, 30 * S, '#2f3440', 2);
    ctx.beginPath(); ctx.moveTo(x - 50 * S, GROUND - 8 * S); ctx.lineTo(x + 50 * S, GROUND - 8 * S); ctx.lineWidth = 8 * S; ctx.stroke();
    for (const dx of [-50, 0, 50]) { ctx.beginPath(); ctx.arc(x + dx * S, GROUND - 4 * S, 6 * S, 0, TAU); ctx.fillStyle = '#1d1d24'; ctx.fill(); }
  } else if (place === 'cafe') { // bistro chair
    ctx.lineWidth = 5 * S;
    ctx.beginPath(); ctx.moveTo(x + back * 45 * S, seatY); ctx.quadraticCurveTo(x + back * 60 * S, seatY - 60 * S, x + back * 40 * S, seatY - 110 * S); ctx.stroke();
    ctx.lineWidth = 4;
    box(x - w * 0.8, seatY - 2 * S, w * 1.6, 12 * S, '#6b4630', 6);
    ctx.lineWidth = 5 * S; for (const dx of [-40, 40]) { ctx.beginPath(); ctx.moveTo(x + dx * S, seatY + 10 * S); ctx.lineTo(x + dx * 1.2 * S, GROUND); ctx.stroke(); }
  } else { // wooden chair
    box(x + back * 52 * S - 7 * S, seatY - 110 * S, 14 * S, 110 * S + 60 * S, '#8a5a3b', 3);
    box(x + back * 40 * S - 26 * S, seatY - 104 * S, 52 * S, 12 * S, '#a06a45', 3); box(x + back * 40 * S - 26 * S, seatY - 70 * S, 52 * S, 10 * S, '#a06a45', 3);
    box(x - w, seatY - 2 * S, w * 2, 14 * S, '#a06a45', 4);
    for (const dx of [-60, 60]) box(x + dx * S - 6 * S, seatY + 12 * S, 12 * S, 48 * S, '#8a5a3b', 2);
  }
  ctx.restore();
}
