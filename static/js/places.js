// Detailed everyday settings (interiors and exteriors) drawn procedurally. Used by backgrounds.js.
// Everything is deterministic in (t, seed). World units: screen is 1920x1080 at zoom 1, characters stand
// on y = GROUND, the floor starts at GT = GROUND - 75. Every layer tiles horizontally via cells().
import { rng, mix, shade, rgba, noise1, clamp, lerp, smooth } from './util.js';
import { GROUND } from './timeline.js';

const OL = '#26222e';
const GT = GROUND - 75;
const FONT = '"Chalkboard SE", "Comic Sans MS", "Marker Felt", "Arial Rounded MT Bold", system-ui, sans-serif';
const SANS = '"Avenir Next", "Helvetica Neue", Helvetica, Arial, sans-serif';
const TAU = Math.PI * 2;

let ctx = null, E = null; // current context and scene environment (set by drawPlace)

// ------------------------------------------------------------------ framework
function layer(p, fn) {
  const { view, cam } = E;
  const zl = 1 + (cam.z - 1) * p;
  const cx = 960 + (cam.x - 960) * p, cy = 540 + (cam.y - 540) * p;
  ctx.save();
  ctx.translate(view.W / 2, view.H / 2);
  ctx.scale(view.s * zl, view.s * zl);
  ctx.translate(-cx, -cy);
  const hw = view.W / 2 / (view.s * zl), hh = view.H / 2 / (view.s * zl);
  fn({ x0: cx - hw, x1: cx + hw, y0: cy - hh, y1: cy + hh, cx, cy, zl });
  ctx.restore();
}
/** A layer whose contents are scaled by k about (960, GT): rooms are drawn at k < 1 so furniture matches the characters. */
function room(p, k, fn) {
  layer(p, (R) => {
    ctx.translate(960, GT); ctx.scale(k, k); ctx.translate(-960, -GT);
    const f = (v, c) => c + (v - c) / k;
    E.k = k;
    fn({ x0: f(R.x0, 960), x1: f(R.x1, 960), y0: f(R.y0, GT), y1: f(R.y1, GT), cx: f(R.cx, 960), cy: f(R.cy, GT), zl: R.zl * k });
    E.k = 1;
  });
}
/** Calls fn(i, x) for every cell of width `size` (shifted by `off`) that may be visible. */
function cells(R, size, fn, off = 0) {
  const a = Math.floor((R.x0 - off) / size) - 1, b = Math.floor((R.x1 - off) / size) + 1;
  for (let i = a; i <= b; i++) fn(i, i * size + off);
}
/** Room-space y that lands at world y (as seen at zoom 1) inside a room() layer scaled by E.k. */
const TOP = (y) => GT - (GT - y) / (E.k || 1);
const H = (i, k = 0) => rng((E.seed * 31 + i * 977 + k * 7919) >>> 0);

// ------------------------------------------------------------------ primitives
function rect(x, y, w, h, f) { ctx.fillStyle = f; ctx.fillRect(x, y, w, h); }
function box(x, y, w, h, f, lw = 4, r = 0) {
  ctx.beginPath(); if (r) ctx.roundRect(x, y, w, h, r); else ctx.rect(x, y, w, h);
  if (f) { ctx.fillStyle = f; ctx.fill(); }
  if (lw) { ctx.lineWidth = lw; ctx.strokeStyle = OL; ctx.lineJoin = 'round'; ctx.stroke(); }
}
function circle(x, y, r, f, lw = 0) {
  ctx.beginPath(); ctx.arc(x, y, Math.max(0.1, r), 0, TAU);
  if (f) { ctx.fillStyle = f; ctx.fill(); }
  if (lw) { ctx.lineWidth = lw; ctx.strokeStyle = OL; ctx.stroke(); }
}
function ell(x, y, rx, ry, f, lw = 0, rot = 0) {
  ctx.beginPath(); ctx.ellipse(x, y, Math.max(0.1, rx), Math.max(0.1, ry), rot, 0, TAU);
  if (f) { ctx.fillStyle = f; ctx.fill(); }
  if (lw) { ctx.lineWidth = lw; ctx.strokeStyle = OL; ctx.stroke(); }
}
function poly(pts, f, lw = 0, close = true) {
  ctx.beginPath(); ctx.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
  if (close) ctx.closePath();
  if (f) { ctx.fillStyle = f; ctx.fill(); }
  if (lw) { ctx.lineWidth = lw; ctx.strokeStyle = OL; ctx.lineJoin = 'round'; ctx.stroke(); }
}
function seg(x1, y1, x2, y2, col = OL, lw = 4) { ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); }
function glow(x, y, r, col, a) {
  if (!(a > 0.003) || !(r > 1)) return;
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, rgba(col, Math.min(1, a))); g.addColorStop(0.45, rgba(col, Math.min(1, a) * 0.45)); g.addColorStop(1, rgba(col, 0));
  ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2);
}
/** Downward light cone from a lamp: top width w0 at y, bottom width w1 at y + h. */
function cone(x, y, w0, w1, h, col, a) {
  if (!(a > 0.003)) return;
  const g = ctx.createLinearGradient(0, y, 0, y + h);
  g.addColorStop(0, rgba(col, a)); g.addColorStop(1, rgba(col, 0));
  ctx.fillStyle = g; poly([x - w0 / 2, y, x + w0 / 2, y, x + w1 / 2, y + h, x - w1 / 2, y + h], g);
}
function txt(s, x, y, size, col, align = 'center', font = FONT, weight = 'bold') {
  ctx.font = `${weight} ${size}px ${font}`; ctx.textAlign = align; ctx.textBaseline = 'middle'; ctx.fillStyle = col; ctx.fillText(s, x, y);
}
function cloud(x, y, s, color, shadow) {
  ctx.fillStyle = color; ctx.beginPath();
  for (const [dx, dy, r] of [[-60, 10, 38], [-20, -14, 50], [30, -6, 44], [70, 12, 32], [0, 18, 40]]) { ctx.moveTo(x + dx * s + r * s, y + dy * s); ctx.arc(x + dx * s, y + dy * s, r * s, 0, TAU); }
  ctx.fill();
  if (shadow) { ctx.fillStyle = shadow; ctx.beginPath(); ctx.ellipse(x + 5 * s, y + 34 * s, 95 * s, 12 * s, 0, 0, TAU); ctx.fill(); }
}
/** Wispy rising steam. */
function steam(x, y, s, t, a = 0.5, n = 3) {
  ctx.save(); ctx.lineCap = 'round';
  for (let k = 0; k < n; k++) {
    const ph = ((t * 0.55 + k / n) % 1);
    const yy = y - ph * 90 * s, alpha = a * Math.sin(ph * Math.PI);
    ctx.strokeStyle = `rgba(255,255,255,${alpha.toFixed(3)})`; ctx.lineWidth = (6 + ph * 6) * s;
    const dx = (k - (n - 1) / 2) * 14 * s;
    ctx.beginPath(); ctx.moveTo(x + dx, yy);
    ctx.bezierCurveTo(x + dx + 12 * s * Math.sin(t * 2 + k), yy - 14 * s, x + dx - 12 * s * Math.sin(t * 2.3 + k), yy - 26 * s, x + dx + 4 * s * Math.sin(t + k), yy - 40 * s);
    ctx.stroke();
  }
  ctx.restore();
}
function plantPot(x, y, s, potCol, leafCol, t, kind = 0) {
  // kind 0: leafy, 1: tall (fiddle leaf), 2: trailing herbs
  const T = E.T;
  if (kind === 1) {
    seg(x, y - 60 * s, x + 2 * s, y - 300 * s, T('#6b4a33'), 6 * s);
    for (let k = 0; k < 11; k++) {
      const yy = y - 110 * s - k * 19 * s, side = k % 2 ? 1 : -1, sw = Math.sin(t * 1.1 + k) * 0.04;
      ctx.save(); ctx.translate(x + side * 4 * s, yy); ctx.rotate(side * (0.9 - k * 0.04) + sw);
      ell(0, -30 * s, 18 * s, 32 * s, T(k % 3 ? leafCol : shade(leafCol, 0.15)), 3); ctx.restore();
    }
  } else {
    const n = kind === 2 ? 9 : 7;
    for (let k = 0; k < n; k++) {
      const a = -Math.PI / 2 + (k - (n - 1) / 2) * (kind === 2 ? 0.38 : 0.3) + Math.sin(t * 1.3 + k) * 0.03;
      ctx.save(); ctx.translate(x, y - 58 * s); ctx.rotate(a);
      ell(42 * s, 0, 42 * s, 11 * s, T(k % 2 ? leafCol : shade(leafCol, 0.14)), 3); ctx.restore();
    }
  }
  poly([x - 36 * s, y - 66 * s, x + 36 * s, y - 66 * s, x + 28 * s, y, x - 28 * s, y], T(potCol), 4);
  rect(x - 38 * s, y - 70 * s, 76 * s, 14 * s, T(shade(potCol, -0.1))); box(x - 38 * s, y - 70 * s, 76 * s, 14 * s, null, 3);
}

// ------------------------------------------------------------------ environment
function env(view, cam, sc, t, P) {
  const S = sc.setting, time = S.time || 'day';
  const night = time === 'night', sunset = time === 'sunset', morning = time === 'morning';
  const rain = S.weather === 'rain', snow = S.weather === 'snow', wind = S.weather === 'wind';
  const interior = !!PLACES[S.place]?.interior;
  // interiors are lit by lamps at night, so they get a gentler grade than the outdoor palette
  const IT = (c) => {
    let o = night ? mix(c, '#3a2f50', 0.24) : sunset ? mix(c, '#ff9a5e', 0.1) : morning ? mix(c, '#fff0d6', 0.05) : c;
    if (rain && !night) o = mix(o, '#6d7686', 0.1);
    return o;
  };
  return {
    view, cam, t, seed: sc.seed >>> 0, S, P, time, night, sunset, morning, day: time === 'day', rain, snow, wind, interior,
    T: interior ? IT : P.T, OT: P.T,
    lamp: night ? 1 : sunset ? 0.55 : rain ? 0.35 : 0, // how strongly interior lamps read
  };
}

// ------------------------------------------------------------------ windows
function skyFill(x, y, w, h) {
  const g = ctx.createLinearGradient(0, y, 0, y + h);
  const sky = E.P.sky; sky.forEach((c, k) => g.addColorStop(k / (sky.length - 1), c));
  ctx.fillStyle = g; ctx.fillRect(x, y, w, h);
}
function celestial(x, y, w, h, key) {
  const r = rng(E.seed * 7 + key);
  if (E.night) {
    for (let k = 0; k < 16; k++) { const tw = 0.45 + 0.55 * Math.sin(E.t * (1 + r() * 2) + k * 1.7); ctx.fillStyle = `rgba(255,252,230,${(0.3 + 0.6 * tw).toFixed(3)})`; ctx.fillRect(x + r() * w, y + r() * h * 0.55, 2.5, 2.5); }
    const mx = x + w * 0.72, my = y + h * 0.2, mr = Math.min(w, h) * 0.08 + 6;
    glow(mx, my, mr * 4, '#fff6d6', 0.18); circle(mx, my, mr, '#fff6d6'); circle(mx - mr * 0.3, my - mr * 0.15, mr * 0.22, '#ebe2c0'); circle(mx + mr * 0.3, my + mr * 0.3, mr * 0.15, '#ebe2c0');
  } else if (!E.rain) {
    if (E.sunset) { const sx = x + w * 0.3, sy = y + h * 0.72; glow(sx, sy, w * 0.5, '#ffb070', 0.5); circle(sx, sy, w * 0.09 + 8, '#ffc46e'); }
    else if (E.morning) { const sx = x + w * 0.22, sy = y + h * 0.55; glow(sx, sy, w * 0.45, '#fff0b0', 0.45); circle(sx, sy, w * 0.06 + 6, '#fff3c4'); }
    else { const sx = x + w * 0.82, sy = y + h * 0.14; glow(sx, sy, w * 0.3, '#fff6c0', 0.4); circle(sx, sy, w * 0.05 + 6, '#fff3a8'); }
  }
}
function windowClouds(x, y, w, h, key, s = 0.45) {
  if (E.night && !E.rain) return;
  const cc = E.rain ? '#9aa1ad' : E.night ? '#3a4682' : E.sunset ? '#ffc8a8' : '#ffffff';
  const sh = E.rain ? '#808897' : E.sunset ? '#e8a08e' : '#dbeaf7';
  const drift = E.t * (E.wind ? 30 : 8);
  for (let k = 0; k < 2; k++) {
    const r = rng(E.seed + key * 3 + k);
    const span = w + 160 * s * 2;
    const cx = x - 120 * s + ((r() * span + drift * (0.7 + k * 0.5)) % span);
    cloud(cx, y + h * (0.18 + k * 0.2 + r() * 0.1), s * (0.7 + r() * 0.5), cc, sh);
  }
}
function windowWeather(x, y, w, h, key) {
  const t = E.t;
  if (E.rain) {
    ctx.strokeStyle = 'rgba(220,230,255,0.45)'; ctx.lineWidth = 2;
    ctx.beginPath();
    for (let k = 0; k < Math.ceil(w * h / 2500); k++) { const r = rng(key * 13 + k); const px = x + r() * w, py = y + ((r() * h + t * 700) % h); ctx.moveTo(px, py); ctx.lineTo(px - 4, py + 16); }
    ctx.stroke();
    ctx.fillStyle = 'rgba(230,240,255,0.5)';
    for (let k = 0; k < Math.ceil(w * h / 6000); k++) { const r = rng(key * 17 + k); const px = x + r() * w, py = y + ((r() * h + t * (8 + r() * 25)) % h); ctx.beginPath(); ctx.ellipse(px, py, 2.5, 3.5, 0, 0, TAU); ctx.fill(); }
  } else if (E.snow) {
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    for (let k = 0; k < Math.ceil(w * h / 2500); k++) { const r = rng(key * 19 + k); const px = x + ((r() * w + Math.sin(t + k) * 12) % w + w) % w, py = y + ((r() * h + t * (30 + r() * 30)) % h); ctx.beginPath(); ctx.arc(px, py, 2 + r() * 2.5, 0, TAU); ctx.fill(); }
  }
}
function glassShine(x, y, w, h) {
  ctx.fillStyle = E.night ? 'rgba(255,255,255,0.04)' : 'rgba(255,255,255,0.13)';
  const k = Math.min(w, h);
  poly([x + w * 0.15, y + h, x + w * 0.15 + k * 0.25, y + h, x + w * 0.6 + k * 0.25, y, x + w * 0.6, y], ctx.fillStyle);
  poly([x + w * 0.52, y + h, x + w * 0.52 + k * 0.08, y + h, x + w * 0.97 + k * 0.08, y, x + w * 0.97, y], ctx.fillStyle);
}
// --- views seen through windows (drawn in window coordinates; bottom of the view is y + h)
function viewTrees(x, y, w, h, key) {
  const r = rng(E.seed * 11 + key), T = E.OT, base = y + h;
  const haze = (c) => mix(T(c), E.P.sky[E.P.sky.length - 1], 0.35);
  ctx.fillStyle = haze('#7fae6e'); ctx.beginPath(); ctx.moveTo(x, base);
  for (let k = 0; k <= 12; k++) ctx.lineTo(x + (w * k) / 12, base - h * 0.32 - Math.sin(k * 0.9 + key) * h * 0.06);
  ctx.lineTo(x + w, base); ctx.fill();
  if (r() < 0.6) { // neighbour roof
    const hx = x + w * (0.15 + r() * 0.5), hw = w * 0.35;
    rect(hx, base - h * 0.42, hw, h * 0.3, haze(r.pick(['#e8d6b8', '#d9c3c3', '#cdd6e0'])));
    poly([hx - 10, base - h * 0.42, hx + hw / 2, base - h * 0.6, hx + hw + 10, base - h * 0.42], haze('#9a5a4a'));
    rect(hx + hw * 0.2, base - h * 0.34, hw * 0.18, h * 0.1, E.night ? '#ffd98a' : haze('#9fc2dc'));
  }
  for (let k = 0; k < 4; k++) {
    const tx = x + r() * w, ty = base - h * (0.18 + r() * 0.12), tr = h * (0.12 + r() * 0.08);
    const leaf = haze(r.pick(['#5f9e50', '#4f8e48', '#76ad5c']));
    const sw = Math.sin(E.t * (E.wind ? 2.5 : 1) + k) * (E.wind ? 4 : 1.2);
    rect(tx - 3, ty, 6, base - ty, haze('#7a5a40'));
    circle(tx + sw, ty - tr * 0.6, tr, leaf); circle(tx - tr * 0.6 + sw, ty - tr * 0.2, tr * 0.7, leaf); circle(tx + tr * 0.6 + sw, ty - tr * 0.25, tr * 0.7, shade(leaf, 0.06));
  }
  rect(x, base - h * 0.1, w, h * 0.1, haze('#6fa85a'));
}
function viewCity(x, y, w, h, key, near = true) {
  const r = rng(E.seed * 13 + key), T = E.OT, base = y + h;
  const haze = (c, k) => mix(T(c), E.P.sky[E.P.sky.length - 1], k);
  let bx = x - 20;
  while (bx < x + w) { const bw = w * (0.12 + r() * 0.12), bh = h * (0.35 + r() * 0.45); rect(bx, base - bh, bw, bh, haze('#8a93ad', 0.5)); if (E.night) { ctx.fillStyle = 'rgba(255,225,150,0.7)'; for (let wy = base - bh + 8; wy < base - 6; wy += 12) for (let wx = bx + 5; wx < bx + bw - 6; wx += 10) if (r() < 0.3) ctx.fillRect(wx, wy, 4, 6); } bx += bw + 4; }
  if (!near) return;
  bx = x - 30;
  while (bx < x + w) {
    const bw = w * (0.2 + r() * 0.2), bh = h * (0.2 + r() * 0.35), c = haze(r.pick(['#b9a088', '#a7b3c2', '#c9b59a', '#9aa7a0']), 0.2);
    rect(bx, base - bh, bw, bh, c); rect(bx - 3, base - bh - 6, bw + 6, 8, shade(c, -0.15));
    for (let wy = base - bh + 12; wy < base - 10; wy += 22) for (let wx = bx + 8; wx < bx + bw - 14; wx += 18) {
      const on = E.night && rng(key * 101 + Math.floor(wx) * 7 + Math.floor(wy))() < 0.55;
      rect(wx, wy, 10, 13, on ? '#ffd98a' : shade(c, -0.25));
    }
    bx += bw + 6;
  }
}
function viewStreet(x, y, w, h, key) {
  const T = E.OT, base = y + h, r = rng(E.seed * 17 + key);
  // buildings across the street
  let bx = x - 40;
  while (bx < x + w) {
    const bw = 160 + r() * 80, c = T(r.pick(['#c98e6b', '#d6b98f', '#a9b6c4', '#b7a3b9', '#9fb59c']));
    rect(bx, y - 10, bw, h, c);
    for (let wy = y + 20; wy < base - h * 0.42; wy += 60) for (let wx = bx + 18; wx < bx + bw - 30; wx += 46) rect(wx, wy, 26, 36, E.night ? (rng(Math.floor(wx) + Math.floor(wy) * 3 + key)() < 0.5 ? '#ffd98a' : '#3b3f5e') : shade(c, -0.3));
    const sy = base - h * 0.36; // shop at street level
    rect(bx + 10, sy, bw - 20, h * 0.26, E.night ? '#ffcf86' : T('#5a6a7a'));
    poly([bx + 4, sy, bx + bw - 4, sy, bx + bw - 12, sy - 18, bx + 12, sy - 18], T(r.pick(['#b5483d', '#3d6c8e', '#3f7d5a', '#c79a3a'])));
    seg(bx, y - 10, bx, base, shade(c, -0.25), 3);
    bx += bw;
  }
  rect(x, base - h * 0.1, w, h * 0.1, T('#8d8d96'));
  rect(x, base - h * 0.06, w, h * 0.06, T('#5a5a64'));
  // passing cars
  for (let k = 0; k < 2; k++) {
    const dir = k ? -1 : 1, sp = 160 + k * 60, per = w + 400;
    const ph = ((E.t * sp + rng(E.seed + key + k)() * per) % per);
    const cx = dir > 0 ? x - 200 + ph : x + w + 200 - ph, cy = base - h * 0.04 - k * h * 0.03;
    const col = T(['#c24b3f', '#3f6fae', '#e3b93a', '#5c6b70'][(Math.floor((E.t * sp + rng(E.seed + key + k)() * per) / per) + k) % 4]);
    box(cx - 70, cy - 34, 140, 26, col, 3, 8); box(cx - 40, cy - 52, 78, 22, shade(col, 0.1), 3, 8);
    rect(cx - 34, cy - 48, 30, 15, E.night ? '#3b3f5e' : '#bfe0f2'); rect(cx + 2, cy - 48, 30, 15, E.night ? '#3b3f5e' : '#bfe0f2');
    circle(cx - 42, cy - 6, 11, '#2b2b33'); circle(cx + 42, cy - 6, 11, '#2b2b33');
    if (E.night) glow(cx + dir * 72, cy - 22, 50, '#fff0b0', 0.45);
  }
}
/**
 * A window with its view, weather and glass. opts: view ('trees' | 'city' | 'street' | 'skyline'), frame color,
 * cols/rows mullions, arch (rounded top), blinds (0..1 fraction lowered), sill.
 */
function windowAt(x, y, w, h, opts = {}) {
  const key = Math.round(x * 0.37 + y);
  const frame = E.T(opts.frame || '#f4efe6'), fw = opts.fw ?? 14;
  ctx.save();
  ctx.beginPath();
  if (opts.arch) { ctx.moveTo(x, y + h); ctx.lineTo(x, y + w / 2); ctx.arc(x + w / 2, y + w / 2, w / 2, Math.PI, 0); ctx.lineTo(x + w, y + h); ctx.closePath(); }
  else ctx.rect(x, y, w, h);
  ctx.clip();
  skyFill(x, y, w, h);
  celestial(x, y, w, h, key);
  windowClouds(x, y, w, h, key, Math.min(w, h) / 600);
  const v = opts.view || 'trees';
  if (v === 'trees') viewTrees(x, y, w, h, key);
  else if (v === 'city') viewCity(x, y, w, h, key);
  else if (v === 'skyline') viewCity(x, y, w, h, key, false);
  else if (v === 'street') viewStreet(x, y, w, h, key);
  windowWeather(x, y, w, h, key);
  if (E.night) { ctx.fillStyle = 'rgba(10,14,40,0.18)'; ctx.fillRect(x, y, w, h); }
  glassShine(x, y, w, h);
  if (opts.blinds) { // venetian blinds lowered over the top part
    const bh = h * opts.blinds, sc = E.T(opts.blindCol || '#ece8df');
    for (let yy = y; yy < y + bh; yy += 16) { rect(x, yy, w, 11, sc); rect(x, yy + 9, w, 2, shade(sc, -0.15)); }
    rect(x, y + bh - 4, w, 10, shade(sc, -0.08));
    seg(x + w * 0.25, y, x + w * 0.25, y + bh, rgba('#8a8070', 0.6), 1.5); seg(x + w * 0.75, y, x + w * 0.75, y + bh, rgba('#8a8070', 0.6), 1.5);
  }
  ctx.restore();
  // frame and mullions
  ctx.lineJoin = 'round';
  const cols = opts.cols ?? 2, rows = opts.rows ?? 2;
  ctx.fillStyle = frame;
  for (let c = 1; c < cols; c++) { const mx = x + (w * c) / cols - fw / 4; ctx.fillRect(mx, y, fw / 2, h); }
  for (let rr = 1; rr < rows; rr++) { const my = y + (h * rr) / rows - fw / 4; ctx.fillRect(x, my, w, fw / 2); }
  ctx.lineWidth = fw; ctx.strokeStyle = frame;
  ctx.beginPath();
  if (opts.arch) { ctx.moveTo(x, y + h); ctx.lineTo(x, y + w / 2); ctx.arc(x + w / 2, y + w / 2, w / 2, Math.PI, 0); ctx.lineTo(x + w, y + h); ctx.closePath(); }
  else ctx.rect(x, y, w, h);
  ctx.stroke();
  ctx.lineWidth = 3; ctx.strokeStyle = OL;
  ctx.beginPath();
  if (opts.arch) { ctx.moveTo(x - fw / 2, y + h + fw / 2); ctx.lineTo(x - fw / 2, y + w / 2); ctx.arc(x + w / 2, y + w / 2, w / 2 + fw / 2, Math.PI, 0); ctx.lineTo(x + w + fw / 2, y + h + fw / 2); ctx.closePath(); }
  else ctx.rect(x - fw / 2, y - fw / 2, w + fw, h + fw);
  ctx.stroke();
  if (opts.sill !== false) { box(x - fw - 14, y + h + fw / 2 - 2, w + fw * 2 + 28, 16, shade(frame, -0.04), 3, 3); rect(x - fw - 10, y + h + fw / 2 + 14, w + fw * 2 + 20, 6, rgba('#000000', 0.08)); }
}

// ------------------------------------------------------------------ room shell helpers
function wallFill(R, col, top = -1200, bottom = GT + 60) { rect(R.x0 - 40, top, R.x1 - R.x0 + 80, bottom - top, col); }
/** Ceiling band with a crown molding at y = yc. */
function ceiling(R, col, yc = 40) {
  yc = TOP(yc);
  rect(R.x0 - 40, -1200, R.x1 - R.x0 + 80, 1200 + yc, col);
  rect(R.x0 - 40, yc - 4, R.x1 - R.x0 + 80, 18, shade(col, -0.06));
  seg(R.x0 - 40, yc + 14, R.x1 + 40, yc + 14, rgba(OL, 0.5), 3);
}
function baseboard(R, col, h = 26) { rect(R.x0 - 40, GT - h - 6, R.x1 - R.x0 + 80, h + 70, col); seg(R.x0 - 40, GT - h - 6, R.x1 + 40, GT - h - 6, rgba(OL, 0.6), 3); }
/** Darkens the top of an interior wall (light falloff) and adds night ambience. */
function ambience(R) {
  // only the upper part of the wall gets the falloff gradient (full-screen gradients are costly)
  const a = E.night ? 0.32 : E.sunset ? 0.14 : 0.08;
  const y1 = R.y0 + (GT - R.y0) * 0.55;
  const g = ctx.createLinearGradient(0, R.y0, 0, y1);
  g.addColorStop(0, `rgba(20,14,40,${a})`); g.addColorStop(1, 'rgba(20,14,40,0)');
  ctx.fillStyle = g; ctx.fillRect(R.x0 - 40, R.y0 - 10, R.x1 - R.x0 + 80, y1 - R.y0 + 10);
}
/** Plank floor with optional perspective; the near edge is the bottom of the screen. */
function woodFloor(R, col, plank = 34) {
  const c = E.T(col);
  const g = ctx.createLinearGradient(0, GT, 0, GT + 500); g.addColorStop(0, shade(c, -0.1)); g.addColorStop(1, shade(c, 0.06));
  ctx.fillStyle = g; ctx.fillRect(R.x0 - 40, GT, R.x1 - R.x0 + 80, 1400);
  ctx.strokeStyle = shade(c, -0.28); ctx.lineWidth = 2.5;
  ctx.beginPath();
  let y = GT, k = 0, ph = plank * 0.7;
  while (y < Math.max(R.y1, GT + 300) + 10) {
    ctx.moveTo(R.x0 - 40, y); ctx.lineTo(R.x1 + 40, y);
    const len = 240 + k * 40, a = Math.floor((R.x0 - 300) / len), b = Math.floor((R.x1 + 300) / len);
    for (let i = a; i <= b; i++) { const sx = i * len + ((k * 97) % len); ctx.moveTo(sx, y); ctx.lineTo(sx, y + ph); }
    y += ph; ph *= 1.12; k++;
  }
  ctx.stroke();
  // grain tint variation
  cells(R, 260, (i, x) => { const r = H(i, 3); ctx.fillStyle = rgba(r() < 0.5 ? '#ffffff' : '#000000', 0.035); ctx.fillRect(x, GT + r() * 140, 200, 18 + r() * 20); });
  seg(R.x0 - 40, GT, R.x1 + 40, GT, OL, 4);
}
/** Perspective tile floor; columns converge toward the camera centre. */
function tileFloor(R, c1, c2, size = 110, rows = 6) {
  const a = E.T(c1), b = E.T(c2), vp = R.cx;
  rect(R.x0 - 40, GT, R.x1 - R.x0 + 80, 1400, a);
  let y = GT, h = size * 0.28;
  const n = Math.ceil((R.x1 - R.x0 + 600) / size) + 2, i0 = Math.floor((R.x0 - 300 - vp) / size);
  for (let r = 0; r < rows + 6 && y < R.y1 + 20; r++) {
    const k0 = 1 + (y - GT) / 240, k1 = 1 + (y + h - GT) / 240;
    ctx.fillStyle = b; ctx.beginPath();
    for (let j = 0; j < n; j++) {
      const i = i0 + j; if (((i + r) & 1) === 0) continue;
      const xa = vp + i * size, xb = xa + size;
      ctx.moveTo(vp + (xa - vp) * k0, y); ctx.lineTo(vp + (xb - vp) * k0, y); ctx.lineTo(vp + (xb - vp) * k1, y + h); ctx.lineTo(vp + (xa - vp) * k1, y + h); ctx.closePath();
    }
    ctx.fill();
    y += h; h *= 1.25;
  }
  const g = ctx.createLinearGradient(0, GT, 0, GT + 400); g.addColorStop(0, 'rgba(20,14,40,0.12)'); g.addColorStop(1, 'rgba(255,255,255,0.06)');
  ctx.fillStyle = g; ctx.fillRect(R.x0 - 40, GT, R.x1 - R.x0 + 80, 1400);
  seg(R.x0 - 40, GT, R.x1 + 40, GT, OL, 4);
}
/** Light falling on the floor from a window (day) at world x..x+w. */
function floorLight(x, w, strength = 1) {
  if (E.night) return;
  const col = E.sunset ? '#ffb070' : E.morning ? '#ffe9b8' : '#fff8e0';
  const a = (E.rain ? 0.05 : E.sunset ? 0.2 : 0.14) * strength, sk = E.sunset ? 160 : E.morning ? 120 : 60;
  const g = ctx.createLinearGradient(0, GT, 0, GT + 260); g.addColorStop(0, rgba(col, a)); g.addColorStop(1, rgba(col, 0));
  poly([x, GT, x + w, GT, x + w + sk + w * 0.3, GT + 260, x + sk - w * 0.1, GT + 260], g);
}
/** Warm pool of lamp light on the floor. */
function floorPool(x, rx, a, col = '#ffd48a') {
  if (!(a > 0)) return;
  ctx.save(); ctx.translate(x, GT + 60); ctx.scale(1, 0.22); glow(0, 0, rx, col, a); ctx.restore();
}

function wallClock(cx, cy, rr, face = '#fdfaf2') {
  const t = E.t;
  circle(cx, cy, rr, E.T(face), 5);
  for (let k = 0; k < 12; k++) { const a = (k / 12) * TAU; seg(cx + Math.cos(a) * rr * 0.77, cy + Math.sin(a) * rr * 0.77, cx + Math.cos(a) * rr * 0.89, cy + Math.sin(a) * rr * 0.89, OL, k % 3 ? 2 : 3.5); }
  const hr = -1.2 + t * 0.004, mn = 0.5 + t * 0.05, sc = (Math.floor(t) / 60) * TAU - Math.PI / 2;
  seg(cx, cy, cx + Math.cos(hr) * rr * 0.5, cy + Math.sin(hr) * rr * 0.5, OL, 4);
  seg(cx, cy, cx + Math.cos(mn) * rr * 0.72, cy + Math.sin(mn) * rr * 0.72, OL, 3);
  seg(cx, cy, cx + Math.cos(sc) * rr * 0.75, cy + Math.sin(sc) * rr * 0.75, E.T('#d0443a'), 1.5);
  circle(cx, cy, 3.5, OL);
}
/** A framed picture: abstract landscape, botanical or a photo. */
function frame(x, y, w, h, r, fc = '#c99a5b') {
  const T = E.T;
  box(x, y, w, h, T(fc), 4, 2);
  const m = Math.min(w, h) * 0.12;
  const ix = x + m, iy = y + m, iw = w - 2 * m, ih = h - 2 * m;
  const kind = Math.floor(r() * 4);
  rect(ix, iy, iw, ih, T(kind === 2 ? '#f4efe4' : r.pick(['#a9cfe0', '#f2d3b0', '#cfe0c8', '#e8d0d8'])));
  if (kind === 0) { poly([ix, iy + ih, ix + iw * 0.35, iy + ih * 0.45, ix + iw * 0.6, iy + ih * 0.75, ix + iw * 0.8, iy + ih * 0.5, ix + iw, iy + ih], T(r.pick(['#5f8f6a', '#7a6aa0', '#c46a4a']))); circle(ix + iw * 0.75, iy + ih * 0.28, ih * 0.12, T('#f6e7a0')); }
  else if (kind === 1) { for (let k = 0; k < 3; k++) rect(ix + iw * (0.12 + k * 0.3), iy + ih * (0.2 + (k % 2) * 0.2), iw * 0.22, ih * 0.55, T(['#d0643a', '#3f6f8f', '#e0b43a'][k])); }
  else if (kind === 2) { seg(ix + iw / 2, iy + ih * 0.9, ix + iw / 2, iy + ih * 0.25, T('#4f7f52'), 3); for (let k = 0; k < 4; k++) ell(ix + iw / 2 + (k % 2 ? 1 : -1) * iw * 0.14, iy + ih * (0.35 + k * 0.13), iw * 0.14, ih * 0.06, T('#6a9f62'), 0, (k % 2 ? -0.5 : 0.5)); }
  else { circle(ix + iw * 0.38, iy + ih * 0.45, ih * 0.18, T('#c98a6a')); circle(ix + iw * 0.64, iy + ih * 0.5, ih * 0.15, T('#8a5a40')); rect(ix, iy + ih * 0.7, iw, ih * 0.3, T('#7a9fbf')); }
  rect(x + 4, y + h, w - 4, 6, rgba('#000000', 0.08));
}

// ================================================================== KITCHEN
function kitchen() {
  const { t, T } = E, r0 = H(1);
  const wallC = T(r0.pick(['#f1e4cc', '#dfe8dc', '#efdcd0', '#e2e5ec']));
  const cab = r0.pick(['#6f8f80', '#f1ebdf', '#41607d', '#c48f5f', '#8a9a6a']);
  const top = r0.pick(['#ece7df', '#c8915e', '#4a4a52']);
  const M = 2500, OFF = 10;
  room(0.92, 0.8, (R) => {
    wallFill(R, wallC); ceiling(R, T('#f7f3ec'), 20);
    // tiled backsplash band
    const by0 = GT - 470, by1 = GT - 205, tc = T('#f6f3ec'), grout = T('#d5cec2');
    rect(R.x0 - 40, by0, R.x1 - R.x0 + 80, by1 - by0, tc);
    ctx.strokeStyle = grout; ctx.lineWidth = 2; ctx.beginPath();
    for (let y = by0, k = 0; y < by1; y += 34, k++) { ctx.moveTo(R.x0 - 40, y); ctx.lineTo(R.x1 + 40, y); const o = (k % 2) * 34; for (let x = Math.floor(R.x0 / 68) * 68 - 68 + o; x < R.x1 + 68; x += 68) { ctx.moveTo(x, y); ctx.lineTo(x, Math.min(by1, y + 34)); } }
    ctx.stroke();
    cells(R, M, (i, x) => kitchenModule(i, x, cab, top), OFF);
    ambience(R);
  });
  layer(1, (R) => tileFloor(R, r0.pick(['#e6dfd2', '#dcd6cb']), r0.pick(['#c9bda9', '#bdb3a5', '#cdb9a2']), 120));
  room(1, 0.8, (R) => cells(R, M, (i, x) => { floorLight(x + 790, 320); floorPool(x + 1480, 380, E.lamp * 0.22); floorPool(x + 520, 420, E.lamp * 0.18); }, OFF));
}
function kitchenModule(i, x, cabC, topC) {
  const { t, T } = E, r = H(i, 11);
  const cab = T(cabC), cabD = shade(cab, -0.12), top = T(topC), steel = T('#c9ccd2'), steelD = T('#9a9ea8');
  // ---- fridge
  const fx = x + 40, fw = 220, fy = GT - 440;
  box(fx, fy, fw, 450, steel, 4, 10);
  rect(fx + fw - 26, fy + 6, 20, 438, rgba('#000000', 0.06));
  seg(fx + 2, fy + 150, fx + fw - 2, fy + 150, OL, 3);
  box(fx + 18, fy + 60, 10, 70, steelD, 3, 4); box(fx + 18, fy + 170, 10, 120, steelD, 3, 4);
  // magnets, a child's drawing, a photo, a note
  box(fx + 70, fy + 190, 70, 56, T('#ffffff'), 2); ctx.strokeStyle = T('#e0603a'); ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(fx + 92, fy + 214, 10, 0, TAU); ctx.stroke(); seg(fx + 120, fy + 236, fx + 120, fy + 206, T('#3a86d6'), 3); seg(fx + 80, fy + 238, fx + 132, fy + 238, T('#43a05c'), 3);
  circle(fx + 105, fy + 190, 6, T('#e0403a'), 2);
  box(fx + 150, fy + 230, 46, 58, T('#f4f0e6'), 2); rect(fx + 155, fy + 236, 36, 34, T('#8fb5d6')); circle(fx + 173, fy + 230, 5, T('#f2b632'), 2);
  box(fx + 60, fy + 40, 54, 54, T('#fff3a8'), 2); for (let k = 0; k < 3; k++) seg(fx + 68, fy + 56 + k * 12, fx + 104 - k * 6, fy + 56 + k * 12, rgba('#5a5a70', 0.6), 2);
  circle(fx + 87, fy + 40, 5, T('#3a86d6'), 2);
  // ---- upper cabinets
  const uy = GT - 720, uh = 250;
  const upper = (ux, uw, glass) => {
    box(ux, uy, uw, uh, cab, 4, 4);
    const n = Math.max(1, Math.round(uw / 120)), dw = uw / n;
    for (let k = 0; k < n; k++) {
      const dx = ux + k * dw;
      box(dx + 8, uy + 8, dw - 16, uh - 16, cabD, 2.5, 3);
      if (glass && k % 2 === 0) { rect(dx + 18, uy + 18, dw - 36, uh - 36, T('#d8e4e6')); seg(dx + 18, uy + uh / 2, dx + dw - 18, uy + uh / 2, cabD, 4); for (let p = 0; p < 3; p++) { ell(dx + 30 + p * (dw - 60) / 2, uy + uh / 2 - 14, 10, 14, T('#ffffff'), 1.5); ell(dx + 32 + p * (dw - 60) / 2, uy + uh - 34, 9, 12, T(p % 2 ? '#e8c46a' : '#9fc7d8'), 1.5); } }
      box(dx + (k % 2 ? 16 : dw - 24), uy + uh - 40, 8, 26, steelD, 2, 3);
    }
    rect(ux, uy + uh, uw, 8, shade(cab, -0.25));
    if (E.lamp > 0) cone(ux + uw / 2, uy + uh + 8, uw - 10, uw + 60, 240, '#ffd890', 0.45 * E.lamp);
  };
  upper(x + 270, 480, true); upper(x + 1160, 180, false); upper(x + 1640, 230, false);
  // things kept on top of the cabinets
  box(x + 300, uy - 50, 90, 50, T('#b08a5a'), 3, 6); for (let k = 0; k < 5; k++) seg(x + 304 + k * 20, uy - 46, x + 304 + k * 20, uy - 4, rgba(OL, 0.3), 2);
  plantPot(x + 690, uy, 0.55, '#e8e0d0', '#4f9e4a', t + i, 2);
  box(x + 1180, uy - 70, 60, 70, T('#c9ccd2'), 3, 8); box(x + 1250, uy - 44, 70, 44, T('#d0443a'), 3, 10);
  // ---- window above the sink
  windowAt(x + 790, GT - 640, 320, 340, { view: r() < 0.5 ? 'trees' : 'city', cols: 2, rows: 1, frame: '#f7f3ea' });
  // valance
  const vc = T(r.pick(['#d9805e', '#6f97b8', '#c9a64a', '#8fae7a']));
  ctx.beginPath(); ctx.moveTo(x + 770, GT - 660); ctx.lineTo(x + 1130, GT - 660); ctx.lineTo(x + 1130, GT - 590);
  for (let k = 0; k <= 6; k++) ctx.quadraticCurveTo(x + 1130 - k * 60 + 30, GT - 570 + Math.sin(t * 1.2 + k) * 2, x + 1130 - (k + 1) * 60, GT - 590);
  ctx.closePath(); ctx.fillStyle = vc; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = OL; ctx.stroke();
  for (let k = 0; k < 6; k++) seg(x + 800 + k * 60, GT - 655, x + 800 + k * 60, GT - 598, rgba('#ffffff', 0.35), 3);
  // herbs on the sill
  for (let k = 0; k < 3; k++) { const px = x + 850 + k * 100; plantPot(px, GT - 284, 0.42, ['#c46a43', '#e8e0d0', '#5f7f9a'][k], ['#4f9e4a', '#6aae55', '#3f8f52'][k], t + k, 2); }
  // ---- lower cabinets and counter
  const ly = GT - 190;
  const lower = (lx, lw) => {
    box(lx, ly, lw, 190 + 30, cab, 4, 2);
    const n = Math.max(1, Math.round(lw / 110)), dw = lw / n;
    for (let k = 0; k < n; k++) { const dx = lx + k * dw; box(dx + 7, ly + 10, dw - 14, 34, cabD, 2.5, 3); box(dx + 7, ly + 52, dw - 14, 124, cabD, 2.5, 3); box(dx + dw / 2 - 14, ly + 22, 28, 7, steelD, 2, 3); box(dx + (k % 2 ? 14 : dw - 22), ly + 62, 7, 30, steelD, 2, 3); }
    rect(lx, GT - 16, lw, 40, shade(cab, -0.35));
  };
  lower(x + 262, 1100); lower(x + 1600, 290);
  box(x + 252, GT - 214, 1120, 26, top, 4, 4); box(x + 1590, GT - 214, 310, 26, top, 4, 4);
  rect(x + 256, GT - 192, 1112, 4, rgba('#000000', 0.12));
  // sink + faucet
  rect(x + 880, GT - 212, 170, 10, T('#8f939c')); seg(x + 880, GT - 212, x + 1050, GT - 212, OL, 3);
  ctx.strokeStyle = OL; ctx.lineWidth = 12; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(x + 965, GT - 214); ctx.lineTo(x + 965, GT - 290); ctx.quadraticCurveTo(x + 965, GT - 320, x + 995, GT - 320); ctx.quadraticCurveTo(x + 1020, GT - 320, x + 1020, GT - 296); ctx.stroke();
  ctx.strokeStyle = steel; ctx.lineWidth = 6; ctx.stroke(); ctx.lineCap = 'butt';
  box(x + 940, GT - 236, 14, 22, steel, 2, 3);
  // dish rack with plates
  box(x + 1068, GT - 250, 110, 36, T('#dfe3e8'), 2.5, 4);
  for (let k = 0; k < 4; k++) ell(x + 1090 + k * 22, GT - 270, 8, 34, T(k % 2 ? '#ffffff' : '#e9eef2'), 2);
  // fruit bowl, knife block, toaster, canisters
  const bx = x + 520;
  for (const [dx, dy, rr, c] of [[-34, -18, 20, '#e0403a'], [0, -22, 21, '#f08a2c'], [34, -16, 19, '#8bc34a'], [-16, -40, 18, '#e8c13a'], [18, -42, 18, '#c0392b']]) circle(bx + dx, GT - 214 + dy, rr, T(c), 2.5);
  ctx.strokeStyle = OL; ctx.lineWidth = 3; ctx.fillStyle = T('#f2c230'); ctx.beginPath(); ctx.moveTo(bx - 40, GT - 262); ctx.quadraticCurveTo(bx, GT - 292, bx + 44, GT - 268); ctx.quadraticCurveTo(bx, GT - 276, bx - 40, GT - 252); ctx.closePath(); ctx.fill(); ctx.stroke();
  poly([bx - 62, GT - 236, bx + 62, GT - 236, bx + 46, GT - 212, bx - 46, GT - 212], T('#e9e1d2'), 3);
  rect(bx - 56, GT - 230, 112, 5, T('#5f8fb0'));
  poly([x + 330, GT - 214, x + 390, GT - 214, x + 398, GT - 290, x + 338, GT - 290], T('#7a5236'), 3);
  for (let k = 0; k < 4; k++) { seg(x + 346 + k * 12, GT - 292, x + 342 + k * 13, GT - 330 + k * 5, OL, 5); seg(x + 346 + k * 12, GT - 292, x + 342 + k * 13, GT - 328 + k * 5, T('#2e2e36'), 3); }
  box(x + 640, GT - 278, 110, 64, T(r.pick(['#d9d9de', '#e06a4a', '#f1e9da'])), 3, 16); rect(x + 662, GT - 284, 26, 8, OL); rect(x + 702, GT - 284, 26, 8, OL); box(x + 750, GT - 252, 14, 10, T('#555'), 2, 2);
  for (let k = 0; k < 3; k++) { const cx = x + 1190 + k * 52; box(cx, GT - 270 + k * 8, 44, 56 - k * 8, T('#f2ede3'), 3, 6); box(cx - 2, GT - 280 + k * 8, 48, 12, T('#b0805a'), 2, 3); }
  // utensil rail
  seg(x + 1180, GT - 420, x + 1350, GT - 420, OL, 7); seg(x + 1180, GT - 420, x + 1350, GT - 420, steel, 3);
  const tools = ['ladle', 'whisk', 'spatula', 'spoon'];
  tools.forEach((k, j) => {
    const ux = x + 1205 + j * 42, sw = Math.sin(t * 0.8 + j) * 0.03;
    ctx.save(); ctx.translate(ux, GT - 420); ctx.rotate(sw);
    seg(0, 0, 0, 90, OL, 7); seg(0, 0, 0, 90, k === 'spatula' ? T('#2b2b33') : steel, 3.5);
    if (k === 'ladle') ell(0, 104, 16, 14, steel, 3);
    else if (k === 'whisk') { ctx.strokeStyle = OL; ctx.lineWidth = 2.5; for (let q = -2; q <= 2; q++) { ctx.beginPath(); ctx.moveTo(0, 86); ctx.quadraticCurveTo(q * 9, 110, 0, 126); ctx.stroke(); } }
    else if (k === 'spatula') box(-11, 88, 22, 36, T('#2b2b33'), 2.5, 4);
    else ell(0, 100, 9, 15, T('#b07a4a'), 2.5);
    ctx.restore();
  });
  // ---- stove + hood
  const sx = x + 1372, sw = 218;
  box(sx, GT - 214, sw, 240, steel, 4, 4);
  rect(sx + 4, GT - 210, sw - 8, 34, T('#2e3038'));
  for (let k = 0; k < 4; k++) circle(sx + 34 + k * 50, GT - 193, 9, T('#d9dce2'), 2.5);
  box(sx + 20, GT - 160, sw - 40, 130, T('#3a3d46'), 3, 6);
  rect(sx + 36, GT - 146, sw - 72, 80, E.lamp > 0.5 ? T('#7a5a3a') : T('#22242b'));
  box(sx + 30, GT - 178, sw - 60, 10, steelD, 2, 4);
  if (E.lamp > 0.5) glow(sx + sw / 2, GT - 106, 90, '#ffb060', 0.25);
  // pot with steam, pan
  const px = x + 1430;
  box(px - 50, GT - 300, 100, 86, T(r.pick(['#d0443a', '#3d6f9e', '#5a5f66'])), 4, 8);
  box(px - 58, GT - 308, 116, 14, shade(T('#5a5f66'), 0.1), 3, 6); box(px - 10, GT - 322, 20, 14, OL, 0, 4);
  seg(px - 50, GT - 278, px - 70, GT - 278, OL, 6); seg(px + 50, GT - 278, px + 70, GT - 278, OL, 6);
  steam(px, GT - 322, 1.2, t, 0.75, 3);
  ell(x + 1530, GT - 220, 46, 8, T('#2e3038'), 3); seg(x + 1576, GT - 222, x + 1620, GT - 232, OL, 7);
  // hood
  poly([sx - 10, GT - 470, sx + sw + 10, GT - 470, sx + sw - 30, GT - 540, sx + 30, GT - 540], steel, 4);
  box(sx + 60, TOP(20), sw - 120, GT - 540 - TOP(20), steel, 4);
  rect(sx - 10, GT - 470, sw + 20, 12, steelD); box(sx - 10, GT - 470, sw + 20, 12, null, 3);
  if (E.lamp > 0) cone(sx + sw / 2, GT - 458, sw - 20, sw + 60, 240, '#ffd890', 0.5 * E.lamp);
  // open shelf with jars + cookbooks + clock
  box(x + 1650, GT - 360, 220, 12, T('#a57a52'), 3, 2);
  for (let k = 0; k < 4; k++) { const jx = x + 1665 + k * 30; box(jx, GT - 410 + (k % 2) * 8, 24, 50 - (k % 2) * 8, T(['#7a5aa0', '#c0392b', '#2e7d6b', '#e0a03a'][k]), 2.5, 2); }
  for (let k = 0; k < 3; k++) { const jx = x + 1800 + k * 24; box(jx - 10, GT - 400, 22, 40, rgba('#e8f1f4', 0.9), 2.5, 5); rect(jx - 8, GT - 380, 18, 18, T(['#e3c27a', '#7a4a2a', '#c9d86a'][k])); box(jx - 11, GT - 406, 24, 8, T('#b0805a'), 2, 2); }
  kitchenNook(i, x + 1900);
  // ceiling lamp glow at night
}

function chair(cx, by, col, facing = 1) {
  const T = E.T, c = T(col);
  ctx.lineCap = 'round';
  for (const [a, b] of [[-26, -24], [26, 22]]) { seg(cx + a, by, cx + b * 0.9, by - 100, OL, 10); seg(cx + a, by, cx + b * 0.9, by - 100, c, 5); }
  seg(cx - facing * 26, by - 104, cx - facing * 30, by - 230, OL, 10); seg(cx - facing * 26, by - 104, cx - facing * 30, by - 230, c, 5);
  ctx.lineCap = 'butt';
  box(cx - facing * 36 - 8, by - 220, 16, 90, c, 3, 6);
  for (let k = 0; k < 2; k++) box(cx - facing * 30 - 10, by - 210 + k * 40, 20, 18, shade(c, 0.1), 2.5, 4);
  box(cx - 40, by - 112, 80, 16, shade(c, 0.08), 3, 5);
}
function calendar(x, y) {
  const T = E.T;
  box(x, y, 110, 140, T('#fbfaf4'), 3, 2); rect(x, y, 110, 52, T('#c0503a')); box(x, y, 110, 52, null, 3);
  txt(['MAY', 'JUNE', 'JULY', 'OCT'][E.seed & 3], x + 55, y + 28, 20, '#ffffff', 'center', SANS);
  for (let k = 0; k < 20; k++) rect(x + 10 + (k % 5) * 19, y + 62 + Math.floor(k / 5) * 17, 12, 9, k === 11 ? T('#c0503a') : T('#cfcac0'));
  circle(x + 55, y - 4, 4, OL);
}
function kitchenNook(i, x) {
  const { t, T } = E, r = H(i, 15);
  frame(x + 90, GT - 640, 170, 140, H(i, 16)); wallClock(x + 355, GT - 560, 46);
  calendar(x + 450, GT - 620);
  // pendant over a small dining table
  pendant(x + 300, GT - 470, 0, r.pick(['#2f4f45', '#c99a3a', '#e8e2d6']), t, i);
  chair(x + 150, GT + 4, '#8a5a3b', -1); chair(x + 450, GT + 4, '#8a5a3b', 1);
  box(x + 160, GT - 160, 280, 20, T('#a57a52'), 4, 4); box(x + 180, GT - 140, 14, 146, T('#8a5a3b'), 3); box(x + 406, GT - 140, 14, 146, T('#8a5a3b'), 3);
  ell(x + 250, GT - 166, 40, 8, T('#f4f4f0'), 3); box(x + 330, GT - 196, 26, 34, T('#f4f0e6'), 3, 4); seg(x + 300, GT - 200, x + 300, GT - 162, rgba(OL, 0.0), 1);
  box(x + 290, GT - 210, 22, 48, rgba('#cfe8ef', 0.8), 2.5, 4); seg(x + 301, GT - 210, x + 296, GT - 250, T('#4f8f4a'), 3); circle(x + 296, GT - 254, 9, T('#f2b632'), 2);
}

// ================================================================== OFFICE
function officeCeiling(R, col, yc, lightsEvery = 600, lightW = 320) {
  const T = E.T; yc = TOP(yc);
  rect(R.x0 - 40, -1200, R.x1 - R.x0 + 80, 1200 + yc, T(col));
  ctx.strokeStyle = rgba(OL, 0.12); ctx.lineWidth = 2; ctx.beginPath();
  for (let y = yc - 40; y > -1200 && y > R.y0 - 20; y -= 70) { ctx.moveTo(R.x0 - 40, y); ctx.lineTo(R.x1 + 40, y); }
  cells(R, 150, (i, x) => { ctx.moveTo(x, -1200); ctx.lineTo(x, yc); });
  ctx.stroke();
  cells(R, lightsEvery, (i, x) => {
    const lx = x + (lightsEvery - lightW) / 2;
    box(lx, yc - 30, lightW, 22, '#fbfbf6', 3, 2);
    glow(lx + lightW / 2, yc - 10, lightW * 0.7, '#fffbe8', 0.2 + 0.2 * E.lamp);
  });
  rect(R.x0 - 40, yc - 4, R.x1 - R.x0 + 80, 14, T(shade(col, -0.08)));
  seg(R.x0 - 40, yc + 10, R.x1 + 40, yc + 10, rgba(OL, 0.5), 3);
}
function monitorScreen(x, y, w, h, kind, k) {
  const t = E.t;
  ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
  const bg = kind === 0 ? '#1f2a3a' : '#f4f6f8';
  rect(x, y, w, h, bg);
  if (kind === 0) { // code editor, scrolling
    const off = (Math.floor(t * 1.5 + k * 3) % 12) * 10;
    for (let l = 0; l < 14; l++) { const r = rng(k * 50 + ((l + off / 10) | 0)); const yy = y + 8 + l * 10; let xx = x + 8 + (r() * 3 | 0) * 10; for (let q = 0; q < 3; q++) { const ww = 10 + r() * 40; rect(xx, yy, ww, 5, r.pick(['#7fb8ff', '#ffb86b', '#9be29b', '#d8dee9', '#c792ea'])); xx += ww + 6; if (xx > x + w - 10) break; } }
    if (Math.floor(t * 2) % 2) rect(x + 40, y + 8 + 13 * 10, 3, 8, '#ffffff');
  } else if (kind === 1) { // spreadsheet with a bar chart
    for (let l = 0; l < 6; l++) rect(x, y + 14 + l * 14, w, 1.5, '#c9d2dc');
    for (let c = 0; c < 5; c++) rect(x + 10 + c * (w / 5), y, 1.5, h * 0.55, '#c9d2dc');
    rect(x, y, w, 12, '#2e7d5a');
    for (let b = 0; b < 6; b++) { const bh = (0.3 + 0.6 * (0.5 + 0.5 * Math.sin(b * 1.7 + k))) * h * 0.35; rect(x + 14 + b * (w - 28) / 6, y + h - 8 - bh, (w - 28) / 6 - 6, bh, b % 2 ? '#3f7fd0' : '#f0a030'); }
  } else { // video call / design tool
    rect(x, y, w, h, '#e9e6f2');
    for (let q = 0; q < 4; q++) { const qx = x + 6 + (q % 2) * (w / 2 - 3), qy = y + 6 + Math.floor(q / 2) * (h / 2 - 3); rect(qx, qy, w / 2 - 9, h / 2 - 9, ['#cfe0f0', '#f0dccf', '#dcefd8', '#efe0f0'][q]); circle(qx + w / 4 - 4, qy + h / 4, h * 0.09, ['#c98a6a', '#8a5a40', '#f0c8a0', '#6a4a3a'][q]); ell(qx + w / 4 - 4, qy + h / 2 - 8, h * 0.15, h * 0.09, ['#3f6f9f', '#9f3f5f', '#4f8f5f', '#6f6f7f'][q]); }
    if (Math.sin(t * 3 + k) > 0.3) { ctx.strokeStyle = '#4fd07a'; ctx.lineWidth = 2.5; ctx.strokeRect(x + 7, y + 7, w / 2 - 11, h / 2 - 11); }
  }
  // subtle flicker + scanline
  const fl = 0.035 + 0.03 * Math.sin(t * 37 + k * 5) * Math.sin(t * 3.1 + k);
  ctx.fillStyle = `rgba(255,255,255,${Math.max(0, fl).toFixed(3)})`; ctx.fillRect(x, y, w, h);
  ctx.fillStyle = 'rgba(255,255,255,0.08)'; ctx.fillRect(x, y + ((t * 40 + k * 30) % (h + 20)) - 10, w, 6);
  if (E.night) { ctx.fillStyle = 'rgba(20,20,40,0.08)'; ctx.fillRect(x, y, w, h); }
  ctx.restore();
}
function monitor(cx, by, w, h, kind, k) {
  const T = E.T;
  if (E.lamp > 0) glow(cx, by - h / 2 - 30, w * 1.3, kind === 0 ? '#7fb0ff' : '#e8f0ff', 0.22 * E.lamp);
  box(cx - 30, by - 8, 60, 8, T('#3a3d46'), 3, 3); box(cx - 8, by - 40, 16, 34, T('#4a4d56'), 3);
  box(cx - w / 2 - 8, by - 40 - h - 16, w + 16, h + 16, T('#2b2d33'), 4, 6);
  monitorScreen(cx - w / 2, by - 40 - h - 8, w, h, kind, k);
}
function officeChair(cx, by, col, turn = 0) {
  const T = E.T, c = T(col);
  ctx.save(); ctx.translate(cx, by);
  for (const a of [-1, -0.4, 0.4, 1]) { seg(0, -26, a * 56, -6, OL, 7); seg(0, -26, a * 56, -6, T('#3a3d46'), 3); circle(a * 56, -4, 7, T('#2b2d33'), 2.5); }
  box(-7, -96, 14, 72, T('#8a8f99'), 3);
  box(-62, -118, 124, 26, c, 4, 10);
  box(-50 + turn * 10, -258, 100, 128, c, 4, 18);
  ctx.strokeStyle = rgba('#ffffff', 0.12); ctx.lineWidth = 2; ctx.beginPath(); for (let k = 1; k < 6; k++) { ctx.moveTo(-42 + turn * 10, -258 + k * 21); ctx.lineTo(42 + turn * 10, -258 + k * 21); } ctx.stroke();
  box(-8 + turn * 10, -134, 16, 18, T('#3a3d46'), 3);
  for (const sd of [-1, 1]) { box(sd * 62 - 8, -150, 16, 34, T('#3a3d46'), 3, 4); box(sd * 62 - 18, -156, 36, 10, T('#3a3d46'), 3, 4); }
  ctx.restore();
}
function office() {
  const { T } = E, r0 = H(2);
  const wallC = T(r0.pick(['#e9e7e2', '#e3e8ec', '#ece6dc']));
  const accent = r0.pick(['#4f6d8a', '#5f7f6a', '#8a5f5a', '#3f5566']);
  const M = 2400, OFF = 60;
  const saved = E.lamp; E.lamp = Math.max(E.lamp, 0.45); // office lights are always on
  room(0.92, 0.82, (R) => {
    wallFill(R, wallC);
    officeCeiling(R, '#f1f0ec', 40);
    cells(R, M, (i, x) => officeModule(i, x, accent), OFF);
    baseboard(R, T('#6a6e76'), 14);
    ambience(R);
  });
  layer(1, (R) => tileFloor(R, '#8f9aa6', '#87929e', 150));
  room(1, 0.82, (R) => cells(R, M, (i, x) => { floorLight(x + 100, 800, 0.8); floorPool(x + 500, 600, 0.12 + 0.1 * E.lamp, '#fffbe8'); }, OFF));
  E.lamp = saved;
}
function officeModule(i, x, accentC) {
  const { t, T } = E, r = H(i, 21), accent = T(accentC);
  rect(x + 40, TOP(70), 900, GT, accent);
  windowAt(x + 90, TOP(120), 800, GT - 270 - TOP(120), { view: 'city', cols: 3, rows: 1, frame: '#50555d', fw: 12, blinds: 0.32 + 0.08 * Math.sin(i), sill: false });
  // desks
  const dy = GT - 200;
  for (const [k, cx] of [[0, x + 290], [1, x + 690]]) {
    box(cx - 190, dy, 380, 18, T('#e8e2d6'), 4, 3);
    box(cx - 180, dy + 18, 10, GT - dy - 10, T('#8a8f99'), 3); box(cx + 170, dy + 18, 10, GT - dy - 10, T('#8a8f99'), 3);
    box(cx + 60, dy + 24, 100, GT - dy - 34, T('#d6d1c6'), 3, 3); for (let q = 0; q < 3; q++) { seg(cx + 64, dy + 24 + (q + 1) * (GT - dy - 34) / 3, cx + 156, dy + 24 + (q + 1) * (GT - dy - 34) / 3, OL, 2); box(cx + 98, dy + 36 + q * (GT - dy - 34) / 3, 24, 5, T('#8a8f99'), 1.5, 2); }
    monitor(cx - 20, dy, 190, 118, (((i * 2 + k) % 3) + 3) % 3, i * 2 + k);
    box(cx - 90, dy - 10, 130, 10, T('#d9dce2'), 2.5, 3); ell(cx + 70, dy - 5, 12, 6, T('#d9dce2'), 2.5);
    // mug with steam / papers / succulent / photo
    box(cx + 110, dy - 42, 30, 40, T(r.pick(['#e0603a', '#3f7fd0', '#f4f0e6', '#2e7d5a'])), 3, 4); ctx.lineWidth = 3; ctx.strokeStyle = OL; ctx.beginPath(); ctx.arc(cx + 142, dy - 24, 9, -1.3, 1.3); ctx.stroke();
    if (k === 0) steam(cx + 125, dy - 44, 0.5, t + i, 0.45, 2);
    poly([cx - 180, dy, cx - 110, dy, cx - 104, dy - 14, cx - 172, dy - 16], T('#ffffff'), 2.5); poly([cx - 176, dy - 16, cx - 108, dy - 14, cx - 112, dy - 26, cx - 170, dy - 28], T('#f2efe8'), 2.5);
    if (k === 1) { box(cx + 150, dy - 34, 28, 32, T('#c46a43'), 3, 3); for (let q = 0; q < 5; q++) ell(cx + 164 + (q - 2) * 6, dy - 42 - (q % 2) * 6, 6, 12, T('#6aae6a'), 2, (q - 2) * 0.4); }
    else { box(cx - 160, dy - 70, 46, 54, T('#2b2d33'), 3, 2); rect(cx - 154, dy - 64, 34, 42, T('#9fc4de')); circle(cx - 137, dy - 46, 8, T('#e0b090')); }
    officeChair(cx - 20 + (k ? 30 : -20), GT + 6, r.pick(['#3a3f4a', '#4a5f7a', '#5a4a4a']), k ? -1 : 1);
  }
  // whiteboard
  const wx = x + 1000, wy = GT - 590, ww = 390, wh = 260;
  box(wx, wy, ww, wh, T('#a9aeb6'), 4, 4); rect(wx + 10, wy + 10, ww - 20, wh - 20, T('#fbfbf8'));
  ctx.save(); ctx.globalAlpha = 0.9;
  txt('Q3 PLAN', wx + 90, wy + 40, 26, T('#2c5fae'));
  ctx.strokeStyle = T('#2c5fae'); ctx.lineWidth = 3; ctx.strokeRect(wx + 30, wy + 80, 80, 44); ctx.strokeRect(wx + 150, wy + 80, 80, 44);
  txt('idea', wx + 70, wy + 102, 18, T('#2c5fae')); txt('build', wx + 190, wy + 102, 18, T('#2c5fae'));
  ctx.beginPath(); ctx.moveTo(wx + 112, wy + 102); ctx.lineTo(wx + 146, wy + 102); ctx.lineTo(wx + 138, wy + 96); ctx.moveTo(wx + 146, wy + 102); ctx.lineTo(wx + 138, wy + 108); ctx.stroke();
  ctx.strokeStyle = T('#c0392b'); ctx.beginPath(); ctx.moveTo(wx + 40, wy + 220); ctx.lineTo(wx + 40, wy + 150); ctx.moveTo(wx + 40, wy + 220); ctx.lineTo(wx + 240, wy + 220); ctx.moveTo(wx + 50, wy + 210);
  for (let q = 0; q < 6; q++) ctx.lineTo(wx + 60 + q * 34, wy + 205 - q * 9 - Math.sin(q * 2) * 8); ctx.stroke();
  txt('ship!', wx + 210, wy + 160, 20, T('#c0392b'));
  ctx.restore();
  for (let q = 0; q < 4; q++) { const sx = wx + 280 + (q % 2) * 44, sy = wy + 40 + Math.floor(q / 2) * 50; ctx.save(); ctx.translate(sx, sy); ctx.rotate((q - 1.5) * 0.06); rect(-18, -18, 36, 36, T(['#fff07a', '#ffb3c6', '#a8e0ff', '#c8f0a0'][q])); seg(-12, -6, 12, -6, rgba(OL, 0.4), 2); seg(-12, 4, 6, 4, rgba(OL, 0.4), 2); ctx.restore(); }
  box(wx + 40, wy + wh, ww - 80, 10, T('#a9aeb6'), 3, 2);
  for (let q = 0; q < 3; q++) box(wx + 70 + q * 40, wy + wh - 6, 30, 7, T(['#2c5fae', '#c0392b', '#2e7d5a'][q]), 1.5, 3);
  wallClock(x + 1195, GT - 680, 40);
  // water cooler
  const qx = x + 1465;
  box(qx - 44, GT - 220, 88, 230, T('#eef0f2'), 4, 6);
  box(qx - 30, GT - 160, 60, 30, T('#d9dce2'), 2.5, 3); box(qx - 20, GT - 150, 10, 16, T('#3f7fd0'), 2, 2); box(qx + 10, GT - 150, 10, 16, T('#d0443a'), 2, 2);
  ctx.save(); ctx.beginPath(); ctx.roundRect(qx - 40, GT - 380, 80, 158, [26, 26, 8, 8]); ctx.fillStyle = rgba(T('#7fc3ff'), 0.55); ctx.fill(); ctx.lineWidth = 4; ctx.strokeStyle = OL; ctx.stroke();
  ctx.clip(); rect(qx - 40, GT - 340, 80, 120, rgba(T('#4fa0ef'), 0.45));
  const bp = (t * 0.4 + i * 0.3) % 1; if (bp < 0.5) { circle(qx - 8, GT - 230 - bp * 220, 5, 'rgba(255,255,255,0.7)'); circle(qx + 10, GT - 250 - bp * 200, 3.5, 'rgba(255,255,255,0.7)'); }
  ctx.restore();
  rect(qx - 30, GT - 372, 10, 140, 'rgba(255,255,255,0.35)');
  box(qx + 48, GT - 200, 22, 70, T('#f4f4f0'), 3, 3);
  // filing cabinet with printer
  const fx = x + 1550;
  box(fx, GT - 230, 120, 240, T('#b9bec6'), 4, 3);
  for (let q = 0; q < 3; q++) { box(fx + 8, GT - 222 + q * 76, 104, 68, T('#c9ced6'), 2.5, 3); box(fx + 44, GT - 200 + q * 76, 32, 8, T('#8a8f99'), 2, 3); rect(fx + 48, GT - 186 + q * 76, 24, 10, T('#f4f4f0')); }
  box(fx + 6, GT - 300, 108, 70, T('#e8e8e4'), 4, 8); rect(fx + 20, GT - 290, 80, 8, T('#2b2d33')); poly([fx + 24, GT - 300, fx + 96, GT - 300, fx + 92, GT - 326, fx + 28, GT - 326], T('#ffffff'), 2.5);
  circle(fx + 100, GT - 248, 4, (Math.floor(t * 1.2) % 3) ? '#4fd07a' : '#2a6a3a');
  plantPot(x + 1730, GT + 6, 1, r.pick(['#e8e4dc', '#3a3d46', '#c46a43']), '#4f8f4a', t + i, 1);
  // lounge corner: framed print, bookcase, sofa, coffee table
  const lx = x + 1820;
  frame(lx + 120, GT - 640, 260, 180, H(i, 25), '#2b2d33');
  box(lx + 450, GT - 470, 120, 480, T('#e8e2d6'), 4, 2);
  for (let q = 0; q < 4; q++) { const sy = GT - 460 + q * 115; rect(lx + 460, sy, 100, 100, T('#d6cfc2')); let px = lx + 464; const rr = rng(i * 17 + q); while (px < lx + 540) { const bw = 10 + rr() * 10, bh = 60 + rr() * 30; box(px, sy + 100 - bh, bw, bh, T(rr.pick(['#3f5566', '#8a5f5a', '#c9a45a', '#5f7f6a', '#e8e4dc'])), 1.5); px += bw + 1; } }
  const sc = T(r.pick(['#5f7f8a', '#8a6a5a', '#6a7a5a', '#4a5568']));
  box(lx + 20, GT - 230, 380, 120, shade(sc, -0.08), 4, 22); box(lx, GT - 140, 420, 80, sc, 4, 18);
  box(lx - 16, GT - 190, 56, 140, sc, 4, 20); box(lx + 380, GT - 190, 56, 140, sc, 4, 20);
  box(lx + 50, GT - 200, 90, 66, T('#e8c46a'), 3, 18);
  rect(lx + 20, GT - 60, 14, 62, OL); rect(lx + 386, GT - 60, 14, 62, OL);
}

// ================================================================== CAFE
function bricks(x0, y0, x1, y1, col) {
  const T = E.T, c = T(col);
  rect(x0, y0, x1 - x0, y1 - y0, shade(c, 0.25));
  const pal = [c, mix(c, '#8a3a2a', 0.15), mix(c, '#d9906a', 0.2), mix(c, '#8a3a2a', 0.28), mix(c, '#d9906a', 0.08)];
  ctx.save(); ctx.beginPath(); ctx.rect(x0, y0, x1 - x0, y1 - y0); ctx.clip();
  for (let y = y0, k = 0; y < y1; y += 30, k++) {
    const o = (k % 2) * 40;
    for (let x = x0 - 80 + o; x < x1; x += 80) { const h = ((Math.floor(x) * 73856093) ^ (k * 19349663)) >>> 0; rect(x + 3, y + 3, 74, 24, pal[h % 5]); }
  }
  ctx.restore();
}
function pendant(x, y, kind, col, t, k) {
  const T = E.T, sw = Math.sin(t * 0.7 + k) * 0.015;
  ctx.save(); ctx.translate(x, -1200); ctx.rotate(sw); ctx.translate(-x, 1200);
  seg(x, -1200, x, y - 40, OL, 3);
  const on = 0.35 + 0.65 * Math.max(E.lamp, 0.3);
  glow(x, y + 10, 260, '#ffcf80', 0.32 * on);
  cone(x, y + 6, 90, 420, 520, '#ffd890', 0.12 * on);
  if (kind === 0) { ctx.beginPath(); ctx.moveTo(x - 60, y + 8); ctx.quadraticCurveTo(x - 58, y - 42, x, y - 46); ctx.quadraticCurveTo(x + 58, y - 42, x + 60, y + 8); ctx.closePath(); ctx.fillStyle = T(col); ctx.fill(); ctx.lineWidth = 4; ctx.strokeStyle = OL; ctx.stroke(); }
  else { poly([x - 22, y - 44, x + 22, y - 44, x + 50, y + 8, x - 50, y + 8], T(col), 4); }
  box(x - 8, y - 56, 16, 14, T('#c9a45a'), 3, 3);
  ell(x, y + 12, 18, 12, '#fff4cc', 3);
  ctx.restore();
}
function bistroTable(cx, by, r) {
  const T = E.T, wood = T('#7a4a2e');
  for (const sd of [-1, 1]) { // chairs
    const chx = cx + sd * 100;
    ctx.strokeStyle = OL; ctx.lineWidth = 9; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(chx - 22 * sd, by); ctx.lineTo(chx - 18 * sd, by - 100); ctx.moveTo(chx + 24 * sd, by); ctx.lineTo(chx + 20 * sd, by - 100);
    ctx.moveTo(chx + 22 * sd, by - 104); ctx.lineTo(chx + 30 * sd, by - 200); ctx.quadraticCurveTo(chx + 34 * sd, by - 236, chx + 4 * sd, by - 230); ctx.quadraticCurveTo(chx - 18 * sd, by - 226, chx - 10 * sd, by - 190); ctx.lineTo(chx + 4 * sd, by - 104); ctx.stroke();
    ctx.strokeStyle = wood; ctx.lineWidth = 5; ctx.stroke(); ctx.lineCap = 'butt';
    box(chx - 34, by - 112, 68, 14, wood, 3, 6);
  }
  box(cx - 6, by - 140, 12, 136, T('#2b2b30'), 3); ell(cx, by - 2, 40, 9, T('#2b2b30'), 3);
  ell(cx, by - 144, 72, 14, T('#f2efe8'), 4); rect(cx - 70, by - 144, 140, 6, rgba('#000', 0.05));
  box(cx - 34, by - 176, 24, 30, T('#f4f4f0'), 3, 4); ell(cx - 22, by - 146, 22, 5, T('#f4f4f0'), 2.5);
  box(cx + 18, by - 190, 16, 44, rgba('#cfe8ef', 0.8), 2.5, 4); seg(cx + 26, by - 190, cx + 26, by - 220, T('#4f8f4a'), 3); circle(cx + 26, by - 224, 8, T(r.pick(['#e0603a', '#f2b632', '#d96aa0'])), 2);
}
function cafe() {
  const { T } = E, r0 = H(3);
  const M = M_CAFE, OFF = -20;
  room(0.92, 0.82, (R) => {
    wallFill(R, T(r0.pick(['#efe3cf', '#ece0d4', '#e6e0cf'])));
    rect(R.x0 - 40, GT - 240, R.x1 - R.x0 + 80, 300, T(r0.pick(['#2f4f45', '#2f3f55', '#5a2f35'])));
    cells(R, M, (i, x) => cafeModule(i, x), OFF);
    // ceiling
    const yc = TOP(40);
    rect(R.x0 - 40, -1200, R.x1 - R.x0 + 80, 1200 + yc, T('#4a3428'));
    cells(R, 260, (i, x) => box(x, -1200, 40, 1210 + yc, T('#5e4232'), 3));
    seg(R.x0 - 40, yc, R.x1 + 40, yc, OL, 4);
    cells(R, M, (i, x) => { for (const [k, px] of [[0, 260], [1, 640], [2, 1520]]) pendant(x + px, GT - 600 + (k % 2) * 30, k % 2, ['#1f3a33', '#c99a3a', '#2b2b30', '#8a3a2a'][(k + i) & 3], E.t, k + i * 4); }, OFF);
    ambience(R);
  });
  layer(1, (R) => woodFloor(R, r0.pick(['#8a5a3b', '#9a6a45', '#7a4f35']), 30));
  room(1, 0.82, (R) => cells(R, M, (i, x) => { floorLight(x + 60, 800); for (const px of [260, 640, 1520]) floorPool(x + px, 360, 0.2 + 0.25 * E.lamp); }, OFF));
}
function cafeModule(i, x) {
  const { t, T } = E, r = H(i, 31);
  // wainscot panels + chair rail
  ctx.strokeStyle = rgba('#000000', 0.18); ctx.lineWidth = 3; for (let k = 0; k < 9; k++) ctx.strokeRect(x + 30 + k * 220, GT - 210, 190, 150);
  box(x - 10, GT - 252, M_CAFE + 20, 14, T('#e9dcc5'), 3, 2);
  // brick wall behind the counter
  bricks(x + 960, TOP(40), x + 1990, GT - 250, '#b5654a');
  seg(x + 960, TOP(40), x + 960, GT - 250, rgba(OL, 0.5), 3); seg(x + 1990, TOP(40), x + 1990, GT - 250, rgba(OL, 0.5), 3);
  cafeDoor(i, x + 2000);
  // big window to the street
  windowAt(x + 70, GT - 640, 780, 420, { view: 'street', cols: 3, rows: 1, frame: '#24242a', fw: 16, sill: false });
  rect(x + 60, GT - 740, 800, 100, T('#24242a')); windowAt(x + 70, GT - 730, 780, 80, { view: 'skyline', cols: 3, rows: 1, frame: '#24242a', fw: 16, sill: false });
  // mirrored gold lettering on the glass
  ctx.save(); ctx.translate(x + 460, GT - 520); ctx.scale(-1, 1);
  txt('Café Luna', 0, 0, 54, rgba('#e8c46a', 0.85), 'center', 'Georgia, "Times New Roman", serif', 'italic bold');
  txt('COFFEE · CAKES · BREAKFAST', 0, 46, 18, rgba('#e8c46a', 0.75), 'center', SANS, 'bold');
  ctx.restore();
  bistroTable(x + 260, GT + 8, r); bistroTable(x + 640, GT + 8, r);
  // menu chalkboard
  const mx = x + 1030, my = GT - 720, mw = 440, mh = 290;
  box(mx - 14, my - 14, mw + 28, mh + 28, T('#6b4630'), 4, 4); rect(mx, my, mw, mh, T('#2b302e'));
  const ch = rgba('#f4f1e8', 0.9);
  txt('MENU', mx + mw / 2, my + 34, 34, ch);
  const items = [['Espresso', '3.00'], ['Flat white', '4.20'], ['Cappuccino', '4.00'], ['Chai latte', '4.50'], ['Croissant', '2.80'], ['Carrot cake', '4.90']];
  items.forEach(([a, b], k) => { txt(a, mx + 30, my + 80 + k * 34, 20, ch, 'left', FONT, 'normal'); txt(b, mx + mw - 30, my + 80 + k * 34, 20, rgba('#f7d98a', 0.95), 'right', FONT, 'normal'); ctx.fillStyle = rgba('#f4f1e8', 0.3); for (let d = mx + 190; d < mx + mw - 90; d += 10) ctx.fillRect(d, my + 84 + k * 34, 3, 2); });
  ctx.strokeStyle = ch; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(mx + 60, my + 30); ctx.lineTo(mx + 150, my + 30); ctx.moveTo(mx + mw - 150, my + 30); ctx.lineTo(mx + mw - 60, my + 30); ctx.stroke();
  // shelves with mugs and coffee bags
  for (const sy of [GT - 450, GT - 570]) {
    box(x + 1600, sy, 350, 12, T('#6b4630'), 3, 2);
    for (let k = 0; k < 5; k++) { const px = x + 1630 + k * 66; if ((k + (sy & 1)) % 3 === 2) { poly([px - 18, sy, px + 18, sy, px + 16, sy - 60, px - 16, sy - 60], T(r.pick(['#b08a5a', '#3a3030', '#c9a45a'])), 3); rect(px - 12, sy - 40, 24, 16, T('#f4efe4')); } else { box(px - 18, sy - 40, 36, 40, T(r.pick(['#f4f0e6', '#2f4f45', '#c46a43', '#d9c9a8'])), 3, 6); ctx.lineWidth = 3; ctx.strokeStyle = OL; ctx.beginPath(); ctx.arc(px + 20, sy - 20, 9, -1.3, 1.3); ctx.stroke(); } }
  }
  plantPot(x + 1915, GT - 582, 0.5, '#e8e0d0', '#3f8f52', t + i, 2);
  // neon sign
  const nOn = 0.6 + 0.4 * Math.max(E.lamp, 0.2) - (Math.sin(t * 13 + i) > 0.985 ? 0.3 : 0);
  glow(x + 1750, GT - 700, 170, '#ff7aa8', 0.25 * nOn);
  ctx.save(); ctx.font = `bold 54px "Snell Roundhand", "Brush Script MT", "Segoe Script", cursive`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
  ctx.strokeStyle = rgba('#ff5a90', 0.35 * nOn); ctx.lineWidth = 10; ctx.strokeText('coffee', x + 1750, GT - 700);
  ctx.fillStyle = rgba('#ffe1ec', 0.95); ctx.fillText('coffee', x + 1750, GT - 700); ctx.restore();
  // counter
  const cx = x + 1000, cw = 960, cy = GT - 230;
  box(cx, cy, cw, GT - cy + 20, T('#8a5a3b'), 4, 2);
  ctx.strokeStyle = rgba('#000000', 0.15); ctx.lineWidth = 3; ctx.beginPath(); for (let k = 1; k < 24; k++) { ctx.moveTo(cx + k * 40, cy + 30); ctx.lineTo(cx + k * 40, GT); } ctx.stroke();
  box(cx - 14, cy - 22, cw + 28, 26, T('#3a3333'), 4, 3);
  // cake display
  const dx = cx + 40, dw = 280, dh = 140;
  box(dx, cy - 22 - 16, dw, 16, T('#c9a45a'), 3, 2);
  ctx.save(); ctx.beginPath(); ctx.roundRect(dx + 6, cy - 38 - dh, dw - 12, dh, [16, 16, 0, 0]); ctx.fillStyle = rgba('#e8f4f6', 0.35); ctx.fill();
  rect(dx + 10, cy - 38 - dh / 2, dw - 20, 5, rgba('#ffffff', 0.7));
  // cakes
  const cakes = [['#f6e7c8', '#8a4a2a'], ['#f4d2d8', '#e86a8a'], ['#fff4dc', '#e8b43a']];
  cakes.forEach(([a, b], k) => { const kx = dx + 30 + k * 82; poly([kx, cy - 40, kx + 60, cy - 40, kx + 60, cy - 78, kx + 10, cy - 78], T(a), 2.5); rect(kx + 2, cy - 62, 56, 6, T(b)); circle(kx + 30, cy - 84, 6, T('#d0443a'), 2); });
  for (let k = 0; k < 3; k++) { const kx = dx + 50 + k * 90; ctx.beginPath(); ctx.moveTo(kx - 30, cy - 38 - dh / 2); ctx.quadraticCurveTo(kx, cy - 38 - dh / 2 - 40, kx + 30, cy - 38 - dh / 2); ctx.closePath(); ctx.fillStyle = T('#e0a050'); ctx.fill(); ctx.lineWidth = 2.5; ctx.strokeStyle = OL; ctx.stroke(); seg(kx - 12, cy - 38 - dh / 2 - 6, kx - 6, cy - 38 - dh / 2 - 26, rgba(OL, 0.5), 2); seg(kx + 10, cy - 38 - dh / 2 - 6, kx + 6, cy - 38 - dh / 2 - 26, rgba(OL, 0.5), 2); }
  ctx.restore();
  box(dx + 6, cy - 38 - dh, dw - 12, dh, null, 4, [16, 16, 0, 0]);
  poly([dx + 30, cy - 40, dx + 60, cy - 40, dx + 120, cy - 38 - dh + 4, dx + 90, cy - 38 - dh + 4], 'rgba(255,255,255,0.25)');
  // register tablet + tip jar
  box(cx + 360, cy - 120, 110, 76, T('#2b2d33'), 4, 6); rect(cx + 368, cy - 112, 94, 60, E.night ? '#cfe8ff' : '#e8f2fa'); for (let k = 0; k < 3; k++) rect(cx + 376, cy - 104 + k * 16, 60 - k * 12, 8, '#7a9fbf');
  seg(cx + 415, cy - 44, cx + 415, cy - 22, OL, 8); box(cx + 395, cy - 30, 40, 8, T('#3a3d46'), 2, 2);
  box(cx + 500, cy - 74, 46, 52, rgba('#e8f4f6', 0.5), 3, 8); rect(cx + 504, cy - 46, 38, 22, T('#7ab07a')); txt('tips', cx + 523, cy - 58, 14, T('#3a3d46'));
  // espresso machine
  const ex = cx + 600, ew = 260, ey = cy - 22;
  const body = T(r.pick(['#c9ccd2', '#b8463a', '#e8e4dc']));
  box(ex, ey - 190, ew, 190, body, 4, 12);
  rect(ex + 8, ey - 184, ew - 16, 24, rgba('#ffffff', 0.25));
  box(ex - 6, ey - 206, ew + 12, 18, T('#9a9ea8'), 3, 4);
  for (let k = 0; k < 4; k++) box(ex + 30 + k * 56, ey - 236, 40, 30, T(k % 2 ? '#f4f0e6' : '#e8dccc'), 3, 5);
  circle(ex + ew / 2, ey - 140, 22, T('#f4f4f0'), 3); seg(ex + ew / 2, ey - 140, ex + ew / 2 + Math.cos(-2 + Math.sin(t * 0.7) * 0.2) * 16, ey - 140 + Math.sin(-2 + Math.sin(t * 0.7) * 0.2) * 16, T('#d0443a'), 2.5);
  for (const gx of [ex + 60, ex + ew - 60]) { box(gx - 24, ey - 100, 48, 22, T('#8a8f99'), 3, 4); box(gx - 8, ey - 80, 16, 14, T('#3a3d46'), 2, 2); seg(gx + 20, ey - 88, gx + 64, ey - 82, OL, 8); seg(gx + 20, ey - 88, gx + 62, ey - 82, T('#2b2b30'), 4); }
  box(ex + 20, ey - 26, ew - 40, 14, T('#5a5f66'), 3, 2);
  box(ex + 42, ey - 62, 34, 36, T('#f4f0e6'), 3, 4); box(ex + ew - 76, ey - 62, 34, 36, T('#f4f0e6'), 3, 4);
  const pour = (t * 0.25 + i * 0.37) % 1; if (pour < 0.55) { seg(ex + 59, ey - 66, ex + 59, ey - 30, T('#6a3a1a'), 3); seg(ex + ew - 59, ey - 66, ex + ew - 59, ey - 30, T('#6a3a1a'), 3); }
  seg(ex + ew + 4, ey - 130, ex + ew + 22, ey - 50, OL, 7); seg(ex + ew + 4, ey - 130, ex + ew + 21, ey - 52, T('#c9ccd2'), 3);
  steam(ex + ew + 22, ey - 50, 0.9, t + 1.3, 0.6 * (0.5 + 0.5 * Math.sin(t * 0.6 + i)), 3);
  steam(ex + 100, ey - 240, 0.6, t + 0.6, 0.35, 2);
  // grinder
  box(ex + ew + 40, ey - 120, 64, 120, T('#2b2d33'), 4, 8);
  poly([ex + ew + 38, ey - 120, ex + ew + 106, ey - 120, ex + ew + 116, ey - 200, ex + ew + 28, ey - 200], rgba('#e8f4f6', 0.5), 4);
  rect(ex + ew + 40, ey - 160, 64, 38, T('#5a3420'));
}
const M_CAFE = 2450;
function cafeDoor(i, x) {
  const { t, T } = E;
  bricks(x, TOP(40), x + 450, GT - 250, '#b5654a');
  const dx = x + 110, dw = 220, dy = GT - 560;
  box(dx - 16, dy - 16, dw + 32, GT - dy + 16, T('#24242a'), 4, 2);
  windowAt(dx + 14, dy + 14, dw - 28, 300, { view: 'street', cols: 1, rows: 1, frame: '#24242a', fw: 10, sill: false });
  box(dx + 14, dy + 330, dw - 28, GT - dy - 344, T('#2b2b30'), 3, 2);
  box(dx + dw - 40, dy + 300, 12, 70, T('#c9a45a'), 2.5, 4);
  // hanging OPEN sign
  seg(dx + dw / 2 - 40, dy + 40, dx + dw / 2, dy + 20, rgba(OL, 0.8), 2); seg(dx + dw / 2 + 40, dy + 40, dx + dw / 2, dy + 20, rgba(OL, 0.8), 2);
  box(dx + dw / 2 - 50, dy + 40, 100, 40, T('#f4efe4'), 3, 4); txt(E.night ? 'CLOSED' : 'OPEN', dx + dw / 2, dy + 61, 18, T('#c0392b'), 'center', SANS);
  // coat rack and a plant
  const cx = x + 400;
  seg(cx, GT, cx, GT - 360, OL, 10); seg(cx, GT, cx, GT - 360, T('#6b4630'), 5);
  for (const sd of [-1, 1]) { seg(cx, GT - 340, cx + sd * 30, GT - 360, OL, 6); }
  ctx.beginPath(); ctx.moveTo(cx - 30, GT - 356); ctx.quadraticCurveTo(cx - 54, GT - 280, cx - 40, GT - 200); ctx.lineTo(cx - 4, GT - 200); ctx.quadraticCurveTo(cx - 6, GT - 300, cx - 18, GT - 356); ctx.closePath(); ctx.fillStyle = T('#8a5a4a'); ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = OL; ctx.stroke();
  ell(cx, GT - 6, 40, 8, T('#4a3428'), 3);
  plantPot(x + 40, GT + 6, 0.9, '#c46a43', '#4f8f4a', t + i, 1);
}

// ================================================================== CLASSROOM
function chalkText(s, x, y, size, a = 0.88, col = '#f6f3ea') { txt(s, x, y, size, rgba(col, a), 'left', FONT, 'normal'); }
function classroom() {
  const { T } = E, r0 = H(4);
  const M = 2700, OFF = -240;
  const saved = E.lamp; E.lamp = Math.max(E.lamp, 0.3);
  room(0.92, 0.8, (R) => {
    wallFill(R, T(r0.pick(['#f1e9d6', '#eaeedd', '#f0e4d8'])));
    rect(R.x0 - 40, GT - 250, R.x1 - R.x0 + 80, 320, T(r0.pick(['#a9c3b0', '#b7c6d6', '#d6b99a'])));
    box(R.x0 - 40, GT - 262, R.x1 - R.x0 + 80, 16, T('#b08a5a'), 3);
    officeCeiling(R, '#f4f2ec', 30, 550, 300);
    cells(R, M, (i, x) => classroomModule(i, x), OFF);
    baseboard(R, T('#6b4a33'), 18);
    ambience(R);
  });
  layer(1, (R) => tileFloor(R, '#e4ddcc', '#cfd6cf', 130));
  room(1, 0.8, (R) => cells(R, M, (i, x) => { floorLight(x + 1600, 240); floorLight(x + 1900, 240); }, OFF));
  E.lamp = saved;
}
function classroomModule(i, x) {
  const { t, T } = E, r = H(i, 41);
  // cork board with pinned drawings
  box(x + 70, GT - 640, 400, 250, T('#c9955f'), 4, 3); rect(x + 80, GT - 630, 380, 230, T('#d9a874'));
  for (let k = 0; k < 6; k++) { const px = x + 100 + (k % 3) * 120, py = GT - 615 + Math.floor(k / 3) * 112; ctx.save(); ctx.translate(px + 45, py + 45); ctx.rotate((r() - 0.5) * 0.15); rect(-45, -45, 90, 90, T('#fbfaf4')); box(-45, -45, 90, 90, null, 2);
    const kind = k % 3; if (kind === 0) { circle(-10, -10, 16, T('#f2c230')); for (let q = 0; q < 8; q++) seg(-10 + Math.cos(q) * 20, -10 + Math.sin(q) * 20, -10 + Math.cos(q) * 28, -10 + Math.sin(q) * 28, T('#f2a030'), 3); rect(-45, 22, 90, 23, T('#7bc043')); }
    else if (kind === 1) { poly([-28, 30, -28, -2, 0, -26, 28, -2, 28, 30], T('#e0603a'), 2); rect(-8, 8, 16, 22, T('#6b4630')); }
    else { ctx.strokeStyle = T('#3a86d6'); ctx.lineWidth = 3; for (let q = 0; q < 4; q++) { ctx.beginPath(); ctx.moveTo(-34, -28 + q * 16); ctx.lineTo(26 - q * 8, -28 + q * 16); ctx.stroke(); } }
    circle(0, -40, 5, T(r.pick(['#e0403a', '#3a86d6', '#43b05c'])), 1.5); ctx.restore(); }
  // low bookshelf with globe
  const bx = x + 80;
  box(bx, GT - 200, 380, 210, T('#b07a4a'), 4, 2);
  for (const sy of [GT - 190, GT - 95]) { rect(bx + 10, sy, 360, 85, T('#6b4630')); let px = bx + 14; while (px < bx + 360) { const bw = 14 + r() * 14, bh = 50 + r() * 30; if (px + bw > bx + 366) break; box(px, sy + 85 - bh, bw, bh, T(r.pick(['#c0503a', '#3a6fae', '#4f9e5a', '#e0b43a', '#8a5ab0', '#e07a3a'])), 1.5); px += bw + 1; } }
  const gx = bx + 300, gy = GT - 262; box(gx - 30, GT - 208, 60, 8, T('#6b4630'), 3, 2); seg(gx, GT - 208, gx, gy + 40, OL, 5);
  circle(gx, gy, 44, T('#5fa0d8'), 4); ctx.save(); ctx.beginPath(); ctx.arc(gx, gy, 42, 0, TAU); ctx.clip(); const sp = (t * 12) % 120; for (const ox of [-120, 0, 120]) { ell(gx - 20 + ox + sp, gy - 10, 22, 16, T('#7bc06a')); ell(gx + 30 + ox + sp, gy + 18, 14, 20, T('#7bc06a')); } ctx.restore();
  ctx.lineWidth = 4; ctx.strokeStyle = T('#c9a45a'); ctx.beginPath(); ctx.arc(gx, gy, 52, -2.3, 1.2); ctx.stroke();
  // alphabet cards
  const al = 'ABCDEFGHIJKL';
  for (let k = 0; k < 12; k++) { const ax = x + 560 + k * 80; box(ax, GT - 790, 66, 60, T(['#fbe3e3', '#e3effb', '#e8fbe3', '#fbf6dc'][k % 4]), 2.5, 3); txt(al[k] + al[k].toLowerCase(), ax + 33, GT - 758, 26, T(['#c0392b', '#2c5fae', '#2e7d4a', '#c08a1a'][k % 4])); }
  // chalkboard
  const cx = x + 560, cy = GT - 700, cw = 940, chh = 380;
  box(cx - 16, cy - 16, cw + 32, chh + 32, T('#b07a4a'), 4, 3); rect(cx, cy, cw, chh, T('#2f5a48'));
  ctx.fillStyle = rgba('#ffffff', 0.05); for (let k = 0; k < 5; k++) { const sx = cx + 80 + k * 180; ctx.beginPath(); ctx.ellipse(sx, cy + 160 + (k % 2) * 60, 110, 40, 0.2, 0, TAU); ctx.fill(); }
  const day = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'][E.seed % 5];
  chalkText(day, cx + 40, cy + 46, 34); chalkText('Fractions', cx + 40, cy + 104, 30, 0.85, '#ffe9a0');
  chalkText('1/2 + 1/4 = 3/4', cx + 40, cy + 160, 30); chalkText('3/5 − 1/5 = 2/5', cx + 40, cy + 210, 30);
  ctx.strokeStyle = rgba('#f6f3ea', 0.85); ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(cx + 400, cy + 180, 60, 0, TAU); ctx.moveTo(cx + 400, cy + 120); ctx.lineTo(cx + 400, cy + 240); ctx.moveTo(cx + 400, cy + 180); ctx.lineTo(cx + 452, cy + 210); ctx.stroke();
  ctx.fillStyle = rgba('#ffe9a0', 0.4); ctx.beginPath(); ctx.moveTo(cx + 400, cy + 180); ctx.arc(cx + 400, cy + 180, 60, -Math.PI / 2, Math.PI / 2 + Math.PI / 6 * 0); ctx.closePath(); ctx.fill();
  chalkText('Photosynthesis', cx + 560, cy + 50, 30, 0.85, '#bfe8ff');
  ctx.beginPath(); ctx.arc(cx + 600, cy + 130, 24, 0, TAU); for (let q = 0; q < 8; q++) { const a = q * TAU / 8; ctx.moveTo(cx + 600 + Math.cos(a) * 32, cy + 130 + Math.sin(a) * 32); ctx.lineTo(cx + 600 + Math.cos(a) * 44, cy + 130 + Math.sin(a) * 44); } ctx.stroke();
  ctx.beginPath(); ctx.moveTo(cx + 760, cy + 280); ctx.lineTo(cx + 760, cy + 170); ctx.moveTo(cx + 760, cy + 210); ctx.quadraticCurveTo(cx + 720, cy + 190, cx + 714, cy + 160); ctx.quadraticCurveTo(cx + 750, cy + 170, cx + 760, cy + 205); ctx.moveTo(cx + 760, cy + 190); ctx.quadraticCurveTo(cx + 800, cy + 170, cx + 808, cy + 140); ctx.quadraticCurveTo(cx + 770, cy + 150, cx + 760, cy + 185); ctx.stroke();
  ctx.setLineDash([8, 8]); ctx.beginPath(); ctx.moveTo(cx + 630, cy + 150); ctx.lineTo(cx + 720, cy + 200); ctx.stroke(); ctx.setLineDash([]);
  chalkText('Homework: p. 42', cx + 560, cy + 330, 26, 0.8);
  chalkText('☺', cx + 860, cy + 330, 34, 0.8);
  rect(cx, cy + chh, cw, 14, T('#9a6a3a')); box(cx, cy + chh, cw, 14, null, 3);
  for (let k = 0; k < 3; k++) rect(cx + 100 + k * 30, cy + chh - 8, 20, 7, ['#f6f3ea', '#ffe9a0', '#ffc0cb'][k]);
  box(cx + 700, cy + chh - 18, 60, 18, T('#4a4a52'), 2.5, 3); rect(cx + 702, cy + chh - 8, 56, 8, T('#e8e2d0'));
  wallClock(x + 1555, GT - 720, 44);
  // teacher's desk
  const tx = x + 1130;
  box(tx, GT - 175, 330, 22, T('#9a6a45'), 4, 2); box(tx + 10, GT - 153, 120, 160, T('#8a5a3b'), 4, 2); box(tx + 200, GT - 153, 120, 160, T('#8a5a3b'), 4, 2);
  for (let q = 0; q < 3; q++) box(tx + 50, GT - 140 + q * 50, 40, 8, T('#c9a45a'), 2, 3);
  circle(tx + 60, GT - 196, 18, T('#d0443a'), 3); seg(tx + 60, GT - 214, tx + 64, GT - 226, OL, 3); ell(tx + 72, GT - 222, 9, 4, T('#4f9e4a'), 2, -0.4);
  for (let k = 0; k < 3; k++) box(tx + 180 - k * 4, GT - 196 - k * 16, 110, 16, T(['#3a6fae', '#c0503a', '#e0b43a'][k]), 2.5, 2);
  box(tx + 120, GT - 224, 30, 50, T('#e8e2d0'), 3, 3); for (let k = 0; k < 3; k++) seg(tx + 128 + k * 7, GT - 224, tx + 126 + k * 8, GT - 258 + k * 6, T(['#e0b43a', '#c0392b', '#2c5fae'][k]), 4);
  // windows with radiators and small desks
  for (let k = 0; k < 2; k++) {
    const wx = x + 1640 + k * 280;
    windowAt(wx, GT - 660, 220, 380, { view: 'trees', cols: 2, rows: 3, frame: '#f4efe6', fw: 12 });
    box(wx + 10, GT - 220, 200, 100, T('#e8e4dc'), 3, 3); for (let q = 1; q < 10; q++) seg(wx + 10 + q * 20, GT - 214, wx + 10 + q * 20, GT - 126, rgba(OL, 0.35), 2);
    if (k === 0) plantPot(wx + 110, GT - 266, 0.45, '#c46a43', '#5f9e4a', t + i, 2);
    // student desk + chair
    const sx = wx + 20;
    box(sx, GT - 150, 180, 14, T('#d9b989'), 3, 2); seg(sx + 14, GT - 136, sx + 14, GT + 4, OL, 6); seg(sx + 166, GT - 136, sx + 166, GT + 4, OL, 6);
    seg(sx + 14, GT - 136, sx + 14, GT + 4, T('#6a8fbf'), 2); seg(sx + 166, GT - 136, sx + 166, GT + 4, T('#6a8fbf'), 2);
    box(sx + 30, GT - 166, 60, 16, T(r.pick(['#e0603a', '#3a86d6', '#43b05c'])), 2, 2);
    const chx = sx + 120 - k * 60; box(chx - 34, GT - 90, 68, 12, T(['#e0603a', '#3a86d6'][k]), 3, 4); box(chx - 30, GT - 170, 60, 50, T(['#e0603a', '#3a86d6'][k]), 3, 8); seg(chx - 26, GT - 78, chx - 30, GT + 6, OL, 5); seg(chx + 26, GT - 78, chx + 30, GT + 6, OL, 5); seg(chx - 24, GT - 122, chx - 26, GT - 90, OL, 5); seg(chx + 24, GT - 122, chx + 26, GT - 90, OL, 5);
  }
  // solar system poster
  const px = x + 1520, py = GT - 560;
  box(px - 8, py, 116, 170, T('#1d2340'), 3, 2);
  circle(px + 50, py + 28, 16, T('#f2c230')); for (let k = 0; k < 4; k++) { ctx.strokeStyle = rgba('#ffffff', 0.25); ctx.lineWidth = 1.5; ctx.beginPath(); ctx.ellipse(px + 50, py + 28, 24 + k * 16, 10 + k * 7, 0, 0, Math.PI); ctx.stroke(); circle(px + 50 + Math.cos(t * (0.6 - k * 0.1) + k) * (24 + k * 16), py + 28 + Math.abs(Math.sin(t * (0.6 - k * 0.1) + k)) * (10 + k * 7), 4 + (k % 2) * 2, T(['#c0a080', '#e0a050', '#5fa0d8', '#d0603a'][k])); }
  txt('PLANETS', px + 50, py + 150, 16, T('#f2c230'), 'center', SANS);
  // door with a small window, coat hooks with backpacks
  const dx = x + 2230;
  box(dx, GT - 470, 200, 480, T('#9a6a45'), 4, 2); box(dx - 12, GT - 482, 224, 16, T('#7a4f35'), 3, 2);
  windowAt(dx + 50, GT - 430, 100, 130, { view: 'skyline', cols: 1, rows: 1, frame: '#7a4f35', fw: 8, sill: false });
  box(dx + 160, GT - 250, 24, 12, T('#c9a45a'), 2.5, 4);
  txt('ROOM ' + (100 + (E.seed % 40)), dx + 100, GT - 270, 18, T('#f4efe4'), 'center', SANS);
  box(dx + 230, GT - 400, 230, 14, T('#7a4f35'), 3, 3);
  for (let k = 0; k < 3; k++) { const hx = dx + 260 + k * 75; seg(hx, GT - 386, hx, GT - 370, OL, 4); const bc = T(['#d0443a', '#3a86d6', '#f2b632'][(((k + i) % 3) + 3) % 3]); box(hx - 30, GT - 372, 60, 80, bc, 3, 14); box(hx - 20, GT - 330, 40, 30, shade(bc, -0.12), 2.5, 6); }
}

// ================================================================== BEDROOM
function wallpaper(R, base, motif, kind) {
  rect(R.x0 - 40, -1200, R.x1 - R.x0 + 80, GT + 1260, base);
  ctx.fillStyle = motif;
  const s = 70, ys = Math.floor(Math.max(R.y0, -1200) / s) * s;
  cells(R, s, (i, x) => {
    for (let y = ys, k = 0; y < GT; y += s, k++) {
      const ox = x + ((Math.floor(y / s) & 1) ? s / 2 : 0);
      if (kind === 0) { ctx.beginPath(); ctx.arc(ox, y, 4, 0, TAU); ctx.fill(); }
      else if (kind === 1) { ctx.beginPath(); ctx.ellipse(ox - 6, y, 9, 4, 0.6, 0, TAU); ctx.ellipse(ox + 6, y, 9, 4, -0.6, 0, TAU); ctx.fill(); }
      else ctx.fillRect(ox - 1, y - 10, 2, 20);
    }
  });
}
function bedroom() {
  const { T } = E, r0 = H(5);
  const M = 2500, OFF = -20;
  const base = T(r0.pick(['#dfe6ee', '#e8dccd', '#dde6d8', '#ead8dc'])), kind = r0.int(0, 2);
  room(0.92, 0.8, (R) => {
    wallpaper(R, base, shade(base, -0.07), kind);
    ceiling(R, T('#f7f3ec'), 30);
    cells(R, M, (i, x) => bedroomModule(i, x), OFF);
    baseboard(R, T('#f4efe6'), 24);
    ambience(R);
  });
  layer(1, (R) => woodFloor(R, r0.pick(['#c89a6a', '#b88a5e', '#d6ad7e']), 34));
  room(1, 0.8, (R) => cells(R, M, (i, x) => {
    const r = H(i, 52), rc = T(r.pick(['#c46a5a', '#5a7a9a', '#8a9a6a', '#b08aa0']));
    poly([x + 620, GT + 40, x + 1380, GT + 40, x + 1460, GT + 230, x + 540, GT + 230], rc, 3);
    poly([x + 650, GT + 60, x + 1350, GT + 60, x + 1410, GT + 210, x + 590, GT + 210], null); ctx.lineWidth = 6; ctx.strokeStyle = rgba('#ffffff', 0.35); ctx.stroke();
    ctx.strokeStyle = rgba('#ffffff', 0.25); ctx.lineWidth = 4; ctx.beginPath(); for (let k = 0; k < 6; k++) { const yy = GT + 80 + k * 22; ctx.moveTo(x + 640 - k * 6, yy); ctx.lineTo(x + 1360 + k * 6, yy); } ctx.stroke();
    floorLight(x + 120, 360); floorPool(x + 640, 300, 0.4 * E.lamp); if (E.night) { ctx.save(); ctx.globalAlpha = 0.5; floorPoolBlue(x + 300); ctx.restore(); }
  }, OFF));
}
function floorPoolBlue(x) { const g = ctx.createLinearGradient(0, GT, 0, GT + 240); g.addColorStop(0, 'rgba(150,170,255,0.18)'); g.addColorStop(1, 'rgba(150,170,255,0)'); poly([x - 180, GT, x + 180, GT, x + 300, GT + 240, x - 60, GT + 240], g); }
function curtain(x, y, w, h, col, side, t) {
  const sw = Math.sin(t * 1.1 + x * 0.01) * (E.wind ? 10 : 4);
  const T = E.T, c = T(col);
  ctx.beginPath(); ctx.moveTo(x, y);
  ctx.lineTo(x + w, y);
  ctx.quadraticCurveTo(x + w - side * w * 0.25 + sw, y + h * 0.55, x + w + sw * 0.5, y + h);
  for (let k = 0; k < 4; k++) ctx.quadraticCurveTo(x + w - (k + 0.5) * w / 4 + sw * 0.5, y + h + 10, x + w - (k + 1) * w / 4 + sw * 0.5, y + h);
  ctx.quadraticCurveTo(x - side * w * 0.1 + sw * 0.6, y + h * 0.55, x, y);
  ctx.closePath(); ctx.fillStyle = c; ctx.fill(); ctx.lineWidth = 4; ctx.strokeStyle = OL; ctx.stroke();
  ctx.strokeStyle = shade(c, -0.15); ctx.lineWidth = 3; ctx.beginPath(); for (let k = 1; k < 4; k++) { ctx.moveTo(x + k * w / 4, y + 6); ctx.quadraticCurveTo(x + k * w / 4 + sw * 0.4, y + h * 0.5, x + k * w / 4 + sw * 0.5, y + h - 4); } ctx.stroke();
}
function tableLamp(x, by, shadeC, on) {
  const T = E.T;
  if (on > 0) { glow(x, by - 110, 300, '#ffcf80', 0.42 * on); cone(x, by - 100, 70, 220, 110, '#ffd890', 0.35 * on); cone(x, by - 140, 70, 200, -120, '#ffd890', 0.25 * on); }
  ell(x, by - 4, 30, 7, T('#c9a45a'), 3); box(x - 5, by - 80, 10, 76, T('#c9a45a'), 3);
  ctx.beginPath(); ctx.moveTo(x - 36, by - 140); ctx.lineTo(x + 36, by - 140); ctx.lineTo(x + 50, by - 80); ctx.lineTo(x - 50, by - 80); ctx.closePath();
  ctx.fillStyle = on > 0.3 ? mix(T(shadeC), '#fff2c8', 0.55 * on) : T(shadeC); ctx.fill(); ctx.lineWidth = 4; ctx.strokeStyle = OL; ctx.stroke();
}
function bedroomModule(i, x) {
  const { t, T } = E, r = H(i, 51);
  // window with curtains
  const wx = x + 150, wy = GT - 650, ww = 300, wh = 360;
  windowAt(wx, wy, ww, wh, { view: r() < 0.6 ? 'trees' : 'city', cols: 2, rows: 2, frame: '#f6f1e8' });
  const cc = r.pick(['#5a7a9a', '#c48a5a', '#8a6a9a', '#6a8a6a', '#d0b48a']);
  curtain(wx - 80, wy - 40, 110, wh + 110, cc, -1, t); curtain(wx + ww - 30, wy - 40, 110, wh + 110, cc, 1, t + 0.5);
  box(wx - 110, wy - 52, ww + 220, 12, T('#6b4630'), 3, 6); circle(wx - 112, wy - 46, 10, T('#c9a45a'), 3); circle(wx + ww + 112, wy - 46, 10, T('#c9a45a'), 3);
  // frames above the bed
  frame(x + 760, GT - 650, 130, 160, H(i, 55)); frame(x + 920, GT - 690, 170, 210, H(i, 56)); frame(x + 1120, GT - 640, 120, 150, H(i, 57));
  // string lights over the bed
  const lit = E.night ? 1 : E.sunset ? 0.6 : 0.15;
  ctx.strokeStyle = rgba(OL, 0.7); ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x + 700, GT - 450); ctx.quadraticCurveTo(x + 850, GT - 380, x + 1000, GT - 440); ctx.quadraticCurveTo(x + 1150, GT - 380, x + 1300, GT - 450); ctx.stroke();
  for (let k = 0; k <= 16; k++) { const u = k / 16, seg2 = u < 0.5 ? u * 2 : (u - 0.5) * 2, x0 = u < 0.5 ? x + 700 : x + 1000; const bx = x0 + seg2 * 300, by = (u < 0.5 ? GT - 450 + (10) * seg2 : GT - 440 - 10 * seg2) + Math.sin(seg2 * Math.PI) * 35 + 6; const tw = 0.75 + 0.25 * Math.sin(t * 2 + k * 1.3); if (lit > 0.3) glow(bx, by, 26, '#ffd27a', 0.5 * lit * tw); circle(bx, by, 5, lit > 0.3 ? '#fff0b8' : T('#f4ead0'), 1.5); }
  // headboard and bed
  const bx = x + 700, bw = 600;
  const hb = T(r.pick(['#5f6f8a', '#b8a088', '#7a8f7a', '#9a6a6a', '#e0d6c8']));
  box(bx, GT - 380, bw, 300, hb, 4, [40, 40, 4, 4]);
  for (let k = 0; k < 5; k++) for (let q = 0; q < 2; q++) circle(bx + 70 + k * 115, GT - 330 + q * 60, 4, shade(hb, -0.2));
  // pillows
  box(bx + 50, GT - 268, 230, 76, T('#f8f6f0'), 4, 30); box(bx + 320, GT - 268, 230, 76, T('#f8f6f0'), 4, 30);
  box(bx + 210, GT - 252, 180, 66, T(r.pick(['#e0b48a', '#c46a5a', '#6a8aaa'])), 4, 24);
  // mattress top + blanket
  const blank = T(r.pick(['#3f6f8f', '#c4785a', '#7a9a7a', '#8a7aaa', '#d6c09a']));
  poly([bx + 10, GT - 200, bx + bw - 10, GT - 200, bx + bw + 30, GT - 130, bx - 30, GT - 130], T('#f2efe8'), 4);
  poly([bx + 5, GT - 175, bx + bw - 5, GT - 175, bx + bw + 30, GT - 130, bx - 30, GT - 130], blank, 4);
  rect(bx + 8, GT - 178, bw - 16, 12, T('#f8f6f0')); seg(bx + 8, GT - 166, bx + bw - 8, GT - 166, OL, 2.5);
  box(bx - 30, GT - 130, bw + 60, 96, blank, 4, [0, 0, 14, 14]);
  ctx.strokeStyle = rgba('#ffffff', 0.35); ctx.lineWidth = 3; ctx.beginPath(); for (let k = 1; k < 8; k++) { ctx.moveTo(bx - 30 + k * (bw + 60) / 8, GT - 128); ctx.lineTo(bx - 30 + k * (bw + 60) / 8, GT - 36); } ctx.moveTo(bx - 28, GT - 90); ctx.lineTo(bx + bw + 28, GT - 90); ctx.stroke();
  rect(bx - 20, GT - 34, bw + 40, 30, T('#6b4630')); box(bx - 20, GT - 34, bw + 40, 30, null, 3);
  // a book on the bed
  poly([bx + 420, GT - 150, bx + 490, GT - 156, bx + 496, GT - 142, bx + 426, GT - 136], T('#f4efe4'), 2.5);
  // nightstands
  for (const [k, nx] of [[0, x + 580], [1, x + 1320]]) {
    box(nx, GT - 180, 110, 190, T('#a57a52'), 4, 3); box(nx + 8, GT - 168, 94, 70, T('#b88a5e'), 2.5, 3); box(nx + 8, GT - 90, 94, 84, T('#b88a5e'), 2.5, 3); circle(nx + 55, GT - 133, 5, T('#c9a45a'), 2); circle(nx + 55, GT - 48, 5, T('#c9a45a'), 2);
    if (k === 0) tableLamp(nx + 55, GT - 180, r.pick(['#f2e6c8', '#e8d0b0', '#d8e0e8']), E.night ? 1 : E.sunset ? 0.6 : 0);
    else {
      for (let q = 0; q < 3; q++) box(nx + 12 + q * 3, GT - 196 - q * 15, 76 - q * 6, 15, T(['#3a6fae', '#c0503a', '#4f8f5a'][q]), 2.5, 2);
      box(nx + 70, GT - 250, 34, 22, T('#2b2d33'), 3, 4); txt(E.night ? '23:14' : E.morning ? '07:02' : E.sunset ? '19:40' : '14:25', nx + 87, GT - 239, 10, '#ff6b5a', 'center', SANS);
      box(nx + 20, GT - 260, 22, 34, rgba('#dff0f6', 0.6), 2.5, 3);
    }
  }
  // wardrobe
  const ax = x + 1500, aw = 360;
  const wd = T(r.pick(['#c89a6a', '#e8e2d6', '#8a6a4a', '#9aaab0']));
  box(ax - 10, GT - 540, aw + 20, 24, shade(wd, -0.1), 4, 2);
  box(ax, GT - 516, aw, 516, wd, 4, 2);
  seg(ax + aw / 2, GT - 506, ax + aw / 2, GT - 50, OL, 3);
  box(ax + 16, GT - 500, aw / 2 - 28, 440, null, 2.5, 3); box(ax + aw / 2 + 12, GT - 500, aw / 2 - 28, 440, null, 2.5, 3);
  const mg = ctx.createLinearGradient(ax + aw / 2 + 24, 0, ax + aw - 24, 0); mg.addColorStop(0, T('#cfe0e8')); mg.addColorStop(1, T('#eef5f8'));
  box(ax + aw / 2 + 30, GT - 470, aw / 2 - 64, 360, mg, 2.5, 60); poly([ax + aw / 2 + 50, GT - 200, ax + aw / 2 + 70, GT - 200, ax + aw - 60, GT - 420, ax + aw - 80, GT - 420], 'rgba(255,255,255,0.4)');
  box(ax + aw / 2 - 20, GT - 290, 8, 50, T('#c9a45a'), 2, 3); box(ax + aw / 2 + 12, GT - 290, 8, 50, T('#c9a45a'), 2, 3);
  rect(ax, GT - 36, aw, 36, shade(wd, -0.2)); box(ax, GT - 36, aw, 36, null, 3);
  box(ax + 40, GT - 610, 150, 70, T('#b0805a'), 3, 4); box(ax + 200, GT - 590, 110, 50, T('#d9c9a8'), 3, 4);
  // desk corner with laptop, lamp, shelf with plants
  const dx = x + 1950;
  box(dx + 40, GT - 470, 320, 12, T('#a57a52'), 3, 2);
  plantPot(dx + 90, GT - 470, 0.45, '#e8e0d0', '#4f9e4a', t + i, 2); for (let q = 0; q < 4; q++) box(dx + 160 + q * 22, GT - 530 + (q % 2) * 6, 18, 60 - (q % 2) * 6, T(['#c0503a', '#3a6fae', '#e0b43a', '#4f8f5a'][q]), 2, 2);
  frame(dx + 270, GT - 560, 70, 86, H(i, 58), '#2b2d33');
  box(dx, GT - 200, 400, 18, T('#c89a6a'), 4, 3); box(dx + 14, GT - 182, 14, 188, T('#a57a52'), 3); box(dx + 372, GT - 182, 14, 188, T('#a57a52'), 3);
  poly([dx + 130, GT - 202, dx + 270, GT - 202, dx + 262, GT - 210, dx + 138, GT - 210], T('#b9bec6'), 2.5);
  poly([dx + 145, GT - 210, dx + 255, GT - 210, dx + 262, GT - 290, dx + 152, GT - 290], T('#3a3d46'), 3);
  if (E.night || E.sunset) glow(dx + 205, GT - 250, 140, '#9fc4ff', 0.2);
  poly([dx + 152, GT - 214, dx + 252, GT - 214, dx + 258, GT - 284, dx + 158, GT - 284], E.night ? '#9fc4ff' : T('#cfe0ee'));
  tableLamp(dx + 330, GT - 200, '#e8e2d6', E.night ? 0.8 : 0);
  box(dx + 30, GT - 236, 56, 34, T('#f4f0e6'), 3, 4);
  chair(dx + 220, GT + 6, '#e8e2d6', -1);
}

// ================================================================== LIBRARY
function bookshelf(x0, x1, top, r, deep = '#5a3a24') {
  const T = E.T, wood = T(deep), inner = shade(wood, -0.35);
  box(x0, top, x1 - x0, GT - top + 10, wood, 4, 2);
  const sh = 108, n = Math.floor((GT - 150 - top) / sh);
  for (let k = 0; k < n; k++) {
    const y = top + 20 + k * sh;
    rect(x0 + 16, y, x1 - x0 - 32, sh - 14, inner);
    let px = x0 + 20; const rr = rng(Math.floor(x0) * 7 + k * 131);
    while (px < x1 - 24) {
      if (rr() < 0.04) { px += 40; continue; }
      const bw = 12 + rr() * 16, bh = sh - 32 - rr() * 30;
      if (px + bw > x1 - 20) break;
      const c = T(rr.pick(['#7a2e2e', '#2e4a6e', '#2e5a3e', '#a8742e', '#5e3a24', '#3e6a6a', '#8a5a2e', '#6a3a5a', '#c9a45a', '#a03a2e']));
      if (rr() < 0.06 && px + 70 < x1 - 20) { // leaning book
        poly([px, y + sh - 14, px + 14, y + sh - 14, px + 64, y + sh - 80, px + 50, y + sh - 86], c, 2); px += 60; continue;
      }
      rect(px, y + sh - 14 - bh, bw, bh, c);
      rect(px + 2, y + sh - 14 - bh + 8, bw - 4, 3, rgba('#e8c46a', 0.6)); rect(px + 2, y + sh - 30, bw - 4, 3, rgba('#e8c46a', 0.5));
      rect(px + bw - 2, y + sh - 14 - bh, 2, bh, rgba('#000000', 0.25));
      px += bw + 1;
    }
    rect(x0 + 10, y + sh - 14, x1 - x0 - 20, 14, shade(wood, 0.08)); seg(x0 + 10, y + sh - 14, x1 - 10, y + sh - 14, rgba(OL, 0.6), 2);
  }
  // cupboard base
  const cb = top + 20 + n * sh;
  for (let k = 0; k < 2; k++) box(x0 + 16 + k * (x1 - x0 - 32) / 2, cb + 6, (x1 - x0 - 32) / 2 - 6, GT - cb - 14, shade(wood, 0.06), 3, 3);
  box(x0 - 8, top - 18, x1 - x0 + 16, 22, shade(wood, 0.1), 4, 2);
}
function library() {
  const { T } = E, r0 = H(6);
  const M = 1600, OFF = 160;
  room(0.92, 0.74, (R) => {
    wallFill(R, T('#6b4a33'));
    const yc = TOP(10);
    rect(R.x0 - 40, -1200, R.x1 - R.x0 + 80, 1200 + yc, T('#3e2a1e'));
    cells(R, 200, (i, x) => box(x + 10, -1200, 180, 1190 + yc, T('#4a3224'), 3, 4));
    seg(R.x0 - 40, yc, R.x1 + 40, yc, OL, 4);
    cells(R, M, (i, x) => libraryModule(i, x), OFF);
    ambience(R);
  });
  layer(1, (R) => woodFloor(R, '#7a4f35', 30));
  room(1, 0.74, (R) => cells(R, M, (i, x) => {
    const rc = T('#7a2e2e');
    poly([R.x0 - 40, GT + 70, R.x1 + 40, GT + 70, R.x1 + 40, GT + 190, R.x0 - 40, GT + 190], rc);
    ctx.strokeStyle = T('#c9a45a'); ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(R.x0 - 40, GT + 84); ctx.lineTo(R.x1 + 40, GT + 84); ctx.moveTo(R.x0 - 40, GT + 176); ctx.lineTo(R.x1 + 40, GT + 176); ctx.stroke();
    floorLight(x + 640, 320); floorPool(x + 800, 360, 0.35 * Math.max(E.lamp, 0.3));
  }, OFF));
}
function libraryModule(i, x) {
  const { t, T } = E, r = H(i, 61);
  const top = TOP(50);
  bookshelf(x, x + 560, top, r); bookshelf(x + 1040, x + 1600, top, r);
  // plaques
  for (const [px, s] of [[x + 280, ['HISTORY', 'POETRY', 'SCIENCE', 'TRAVEL'][(i & 3)]], [x + 1320, ['FICTION', 'ART', 'MAPS', 'NATURE'][(i + 1) & 3]]]) { box(px - 70, top - 50, 140, 30, T('#c9a45a'), 3, 3); txt(s, px, top - 35, 17, T('#3e2a1e'), 'center', 'Georgia, serif'); }
  // paneling between shelves + arched window
  windowAt(x + 640, TOP(150), 320, GT - 280 - TOP(150), { view: r() < 0.5 ? 'trees' : 'city', cols: 2, rows: 3, frame: '#3e2a1e', fw: 12, arch: true, sill: true });
  box(x + 590, GT - 260, 420, 260, T('#5e3e2a'), 4, 2); for (let k = 0; k < 3; k++) box(x + 610 + k * 132, GT - 240, 116, 220, T('#6b4a33'), 3, 3);
  // wall sconces
  for (const sx of [x + 600, x + 1000]) { const on = Math.max(E.lamp, 0.25); glow(sx, 330, 140, '#ffcf80', 0.4 * on); box(sx - 6, 330, 12, 30, T('#c9a45a'), 2.5, 2); ell(sx, 316, 14, 20, on > 0.5 ? '#fff0c0' : T('#f4ead0'), 2.5); }
  // reading table with banker's lamp
  const tx = x + 610;
  box(tx, GT - 170, 380, 22, T('#4a3224'), 4, 2); box(tx + 16, GT - 148, 18, 158, T('#3e2a1e'), 3); box(tx + 346, GT - 148, 18, 158, T('#3e2a1e'), 3);
  const on = Math.max(E.lamp, 0.3);
  glow(tx + 90, GT - 220, 240, '#ffd890', 0.4 * on);
  box(tx + 60, GT - 182, 60, 12, T('#c9a45a'), 3, 3); seg(tx + 90, GT - 182, tx + 90, GT - 232, OL, 6); seg(tx + 90, GT - 182, tx + 90, GT - 230, T('#c9a45a'), 3);
  ctx.beginPath(); ctx.moveTo(tx + 40, GT - 226); ctx.quadraticCurveTo(tx + 90, GT - 268, tx + 140, GT - 226); ctx.closePath(); ctx.fillStyle = T('#2e6a4a'); ctx.fill(); ctx.lineWidth = 4; ctx.strokeStyle = OL; ctx.stroke();
  cone(tx + 90, GT - 226, 90, 180, 56, '#ffe0a0', 0.4 * on);
  poly([tx + 170, GT - 172, tx + 250, GT - 178, tx + 330, GT - 172, tx + 330, GT - 182, tx + 250, GT - 190, tx + 170, GT - 182], T('#f4efe4'), 2.5); seg(tx + 250, GT - 178, tx + 250, GT - 190, OL, 2);
  for (let k = 0; k < 3; k++) box(tx + 290 - k * 2, GT - 186 - (k + 1) * 14, 70, 14, T(['#7a2e2e', '#2e4a6e', '#a8742e'][k]), 2.5, 2);
  // rolling ladder
  const lx0 = x + 420, lx1 = x + 340;
  ctx.lineCap = 'round';
  for (const o of [0, 70]) { seg(lx0 + o, GT + 6, lx1 + o, top + 30, OL, 12); seg(lx0 + o, GT + 6, lx1 + o, top + 30, T('#8a5a3b'), 6); }
  for (let k = 1; k < 18; k++) { const u = k / 18, yy = lerp(GT, top + 30, u), xx = lerp(lx0, lx1, u); seg(xx, yy, xx + 70, yy, OL, 8); seg(xx, yy, xx + 70, yy, T('#a57a52'), 4); }
  ctx.lineCap = 'butt';
  seg(x + 20, top + 20, x + 540, top + 20, OL, 6); seg(x + 20, top + 20, x + 540, top + 20, T('#c9a45a'), 3);
}

// ================================================================== HOSPITAL
function hospital() {
  const { T } = E, r0 = H(7);
  const M = 2400, OFF = -160;
  const saved = E.lamp; E.lamp = Math.max(E.lamp, 0.35);
  room(0.92, 0.8, (R) => {
    wallFill(R, T(r0.pick(['#e8f2ef', '#eef0f4', '#f1efe8'])));
    rect(R.x0 - 40, GT - 240, R.x1 - R.x0 + 80, 320, T(r0.pick(['#cfe6df', '#d6deea', '#dfe8d4'])));
    box(R.x0 - 40, GT - 256, R.x1 - R.x0 + 80, 22, T('#b9c4c8'), 3, 2);
    officeCeiling(R, '#f6f7f7', 30, 800, 300);
    cells(R, M, (i, x) => hospitalModule(i, x), OFF);
    baseboard(R, T('#8fa3a8'), 16);
    ambience(R);
  });
  layer(1, (R) => {
    tileFloor(R, '#dfe6e4', '#d5ddda', 170);
    const g = ctx.createLinearGradient(0, GT, 0, GT + 120); g.addColorStop(0, 'rgba(255,255,255,0.25)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g; ctx.fillRect(R.x0 - 40, GT + 4, R.x1 - R.x0 + 80, 120);
  });
  room(1, 0.8, (R) => cells(R, M, (i, x) => { floorLight(x + 1290, 400); floorPool(x + 820, 360, 0.25 * E.lamp, '#fff4d8'); }, OFF));
  E.lamp = saved;
}
function hospitalModule(i, x) {
  const { t, T } = E, r = H(i, 71);
  // privacy curtain on a ceiling track
  const ty = TOP(60);
  seg(x + 20, ty, x + 520, ty, OL, 6); seg(x + 20, ty, x + 520, ty, T('#c9ccd2'), 3);
  const cc = T(r.pick(['#9fc7d6', '#b8d6b0', '#c9b8d9']));
  const sw = Math.sin(t * 0.6 + i) * 4;
  ctx.beginPath(); ctx.moveTo(x + 30, ty + 6); ctx.lineTo(x + 420, ty + 6);
  ctx.quadraticCurveTo(x + 430 + sw, (ty + GT) / 2, x + 440 + sw * 1.5, GT - 40);
  for (let k = 0; k < 8; k++) ctx.quadraticCurveTo(x + 440 - (k + 0.5) * 51 + sw, GT - 26, x + 440 - (k + 1) * 51 + sw, GT - 40);
  ctx.closePath(); ctx.fillStyle = cc; ctx.fill(); ctx.lineWidth = 4; ctx.strokeStyle = OL; ctx.stroke();
  ctx.save(); ctx.clip();
  rect(x + 20, ty + 6, 440, 90, rgba('#ffffff', 0.5)); for (let k = 0; k < 14; k++) circle(x + 40 + (k % 7) * 60, ty + 30 + Math.floor(k / 7) * 34, 3, rgba('#ffffff', 0.8));
  ctx.strokeStyle = shade(cc, -0.15); ctx.lineWidth = 3; ctx.beginPath(); for (let k = 1; k < 8; k++) { ctx.moveTo(x + 30 + k * 51, ty + 96); ctx.quadraticCurveTo(x + 30 + k * 51 + sw * 0.5, (ty + GT) / 2, x + 30 + k * 51 + sw, GT - 40); } ctx.stroke();
  ctx.restore();
  for (let k = 0; k < 9; k++) circle(x + 36 + k * 48, ty + 4, 5, T('#c9ccd2'), 2);
  // headwall panel with gas outlets and a reading light
  const hx = x + 620;
  box(hx, GT - 470, 480, 70, T('#e8eaec'), 3, 8);
  for (let k = 0; k < 4; k++) { circle(hx + 50 + k * 50, GT - 435, 12, T(['#4fae6a', '#f4f4f0', '#f2c230', '#3a86d6'][k]), 2.5); circle(hx + 50 + k * 50, GT - 435, 4, OL); }
  box(hx + 290, GT - 452, 60, 34, T('#f4f4f0'), 2.5, 4); circle(hx + 320, GT - 435, 6, '#d0443a', 2);
  const rl = E.night ? 0.9 : E.sunset ? 0.4 : 0;
  box(hx + 380, GT - 462, 80, 20, T('#d9dce2'), 3, 6); if (rl) { glow(hx + 420, GT - 430, 220, '#fff0c8', 0.35 * rl); cone(hx + 420, GT - 442, 70, 260, 220, '#fff0c8', 0.25 * rl); }
  // patient monitor on an arm
  const mx = x + 1140, my = GT - 580;
  seg(x + 1110, my + 70, x + 1140, my + 70, OL, 8);
  box(mx, my, 200, 140, T('#3a3d46'), 4, 10);
  rect(mx + 10, my + 10, 180, 120, '#10161c');
  ctx.save(); ctx.beginPath(); ctx.rect(mx + 10, my + 10, 180, 120); ctx.clip();
  ctx.strokeStyle = '#4fe07a'; ctx.lineWidth = 2.5; ctx.beginPath();
  const sp = 120, ph = (t * sp) % 180;
  for (let px = 0; px <= 170; px += 2) {
    const u = ((px + 180 - ph) % 180) / 60; const f = u - Math.floor(u);
    let v = 0; if (f > 0.2 && f < 0.24) v = -6; else if (f >= 0.24 && f < 0.28) v = 30; else if (f >= 0.28 && f < 0.32) v = -14; else if (f > 0.5 && f < 0.62) v = 5 * Math.sin((f - 0.5) / 0.12 * Math.PI);
    const yy = my + 50 - v; if (px === 0) ctx.moveTo(mx + 14 + px, yy); else ctx.lineTo(mx + 14 + px, yy);
  }
  ctx.stroke();
  rect(mx + 14 + ((180 - ph + 360) % 180) - 4, my + 14, 10, 70, '#10161c');
  ctx.strokeStyle = '#4fc8ff'; ctx.lineWidth = 2; ctx.beginPath(); for (let px = 0; px <= 120; px += 3) { const yy = my + 100 - Math.sin((px + t * 60) * 0.08) * 8; if (px === 0) ctx.moveTo(mx + 14 + px, yy); else ctx.lineTo(mx + 14 + px, yy); } ctx.stroke();
  txt(String(72 + Math.round(Math.sin(t * 0.3) * 2)), mx + 165, my + 40, 24, '#4fe07a', 'center', SANS);
  txt('98%', mx + 165, my + 100, 18, '#4fc8ff', 'center', SANS);
  ctx.restore();
  if (Math.sin(t * TAU / 0.9) > 0.7) circle(mx + 186, my + 20, 4, '#4fe07a');
  glow(mx + 100, my + 70, 160, '#4fe07a', 0.06 + 0.1 * E.lamp);
  // hand sanitizer + framed print
  box(x + 540, GT - 400, 44, 70, T('#f4f4f0'), 3, 6); rect(x + 548, GT - 360, 28, 14, T('#3a86d6')); box(x + 556, GT - 334, 12, 10, T('#c9ccd2'), 2, 2);
  frame(x + 1420, GT - 690, 200, 150, H(i, 72), '#f4f4f0');
  // IV stand
  const ix = x + 600;
  ell(ix, GT + 2, 50, 8, T('#8a8f99'), 3); for (const a of [-1, 0, 1]) circle(ix + a * 44, GT + 4, 6, OL);
  box(ix - 4, GT - 520, 8, 520, T('#c9ccd2'), 3);
  seg(ix - 40, GT - 520, ix + 40, GT - 520, OL, 5); seg(ix - 40, GT - 520, ix + 40, GT - 520, T('#c9ccd2'), 2);
  ctx.beginPath(); ctx.roundRect(ix - 64, GT - 510, 48, 80, 12); ctx.fillStyle = rgba('#e8f4f8', 0.8); ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = OL; ctx.stroke();
  rect(ix - 60, GT - 480, 40, 46, rgba(T('#bfe0f0'), 0.9)); rect(ix - 56, GT - 500, 32, 14, T('#ffffff'));
  box(ix - 46, GT - 430, 12, 26, rgba('#e8f4f8', 0.9), 2, 3);
  const dp = (t * 1.2 + i * 0.3) % 1; circle(ix - 40, GT - 424 + dp * 16, 2.5, '#9fd0ea');
  ctx.strokeStyle = rgba(OL, 0.6); ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(ix - 40, GT - 404); ctx.bezierCurveTo(ix - 40, GT - 300, ix + 80, GT - 330, ix + 120, GT - 240); ctx.stroke();
  // hospital bed (head on the left, backrest raised)
  const bx = x + 680, bw = 480, by = GT - 170;
  box(bx + 20, by + 30, bw - 40, 26, T('#c9ccd2'), 3, 4);
  for (const wx of [bx + 40, bx + bw - 40]) { seg(wx, by + 56, wx, GT - 14, OL, 7); seg(wx, by + 56, wx, GT - 14, T('#9aa0a8'), 3); circle(wx, GT - 6, 11, T('#3a3d46'), 3); }
  box(bx, by - 4, bw, 36, T('#f6f7f7'), 4, 8);
  poly([bx + 10, by, bx + 150, by, bx + 70, by - 150, bx - 20, by - 140], T('#f6f7f7'), 4);
  ell(bx + 50, by - 110, 60, 30, T('#ffffff'), 4, -1.1);
  const bl = T(r.pick(['#9fc7e6', '#b8d6c8', '#d6c8e6']));
  box(bx + 130, by - 22, bw - 120, 42, bl, 4, [14, 8, 8, 14]); rect(bx + 132, by - 18, 70, 36, T('#ffffff')); seg(bx + 202, by - 20, bx + 202, by + 18, OL, 2.5);
  box(bx + bw - 26, by - 70, 30, 110, T('#d9dce2'), 4, 8); box(bx + bw - 24, by - 42, 40, 56, T('#f4f4f0'), 3, 3); for (let k = 0; k < 3; k++) seg(bx + bw - 18, by - 30 + k * 12, bx + bw + 8, by - 30 + k * 12, rgba(OL, 0.5), 2);
  seg(bx + 170, by - 46, bx + 330, by - 46, OL, 6); seg(bx + 170, by - 46, bx + 330, by - 46, T('#c9ccd2'), 3); for (const sx of [bx + 180, bx + 320]) seg(sx, by - 46, sx, by - 6, OL, 5);
  // window with blinds, visitor chairs, side table with flowers
  windowAt(x + 1330, GT - 640, 420, 340, { view: r() < 0.5 ? 'trees' : 'city', cols: 2, rows: 1, frame: '#f4f4f0', blinds: 0.3 });
  const chairC = r.pick(['#5f8f9f', '#8f7f6f', '#6f8f6f']);
  for (const cx of [x + 1400, x + 1700]) { box(cx - 50, GT - 220, 100, 100, T(chairC), 4, 14); box(cx - 60, GT - 130, 120, 40, shade(T(chairC), 0.08), 4, 10); seg(cx - 50, GT - 90, cx - 54, GT + 4, OL, 6); seg(cx + 50, GT - 90, cx + 54, GT + 4, OL, 6); }
  box(x + 1500, GT - 160, 110, 16, T('#d9c9a8'), 3, 3); box(x + 1515, GT - 144, 80, 150, T('#c9b898'), 3, 3);
  box(x + 1530, GT - 230, 30, 70, rgba('#d8eef4', 0.8), 3, 6); for (let k = 0; k < 5; k++) { const a = -Math.PI / 2 + (k - 2) * 0.4; seg(x + 1545, GT - 228, x + 1545 + Math.cos(a) * 60, GT - 228 + Math.sin(a) * 60, T('#4f8f4a'), 3); circle(x + 1545 + Math.cos(a) * 64, GT - 228 + Math.sin(a) * 64, 10, T(['#f2b632', '#e86a8a', '#ffffff', '#e0603a', '#b07cff'][k]), 2); }
  box(x + 1575, GT - 200, 26, 40, rgba('#e8f4f8', 0.7), 2.5, 4);
  // room number by the door frame
  box(x + 1960, GT - 520, 260, 530, T('#d9dce2'), 4, 2); box(x + 1980, GT - 500, 220, 510, T('#e8ecee'), 3, 2);
  windowAt(x + 2040, GT - 440, 100, 140, { view: 'skyline', cols: 1, rows: 1, frame: '#c9ccd2', fw: 8, sill: false });
  box(x + 2170, GT - 280, 16, 50, T('#9aa0a8'), 2.5, 4);
  box(x + 1990, GT - 600, 120, 50, T('#3a86d6'), 3, 6); txt(String(200 + (E.seed % 60)), x + 2050, GT - 575, 26, '#ffffff', 'center', SANS);
}

// ================================================================== SHOP (supermarket)
function product(px, by, kind, c, r) {
  const T = E.T;
  if (kind === 0) { // cereal box
    const w = 34, h = 70 + r() * 16;
    rect(px, by - h, w, h, c); rect(px + 4, by - h + 10, w - 8, 18, '#ffffff'); circle(px + w / 2, by - h / 2 + 10, 8, shade(c, 0.4)); rect(px + w - 4, by - h, 4, h, rgba('#000000', 0.15));
    return w + 3;
  }
  if (kind === 1) { // cans
    const w = 26, h = 40;
    for (let k = 0; k < 2; k++) { rect(px, by - h * (k + 1), w, h - 2, c); rect(px, by - h * (k + 1) + 12, w, 12, '#f4f4f0'); rect(px + 2, by - h * (k + 1), w - 4, 4, '#c9ccd2'); }
    return w + 2;
  }
  if (kind === 2) { // bottles
    const w = 24, h = 72;
    ctx.beginPath(); ctx.roundRect(px, by - h + 22, w, h - 22, 6); ctx.fillStyle = c; ctx.fill(); rect(px + 7, by - h + 4, 10, 20, c); rect(px + 6, by - h, 12, 7, '#f4f4f0'); rect(px + 2, by - 44, w - 4, 18, '#f4f4f0'); rect(px + 4, by - h + 26, 4, 30, rgba('#ffffff', 0.35));
    return w + 4;
  }
  // bags / jars
  const w = 36, h = 46 + r() * 10;
  ctx.beginPath(); ctx.moveTo(px + 2, by); ctx.lineTo(px, by - h + 8); ctx.lineTo(px + 6, by - h); ctx.lineTo(px + w - 6, by - h); ctx.lineTo(px + w, by - h + 8); ctx.lineTo(px + w - 2, by); ctx.closePath(); ctx.fillStyle = c; ctx.fill();
  rect(px + 6, by - h + 14, w - 12, 14, rgba('#ffffff', 0.85));
  return w + 3;
}
function shop() {
  const { T } = E, r0 = H(8);
  const M = 2400, OFF = -200;
  const saved = E.lamp; E.lamp = Math.max(E.lamp, 0.6);
  room(0.92, 0.8, (R) => {
    wallFill(R, T('#eef1f0'));
    rect(R.x0 - 40, GT - 620, R.x1 - R.x0 + 80, 70, T(r0.pick(['#2e7d5a', '#c0503a', '#2f5f8f'])));
    officeCeiling(R, '#f3f3f1', 30, 400, 340);
    cells(R, M, (i, x) => shopModule(i, x), OFF);
    ambience(R);
  });
  layer(1, (R) => {
    tileFloor(R, '#eef0ee', '#e2e6e4', 200);
    // glossy reflections of the shelves
    const g = ctx.createLinearGradient(0, GT, 0, GT + 160); g.addColorStop(0, 'rgba(120,130,140,0.18)'); g.addColorStop(1, 'rgba(120,130,140,0)');
    ctx.fillStyle = g; ctx.fillRect(R.x0 - 40, GT + 2, R.x1 - R.x0 + 80, 160);
  });
  room(1, 0.8, (R) => cells(R, M, (i, x) => { for (let k = 0; k < 6; k++) floorPool(x + 200 + k * 400, 300, 0.12, '#ffffff'); }, OFF));
  E.lamp = saved;
}
function shopModule(i, x) {
  const { t, T } = E, r = H(i, 81);
  // hanging aisle signs
  for (const [k, sx] of [[0, 840], [1, 1560]]) {
    const sy = GT - 760, sw2 = Math.sin(t * 0.5 + k + i) * 0.01;
    ctx.save(); ctx.translate(x + sx, TOP(30)); ctx.rotate(sw2); ctx.translate(-(x + sx), -TOP(30));
    seg(x + sx - 100, TOP(30), x + sx - 100, sy, OL, 2); seg(x + sx + 100, TOP(30), x + sx + 100, sy, OL, 2);
    box(x + sx - 140, sy, 280, 64, T('#2f5f8f'), 4, 8);
    const labels = [['3', 'Snacks · Cereal'], ['4', 'Drinks · Dairy'], ['5', 'Pasta · Rice'], ['6', 'Baking · Tea']][(((i * 2 + k) % 4) + 4) % 4];
    circle(x + sx - 106, sy + 32, 20, '#ffffff'); txt(labels[0], x + sx - 106, sy + 33, 24, T('#2f5f8f'), 'center', SANS);
    txt(labels[1], x + sx + 14, sy + 33, 22, '#ffffff', 'center', SANS);
    ctx.restore();
  }
  // checkout with a street window behind it
  windowAt(x + 40, GT - 560, 380, 280, { view: 'street', cols: 2, rows: 1, frame: '#c9ccd2', fw: 12, sill: false });
  txt('THANK YOU', x + 230, GT - 590, 22, T('#2e7d5a'), 'center', SANS);
  const cx = x + 30;
  box(cx, GT - 190, 400, 200, T('#d9dce2'), 4, 4); rect(cx + 10, GT - 180, 380, 30, '#2b2d33');
  ctx.save(); ctx.beginPath(); ctx.rect(cx + 10, GT - 180, 280, 30); ctx.clip(); for (let k = -1; k < 16; k++) rect(cx + 10 + ((k * 24 + t * 40) % 400), GT - 180, 3, 30, '#4a4d56'); ctx.restore();
  box(cx + 290, GT - 196, 100, 18, T('#b9bec6'), 3, 3); rect(cx + 300, GT - 182, 80, 4, (Math.floor(t * 3) % 2) ? '#ff4040' : '#a02020');
  box(cx + 20, GT - 160, 360, 140, T('#c9ced6'), 3, 4);
  seg(cx + 340, GT - 196, cx + 340, GT - 330, OL, 8); box(cx + 290, GT - 400, 110, 76, T('#2b2d33'), 4, 6); rect(cx + 298, GT - 392, 94, 60, E.night ? '#bfe0ff' : '#d8ecff'); txt('12.40', cx + 345, GT - 362, 20, '#2b4f7f', 'center', SANS);
  // a paper bag of groceries + basket
  poly([cx + 40, GT - 196, cx + 120, GT - 196, cx + 114, GT - 290, cx + 46, GT - 290], T('#c9a06a'), 3);
  seg(cx + 60, GT - 290, cx + 40, GT - 380, OL, 10); seg(cx + 60, GT - 290, cx + 41, GT - 378, T('#e0b060'), 6);
  for (let k = 0; k < 4; k++) ell(cx + 90 + (k - 1.5) * 10, GT - 300 - (k % 2) * 8, 12, 18, T('#5fae4a'), 2, (k - 1.5) * 0.3);
  box(cx + 150, GT - 230, 110, 40, T('#d0443a'), 3, 6); ctx.lineWidth = 4; ctx.strokeStyle = OL; ctx.beginPath(); ctx.arc(cx + 205, GT - 230, 40, Math.PI, 0); ctx.stroke();
  circle(cx + 175, GT - 236, 14, T('#f08a2c'), 2); circle(cx + 205, GT - 240, 14, T('#e0403a'), 2); circle(cx + 233, GT - 236, 13, T('#8bc34a'), 2);
  // gondola shelves full of products
  const gx = x + 480, gw = 860, gtop = GT - 540;
  box(gx, gtop, gw, GT - gtop + 10, T('#e4e7ea'), 4, 2);
  box(gx - 8, gtop - 40, gw + 16, 40, T(r.pick(['#c0503a', '#2e7d5a', '#e08a2a'])), 4, 4);
  txt(['SNACKS & CEREAL', 'PANTRY', 'BREAKFAST', 'DRINKS'][((i % 4) + 4) % 4], gx + gw / 2, gtop - 19, 24, '#ffffff', 'center', SANS);
  const shelfY = [gtop + 120, gtop + 240, gtop + 360, gtop + 470];
  const pal = ['#d0443a', '#3a6fae', '#f2b632', '#43a05c', '#8a5ab0', '#e07a3a', '#2a9d8f', '#c9a06a', '#f4f0e6', '#7a3a2a'];
  shelfY.forEach((sy, k) => {
    const rr = rng(E.seed + i * 41 + k * 7); let px = gx + 14;
    const kind = (k + i * 3 + 400) % 4;
    let run = rr.pick(pal), cnt = 0;
    while (px < gx + gw - 50) { if (cnt++ % (3 + (k % 3)) === 0) run = rr.pick(pal); px += product(px, sy, kind, T(run), rr); }
    box(gx + 6, sy, gw - 12, 16, T('#f4f4f0'), 3, 2);
    for (let q = 0; q < 8; q++) { const tx = gx + 40 + q * 104; const sale = rng(E.seed + i * 13 + k * 31 + q)() < 0.18; box(tx, sy + 2, 40, 12, sale ? T('#ffd23a') : T('#ffffff'), 1.5, 1); if (sale) { box(tx + 4, sy + 14, 34, 22, T('#ffd23a'), 2, 2); txt('-30%', tx + 21, sy + 25, 12, T('#c0392b'), 'center', SANS); } }
  });
  // SALE starburst on top of the gondola
  const bx = gx + gw - 110, by = gtop - 110;
  ctx.save(); ctx.translate(bx, by); ctx.rotate(Math.sin(t * 1.5 + i) * 0.05);
  ctx.beginPath(); for (let k = 0; k < 24; k++) { const a = (k / 24) * TAU, rr = k % 2 ? 46 : 60; ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); } ctx.closePath(); ctx.fillStyle = T('#ffd23a'); ctx.fill(); ctx.lineWidth = 4; ctx.strokeStyle = OL; ctx.stroke();
  txt('SALE', 0, -10, 24, T('#c0392b'), 'center', SANS); txt('−30%', 0, 16, 18, T('#c0392b'), 'center', SANS);
  ctx.restore();
  // refrigerated cabinets
  const fx = x + 1380, fw = 470;
  box(fx - 10, GT - 610, fw + 20, 50, T('#2f5f8f'), 4, 4); txt('DAIRY · FRESH', fx + fw / 2, GT - 585, 24, '#ffffff', 'center', SANS);
  box(fx, GT - 560, fw, 570, T('#c9ccd2'), 4, 4);
  for (let d = 0; d < 3; d++) {
    const dx = fx + 12 + d * (fw - 24) / 3, dw = (fw - 24) / 3 - 8;
    rect(dx, GT - 548, dw, 520, '#eaf6fb');
    glow(dx + dw / 2, GT - 520, 170, '#ffffff', 0.5);
    for (let k = 0; k < 4; k++) {
      const sy = GT - 430 + k * 110; rect(dx, sy, dw, 5, '#b9c9d2');
      const rr = rng(E.seed + i * 5 + d * 11 + k); let px = dx + 6;
      while (px < dx + dw - 30) px += product(px, sy, k % 2 ? 2 : 1, T(rr.pick(['#f4f4f0', '#3a86d6', '#f2b632', '#e86a4a', '#5fae4a'])), rr);
    }
    rect(dx, GT - 548, dw, 520, 'rgba(210,235,245,0.22)');
    poly([dx + 10, GT - 40, dx + 30, GT - 40, dx + dw - 10, GT - 520, dx + dw - 30, GT - 520], 'rgba(255,255,255,0.22)');
    box(dx, GT - 548, dw, 520, null, 3, 2);
    box(dx + dw - 16, GT - 340, 8, 90, T('#9aa0a8'), 2, 3);
  }
  // fruit & veg crates
  const vx = x + 1900;
  box(vx, GT - 130, 460, 140, T('#8a5a3b'), 4, 2);
  const fruits = [['#e0403a', 'Apples', '2.49'], ['#f08a2c', 'Oranges', '2.99'], ['#f2d03a', 'Lemons', '0.60'], ['#6aae4a', 'Limes', '0.50']];
  fruits.forEach(([c, n, p], k) => {
    const cx2 = vx + 10 + k * 112;
    poly([cx2, GT - 130, cx2 + 104, GT - 130, cx2 + 104, GT - 230, cx2, GT - 200], T('#c9955f'), 3);
    ctx.save(); ctx.beginPath(); ctx.rect(cx2, GT - 260, 104, 70); ctx.clip();
    for (let q = 0; q < 14; q++) circle(cx2 + 14 + (q % 5) * 20 + (Math.floor(q / 5) % 2) * 10, GT - 208 - Math.floor(q / 5) * 16 - (q % 5) * 5, 13, T(c), 2);
    ctx.restore();
    box(cx2 + 18, GT - 120, 70, 44, T('#2b302e'), 2.5, 3); txt(n, cx2 + 53, GT - 108, 13, '#f4f1e8', 'center', FONT, 'normal'); txt(p, cx2 + 53, GT - 89, 15, '#ffe9a0');
  });
  // bananas and greens on top shelf
  box(vx + 10, GT - 330, 440, 14, T('#6b4630'), 3, 2);
  for (let k = 0; k < 3; k++) { ctx.strokeStyle = OL; ctx.lineWidth = 3; ctx.fillStyle = T('#f2c230'); const bx2 = vx + 50 + k * 60; ctx.beginPath(); ctx.moveTo(bx2 - 26, GT - 346); ctx.quadraticCurveTo(bx2, GT - 380, bx2 + 28, GT - 352); ctx.quadraticCurveTo(bx2, GT - 362, bx2 - 26, GT - 336); ctx.closePath(); ctx.fill(); ctx.stroke(); }
  for (let k = 0; k < 4; k++) { const gx2 = vx + 270 + k * 44; for (let q = 0; q < 4; q++) ell(gx2 + (q - 1.5) * 8, GT - 350 - (q % 2) * 10, 10, 22, T(k % 2 ? '#4f9e4a' : '#6ab84a'), 2, (q - 1.5) * 0.35); }
}

// ================================================================== WORKSHOP
function toolShape(kind, x, y, T) {
  ctx.lineCap = 'round';
  if (kind === 'hammer') { seg(x, y, x, y + 110, OL, 12); seg(x, y, x, y + 110, T('#b07a4a'), 7); box(x - 26, y - 10, 52, 22, T('#5a5f66'), 3, 3); }
  else if (kind === 'wrench') { seg(x, y, x, y + 120, OL, 12); seg(x, y, x, y + 120, T('#b9bec6'), 7); ctx.beginPath(); ctx.arc(x, y, 14, 0, TAU); ctx.fillStyle = T('#b9bec6'); ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = OL; ctx.stroke(); rect(x - 5, y - 16, 10, 14, T('#a98a5a')); }
  else if (kind === 'saw') { poly([x - 20, y, x + 20, y, x + 30, y + 130, x - 10, y + 150], T('#c9ccd2'), 3); box(x - 26, y - 34, 52, 40, T('#c0503a'), 3, 10); circle(x, y - 14, 8, T('#a03a2a')); ctx.strokeStyle = OL; ctx.lineWidth = 1.5; ctx.beginPath(); for (let k = 0; k < 12; k++) { ctx.moveTo(x + 20 + k * 0.8, y + k * 11); ctx.lineTo(x + 26 + k * 0.8, y + k * 11 + 5); } ctx.stroke(); }
  else if (kind === 'screwdriver') { box(x - 7, y, 14, 46, T('#e0b43a'), 3, 5); seg(x, y + 46, x, y + 100, OL, 6); seg(x, y + 46, x, y + 100, T('#c9ccd2'), 2.5); }
  else if (kind === 'pliers') { seg(x - 10, y + 100, x + 4, y + 30, OL, 10); seg(x + 10, y + 100, x - 4, y + 30, OL, 10); seg(x - 10, y + 100, x + 4, y + 40, T('#d0443a'), 5); seg(x + 10, y + 100, x - 4, y + 40, T('#d0443a'), 5); poly([x - 6, y + 30, x + 6, y + 30, x + 2, y, x - 2, y], T('#9aa0a8'), 2.5); }
  else if (kind === 'tape') { circle(x, y + 30, 26, T('#f2c230'), 3); circle(x, y + 30, 10, T('#2b2d33')); rect(x + 18, y + 48, 18, 8, T('#c9ccd2')); }
  else if (kind === 'square') { poly([x - 30, y, x - 16, y, x - 16, y + 110, x + 40, y + 110, x + 40, y + 124, x - 30, y + 124], T('#c9ccd2'), 3); }
  else if (kind === 'clamp') { ctx.lineWidth = 9; ctx.strokeStyle = OL; ctx.beginPath(); ctx.moveTo(x - 20, y + 10); ctx.lineTo(x - 20, y + 90); ctx.lineTo(x + 20, y + 90); ctx.moveTo(x - 20, y + 10); ctx.lineTo(x + 20, y + 10); ctx.stroke(); ctx.lineWidth = 5; ctx.strokeStyle = T('#3a6fae'); ctx.stroke(); seg(x + 14, y + 10, x + 14, y + 70, OL, 4); box(x + 6, y + 66, 18, 30, T('#d0443a'), 2.5, 4); }
  ctx.lineCap = 'butt';
}
function workshop() {
  const { T } = E, r0 = H(9);
  const M = 2300, OFF = -100;
  const saved = E.lamp; E.lamp = Math.max(E.lamp, 0.35);
  room(0.92, 0.8, (R) => {
    // painted block wall
    const wc = T(r0.pick(['#b9bfc2', '#c9c2b2', '#b2bfb6']));
    wallFill(R, wc);
    ctx.strokeStyle = shade(wc, -0.1); ctx.lineWidth = 2; ctx.beginPath();
    for (let y = GT, k = 0; y > R.y0 - 60; y -= 50, k++) { ctx.moveTo(R.x0 - 40, y); ctx.lineTo(R.x1 + 40, y); const o = (k % 2) * 60; for (let x = Math.floor(R.x0 / 120) * 120 - 120 + o; x < R.x1 + 120; x += 120) { ctx.moveTo(x, y); ctx.lineTo(x, y - 50); } }
    ctx.stroke();
    // exposed joists
    const yc = TOP(20);
    rect(R.x0 - 40, -1200, R.x1 - R.x0 + 80, 1200 + yc, T('#8a6a4a'));
    cells(R, 180, (i, x) => box(x, -1200, 40, 1200 + yc + 30, T('#a57a52'), 3, 2));
    seg(R.x0 - 40, yc, R.x1 + 40, yc, OL, 4);
    cells(R, M, (i, x) => workshopModule(i, x), OFF);
    ambience(R);
  });
  layer(1, (R) => {
    const c = T('#a9a49a');
    const g = ctx.createLinearGradient(0, GT, 0, GT + 500); g.addColorStop(0, shade(c, -0.12)); g.addColorStop(1, shade(c, 0.05));
    ctx.fillStyle = g; ctx.fillRect(R.x0 - 40, GT, R.x1 - R.x0 + 80, 1400);
    cells(R, 900, (i, x) => { seg(x, GT, x - (x - R.cx) * 0.9, GT + 600, rgba('#000000', 0.12), 2); });
    seg(R.x0 - 40, GT + 150, R.x1 + 40, GT + 150, rgba('#000000', 0.1), 2);
    // sawdust and shavings
    cells(R, 60, (i, x) => {
      const r = H(i, 93);
      for (let k = 0; k < 4; k++) { ctx.fillStyle = rgba('#e8cf9a', 0.5 + r() * 0.4); ctx.fillRect(x + r() * 60, GT + 6 + r() * 200, 3 + r() * 4, 2 + r() * 2); }
      if (r() < 0.25) { ctx.strokeStyle = T('#e0c088'); ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(x + r() * 50, GT + 30 + r() * 160, 6 + r() * 5, r() * 3, r() * 3 + 4.5); ctx.stroke(); }
      if (r() < 0.05) ell(x + 30, GT + 80 + r() * 100, 40, 9, rgba('#3a3530', 0.18));
    });
    seg(R.x0 - 40, GT, R.x1 + 40, GT, OL, 4);
  });
  room(1, 0.8, (R) => cells(R, M, (i, x) => floorPool(x + 620, 520, 0.18 + 0.25 * E.lamp), OFF));
  E.lamp = saved;
}
function workshopModule(i, x) {
  const { t, T } = E, r = H(i, 91);
  // small dusty window
  windowAt(x + 30, GT - 620, 200, 200, { view: 'trees', cols: 2, rows: 2, frame: '#8a8f99', fw: 10 });
  ctx.fillStyle = 'rgba(230,220,190,0.18)'; ctx.fillRect(x + 30, GT - 620, 200, 200);
  // pegboard with tools
  const px = x + 280, py = GT - 590, pw = 680, ph = 330;
  box(px, py, pw, ph, T('#b88a5a'), 4, 3);
  ctx.fillStyle = shade(T('#b88a5a'), -0.3);
  for (let yy = py + 14; yy < py + ph - 8; yy += 22) for (let xx = px + 14; xx < px + pw - 8; xx += 22) ctx.fillRect(xx, yy, 3, 3);
  const tools = ['saw', 'hammer', 'wrench', 'wrench', 'screwdriver', 'screwdriver', 'screwdriver', 'pliers', 'tape', 'square', 'clamp', 'hammer'];
  tools.forEach((k, j) => toolShape(k, px + 50 + j * 54, py + 40 + (j % 2) * 30 + (k === 'screwdriver' ? 40 : 0), T));
  // workbench
  const bx = x + 260, bw = 720, by = GT - 210;
  box(bx + 20, by + 30, 26, GT - by - 20, T('#8a5a3b'), 3); box(bx + bw - 46, by + 30, 26, GT - by - 20, T('#8a5a3b'), 3);
  box(bx + 20, GT - 70, bw - 40, 18, T('#a57a52'), 3, 2);
  box(bx + 80, GT - 140, 150, 70, T('#d0443a'), 4, 6); box(bx + 130, GT - 160, 50, 22, null, 4, 6); rect(bx + 84, GT - 118, 142, 6, rgba('#000000', 0.2));
  for (let k = 0; k < 3; k++) { const cx = bx + 300 + k * 70; box(cx, GT - 136, 56, 66, T(['#3a6fae', '#e8e2d6', '#4f8f5a'][k]), 3, 4); rect(cx, GT - 136, 56, 10, T('#9aa0a8')); rect(cx + 6, GT - 116, 44, 22, rgba('#ffffff', 0.6)); }
  box(bx, by, bw, 34, T('#c89a6a'), 4, 3);
  ctx.strokeStyle = rgba('#7a4a2a', 0.35); ctx.lineWidth = 2; ctx.beginPath(); for (let k = 0; k < 3; k++) { ctx.moveTo(bx + 10, by + 9 + k * 8); ctx.bezierCurveTo(bx + 200, by + 4 + k * 8, bx + 400, by + 16 + k * 8, bx + bw - 10, by + 8 + k * 8); } ctx.stroke();
  // vise
  box(bx + bw - 30, by - 40, 60, 40, T('#3a6fae'), 3, 4); box(bx + bw - 20, by - 56, 40, 18, T('#2f5f8f'), 3, 3); seg(bx + bw + 30, by - 22, bx + bw + 70, by - 22, OL, 6);
  // planks, plane, mug, pencil
  box(bx + 40, by - 18, 300, 18, T('#e0c08a'), 3, 2); box(bx + 60, by - 34, 220, 16, T('#d6b07a'), 3, 2);
  box(bx + 380, by - 34, 90, 34, T('#3a6fae'), 3, 6); box(bx + 400, by - 52, 26, 20, T('#b07a4a'), 3, 5);
  box(bx + 520, by - 44, 34, 44, T('#f4f0e6'), 3, 4); ctx.lineWidth = 3; ctx.strokeStyle = OL; ctx.beginPath(); ctx.arc(bx + 556, by - 22, 10, -1.3, 1.3); ctx.stroke();
  seg(bx + 590, by - 6, bx + 650, by - 14, OL, 6); seg(bx + 590, by - 6, bx + 646, by - 13, T('#f2c230'), 3);
  ctx.fillStyle = rgba('#f0dca8', 0.8); for (let k = 0; k < 18; k++) { const rr = rng(i * 7 + k); ctx.fillRect(bx + 30 + rr() * (bw - 60), by - 3, 3 + rr() * 3, 3); }
  // half-built wooden chair with a clamp
  const cx = x + 1060, wood = T('#d6b07a'), woodD = T('#b88a5a');
  box(cx - 60, GT - 150, 14, 156, wood, 3); box(cx + 46, GT - 150, 14, 156, wood, 3);
  box(cx - 64, GT - 170, 128, 24, woodD, 3, 3);
  box(cx + 40, GT - 380, 16, 214, wood, 3); box(cx - 56, GT - 320, 14, 154, wood, 3);
  box(cx - 50, GT - 330, 100, 22, wood, 3, 3);
  seg(cx - 56, GT - 60, cx + 56, GT - 60, OL, 8); seg(cx - 56, GT - 60, cx + 56, GT - 60, wood, 4);
  toolShape('clamp', cx + 50, GT - 370, T);
  poly([cx + 100, GT + 4, cx + 116, GT + 4, cx + 150, GT - 150, cx + 136, GT - 152], wood, 3);
  // metal shelving with boxes and jars
  const sx = x + 1260, sw = 380;
  for (const ux of [sx, sx + sw - 14]) box(ux, GT - 600, 14, 610, T('#6a6f78'), 3);
  for (let k = 0; k < 4; k++) {
    const sy = GT - 450 + k * 140; box(sx, sy, sw, 12, T('#8a8f99'), 3, 2);
    const rr = rng(E.seed + i * 9 + k); let ux = sx + 20;
    while (ux < sx + sw - 60) {
      const kind = rr();
      if (kind < 0.45) { const w = 70 + rr() * 30, h = 50 + rr() * 50; box(ux, sy - h, w, h, T('#c9a06a'), 3, 2); seg(ux + w / 2, sy - h, ux + w / 2, sy - h + 12, rgba(OL, 0.5), 3); rect(ux + 10, sy - h / 2 - 8, w - 20, 16, T('#f4f0e6')); ux += w + 6; }
      else if (kind < 0.8) { const w = 32; box(ux, sy - 46, w, 46, rgba('#dfeef2', 0.75), 2.5, 5); box(ux - 2, sy - 52, w + 4, 8, T(rr.pick(['#d0443a', '#3a6fae', '#e0b43a'])), 2, 2); ctx.fillStyle = T(rr.pick(['#9aa0a8', '#c9a45a', '#6a6f78'])); for (let q = 0; q < 6; q++) ctx.fillRect(ux + 4 + (q % 3) * 8, sy - 10 - Math.floor(q / 3) * 8, 6, 5); ux += w + 8; }
      else { const w = 46; box(ux, sy - 54, w, 54, T(rr.pick(['#e8e2d6', '#3a6fae', '#d0443a'])), 3, 4); rect(ux, sy - 54, w, 8, T('#9aa0a8')); ux += w + 8; }
    }
  }
  // bicycle hanging on the wall
  const hx = x + 1760, hy = GT - 560;
  seg(hx - 90, hy - 80, hx - 90, hy - 50, OL, 6); seg(hx + 90, hy - 80, hx + 90, hy - 50, OL, 6);
  const wheel = (wx, wy) => { circle(wx, wy, 70, null, 8); ctx.strokeStyle = T('#2b2d33'); ctx.lineWidth = 6; ctx.beginPath(); ctx.arc(wx, wy, 70, 0, TAU); ctx.stroke(); ctx.strokeStyle = rgba(T('#c9ccd2'), 0.9); ctx.lineWidth = 1.5; ctx.beginPath(); for (let k = 0; k < 12; k++) { const a = k * TAU / 12; ctx.moveTo(wx, wy); ctx.lineTo(wx + Math.cos(a) * 66, wy + Math.sin(a) * 66); } ctx.stroke(); circle(wx, wy, 7, T('#9aa0a8'), 2); };
  wheel(hx - 100, hy + 40); wheel(hx + 100, hy + 40);
  const fc = T(r.pick(['#2e7d6b', '#c0503a', '#3a6fae', '#e0b43a']));
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const fr = [[hx - 100, hy + 40], [hx - 10, hy + 40], [hx - 40, hy - 40], [hx + 70, hy - 40], [hx + 100, hy + 40]];
  ctx.beginPath(); ctx.moveTo(...fr[0]); ctx.lineTo(...fr[1]); ctx.lineTo(...fr[2]); ctx.closePath(); ctx.moveTo(...fr[1]); ctx.lineTo(...fr[3]); ctx.lineTo(...fr[2]); ctx.moveTo(...fr[3]); ctx.lineTo(...fr[4]);
  ctx.strokeStyle = OL; ctx.lineWidth = 11; ctx.stroke(); ctx.strokeStyle = fc; ctx.lineWidth = 6; ctx.stroke();
  seg(hx - 44, hy - 40, hx - 50, hy - 60, OL, 6); box(hx - 74, hy - 70, 50, 14, T('#2b2d33'), 2, 6);
  seg(hx + 70, hy - 40, hx + 66, hy - 66, OL, 6); seg(hx + 66, hy - 66, hx + 90, hy - 70, OL, 6);
  circle(hx - 10, hy + 40, 14, T('#9aa0a8'), 3);
  ctx.lineCap = 'butt'; ctx.lineJoin = 'miter';
  // hanging bulb (swinging a little)
  const bulbX = x + 620, bulbY = GT - 640, a = Math.sin(t * 0.9 + i) * 0.035;
  const top = TOP(20);
  const lx = bulbX + Math.sin(a) * (bulbY - top), ly = top + Math.cos(a) * (bulbY - top);
  const on = Math.max(E.lamp, 0.35);
  ctx.save(); ctx.globalCompositeOperation = 'source-over';
  cone(lx, ly + 20, 100, 900, 620, '#ffe0a0', 0.16 * on);
  glow(lx, ly + 20, 380, '#ffd890', 0.35 * on);
  ctx.restore();
  seg(bulbX, top, lx, ly - 30, OL, 3);
  poly([lx - 14, ly - 30, lx + 14, ly - 30, lx + 50, ly + 10, lx - 50, ly + 10], T('#3f6f5a'), 4);
  circle(lx, ly + 18, 14, on > 0.5 ? '#fff4c8' : T('#f4ead0'), 3);
}

// ================================================================== shared exterior helpers
const skyLow = () => E.P.sky[E.P.sky.length - 1];
const haze = (c, k) => mix(E.T(c), skyLow(), k);
const WARM = '#ffd98a';
function litWindow(key) { return rng((key * 2654435761) >>> 0)(); }
/** A strip of building silhouettes between base and base - h, with lit windows at night. */
function skyline(R, base, hmin, hmax, wmin, wmax, cols, hk, seedK, winA = 0.55) {
  const step = 140;
  cells(R, step, (i, x) => {
    const r = H(i, seedK);
    if (r() < 0.12) return;
    const w = wmin + r() * (wmax - wmin), h = hmin + r() * (hmax - hmin), bx = x + r() * (step - 40);
    const c = haze(r.pick(cols), hk);
    rect(bx, base - h, w, h + 400, c);
    if (r() < 0.3) { rect(bx + w * 0.3, base - h - 30, w * 0.4, 30, c); if (r() < 0.5) seg(bx + w / 2, base - h - 30, bx + w / 2, base - h - 90, c, 4); }
    const lit = E.night ? winA : E.sunset ? winA * 0.25 : 0;
    ctx.fillStyle = lit ? rgba(WARM, 0.85) : rgba(shade(c, -0.25), 0.6);
    for (let wy = base - h + 14; wy < base - 20; wy += 26) for (let wx = bx + 8; wx < bx + w - 12; wx += 18) {
      const on = litWindow(Math.floor(wx) * 31 + Math.floor(wy) + seedK) < (lit ? winA : 0.35);
      if (on) ctx.fillRect(wx, wy, 8, 12);
    }
  });
}
function streetLamp(x, by, h = 420, style = 0) {
  const T = E.T, on = E.night ? 1 : E.sunset ? 0.5 : 0;
  if (on) { glow(x + (style ? 0 : 40), by - h + 20, 240, '#ffd890', 0.4 * on); cone(x + (style ? 0 : 40), by - h + 30, 40, 360, h - 30, '#ffe0a0', 0.14 * on); }
  box(x - 7, by - h, 14, h, T('#3b3f48'), 3); box(x - 14, by - 30, 28, 30, T('#3b3f48'), 3, 4);
  if (style) { box(x - 18, by - h - 50, 36, 50, on ? '#fff0c0' : T('#e8e4d6'), 3, 6); poly([x - 26, by - h - 50, x + 26, by - h - 50, x, by - h - 74], T('#3b3f48'), 3); }
  else { ctx.lineWidth = 6; ctx.strokeStyle = OL; ctx.beginPath(); ctx.moveTo(x, by - h + 6); ctx.quadraticCurveTo(x, by - h - 26, x + 40, by - h - 20); ctx.stroke(); ctx.lineWidth = 3; ctx.strokeStyle = T('#3b3f48'); ctx.stroke(); poly([x + 18, by - h - 22, x + 62, by - h - 22, x + 54, by - h - 6, x + 26, by - h - 6], T('#3b3f48'), 3); rect(x + 28, by - h - 8, 24, 6, on ? '#fff0c0' : T('#e8e4d6')); }
}
/** Side-view vehicle; x is the centre, by the road contact line; dir = +1 drives right. */
function vehicle(x, by, dir, kind, col, s = 1) {
  const T = E.T, c = T(col), night = E.night || E.rain;
  ctx.save(); ctx.translate(x, by); ctx.scale(dir * s, s);
  const glass = E.night ? '#2e3550' : T('#a9cfe6');
  ell(0, 2, kind === 'bus' ? 300 : 120, 10, 'rgba(0,0,0,0.18)');
  if (kind === 'bus') {
    box(-290, -250, 580, 222, c, 4, 18);
    rect(-286, -120, 572, 20, shade(c, -0.18));
    for (let k = 0; k < 6; k++) box(-250 + k * 82, -228, 70, 80, E.night ? '#ffe7a8' : glass, 3, 6);
    box(230, -228, 48, 110, glass, 3, 6); box(196, -228, 28, 196, E.night ? '#ffe7a8' : glass, 3, 4);
    box(-120, -276, 200, 26, T('#f4f4f0'), 3, 6); ctx.save(); ctx.scale(dir, 1); txt(['42 Harbour', '7 Station', '15 Market'][Math.abs(Math.round(x / 97)) % 3], -20 * dir, -262, 16, T('#2b2d33'), 'center', SANS); ctx.restore();
    for (const wx of [-190, 190]) { circle(wx, -26, 34, '#2b2b33', 4); circle(wx, -26, 14, T('#b9bec6'), 2); }
    rect(272, -70, 16, 12, '#fff3c0'); rect(-288, -70, 12, 14, '#e04030');
    if (night) { glow(300, -64, 120, '#fff0b0', 0.5); glow(-290, -64, 60, '#ff4030', 0.4); }
    ctx.restore(); return;
  }
  if (kind === 'van') {
    box(-130, -150, 250, 120, c, 4, 14); box(70, -150, 60, 60, glass, 3, [4, 14, 4, 4]); box(-118, -136, 70, 44, glass, 3, 4);
    seg(40, -146, 40, -36, OL, 3); box(10, -100, 20, 6, T('#9aa0a8'), 2, 2);
  } else {
    // sedan / hatch / taxi
    const hatch = kind === 'hatch';
    ctx.beginPath(); ctx.moveTo(-120, -36); ctx.lineTo(-118, -78); ctx.quadraticCurveTo(-112, -90, -90, -92);
    ctx.lineTo(hatch ? -84 : -70, -92); ctx.quadraticCurveTo(hatch ? -76 : -54, -138, -20, -140); ctx.lineTo(32, -140); ctx.quadraticCurveTo(58, -138, 76, -96); ctx.lineTo(108, -90); ctx.quadraticCurveTo(124, -86, 124, -64); ctx.lineTo(122, -36); ctx.closePath();
    ctx.fillStyle = c; ctx.fill(); ctx.lineWidth = 4; ctx.strokeStyle = OL; ctx.lineJoin = 'round'; ctx.stroke();
    poly([hatch ? -74 : -58, -96, -18, -132, -12, -132, -12, -96], glass, 3); poly([-2, -96, -2, -132, 30, -132, 62, -96], glass, 3);
    seg(-6, -92, -6, -40, rgba(OL, 0.6), 2.5); box(-30, -78, 16, 5, T('#9aa0a8'), 1.5, 2); box(40, -78, 16, 5, T('#9aa0a8'), 1.5, 2);
    rect(-116, -58, 238, 6, shade(c, -0.15));
    if (kind === 'taxi') { box(-22, -158, 40, 18, T('#f4f0d0'), 3, 4); ctx.save(); ctx.scale(dir, 1); txt('TAXI', -2 * dir, -149, 11, T('#2b2d33'), 'center', SANS); ctx.restore(); }
  }
  for (const wx of kind === 'van' ? [-80, 80] : [-72, 74]) { circle(wx, -28, 27, '#2b2b33', 4); circle(wx, -28, 12, T('#c9ccd2'), 2); }
  rect(kind === 'van' ? 118 : 114, -76, 10, 14, '#fff3c0'); rect(kind === 'van' ? -132 : -124, -74, 8, 14, '#e04030');
  if (night) { glow(140, -68, 110, '#fff0b0', 0.5); glow(-128, -66, 50, '#ff4030', 0.45); }
  ctx.restore();
}
const CAR_COLS = ['#c24b3f', '#3f6fae', '#e8e4dc', '#5c6b70', '#2f5f4f', '#d9a23a', '#7a4a6a', '#2b2d33', '#8fb0c8'];
/** A lane of traffic moving at speed v (world units / s); vehicles are placed per cell so the stream is infinite. */
function lane(R, by, v, s, seedK, allowBus) {
  const off = E.t * v, size = 720;
  const RR = { x0: R.x0 - off - 400, x1: R.x1 - off + 400 };
  cells(RR, size, (i, x) => {
    const r = H(i, seedK);
    if (r() < 0.42) return;
    const roll = r();
    const kind = allowBus && roll < 0.14 ? 'bus' : roll < 0.3 ? 'van' : roll < 0.45 ? 'taxi' : roll < 0.7 ? 'hatch' : 'sedan';
    const col = kind === 'taxi' ? '#f2c230' : kind === 'bus' ? r.pick(['#c0392b', '#2f6f9f', '#2e7d5a']) : r.pick(CAR_COLS);
    vehicle(x + r() * 200 + off, by, v > 0 ? 1 : -1, kind, col, s);
  });
}
function birds(R, y0) {
  if (E.night || E.rain) return;
  const v = 70, off = E.t * v;
  cells({ x0: R.x0 - off - 300, x1: R.x1 - off + 300 }, 1400, (i, x) => {
    const r = H(i, 99); if (r() < 0.5) return;
    const n = 3 + Math.floor(r() * 3), bx = x + off + r() * 600, by = y0 + r() * 160;
    ctx.strokeStyle = rgba(OL, 0.7); ctx.lineWidth = 3; ctx.lineCap = 'round';
    for (let k = 0; k < n; k++) {
      const px = bx - k * 34 - (k % 2) * 10, py = by + (k % 2) * 18 + k * 6, f = Math.sin(E.t * 9 + k * 1.3 + i) * 7;
      ctx.beginPath(); ctx.moveTo(px - 12, py - f); ctx.quadraticCurveTo(px - 5, py - 4, px, py); ctx.quadraticCurveTo(px + 5, py - 4, px + 12, py - f); ctx.stroke();
    }
    ctx.lineCap = 'butt';
  });
}
function fireflies(R, y0, y1, n = 10) {
  if (!E.night) return;
  cells(R, 500, (i, x) => {
    const r = H(i, 77);
    for (let k = 0; k < n / 2; k++) {
      const fx = x + r() * 500 + Math.sin(E.t * 0.7 + k * 2 + i) * 30, fy = y0 + r() * (y1 - y0) + Math.sin(E.t * 0.9 + k) * 20;
      const a = Math.max(0, Math.sin(E.t * (1.5 + r()) + k * 3));
      if (a > 0.05) { glow(fx, fy, 22, '#d8ff7a', 0.5 * a); circle(fx, fy, 3, `rgba(240,255,170,${a.toFixed(3)})`); }
    }
  });
}
function grassTufts(R, col, y0, y1, step = 46) {
  cells(R, step, (i, x) => {
    const r = H(i, 66), y = y0 + r() * (y1 - y0);
    ctx.strokeStyle = shade(col, -0.2); ctx.lineWidth = 3; const sw = Math.sin(E.t * 2.4 + x * 0.05) * (E.wind ? 5 : 2);
    ctx.beginPath(); ctx.moveTo(x - 6, y); ctx.lineTo(x - 3 + sw, y - 12); ctx.moveTo(x, y); ctx.lineTo(x + sw, y - 16); ctx.moveTo(x + 6, y); ctx.lineTo(x + 4 + sw, y - 11); ctx.stroke();
  });
}

// ================================================================== STATION
function trainCar(x, by, len, col, stripe, k, n, open) {
  const T = E.T, h = 380, c = T(col), lit = E.night || E.sunset || E.rain;
  const front = k === 0, back = k === n - 1;
  ctx.beginPath();
  if (front) { ctx.moveTo(x + 90, by - h); ctx.lineTo(x + len, by - h); ctx.lineTo(x + len, by); ctx.lineTo(x + 10, by); ctx.quadraticCurveTo(x - 6, by - 40, x + 6, by - 150); ctx.quadraticCurveTo(x + 24, by - 290, x + 90, by - h); }
  else if (back) { ctx.moveTo(x, by - h); ctx.lineTo(x + len - 90, by - h); ctx.quadraticCurveTo(x + len - 24, by - 290, x + len - 6, by - 150); ctx.quadraticCurveTo(x + len + 6, by - 40, x + len - 10, by); ctx.lineTo(x, by); }
  else { ctx.rect(x, by - h, len, h); }
  ctx.closePath(); ctx.fillStyle = c; ctx.fill(); ctx.lineWidth = 4; ctx.strokeStyle = OL; ctx.stroke();
  ctx.save(); ctx.clip();
  rect(x - 20, by - 130, len + 40, 26, T(stripe)); rect(x - 20, by - 340, len + 40, 10, T(stripe));
  rect(x - 20, by - h, len + 40, 22, shade(c, -0.12));
  ctx.restore();
  // windows with passengers
  const wy = by - 300, wh = 120, ww = 96;
  for (let j = 0; j < 4; j++) {
    const wx = j < 2 ? x + (front ? 150 : 110) + j * (ww + 18) : x + len / 2 + 86 + (j - 2) * (ww + 18);
    if (back && j === 3) continue;
    box(wx, wy, ww, wh, lit ? '#ffe9b0' : T('#3e4a5e'), 3, 8);
    const r = H(k * 7 + j, 33 + n);
    for (let q = 0; q < 2; q++) if (r() < 0.6) { const px = wx + 20 + q * (ww - 40) * 0.7 + r() * 10; circle(px, wy + 52, 16, rgba(lit ? '#5a4a40' : '#1e2532', 0.85)); ell(px, wy + wh, 26, 34, rgba(lit ? '#5a4a40' : '#1e2532', 0.85)); }
    if (!lit) poly([wx + 8, wy + wh - 6, wx + 26, wy + wh - 6, wx + ww * 0.6, wy + 6, wx + ww * 0.6 - 18, wy + 6], 'rgba(255,255,255,0.18)');
  }
  // doors (slide open while boarding)
  const dx = x + len / 2 - 70, o = open * 52;
  rect(dx, by - 320, 140, 310, lit ? '#ffe9b0' : T('#2e3442'));
  for (const sd of [-1, 1]) { const px = sd < 0 ? dx - o : dx + 70 + o; box(px, by - 320, 70, 310, shade(c, -0.05), 3, 4); box(px + 12, by - 300, 46, 120, lit ? '#ffe9b0' : T('#3e4a5e'), 2.5, 6); }
  rect(dx, by - 326, 140, 6, T('#f2c230'));
  if (front) { poly([x + 18, by - 220, x + 76, by - 340, x + 120, by - 340, x + 120, by - 220], E.night ? '#2e3550' : T('#3e4a5e'), 3); circle(x + 26, by - 70, 12, '#fff6d0', 3); if (E.night || E.rain || E.sunset) glow(x + 20, by - 70, 140, '#fff0b0', 0.5); }
  if (back) { circle(x + len - 26, by - 70, 10, '#e04030', 3); }
  // bogies
  for (const wx of [x + 110, x + 190, x + len - 190, x + len - 110]) circle(wx, by + 10, 24, T('#2b2b33'), 3);
  rect(x + 10, by - 4, len - 20, 18, T('#3a3d46'));
  // pantograph on the first car
  if (front) { ctx.strokeStyle = OL; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(x + 300, by - h); ctx.lineTo(x + 360, by - h - 60); ctx.lineTo(x + 420, by - h); ctx.moveTo(x + 320, by - h - 60); ctx.lineTo(x + 400, by - h - 60); ctx.stroke(); }
}
function station() {
  const { t, T } = E, r0 = H(10);
  const cycle = 34, ph = ((t + (E.seed % 97) * 0.37 + 3) % cycle + cycle) % cycle;
  const LEN = 760, N = 4, stopX = 960 - (LEN * N) / 2;
  let head = null, open = 0;
  if (ph < 6) { const u = ph / 6; head = stopX + 3800 * (1 - u) * (1 - u); }
  else if (ph < 16) { head = stopX; open = smooth(clamp((ph - 7) / 1.2)) * smooth(clamp((15 - ph) / 1.2)); }
  else if (ph < 23) { const u = (ph - 16) / 7; head = stopX - 4200 * u * u; }
  const trainCol = r0.pick(['#e8e6e0', '#dfe4e8', '#2f4f6f']), stripe = r0.pick(['#c0392b', '#2e7d5a', '#e08a2a', '#2f6f9f']);
  const name = r0.pick(['Northfield', 'Kingsbridge', 'Maple Junction', 'Harbour Road', 'Elm Park']);
  // far skyline beyond the tracks
  layer(0.2, (R) => skyline(R, GT - 140, 120, 360, 80, 140, ['#8a93ad', '#9a8fae', '#8aa3ad'], 0.45, 1, 0.4));
  // opposite platform, far track and express
  layer(0.5, (R) => {
    rect(R.x0 - 40, GT - 520, R.x1 - R.x0 + 80, 380, T('#b9785a'));
    ctx.strokeStyle = rgba('#000000', 0.12); ctx.lineWidth = 2; ctx.beginPath(); for (let y = GT - 500; y < GT - 140; y += 24) { ctx.moveTo(R.x0 - 40, y); ctx.lineTo(R.x1 + 40, y); } ctx.stroke();
    rect(R.x0 - 40, GT - 540, R.x1 - R.x0 + 80, 24, T('#8a5a40')); seg(R.x0 - 40, GT - 516, R.x1 + 40, GT - 516, OL, 3);
    cells(R, 900, (i, x) => {
      const r = H(i, 101);
      box(x + 80, GT - 430, 160, 220, T('#2b2d33'), 3, 2);
      const pc = r.pick(['#f2b632', '#5fa0d8', '#e86a4a', '#7bc06a']);
      rect(x + 88, GT - 422, 144, 204, T(pc)); circle(x + 160, GT - 340, 40, T('#ffffff')); txt(r.pick(['VISIT THE SEA', 'MUSEUM WEEK', 'FRESH JUICE', 'CITY ZOO']), x + 160, GT - 250, 14, T('#2b2d33'), 'center', SANS);
      if (E.night) glow(x + 160, GT - 320, 160, '#fff4d0', 0.25);
      box(x + 360, GT - 470, 300, 60, T('#24407a'), 4, 6); txt(name, x + 510, GT - 440, 30, '#ffffff', 'center', SANS);
      // bench + lamp
      box(x + 420, GT - 240, 200, 14, T('#7a4a2e'), 3, 3); box(x + 420, GT - 290, 200, 14, T('#7a4a2e'), 3, 3); seg(x + 440, GT - 226, x + 440, GT - 170, OL, 6); seg(x + 600, GT - 226, x + 600, GT - 170, OL, 6);
      streetLamp(x + 760, GT - 170, 300, 1);
    });
    // platform edge + far track
    rect(R.x0 - 40, GT - 170, R.x1 - R.x0 + 80, 40, T('#c9c4b8')); rect(R.x0 - 40, GT - 160, R.x1 - R.x0 + 80, 8, T('#f2c230'));
    rect(R.x0 - 40, GT - 130, R.x1 - R.x0 + 80, 300, T('#5a5048'));
    seg(R.x0 - 40, GT - 130, R.x1 + 40, GT - 130, OL, 3);
    rect(R.x0 - 40, GT - 92, R.x1 - R.x0 + 80, 6, T('#9aa0a8')); rect(R.x0 - 40, GT - 70, R.x1 - R.x0 + 80, 6, T('#9aa0a8'));
    // express train on the far track
    const ep = ((t + (E.seed % 53) + 20) % 41 + 41) % 41;
    if (ep < 4) { const ex = R.x0 - 3200 + ep * 2200; for (let k = 0; k < 5; k++) trainCar(ex + k * LEN * 0.85, GT - 80, LEN * 0.85, '#c0392b', '#f4f4f0', 4 - k, 5, 0); }
  });
  // near track, catenary, main train
  layer(0.85, (R) => {
    rect(R.x0 - 40, GT - 120, R.x1 - R.x0 + 80, 400, T('#4a423c'));
    ctx.fillStyle = rgba('#ffffff', 0.08); cells(R, 40, (i, x) => ctx.fillRect(x, GT - 100 + (i % 3) * 20, 20, 4));
    cells(R, 1400, (i, x) => { box(x + 200, -400, 18, GT - 120 + 400, T('#6a6f78'), 3); seg(x + 120, 40, x + 300, 40, OL, 6); });
    seg(R.x0 - 40, 60, R.x1 + 40, 60, OL, 2); seg(R.x0 - 40, 80, R.x1 + 40, 84, OL, 2);
    rect(R.x0 - 40, GT - 60, R.x1 - R.x0 + 80, 8, T('#b9bec6'));
    if (head !== null) for (let k = 0; k < N; k++) trainCar(head + k * LEN, GT - 50, LEN, trainCol, stripe, k, N, open);
    // signal
    cells(R, 2800, (i, x) => { const sx = x + 2400; box(sx - 6, GT - 420, 12, 320, T('#3a3d46'), 3); box(sx - 22, GT - 500, 44, 90, T('#2b2d33'), 3, 8); const red = head !== null && ph < 16; circle(sx, GT - 480, 11, red ? '#ff4a3a' : '#4a2020', 2); circle(sx, GT - 446, 11, red ? '#1e3a22' : '#4fe07a', 2); glow(sx, red ? GT - 480 : GT - 446, 60, red ? '#ff4a3a' : '#4fe07a', 0.35); });
  });
  // our platform with canopy
  layer(1, (R) => {
    const pc = T('#cfcac0');
    const g = ctx.createLinearGradient(0, GT, 0, GT + 400); g.addColorStop(0, shade(pc, -0.05)); g.addColorStop(1, shade(pc, -0.15));
    ctx.fillStyle = g; ctx.fillRect(R.x0 - 40, GT, R.x1 - R.x0 + 80, 1400);
    rect(R.x0 - 40, GT, R.x1 - R.x0 + 80, 16, T('#efebe2')); seg(R.x0 - 40, GT, R.x1 + 40, GT, OL, 4); seg(R.x0 - 40, GT + 16, R.x1 + 40, GT + 16, rgba(OL, 0.4), 2);
    rect(R.x0 - 40, GT + 28, R.x1 - R.x0 + 80, 22, T('#f2c230'));
    ctx.fillStyle = rgba(shade(T('#f2c230'), -0.2), 0.8); cells(R, 18, (i, x) => { ctx.fillRect(x, GT + 33, 6, 4); ctx.fillRect(x + 9, GT + 42, 6, 4); });
    ctx.strokeStyle = rgba('#000000', 0.08); ctx.lineWidth = 2; ctx.beginPath(); cells(R, 160, (i, x) => { ctx.moveTo(x, GT + 50); ctx.lineTo(x + (x - R.cx) * 0.6, GT + 500); }); ctx.moveTo(R.x0 - 40, GT + 120); ctx.lineTo(R.x1 + 40, GT + 120); ctx.moveTo(R.x0 - 40, GT + 220); ctx.lineTo(R.x1 + 40, GT + 220); ctx.stroke();
    // canopy roof with a dagger-board valance
    const cy = 50, roof = T(r0.pick(['#2e5a4a', '#7a2e2e', '#2f4a6a']));
    rect(R.x0 - 40, -1400, R.x1 - R.x0 + 80, 1400 + cy, T('#e8e2d6'));
    ctx.strokeStyle = rgba('#000000', 0.12); ctx.lineWidth = 3; ctx.beginPath(); cells(R, 120, (i, x) => { ctx.moveTo(x, -1400); ctx.lineTo(x + 40, cy); }); ctx.stroke();
    rect(R.x0 - 40, cy - 20, R.x1 - R.x0 + 80, 20, roof);
    ctx.fillStyle = T('#f4efe4'); ctx.beginPath(); ctx.moveTo(R.x0 - 40, cy);
    cells(R, 40, (i, x) => { ctx.lineTo(x, cy); ctx.lineTo(x + 20, cy + 34); ctx.lineTo(x + 40, cy); });
    ctx.lineTo(R.x1 + 80, cy); ctx.lineTo(R.x1 + 80, cy - 2); ctx.lineTo(R.x0 - 40, cy - 2); ctx.closePath(); ctx.fill(); ctx.lineWidth = 2.5; ctx.strokeStyle = OL; ctx.stroke();
    seg(R.x0 - 40, cy - 20, R.x1 + 40, cy - 20, OL, 3);
    // columns, hanging lamps, departure board and clock
    cells(R, 1800, (i, x) => {
      for (const cx of [x + 60]) { box(cx - 14, cy, 28, GT + 30 - cy, roof, 4); box(cx - 24, GT + 10, 48, 24, roof, 3, 3); poly([cx - 14, cy + 40, cx - 90, cy, cx - 70, cy, cx - 14, cy + 20], roof, 3); poly([cx + 14, cy + 40, cx + 90, cy, cx + 70, cy, cx + 14, cy + 20], roof, 3); }
      for (const lx of [x + 510, x + 1410]) { const on = E.night ? 1 : E.sunset ? 0.6 : E.rain ? 0.4 : 0; seg(lx, cy, lx, cy + 70, OL, 3); if (on) { glow(lx, cy + 96, 260, '#ffd890', 0.4 * on); cone(lx, cy + 110, 60, 420, 600, '#ffe0a0', 0.1 * on); } poly([lx - 20, cy + 70, lx + 20, cy + 70, lx + 30, cy + 110, lx - 30, cy + 110], roof, 3); ell(lx, cy + 112, 22, 8, on ? '#fff0c0' : T('#e8e4d6'), 2); }
      // departure board
      const bx = x + 700, by = cy + 70, bw = 520, bh = 150;
      seg(bx + 60, cy, bx + 60, by, OL, 4); seg(bx + bw - 60, cy, bx + bw - 60, by, OL, 4);
      box(bx, by, bw, bh, T('#2b2d33'), 4, 6); rect(bx + 10, by + 10, bw - 20, bh - 20, '#111318');
      const amber = '#ffb43a', hh = 6 + (E.seed % 14), dests = [name === 'Harbour Road' ? 'Northfield' : 'Harbour Road', 'Airport', 'City Centre', 'Riverside'];
      txt('TIME', bx + 30, by + 26, 14, '#8a8f99', 'left', SANS); txt('DESTINATION', bx + 110, by + 26, 14, '#8a8f99', 'left', SANS); txt('PLAT', bx + 360, by + 26, 14, '#8a8f99', 'left', SANS);
      const status = head !== null && ph < 6 ? 'Arriving' : head !== null && ph < 16 ? 'Boarding' : 'On time';
      for (let k = 0; k < 3; k++) {
        const yy = by + 56 + k * 30, mm = String((12 + k * 17 + (E.seed % 7)) % 60).padStart(2, '0');
        txt(`${hh + Math.floor((12 + k * 17) / 60)}:${mm}`, bx + 30, yy, 18, amber, 'left', 'Menlo, Consolas, monospace');
        txt(dests[k], bx + 110, yy, 18, amber, 'left', 'Menlo, Consolas, monospace'); txt(String(1 + ((k + i) & 1)), bx + 380, yy, 18, amber, 'left', 'Menlo, Consolas, monospace');
        const st = k === 0 ? status : k === 1 ? 'On time' : 'Delayed';
        if (!(k === 0 && st === 'Arriving' && Math.floor(t * 2) % 2)) txt(st, bx + 420, yy, 16, st === 'Delayed' ? '#ff6a4a' : amber, 'left', 'Menlo, Consolas, monospace');
      }
      // station clock
      const ccx = x + 1450 + 300, ccy = cy + 120;
      seg(ccx, cy, ccx, ccy - 56, OL, 5);
      wallClock(ccx, ccy, 56, '#fbfaf4');
      box(ccx - 60, ccy - 66, 120, 14, roof, 3, 4);
    });
  });
}

// ================================================================== GARDEN
function garden() {
  const { t, T } = E, r0 = H(11);
  const M = 2600, OFF = -260;
  layer(0.15, (R) => {
    ctx.fillStyle = haze('#7fae6e', 0.45); ctx.beginPath(); ctx.moveTo(R.x0 - 40, GT + 200);
    for (let x = R.x0 - 40; x <= R.x1 + 60; x += 40) ctx.lineTo(x, GT - 300 - (noise1(x * 0.003, 3) * 0.5 + 0.5) * 120);
    ctx.lineTo(R.x1 + 60, GT + 200); ctx.fill();
  });
  layer(0.4, (R) => {
    cells(R, 520, (i, x) => {
      const r = H(i, 111), hx = x + r() * 120, hw = 300 + r() * 80, hb = GT - 230;
      if (r() < 0.65) {
        const wc = haze(r.pick(['#e8d6b8', '#d9c3c3', '#cdd6e0', '#e0d0a8']), 0.25);
        rect(hx, hb - 200, hw, 240, wc); poly([hx - 24, hb - 200, hx + hw / 2, hb - 330, hx + hw + 24, hb - 200], haze(r.pick(['#9a5a4a', '#5a5a6a', '#7a4a3a']), 0.25));
        for (let k = 0; k < 3; k++) rect(hx + 30 + k * (hw - 80) / 2, hb - 160, 46, 56, E.night ? (r() < 0.6 ? WARM : '#3b3f5e') : haze('#8fb5d6', 0.3));
        rect(hx + hw * 0.7, hb - 360, 30, 70, haze('#8a5a4a', 0.25));
      }
      const tx = x + 400 + r() * 100, tr = 90 + r() * 50, leaf = haze(r.pick(['#4f8e48', '#5f9e50', '#3f7f45']), 0.2);
      rect(tx - 10, hb - 120, 20, 160, haze('#6b4a33', 0.25));
      const sw = Math.sin(t * (E.wind ? 2 : 0.8) + i) * (E.wind ? 8 : 2);
      circle(tx + sw, hb - 200, tr, leaf); circle(tx - tr * 0.6 + sw, hb - 140, tr * 0.7, leaf); circle(tx + tr * 0.6 + sw, hb - 150, tr * 0.7, shade(leaf, 0.06));
    });
  });
  layer(0.85, (R) => {
    // wooden fence
    const fc = T(r0.pick(['#b88a5e', '#a07a56', '#c9a47a', '#8a9a8a']));
    rect(R.x0 - 40, GT - 280, R.x1 - R.x0 + 80, 300, fc);
    ctx.strokeStyle = rgba(OL, 0.5); ctx.lineWidth = 2.5; ctx.beginPath(); cells(R, 44, (i, x) => { ctx.moveTo(x, GT - 280); ctx.lineTo(x, GT + 20); }); ctx.stroke();
    ctx.fillStyle = rgba('#000000', 0.06); cells(R, 88, (i, x) => ctx.fillRect(x, GT - 280, 44, 300));
    box(R.x0 - 40, GT - 240, R.x1 - R.x0 + 80, 16, shade(fc, -0.1), 3); box(R.x0 - 40, GT - 70, R.x1 - R.x0 + 80, 16, shade(fc, -0.1), 3);
    seg(R.x0 - 40, GT - 280, R.x1 + 40, GT - 280, OL, 3);
    cells(R, M, (i, x) => gardenModule(i, x, fc), OFF);
    fireflies(R, GT - 400, GT - 60, 8);
  });
  layer(1, (R) => {
    const gc = E.P.grass;
    rect(R.x0 - 40, GT, R.x1 - R.x0 + 80, 1400, gc);
    ctx.fillStyle = rgba('#ffffff', 0.06); cells(R, 240, (i, x) => { if (i & 1) poly([x, GT, x + 120, GT, x + 120 + (x - R.cx) * 0.8, GT + 700, x + (x - R.cx) * 0.8, GT + 700], ctx.fillStyle); });
    seg(R.x0 - 40, GT, R.x1 + 40, GT, OL, 4);
    grassTufts(R, gc, GT + 20, GT + 150, 52);
    // stepping stones
    cells(R, 260, (i, x) => ell(x + 130, GT + 100 + (i % 2) * 14, 46, 14, T('#b9b2a6'), 3));
    // vegetable bed at the front
    const soil = T('#6b4a33');
    rect(R.x0 - 40, GT + 170, R.x1 - R.x0 + 80, 1200, soil); box(R.x0 - 40, GT + 160, R.x1 - R.x0 + 80, 16, T('#8a6a4a'), 3);
    cells(R, 90, (i, x) => {
      const r = H(i, 112), kind = ((Math.floor(i / 4) % 3) + 3) % 3, y = GT + 220;
      if (kind === 0) { for (let k = 0; k < 6; k++) ell(x + 45 + Math.cos(k) * 10, y - 8 + Math.sin(k * 2) * 6, 22, 12, T(k % 2 ? '#6aae4a' : '#8ac85a'), 2, k); }
      else if (kind === 1) { for (let k = 0; k < 4; k++) { const sw = Math.sin(t * 2 + k + i) * 2; seg(x + 30 + k * 10, y, x + 26 + k * 12 + sw, y - 40, T('#4f9e4a'), 4); } poly([x + 36, y, x + 54, y, x + 45, y + 12], T('#f08a2c'), 2); }
      else { seg(x + 45, y + 6, x + 45, y - 70, T('#8a6a4a'), 5); for (let k = 0; k < 3; k++) circle(x + 36 + k * 10, y - 30 - k * 12, 8, T(r() < 0.6 ? '#e0403a' : '#8ac85a'), 2); ell(x + 45, y - 40, 22, 14, T('#4f9e4a'), 2); }
    });
    // hose reel snaking across the lawn
    cells(R, M, (i, x) => {
      const hx = x + 640;
      ctx.strokeStyle = OL; ctx.lineWidth = 9; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(hx, GT + 30); ctx.bezierCurveTo(hx + 200, GT + 80, hx + 60, GT + 140, hx + 380, GT + 120); ctx.stroke(); ctx.strokeStyle = T('#3f9e4a'); ctx.lineWidth = 5; ctx.stroke(); ctx.lineCap = 'butt';
      circle(hx - 10, GT + 10, 34, T('#3f9e4a'), 4); circle(hx - 10, GT + 10, 22, T('#2e7d3a'), 3); circle(hx - 10, GT + 10, 6, OL);
      box(hx + 380, GT + 104, 34, 30, T('#f2c230'), 3, 6);
      // watering can
      const wx = x + 1500; box(wx, GT + 40, 70, 54, T('#5fa0d8'), 4, 8); seg(wx + 70, GT + 70, wx + 110, GT + 40, OL, 8); seg(wx + 70, GT + 70, wx + 108, GT + 42, T('#5fa0d8'), 4); ctx.lineWidth = 4; ctx.strokeStyle = OL; ctx.beginPath(); ctx.arc(wx + 35, GT + 40, 24, Math.PI, 0); ctx.stroke();
    }, OFF);
  });
}
function gardenModule(i, x, fc) {
  const { t, T } = E, r = H(i, 113);
  // back of the house
  const hx = x, hw = 560, wall = T(r.pick(['#f1e4cc', '#e8eef0', '#efe0d6', '#e4e8d8']));
  rect(hx, -900, hw, GT + 920, wall);
  ctx.strokeStyle = rgba(shade(wall, -0.2), 0.8); ctx.lineWidth = 2; ctx.beginPath(); for (let y = GT; y > -900; y -= 28) { ctx.moveTo(hx, y); ctx.lineTo(hx + hw, y); } ctx.stroke();
  box(hx, -900, hw, GT + 920, null, 4);
  box(hx + 470, -900, 22, GT + 900, T('#9aa0a8'), 3);
  // door with steps and lamp
  box(hx + 80, GT - 400, 180, 400, T(r.pick(['#3f6f8f', '#7a2e2e', '#2e5a4a', '#e0b43a'])), 4, 3);
  windowAt(hx + 110, GT - 370, 120, 150, { view: 'skyline', cols: 2, rows: 2, frame: '#f4efe4', fw: 8, sill: false });
  if (E.night) { ctx.fillStyle = 'rgba(255,214,130,0.75)'; ctx.fillRect(hx + 110, GT - 370, 120, 150); }
  circle(hx + 234, GT - 190, 7, T('#c9a45a'), 2);
  box(hx + 60, GT - 20, 220, 30, T('#b9b2a6'), 3, 2);
  const on = E.night ? 1 : E.sunset ? 0.6 : 0;
  if (on) glow(hx + 300, GT - 400, 260, '#ffd890', 0.45 * on);
  box(hx + 288, GT - 440, 24, 50, on ? '#fff0c0' : T('#e8e4d6'), 3, 6); poly([hx + 282, GT - 440, hx + 318, GT - 440, hx + 300, GT - 458], T('#2b2d33'), 3);
  // kitchen window
  const kw = { view: 'skyline', cols: 2, rows: 1, frame: '#f4efe4', fw: 10 };
  windowAt(hx + 320, GT - 640, 130, 150, kw);
  if (E.night || E.sunset) { ctx.fillStyle = E.night ? 'rgba(255,210,130,0.8)' : 'rgba(255,210,130,0.35)'; ctx.fillRect(hx + 320, GT - 640, 130, 150); glow(hx + 385, GT - 565, 200, '#ffd890', E.night ? 0.25 : 0.1); }
  plantPot(hx + 360, GT - 2, 0.7, '#c46a43', '#4f9e4a', t + i, 0);
  // flower bed along the fence
  cells({ x0: x + 560, x1: x + 2600 }, 44, (j, fx) => {
    if (fx < x + 580 || fx > x + 2580) return;
    const rr = H(j, 114), sw = Math.sin(t * 2 + fx * 0.05) * (E.wind ? 5 : 2);
    const kind = Math.floor(rr() * 3), col = T(rr.pick(['#e86a8a', '#f2c230', '#ffffff', '#b07cff', '#e0603a', '#f49ac0']));
    seg(fx, GT + 10, fx + sw, GT - 60 - rr() * 40, T('#3f8f42'), 3);
    const tx = fx + sw, ty = GT - 64 - rr() * 40;
    if (kind === 0) { poly([tx - 10, ty, tx - 12, ty - 22, tx - 4, ty - 14, tx, ty - 26, tx + 4, ty - 14, tx + 12, ty - 22, tx + 10, ty], col, 2); }
    else if (kind === 1) { for (let k = 0; k < 6; k++) { const a = k * TAU / 6; circle(tx + Math.cos(a) * 8, ty + Math.sin(a) * 8, 6, col); } circle(tx, ty, 5, T('#f2c230')); }
    else { for (let k = 0; k < 5; k++) circle(tx, ty - k * 8, 5 - k * 0.6, T('#9a7ad8')); }
    if (rr() < 0.3) ell(fx + 22, GT - 6, 26, 18, T('#4f9e4a'), 2.5);
  });
  // clothesline
  const p1 = x + 820, p2 = x + 1560, ly = GT - 440;
  for (const px of [p1, p2]) { box(px - 7, ly - 10, 14, GT - ly + 20, T('#8a8f99'), 3); seg(px - 30, ly, px + 30, ly, OL, 5); }
  const sag = (u) => ly + Math.sin(u * Math.PI) * 40 + Math.sin(t * 1.3 + u * 3) * (E.wind ? 6 : 1.5);
  ctx.strokeStyle = OL; ctx.lineWidth = 2; ctx.beginPath(); for (let k = 0; k <= 20; k++) { const u = k / 20; const px = lerp(p1, p2, u); if (k) ctx.lineTo(px, sag(u)); else ctx.moveTo(px, sag(u)); } ctx.stroke();
  const clothes = [['shirt', '#5fa0d8'], ['towel', '#f2c230'], ['dress', '#e86a8a'], ['socks', '#ffffff'], ['towel', '#7bc06a'], ['shirt', '#f4f0e6']];
  clothes.forEach(([k, c], j) => {
    const u = 0.1 + j * 0.15, cx = lerp(p1, p2, u), cy = sag(u), sw = Math.sin(t * (E.wind ? 3 : 1.2) + j) * (E.wind ? 0.12 : 0.03);
    ctx.save(); ctx.translate(cx, cy); ctx.rotate(sw);
    const col = T(c);
    if (k === 'shirt') poly([-40, 0, 40, 0, 56, 30, 40, 38, 32, 26, 32, 110, -32, 110, -32, 26, -40, 38, -56, 30], col, 3);
    else if (k === 'towel') { box(-34, 0, 68, 120, col, 3, 2); rect(-34, 90, 68, 8, shade(col, -0.15)); }
    else if (k === 'dress') poly([-22, 0, 22, 0, 26, 40, 50, 120, -50, 120, -26, 40], col, 3);
    else { poly([-30, 0, -14, 0, -14, 50, -2, 60, -6, 70, -30, 62], col, 3); poly([6, 0, 22, 0, 22, 50, 34, 60, 30, 70, 6, 62], T('#e86a4a'), 3); }
    seg(-10, -6, -10, 8, T('#c9a45a'), 4); seg(10, -6, 10, 8, T('#c9a45a'), 4);
    ctx.restore();
  });
  // shed
  const sx = x + 1820, sw2 = 420, sc = T(r.pick(['#6f8f7a', '#8a5a4a', '#5a6f8f', '#b08a5a']));
  box(sx, GT - 380, sw2, 390, sc, 4, 2);
  ctx.strokeStyle = rgba(OL, 0.35); ctx.lineWidth = 2; ctx.beginPath(); for (let k = 1; k < 10; k++) { ctx.moveTo(sx + k * 42, GT - 380); ctx.lineTo(sx + k * 42, GT + 8); } ctx.stroke();
  poly([sx - 30, GT - 380, sx + sw2 / 2, GT - 500, sx + sw2 + 30, GT - 380], T('#4a4a52'), 4);
  box(sx + 40, GT - 300, 140, 300, shade(sc, -0.12), 4, 2); seg(sx + 40, GT - 300, sx + 180, GT, rgba(OL, 0.4), 3); seg(sx + 180, GT - 300, sx + 40, GT, rgba(OL, 0.4), 3); circle(sx + 166, GT - 150, 7, T('#c9a45a'), 2);
  windowAt(sx + 240, GT - 300, 130, 110, { view: 'skyline', cols: 2, rows: 2, frame: '#f4efe4', fw: 8, sill: true });
  if (E.night) { ctx.fillStyle = 'rgba(40,40,60,0.6)'; ctx.fillRect(sx + 240, GT - 300, 130, 110); }
  box(sx + 230, GT - 176, 150, 30, T('#8a5a3b'), 3, 3); for (let k = 0; k < 5; k++) circle(sx + 250 + k * 28, GT - 184, 11, T(['#e86a8a', '#f2c230', '#ffffff', '#b07cff', '#e0603a'][k]), 2);
  // rake + spade leaning on the shed
  seg(sx + 400, GT + 6, sx + 450, GT - 300, OL, 7); seg(sx + 400, GT + 6, sx + 449, GT - 298, T('#b07a4a'), 3); seg(sx + 430, GT - 300, sx + 476, GT - 292, OL, 6);
}

// ================================================================== FARM
function windmillFarm(x, by, s) {
  const T = E.T, t = E.t, c = T('#8a8f99');
  ctx.strokeStyle = OL; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(x - 60 * s, by); ctx.lineTo(x - 10 * s, by - 360 * s); ctx.moveTo(x + 60 * s, by); ctx.lineTo(x + 10 * s, by - 360 * s);
  for (let k = 1; k < 6; k++) { const y = by - k * 60 * s, w = 60 * s - k * 8.5 * s; ctx.moveTo(x - w, y); ctx.lineTo(x + w, y); ctx.moveTo(x - w, y); ctx.lineTo(x + w - 8 * s, y + 60 * s); }
  ctx.stroke(); ctx.strokeStyle = c; ctx.lineWidth = 2; ctx.stroke();
  const hx = x, hy = by - 370 * s, rot = t * (E.wind ? 3 : 1.2);
  poly([hx, hy - 10 * s, hx + 110 * s, hy - 30 * s, hx + 110 * s, hy + 20 * s, hx, hy + 6 * s], T('#c0503a'), 3);
  for (let k = 0; k < 16; k++) { const a = rot + (k / 16) * TAU; ctx.save(); ctx.translate(hx, hy); ctx.rotate(a); poly([10 * s, -6 * s, 80 * s, -12 * s, 80 * s, 12 * s, 10 * s, 6 * s], T('#e8e4dc'), 2); ctx.restore(); }
  circle(hx, hy, 14 * s, T('#c0503a'), 3);
}
function barn(x, by, s) {
  const T = E.T, red = T('#b8403a'), trim = T('#f4efe4');
  const w = 520 * s, h = 300 * s;
  poly([x, by, x, by - h, x + w * 0.18, by - h - 140 * s, x + w / 2, by - h - 220 * s, x + w * 0.82, by - h - 140 * s, x + w, by - h, x + w, by], red, 4);
  ctx.strokeStyle = rgba('#000000', 0.12); ctx.lineWidth = 2; ctx.beginPath(); for (let k = 1; k < 20; k++) { ctx.moveTo(x + k * w / 20, by); ctx.lineTo(x + k * w / 20, by - h - (k < 10 ? k : 20 - k) * 20 * s); } ctx.stroke();
  poly([x - 16 * s, by - h, x + w * 0.18, by - h - 150 * s, x + w / 2, by - h - 236 * s, x + w * 0.82, by - h - 150 * s, x + w + 16 * s, by - h, x + w + 16 * s, by - h + 14 * s, x + w * 0.82, by - h - 136 * s, x + w / 2, by - h - 220 * s, x + w * 0.18, by - h - 136 * s, x - 16 * s, by - h + 14 * s], T('#5a4a4a'), 3);
  const dx = x + w / 2 - 110 * s, dw = 220 * s, dh = 220 * s;
  box(dx, by - dh, dw, dh, red, 6 * s); ctx.strokeStyle = trim; ctx.lineWidth = 10 * s; ctx.strokeRect(dx + 6 * s, by - dh + 6 * s, dw - 12 * s, dh - 12 * s);
  ctx.beginPath(); ctx.moveTo(dx + 6 * s, by - dh + 6 * s); ctx.lineTo(dx + dw - 6 * s, by - 6 * s); ctx.moveTo(dx + dw - 6 * s, by - dh + 6 * s); ctx.lineTo(dx + 6 * s, by - 6 * s); ctx.moveTo(dx + dw / 2, by - dh + 6 * s); ctx.lineTo(dx + dw / 2, by); ctx.stroke();
  const lit = E.night ? 1 : E.sunset ? 0.4 : 0;
  box(x + w / 2 - 50 * s, by - h - 120 * s, 100 * s, 100 * s, lit ? '#ffd98a' : T('#3a2a2a'), 4); ctx.strokeStyle = trim; ctx.lineWidth = 6 * s; ctx.strokeRect(x + w / 2 - 44 * s, by - h - 114 * s, 88 * s, 88 * s);
  if (lit) glow(x + w / 2, by - h - 70 * s, 200 * s, '#ffd890', 0.3 * lit);
  if (lit) { glow(x + w / 2, by - dh - 30 * s, 260 * s, '#ffd890', 0.4 * lit); }
  box(x + w / 2 - 14 * s, by - dh - 44 * s, 28 * s, 22 * s, lit ? '#fff0c0' : T('#e8e4d6'), 3, 4);
  // silo
  const sx = x + w + 30 * s;
  box(sx, by - 420 * s, 130 * s, 420 * s, T('#c9ccd2'), 4, 2);
  ctx.beginPath(); ctx.arc(sx + 65 * s, by - 420 * s, 65 * s, Math.PI, 0); ctx.closePath(); ctx.fillStyle = T('#9aa0a8'); ctx.fill(); ctx.lineWidth = 4; ctx.strokeStyle = OL; ctx.stroke();
  ctx.strokeStyle = rgba(OL, 0.3); ctx.lineWidth = 2; ctx.beginPath(); for (let k = 1; k < 8; k++) { ctx.moveTo(sx, by - k * 52 * s); ctx.lineTo(sx + 130 * s, by - k * 52 * s); } ctx.stroke();
}
function tractor(x, by, dir, s) {
  const T = E.T, t = E.t;
  ctx.save(); ctx.translate(x, by); ctx.scale(dir * s, s);
  const c = T('#c0392b');
  box(-90, -110, 130, 60, c, 4, 8); box(-60, -200, 90, 92, T('#3e4a5e'), 4, 6); rect(-54, -194, 78, 50, E.night ? '#2e3550' : T('#a9cfe6')); box(-66, -212, 104, 16, c, 3, 4);
  box(40, -96, 100, 50, c, 4, 10); seg(110, -96, 110, -150, OL, 8); seg(110, -96, 110, -148, T('#3a3d46'), 4);
  const pf = (t * 1.3) % 1; circle(110 + pf * -40, -160 - pf * 60, 8 + pf * 14, `rgba(200,200,200,${(0.5 * (1 - pf)).toFixed(3)})`);
  const rot = t * 2;
  for (const [wx, wr] of [[-70, 62], [110, 36]]) { circle(wx, -wr, wr, '#2b2b33', 4); circle(wx, -wr, wr * 0.5, T('#f2c230'), 3); for (let k = 0; k < 6; k++) { const a = rot * (62 / wr) + k * TAU / 6; seg(wx + Math.cos(a) * wr * 0.55, -wr + Math.sin(a) * wr * 0.55, wx + Math.cos(a) * wr * 0.95, -wr + Math.sin(a) * wr * 0.95, rgba('#000000', 0.5), 4); } }
  ctx.restore();
}
function farm() {
  const { t, T } = E;
  // distant hills with patchwork fields
  layer(0.1, (R) => {
    for (const [base, amp, seedK, col, hk] of [[GT - 240, 160, 5, '#8ab86a', 0.5], [GT - 150, 120, 9, '#7aae5a', 0.32]]) {
      ctx.save(); ctx.beginPath(); ctx.moveTo(R.x0 - 40, GT + 400);
      for (let x = R.x0 - 40; x <= R.x1 + 60; x += 30) ctx.lineTo(x, base - (noise1(x * 0.0025, seedK) * 0.5 + 0.5) * amp);
      ctx.lineTo(R.x1 + 60, GT + 400); ctx.closePath(); ctx.fillStyle = haze(col, hk); ctx.fill(); ctx.clip();
      cells(R, 220, (i, x) => { const r = H(i, seedK); const fc = haze(r.pick(['#a8c86a', '#d9c46a', '#6a9e4a', '#c9a46a', '#8ac06a']), hk); poly([x, GT + 400, x + 220, GT + 400, x + 260 + r() * 60, base - amp, x + 40 + r() * 40, base - amp], fc); });
      ctx.strokeStyle = haze('#4f7f3f', hk); ctx.lineWidth = 3; ctx.beginPath(); cells(R, 220, (i, x) => { ctx.moveTo(x, GT + 400); ctx.lineTo(x + 40, base - amp); }); ctx.stroke();
      ctx.restore();
    }
  });
  // farmhouse, windmill, tree line, tractor
  layer(0.35, (R) => {
    cells(R, 160, (i, x) => { const r = H(i, 121); if (r() < 0.6) { const tr = 40 + r() * 30, c = haze(r.pick(['#4f8e48', '#3f7f45', '#5f9e50']), 0.25); circle(x + r() * 80, GT - 200 - tr * 0.5, tr, c); circle(x + r() * 80 + 40, GT - 190 - tr * 0.3, tr * 0.8, c); } });
    rect(R.x0 - 40, GT - 200, R.x1 - R.x0 + 80, 600, haze('#8ab85a', 0.15));
    cells(R, 2400, (i, x) => {
      const fx = x + 300;
      rect(fx, GT - 380, 300, 180, haze('#f1e4cc', 0.15)); poly([fx - 20, GT - 380, fx + 150, GT - 470, fx + 320, GT - 380], haze('#7a4a3a', 0.15));
      for (let k = 0; k < 3; k++) rect(fx + 40 + k * 90, GT - 340, 40, 50, E.night ? WARM : haze('#8fb5d6', 0.2));
      rect(fx + 230, GT - 500, 30, 80, haze('#8a5a4a', 0.15));
      windmillFarm(x + 760, GT - 180, 0.9);
    });
    // field rows
    ctx.strokeStyle = haze('#6a9e4a', 0.12); ctx.lineWidth = 3; ctx.beginPath(); for (let y = GT - 190; y < GT + 100; y += 18) { ctx.moveTo(R.x0 - 40, y); ctx.lineTo(R.x1 + 40, y); } ctx.stroke();
    const tx = 960 + Math.sin(t * 0.04 + (E.seed % 10)) * 900, dir = Math.cos(t * 0.04 + (E.seed % 10)) >= 0 ? 1 : -1;
    tractor(tx, GT - 150, dir, 0.7);
    for (let k = 0; k < 4; k++) { const pf = ((t * 0.8 + k * 0.25) % 1); circle(tx - dir * (100 + pf * 140), GT - 160 - pf * 40, 10 + pf * 24, `rgba(200,180,140,${(0.35 * (1 - pf)).toFixed(3)})`); }
  });
  // barn, silo, wheat
  layer(0.6, (R) => {
    rect(R.x0 - 40, GT - 160, R.x1 - R.x0 + 80, 600, T('#d9b85a'));
    ctx.strokeStyle = T('#b8963a'); ctx.lineWidth = 3; ctx.beginPath();
    cells(R, 14, (i, x) => { const sw = Math.sin(t * (E.wind ? 3 : 1.4) + x * 0.02) * (E.wind ? 6 : 2.5); ctx.moveTo(x, GT - 100); ctx.lineTo(x + sw, GT - 160 - (i % 3) * 6); });
    ctx.stroke();
    ctx.fillStyle = T('#e8c86a'); cells(R, 14, (i, x) => { const sw = Math.sin(t * (E.wind ? 3 : 1.4) + x * 0.02) * (E.wind ? 6 : 2.5); ctx.beginPath(); ctx.ellipse(x + sw, GT - 166 - (i % 3) * 6, 4, 10, 0.2, 0, TAU); ctx.fill(); });
    cells(R, 2600, (i, x) => barn(x + 1300, GT - 120, 1), -200);
  });
  // fence, hay bales, chickens
  layer(0.85, (R) => {
    rect(R.x0 - 40, GT - 110, R.x1 - R.x0 + 80, 600, E.P.grass);
    cells(R, 1500, (i, x) => {
      const r = H(i, 122);
      for (const [dx, sc] of [[200, 0.7], [310, 0.62], [1100, 0.72]]) { const bx = x + dx; ell(bx, GT - 60 - 70 * sc, 80 * sc, 80 * sc, T('#e0b85a'), 4); const hy = GT - 60 - 70 * sc; ctx.strokeStyle = T('#c0963a'); ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(bx + 46 * sc, hy); ctx.arc(bx, hy, 46 * sc, 0, TAU); ctx.moveTo(bx + 22 * sc, hy); ctx.arc(bx, hy, 22 * sc, 0, TAU); ctx.stroke(); }
      // chickens pecking
      for (let k = 0; k < 3; k++) {
        const cx = x + 600 + k * 70 + Math.sin(t * 0.3 + k) * 20, peck = Math.max(0, Math.sin(t * 3 + k * 2)) * 10, cy = GT - 70;
        ell(cx, cy - 26, 26, 20, T(k === 1 ? '#a0603a' : '#f4f0e6'), 3); circle(cx + 20, cy - 46 + peck, 12, T(k === 1 ? '#a0603a' : '#f4f0e6'), 3); poly([cx + 30, cy - 48 + peck, cx + 42, cy - 44 + peck, cx + 30, cy - 40 + peck], T('#f2b632'), 2); circle(cx + 18, cy - 58 + peck, 5, T('#e0403a')); seg(cx - 4, cy - 8, cx - 4, cy + 4, T('#f2b632'), 3); seg(cx + 6, cy - 8, cx + 6, cy + 4, T('#f2b632'), 3);
      }
    });
    // split-rail fence
    const wood = T('#9a7a56');
    cells(R, 220, (i, x) => box(x, GT - 190, 18, 150, wood, 3, 2));
    box(R.x0 - 40, GT - 170, R.x1 - R.x0 + 80, 14, wood, 3, 4); box(R.x0 - 40, GT - 110, R.x1 - R.x0 + 80, 14, wood, 3, 4);
    fireflies(R, GT - 400, GT - 80, 8);
  });
  // dirt track
  layer(1, (R) => {
    rect(R.x0 - 40, GT, R.x1 - R.x0 + 80, 1400, E.P.grass);
    const dirt = T('#c9a477');
    poly([R.x0 - 40, GT + 30, R.x1 + 40, GT + 30, R.x1 + 40, GT + 160, R.x0 - 40, GT + 160], dirt);
    seg(R.x0 - 40, GT + 30, R.x1 + 40, GT + 30, rgba(OL, 0.3), 3); seg(R.x0 - 40, GT + 160, R.x1 + 40, GT + 160, rgba(OL, 0.3), 3);
    ctx.strokeStyle = shade(dirt, -0.12); ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(R.x0 - 40, GT + 70); ctx.lineTo(R.x1 + 40, GT + 70); ctx.moveTo(R.x0 - 40, GT + 120); ctx.lineTo(R.x1 + 40, GT + 120); ctx.stroke();
    seg(R.x0 - 40, GT, R.x1 + 40, GT, OL, 4);
    grassTufts(R, E.P.grass, GT + 4, GT + 26, 40); grassTufts(R, E.P.grass, GT + 170, GT + 300, 50);
    cells(R, 120, (i, x) => { const r = H(i, 123); if (r() < 0.4) ell(x, GT + 50 + r() * 100, 8 + r() * 6, 5, shade(dirt, -0.2)); });
  });
  layer(0.2, (R) => birds(R, 160));
}

// ================================================================== LAKE
function mountains(R, base, amp, seedK, col, snow, hk, step) {
  const c = haze(col, hk), dark = haze(shade(col, -0.18), hk);
  cells(R, step, (i, x) => {
    const r = H(i, seedK), px = x + r() * step * 0.4, h = amp * (0.6 + r() * 0.5), w = step * (0.9 + r() * 0.5);
    poly([px - w, base, px, base - h, px + w, base], c);
    poly([px, base - h, px + w, base, px + w * 0.2, base, px + w * 0.15, base - h * 0.5], dark);
    if (snow) poly([px - w * 0.26, base - h * 0.74, px, base - h, px + w * 0.26, base - h * 0.74, px + w * 0.12, base - h * 0.68, px + w * 0.02, base - h * 0.76, px - w * 0.1, base - h * 0.66], mix('#f6fbff', skyLow(), hk * 0.6));
  });
}
function duck(x, y, dir, t, k) {
  const T = E.T, bob = Math.sin(t * 2 + k) * 2;
  ctx.save(); ctx.translate(x, y + bob); ctx.scale(dir, 1);
  ctx.strokeStyle = rgba('#ffffff', 0.35); ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(-30, 8); ctx.lineTo(-90, 18); ctx.moveTo(-30, 8); ctx.lineTo(-90, -2); ctx.stroke();
  ell(0, 0, 26, 12, T(k % 2 ? '#8a6a4a' : '#9a8a7a'), 3);
  const head = k % 2 ? '#8a6a4a' : '#2e7d5a';
  seg(16, -4, 20, -20, OL, 9); seg(16, -4, 20, -20, T(head), 5); circle(22, -24, 9, T(head), 3); poly([29, -26, 42, -23, 29, -20], T('#f2b632'), 2); circle(24, -27, 2, OL);
  ell(-4, -2, 14, 6, T(shade(k % 2 ? '#8a6a4a' : '#9a8a7a', -0.15)));
  ctx.restore();
}
function lake() {
  const { t, T } = E, r0 = H(12);
  const shoreY = GT - 230;
  const water = E.night ? '#1d2a50' : E.sunset ? '#5a5a8a' : E.morning ? '#6aa8c8' : '#3f8fb8';
  layer(0.05, (R) => mountains(R, shoreY + 40, 420, 3, '#7f8fb0', true, 0.55, 520));
  layer(0.12, (R) => mountains(R, shoreY + 40, 300, 7, '#6a7f9a', true, 0.35, 380));
  // water with reflections
  layer(0.3, (R) => {
    const g = ctx.createLinearGradient(0, shoreY, 0, GT + 300);
    g.addColorStop(0, mix(T(water), skyLow(), 0.45)); g.addColorStop(1, shade(T(water), -0.1));
    ctx.fillStyle = g; ctx.fillRect(R.x0 - 40, shoreY - 10, R.x1 - R.x0 + 80, 1600);
    // reflected tree line
    ctx.fillStyle = rgba(shade(T(water), -0.3), 0.55);
    cells(R, 46, (i, x) => { const r = H(i, 131), h = 60 + r() * 60; poly([x - 26, shoreY + 6, x, shoreY + 6 + h * 0.8, x + 26, shoreY + 6], ctx.fillStyle); });
    // glitter path under the sun / moon
    const src = E.night ? 1450 : E.sunset ? 1300 : E.morning ? 600 : 1500;
    const zs = 1 + (E.cam.z - 1) * 0.03, csx = 960 + (E.cam.x - 960) * 0.03;
    const gx = R.cx + (src - csx) * zs / R.zl;
    const gc = E.night ? '#fff6d6' : E.sunset ? '#ffc070' : '#ffffff';
    if (!E.rain) for (let k = 0; k < 26; k++) { const yy = shoreY + 14 + k * k * 1.1, w = 20 + k * 6 + Math.sin(t * 2 + k) * 10; ctx.fillStyle = rgba(gc, 0.5 - k * 0.015); ctx.fillRect(gx - w / 2 + Math.sin(t * 1.3 + k * 2) * 12, yy, w, 3 + k * 0.15); }
    // ripples
    ctx.strokeStyle = rgba('#ffffff', 0.22); ctx.lineWidth = 2; ctx.beginPath();
    cells(R, 90, (i, x) => { const r = H(i, 132); for (let k = 0; k < 3; k++) { const y = shoreY + 30 + r() * 600, xx = x + r() * 90 + Math.sin(t * 0.8 + i + k) * 10, w = 20 + (y - shoreY) * 0.08; ctx.moveTo(xx, y); ctx.lineTo(xx + w, y); } });
    ctx.stroke();
  });
  // far shore with pines and a cabin
  layer(0.3, (R) => {
    const pc = haze('#2f5a45', 0.35);
    rect(R.x0 - 40, shoreY - 20, R.x1 - R.x0 + 80, 26, haze('#4f6a4a', 0.35));
    cells(R, 46, (i, x) => { const r = H(i, 131), h = 60 + r() * 60; poly([x - 26, shoreY, x, shoreY - h, x + 26, shoreY], pc); });
    cells(R, 2200, (i, x) => {
      const cx = x + 700;
      rect(cx, shoreY - 70, 120, 70, haze('#7a4a2e', 0.3)); poly([cx - 14, shoreY - 70, cx + 60, shoreY - 120, cx + 134, shoreY - 70], haze('#4a3a3a', 0.3));
      rect(cx + 20, shoreY - 50, 26, 24, E.night || E.sunset ? WARM : haze('#2b2d33', 0.3));
      if (E.night) { glow(cx + 33, shoreY - 38, 60, '#ffd890', 0.4); ctx.fillStyle = 'rgba(255,214,130,0.35)'; ctx.fillRect(cx + 26, shoreY + 8, 14, 60); }
      if (E.night || E.morning) { const pf = (t * 0.3) % 1; circle(cx + 96 + pf * 20, shoreY - 130 - pf * 60, 6 + pf * 10, `rgba(220,220,230,${(0.35 * (1 - pf)).toFixed(3)})`); }
      rect(cx + 90, shoreY - 140, 14, 40, haze('#5a4a4a', 0.3));
    });
    // morning mist
    if (E.morning || E.rain) { for (let k = 0; k < 3; k++) { const g = ctx.createLinearGradient(0, shoreY - 20 + k * 40, 0, shoreY + 40 + k * 40); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.5, `rgba(255,255,255,${0.28 - k * 0.07})`); g.addColorStop(1, 'rgba(255,255,255,0)'); ctx.fillStyle = g; ctx.fillRect(R.x0 - 40 + Math.sin(t * 0.1 + k) * 60, shoreY - 20 + k * 40, R.x1 - R.x0 + 200, 60); } }
  });
  // ducks
  layer(0.5, (R) => {
    const v = 14, off = t * v;
    cells({ x0: R.x0 - off - 200, x1: R.x1 - off + 200 }, 900, (i, x) => { const r = H(i, 133); if (r() < 0.45) return; const dy = GT - 170 + r() * 50; for (let k = 0; k < (r() < 0.5 ? 1 : 3); k++) duck(x + off + r() * 300 - k * 70, dy + k * 6, 1, t, i + k); });
    cells({ x0: R.x0 + off - 200, x1: R.x1 + off + 200 }, 1300, (i, x) => { const r = H(i, 134); if (r() < 0.5) return; duck(x - off + r() * 300, GT - 120 + r() * 30, -1, t, i + 5); });
  });
  // dock and canoe
  layer(0.75, (R) => {
    cells(R, 2600, (i, x) => {
      const dx = x + 1200, dw = 760, dy = GT - 130;
      for (let k = 0; k <= 6; k++) { const px = dx + 20 + k * (dw - 40) / 6; box(px - 9, dy, 18, 90, T('#6b4a33'), 3); rect(px - 9, dy + 92, 18, 40, rgba(shade(T('#6b4a33'), -0.2), 0.4)); }
      poly([dx, dy, dx + dw, dy, dx + dw - 30, dy - 30, dx + 30, dy - 30], T('#b08a5e'), 4);
      ctx.strokeStyle = rgba(OL, 0.35); ctx.lineWidth = 2; ctx.beginPath(); for (let k = 1; k < 24; k++) { const px = dx + k * dw / 24; ctx.moveTo(px - (k / 24 - 0.5) * 60, dy - 30); ctx.lineTo(px, dy); } ctx.stroke();
      box(dx, dy, dw, 18, T('#8a6a4a'), 3, 2);
      for (const px of [dx + 40, dx + dw - 40]) box(px - 10, dy - 80, 20, 82, T('#6b4a33'), 3, 3);
      // ladder
      for (const o of [0, 40]) seg(dx + dw - 120 + o, dy - 10, dx + dw - 120 + o, dy + 80, T('#c9ccd2'), 5);
      // canoe tied to the dock
      const bob = Math.sin(t * 1.4 + i) * 3, tilt = Math.sin(t * 1.1 + i) * 0.015, cx = dx - 260, cy = dy + 60 + bob;
      ctx.save(); ctx.translate(cx, cy); ctx.rotate(tilt);
      ctx.beginPath(); ctx.moveTo(-200, -30); ctx.quadraticCurveTo(-120, 20, 0, 22); ctx.quadraticCurveTo(120, 20, 200, -30); ctx.quadraticCurveTo(0, -6, -200, -30); ctx.closePath();
      ctx.fillStyle = T(r0.pick(['#c0392b', '#2e7d5a', '#e08a2a'])); ctx.fill(); ctx.lineWidth = 4; ctx.strokeStyle = OL; ctx.stroke();
      seg(-190, -28, 190, -28, T('#e8d6b0'), 4); seg(-60, -18, -60, 8, OL, 3); seg(60, -18, 60, 8, OL, 3);
      seg(30, -20, 140, -80, OL, 7); seg(30, -20, 138, -79, T('#b08a5e'), 3); ell(146, -84, 16, 8, T('#b08a5e'), 3, -0.5);
      ctx.restore();
      ctx.strokeStyle = OL; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(dx + 40, dy - 70); ctx.quadraticCurveTo(dx - 40, dy + 20, cx + 190, cy - 26); ctx.stroke();
      ctx.strokeStyle = rgba('#ffffff', 0.3); ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(cx - 200, cy + 26); ctx.lineTo(cx + 200, cy + 26); ctx.moveTo(cx - 160, cy + 36); ctx.lineTo(cx + 150, cy + 36); ctx.stroke();
      if (E.night) { const lx = dx + dw - 40; glow(lx, dy - 100, 160, '#ffd890', 0.45); box(lx - 12, dy - 112, 24, 30, '#fff0c0', 3, 4); }
    });
  });
  // near shore
  layer(1, (R) => {
    const sand = T('#cdb48a'), grass = E.P.grass;
    const g = ctx.createLinearGradient(0, GT, 0, GT + 300); g.addColorStop(0, shade(sand, -0.15)); g.addColorStop(0.3, sand); g.addColorStop(1, shade(grass, -0.05));
    ctx.fillStyle = g; ctx.fillRect(R.x0 - 40, GT, R.x1 - R.x0 + 80, 1400);
    ctx.fillStyle = rgba('#ffffff', 0.55); ctx.beginPath(); ctx.moveTo(R.x0 - 40, GT);
    for (let x = R.x0 - 40; x <= R.x1 + 60; x += 30) ctx.lineTo(x, GT + 8 + Math.sin(x * 0.02 + t * 1.6) * 4 + Math.sin(t * 0.9) * 3);
    ctx.lineTo(R.x1 + 60, GT); ctx.closePath(); ctx.fill();
    seg(R.x0 - 40, GT, R.x1 + 40, GT, rgba(OL, 0.5), 3);
    cells(R, 70, (i, x) => { const r = H(i, 135); if (r() < 0.5) ell(x, GT + 40 + r() * 180, 10 + r() * 14, 6 + r() * 5, T(r.pick(['#9a9590', '#b9b2a6', '#8a8580'])), 2); });
    grassTufts(R, grass, GT + 150, GT + 320, 44);
    // reeds and cattails clustered at intervals
    cells(R, 1100, (i, x) => {
      const r = H(i, 136); if (r() < 0.3) return;
      for (let k = 0; k < 9; k++) { const rx = x + 60 + k * 14 + r() * 8, h = 120 + r() * 120, sw = Math.sin(t * 1.6 + k + i) * (E.wind ? 10 : 4); seg(rx, GT + 30, rx + sw, GT + 30 - h, T('#5f8f4a'), 4); if (k % 3 === 0) box(rx + sw - 6, GT + 30 - h - 4, 12, 40, T('#7a4a2e'), 2, 6); }
    });
  });
  layer(0.15, (R) => birds(R, 180));
}

// ================================================================== ROOFTOP
function waterTower(x, by, s, T) {
  for (const lx of [-60, -20, 20, 60]) seg(x + lx * s, by, x + lx * 0.8 * s, by - 160 * s, OL, 6 * s);
  seg(x - 60 * s, by - 60 * s, x + 60 * s, by - 120 * s, OL, 3 * s); seg(x + 60 * s, by - 60 * s, x - 60 * s, by - 120 * s, OL, 3 * s);
  const c = T('#8a6a4a');
  box(x - 80 * s, by - 340 * s, 160 * s, 180 * s, c, 4, 4);
  ctx.strokeStyle = rgba(OL, 0.4); ctx.lineWidth = 2; ctx.beginPath(); for (let k = 1; k < 8; k++) { ctx.moveTo(x - 80 * s + k * 20 * s, by - 340 * s); ctx.lineTo(x - 80 * s + k * 20 * s, by - 160 * s); } ctx.stroke();
  for (const yy of [by - 300 * s, by - 210 * s]) seg(x - 82 * s, yy, x + 82 * s, yy, OL, 4);
  poly([x - 90 * s, by - 340 * s, x, by - 410 * s, x + 90 * s, by - 340 * s], T('#5a4a4a'), 4);
}
function rooftop() {
  const { t, T } = E, r0 = H(13);
  // far skyline with a landmark tower and a passing plane
  layer(0.1, (R) => {
    skyline(R, GT - 80, 180, 420, 70, 130, ['#8a93ad', '#9a8fae', '#7f93a8'], 0.5, 2, 0.5);
    cells(R, 3000, (i, x) => {
      const tx = x + 1700, c = haze('#7a83a0', 0.45);
      poly([tx - 40, GT, tx - 16, GT - 640, tx + 16, GT - 640, tx + 40, GT], c); ell(tx, GT - 640, 50, 24, c); seg(tx, GT - 660, tx, GT - 800, c, 6);
      if (Math.sin(t * 3) > 0) { glow(tx, GT - 800, 40, '#ff4a3a', 0.7); circle(tx, GT - 800, 4, '#ff6a5a'); }
    });
    const px = ((t * 90 + (E.seed % 500)) % 4400) - 1200 + R.x0, py = 220 + Math.sin(t * 0.1) * 10;
    if (E.night) { if (Math.sin(t * 6) > 0.4) circle(px, py, 4, '#ff5a4a'); circle(px + 20, py, 2.5, '#ffffff'); }
    else { poly([px - 40, py, px + 40, py - 4, px + 50, py, px - 40, py + 6], haze('#e8e8ee', 0.3)); poly([px - 6, py, px + 10, py - 22, px + 18, py - 2], haze('#c9ccd2', 0.3)); }
  });
  // nearer buildings with water towers and a neon sign
  layer(0.4, (R) => {
    cells(R, 460, (i, x) => {
      const r = H(i, 141), w = 340 + r() * 80, h = 220 + r() * 360, bx = x + r() * 40, top = GT - 60 - h;
      const c = haze(r.pick(['#b9785a', '#a8a090', '#8a9aa8', '#c9a88a', '#7a6a6a']), 0.2);
      rect(bx, top, w, h + 400, c); rect(bx - 8, top - 12, w + 16, 16, shade(c, -0.15));
      for (let wy = top + 30; wy < GT; wy += 56) for (let wx = bx + 24; wx < bx + w - 40; wx += 52) { const on = E.night && litWindow(Math.floor(wx) * 7 + Math.floor(wy) * 13 + i) < 0.5; rect(wx, wy, 28, 36, on ? WARM : shade(c, -0.22)); if (on && litWindow(Math.floor(wx) + Math.floor(wy)) < 0.2) rect(wx, wy + 18, 28, 18, rgba('#c9805a', 0.6)); }
      if (r() < 0.55) waterTower(bx + w * (0.25 + r() * 0.5), top - 12, 0.55, (cc) => haze(cc, 0.2));
      if (r() < 0.3) { const nx = bx + w / 2, ny = top + 80, on = E.night ? 1 : E.sunset ? 0.6 : 0.15; box(nx - 90, ny - 30, 180, 60, haze('#2b2d33', 0.2), 3, 6); if (on > 0.3) glow(nx, ny, 160, '#ff6a8a', 0.3 * on); txt(r.pick(['HOTEL', 'DINER', 'JAZZ', 'BAR']), nx, ny + 2, 34, on > 0.3 ? '#ffd1e1' : haze('#c0506a', 0.2), 'center', SANS); }
    });
  });
  // roof structures
  layer(0.9, (R) => {
    bricks(R.x0 - 40, GT - 150, R.x1 + 40, GT + 40, r0.pick(['#a8604a', '#9a7060', '#8a6a5a']));
    box(R.x0 - 40, GT - 168, R.x1 - R.x0 + 80, 22, T('#c9c4b8'), 4, 2);
    cells(R, 2400, (i, x) => {
      const r = H(i, 142);
      // stair bulkhead with a door light
      const sx = x + 60;
      bricks(sx, GT - 420, sx + 300, GT + 10, '#9a7060'); box(sx, GT - 420, 300, 430, null, 4); box(sx - 12, GT - 440, 324, 24, T('#7a7a80'), 4, 2);
      box(sx + 90, GT - 300, 120, 300, T('#3a4a5a'), 4, 2); circle(sx + 190, GT - 150, 6, T('#c9a45a'), 2);
      const on = E.night ? 1 : E.sunset ? 0.6 : 0; if (on) glow(sx + 150, GT - 330, 200, '#ffd890', 0.45 * on); box(sx + 136, GT - 344, 28, 26, on ? '#fff0c0' : T('#e8e4d6'), 3, 6);
      // antenna with a dish
      const ax = x + 440; seg(ax, GT - 150, ax, GT - 720, OL, 7); seg(ax, GT - 150, ax, GT - 720, T('#9aa0a8'), 3); for (let k = 0; k < 4; k++) seg(ax - 40 + k * 6, GT - 650 + k * 40, ax + 40 - k * 6, GT - 650 + k * 40, OL, 3);
      if (Math.sin(t * 2.5 + i) > 0.3) { glow(ax, GT - 726, 30, '#ff4a3a', 0.6); circle(ax, GT - 726, 5, '#ff5a4a'); }
      ctx.save(); ctx.translate(ax + 10, GT - 520); ctx.rotate(-0.5); ell(30, 0, 14, 44, T('#e8e8ee'), 3); seg(30, 0, 64, 0, OL, 3); ctx.restore();
      // water tank on stilts
      waterTower(x + 1980, GT - 140, 1, T);
      // AC unit with a spinning fan
      const fx = x + 1560; box(fx + 20, GT - 92, 24, 92, T('#6a6f78'), 3); box(fx + 176, GT - 92, 24, 92, T('#6a6f78'), 3); box(fx, GT - 230, 220, 140, T('#c9ccd2'), 4, 6); circle(fx + 150, GT - 160, 48, T('#6a6f78'), 3);
      ctx.save(); ctx.translate(fx + 150, GT - 160); ctx.rotate(t * 9); for (let k = 0; k < 3; k++) { ctx.rotate(TAU / 3); ell(20, 0, 22, 9, T('#9aa0a8'), 2); } ctx.restore();
      for (let k = 0; k < 5; k++) seg(fx + 20, GT - 210 + k * 22, fx + 80, GT - 210 + k * 22, rgba(OL, 0.5), 3);
      // planters and deck chairs near the parapet
      for (const [px, kind] of [[x + 620, 0], [x + 1450, 1]]) { box(px - 60, GT - 90, 120, 90, T('#8a6a4a'), 4, 3); if (kind) plantPot(px, GT - 82, 1.2, '#8a6a4a', '#4f9e4a', t + i, 1); else { for (let k = 0; k < 3; k++) { ell(px - 34 + k * 34, GT - 120, 26, 34, T('#5f9e50'), 3); circle(px - 34 + k * 34 + 8, GT - 120, 7, T('#e0403a'), 2); } } }
      for (const [cx, dir] of [[x + 860, 1], [x + 1180, -1]]) {
        const c = T(r.pick(['#3f7f9f', '#e0b43a', '#c0503a', '#4f9e6a']));
        // wooden lounge chair: slatted back, seat, arms
        const wd = T('#a57a52');
        poly([cx + 30 * dir, GT - 100, cx + 70 * dir, GT - 100, cx + 110 * dir, GT - 300, cx + 60 * dir, GT - 300], c, 4);
        for (let k = 1; k < 4; k++) { const u = k / 4; seg(lerp(cx + 30 * dir, cx + 60 * dir, u) + 0, GT - 100 - 200 * u, lerp(cx + 70 * dir, cx + 110 * dir, u), GT - 100 - 200 * u, rgba(OL, 0.35), 2); }
        box(Math.min(cx - 60 * dir, cx + 70 * dir), GT - 110, 130, 22, c, 4, 4);
        box(Math.min(cx - 66 * dir, cx + 60 * dir), GT - 170, 130, 14, wd, 3, 4);
        for (const lx of [cx - 50 * dir, cx + 50 * dir]) seg(lx, GT - 160, lx, GT, OL, 8);
        for (const lx of [cx - 50 * dir, cx + 50 * dir]) seg(lx, GT - 158, lx, GT - 2, wd, 4);
      }
      box(x + 960, GT - 130, 120, 14, T('#8a6a4a'), 3, 3); seg(x + 1020, GT - 116, x + 1020, GT, OL, 6); box(x + 975, GT - 170, 22, 40, rgba('#d8eef4', 0.8), 2.5, 4); box(x + 1040, GT - 176, 26, 46, T('#e8e2d6'), 2.5, 4);
      const lo = E.night ? 1 : E.sunset ? 0.6 : 0; if (lo) glow(x + 1053, GT - 160, 90, '#ffd890', 0.5 * lo);
      // string lights between two poles
      const p1 = x + 560, p2 = x + 1500, ly = GT - 560;
      for (const px of [p1, p2]) { box(px - 6, ly - 20, 12, GT - ly + 20, T('#5a5a62'), 3); }
      const lit = E.night ? 1 : E.sunset ? 0.7 : 0.1;
      ctx.strokeStyle = rgba(OL, 0.8); ctx.lineWidth = 2; ctx.beginPath();
      const sagY = (u) => ly + Math.sin(u * Math.PI) * 90 + Math.sin(t * 1.1 + u * 4) * (E.wind ? 6 : 1.5);
      for (let k = 0; k <= 24; k++) { const u = k / 24, px = lerp(p1, p2, u); if (k) ctx.lineTo(px, sagY(u)); else ctx.moveTo(px, sagY(u)); } ctx.stroke();
      for (let k = 1; k < 24; k++) { const u = k / 24, px = lerp(p1, p2, u), py = sagY(u) + 10, tw = 0.8 + 0.2 * Math.sin(t * 3 + k * 1.7); if (lit > 0.3) glow(px, py, 40, '#ffd27a', 0.5 * lit * tw); seg(px, py - 10, px, py - 4, OL, 2); ell(px, py + 2, 6, 8, lit > 0.3 ? '#fff0b8' : T('#f4ead0'), 1.5); }
    });
  });
  layer(1, (R) => {
    woodFloor(R, r0.pick(['#a8896a', '#9a8a7a', '#b89a7a']), 30);
    if (E.night) cells(R, 2400, (i, x) => floorPool(x + 1030, 700, 0.18), -80);
  });
}

// ================================================================== STREET
const SHOPS = [
  ['BAKERY', '#e8c46a', '#b5483d'], ['BOOKS', '#3d6c8e', '#e8e4dc'], ['FLORIST', '#3f7d5a', '#f4d2d8'], ['PHARMACY', '#2e8a6a', '#ffffff'],
  ['CAFÉ', '#5a3a2a', '#e8c46a'], ['DELI', '#c0503a', '#f4f0e6'], ['HARDWARE', '#3a4a5a', '#f2c230'], ['BARBER', '#2f4f6f', '#ffffff'],
];
function shopfront(x, by, w, kind, r) {
  const { t, T } = E;
  const [name, signC, awnC] = SHOPS[kind];
  const sy = by - 300, lit = E.night ? 1 : E.sunset ? 0.5 : 0;
  // display window glow + contents
  const wx = x + 30, ww = w * 0.56, wy = sy + 70, wh = 200;
  rect(wx, wy, ww, wh, lit ? mix('#ffd9a0', T('#f4e6cc'), 0.3) : T('#a9c4d4'));
  if (lit) glow(wx + ww / 2, wy + wh / 2, ww * 0.8, '#ffd08a', 0.35 * lit);
  ctx.save(); ctx.beginPath(); ctx.rect(wx, wy, ww, wh); ctx.clip();
  const shelf = (yy) => rect(wx, yy, ww, 8, T('#8a6a4a'));
  if (name === 'BAKERY') { shelf(wy + 150); for (let k = 0; k < 5; k++) { ell(wx + 30 + k * (ww - 60) / 4, wy + 136, 30, 16, T('#d9a050'), 3); seg(wx + 20 + k * (ww - 60) / 4, wy + 132, wx + 40 + k * (ww - 60) / 4, wy + 128, rgba(OL, 0.5), 2); } shelf(wy + 80); for (let k = 0; k < 6; k++) { circle(wx + 24 + k * (ww - 48) / 5, wy + 66, 16, T(['#f4d2d8', '#8a4a2a', '#f6e7c8'][k % 3]), 2.5); } }
  else if (name === 'BOOKS') { for (const yy of [wy + 90, wy + 180]) { shelf(yy); let px = wx + 6; while (px < wx + ww - 20) { const bw = 12 + r() * 12, bh = 40 + r() * 30; rect(px, yy - bh, bw, bh, T(r.pick(['#7a2e2e', '#2e4a6e', '#2e5a3e', '#a8742e', '#6a3a5a']))); px += bw + 2; } } }
  else if (name === 'FLORIST') { for (let k = 0; k < 5; k++) { const bx = wx + 30 + k * (ww - 60) / 4; box(bx - 18, wy + 150, 36, 50, T('#c46a43'), 2.5, 3); for (let q = 0; q < 5; q++) circle(bx + (q - 2) * 9, wy + 132 - (q % 2) * 14, 10, T(r.pick(['#e86a8a', '#f2c230', '#ffffff', '#b07cff', '#e0603a'])), 2); } }
  else if (name === 'PHARMACY') { shelf(wy + 110); shelf(wy + 190); for (let k = 0; k < 8; k++) { box(wx + 10 + k * (ww - 20) / 8, wy + 80, 22, 30, T(r.pick(['#ffffff', '#5fa0d8', '#e86a4a'])), 1.5, 3); box(wx + 10 + k * (ww - 20) / 8, wy + 160, 24, 30, T(r.pick(['#f4f0e6', '#7bc06a'])), 1.5, 3); } box(wx + ww - 70, wy + 10, 50, 50, T('#2e8a6a'), 0, 4); rect(wx + ww - 55, wy + 18, 20, 34, '#ffffff'); rect(wx + ww - 62, wy + 25, 34, 20, '#ffffff'); }
  else if (name === 'CAFÉ') { for (let k = 0; k < 2; k++) { const tx = wx + 60 + k * (ww - 120); ell(tx, wy + 140, 40, 8, T('#f4efe4'), 2.5); seg(tx, wy + 148, tx, wy + 200, OL, 5); circle(tx + (k ? 30 : -30), wy + 100, 18, T(k ? '#8a5a40' : '#c98a6a')); ell(tx + (k ? 30 : -30), wy + 150, 24, 40, T(k ? '#3f6f9f' : '#c0503a')); } if (lit) for (let k = 0; k < 3; k++) circle(wx + ww * (0.25 + k * 0.25), wy + 20, 8, '#fff0c0'); }
  else if (name === 'DELI') { shelf(wy + 120); for (let k = 0; k < 4; k++) { const hx = wx + 30 + k * (ww - 60) / 3; seg(hx, wy, hx, wy + 30, OL, 2); ell(hx, wy + 54, 16, 28, T('#b05a3a'), 2.5); } for (let k = 0; k < 6; k++) circle(wx + 20 + k * (ww - 40) / 5, wy + 106, 14, T(r.pick(['#f2d070', '#e8c46a', '#c96a4a'])), 2); }
  else if (name === 'HARDWARE') { shelf(wy + 130); for (let k = 0; k < 5; k++) box(wx + 14 + k * (ww - 30) / 5, wy + 90, 30, 40, T(r.pick(['#d0443a', '#3a6fae', '#f2c230', '#43a05c'])), 2, 3); seg(wx + 30, wy + 160, wx + ww - 30, wy + 160, OL, 4); for (let k = 0; k < 4; k++) toolShape(['hammer', 'wrench', 'screwdriver', 'pliers'][k], wx + 50 + k * (ww - 100) / 3, wy + 20, T); }
  else { box(wx + 30, wy + 90, 70, 110, T('#c0392b'), 2.5, 8); box(wx + ww - 140, wy + 20, 90, 120, T('#c9ccd2'), 3, 40); rect(wx + ww - 130, wy + 30, 70, 100, T('#d8eef4')); }
  ctx.restore();
  box(wx, wy, ww, wh, null, 4); seg(wx + ww / 2, wy, wx + ww / 2, wy + wh, rgba(OL, 0.6), 3);
  if (!lit) poly([wx + 20, wy + wh, wx + 60, wy + wh, wx + 140, wy, wx + 100, wy], 'rgba(255,255,255,0.2)');
  // door
  const dx = x + 50 + ww, dw = w - ww - 80;
  box(dx, sy + 50, dw, 250, T(shade(signC, -0.1)), 4, 2); rect(dx + 14, sy + 66, dw - 28, 130, lit ? '#ffd9a0' : T('#9ab8c8'));
  box(dx + dw - 26, sy + 180, 10, 34, T('#c9a45a'), 2, 3);
  // sign board
  box(x + 10, sy - 70, w - 20, 64, T(signC), 4, 4);
  txt(name, x + w / 2, sy - 37, 34, T(awnC === '#ffffff' || awnC === '#f4f0e6' || awnC === '#e8e4dc' ? '#ffffff' : awnC), 'center', 'Georgia, "Times New Roman", serif');
  if (lit) glow(x + w / 2, sy - 38, w * 0.5, '#fff0c0', 0.15 * lit);
  // striped awning with scalloped edge
  const ay = sy - 6, ah = 70, sw = Math.sin(t * (E.wind ? 3 : 1) + x) * (E.wind ? 4 : 1);
  ctx.save(); ctx.beginPath(); ctx.moveTo(x + 4, ay); ctx.lineTo(x + w - 4, ay); ctx.lineTo(x + w + 16, ay + ah + sw); ctx.lineTo(x - 16, ay + ah + sw); ctx.closePath(); ctx.clip();
  rect(x - 20, ay, w + 40, ah + 10, T(awnC));
  ctx.fillStyle = T(signC); for (let k = 0; k < w + 40; k += 60) poly([x - 20 + k, ay, x + 10 + k, ay, x + 10 + k + (k - w / 2) * 0.05, ay + ah + 10, x - 20 + k + (k - w / 2) * 0.05, ay + ah + 10], ctx.fillStyle);
  ctx.restore();
  ctx.beginPath(); ctx.moveTo(x + 4, ay); ctx.lineTo(x + w - 4, ay); ctx.lineTo(x + w + 16, ay + ah + sw); ctx.lineTo(x - 16, ay + ah + sw); ctx.closePath(); ctx.lineWidth = 4; ctx.strokeStyle = OL; ctx.stroke();
  ctx.beginPath(); for (let k = 0; k < (w + 32) / 30; k++) { const px = x - 16 + k * 30; ctx.moveTo(px + 30, ay + ah + sw); ctx.arc(px + 15, ay + ah + sw, 15, 0, Math.PI); }
  ctx.fillStyle = T(awnC); ctx.fill(); ctx.lineWidth = 3; ctx.stroke();
  if (name === 'BARBER') { const bx = dx + dw + 14; box(bx - 12, sy + 60, 24, 140, '#ffffff', 3, 10); ctx.save(); ctx.beginPath(); ctx.rect(bx - 10, sy + 62, 20, 136); ctx.clip(); const o = (t * 30) % 40; for (let k = -2; k < 6; k++) poly([bx - 12, sy + 62 + k * 40 + o, bx + 12, sy + 62 + k * 40 + o - 18, bx + 12, sy + 62 + k * 40 + o - 6, bx - 12, sy + 62 + k * 40 + o + 12], k % 2 ? '#d0443a' : '#3a6fae'); ctx.restore(); }
}
function street() {
  const { t, T } = E, r0 = H(14);
  layer(0.15, (R) => skyline(R, GT - 200, 160, 460, 80, 140, ['#8a93ad', '#9a8fae', '#8aa3ad'], 0.5, 3, 0.5));
  // shop fronts with apartments above
  layer(0.88, (R) => {
    cells(R, 600, (i, x) => {
      const r = H(i, 151), w = 600, h = 470 + r() * 330, by = GT - 290;
      const c = T(r.pick(['#c98e6b', '#e3cfa8', '#a9b6c4', '#b7a3b9', '#9fb59c', '#d9826b', '#e8dcc8']));
      rect(x, by - h, w, h + 200, c); box(x, by - h, w, h + 200, null, 4);
      box(x - 10, by - h - 24, w + 20, 30, shade(c, -0.15), 4, 2);
      ctx.fillStyle = rgba(shade(c, -0.12), 0.6); for (let y = by - 330; y > by - h; y -= 24) ctx.fillRect(x, y, w, 2);
      for (let row = 0; row < Math.floor((h - 360) / 150); row++) {
        const wy = by - 400 - row * 150 - 110;
        for (let k = 0; k < 3; k++) {
          const wx = x + 70 + k * 170, on = E.night && litWindow(i * 31 + row * 7 + k) < 0.55;
          box(wx, wy, 110, 120, on ? WARM : T('#9ab8cc'), 4, 3);
          if (on) glow(wx + 55, wy + 60, 120, '#ffd890', 0.2);
          seg(wx + 55, wy, wx + 55, wy + 120, rgba(OL, 0.6), 3);
          if (litWindow(i * 17 + row * 3 + k) < 0.4) { const cc = T(r.pick(['#e8dcc8', '#c46a5a', '#6a8aaa'])); poly([wx + 4, wy + 4, wx + 40, wy + 4, wx + 20, wy + 116, wx + 4, wy + 116], cc, 2); }
          box(wx - 10, wy + 120, 130, 12, shade(c, -0.1), 3, 2);
          if (litWindow(i * 5 + row + k * 11) < 0.35) { box(wx, wy + 132, 110, 24, T('#8a5a3b'), 3, 2); for (let q = 0; q < 5; q++) circle(wx + 12 + q * 22, wy + 128, 10, T(['#e86a8a', '#f2c230', '#e0603a', '#ffffff', '#b07cff'][q]), 2); }
        }
      }
      shopfront(x + 30, by, w - 60, ((i % SHOPS.length) + SHOPS.length) % SHOPS.length, r);
    });
  });
  // street level
  layer(1, (R) => {
    const pave = T('#b9b4aa'), road = T('#55555f');
    // far sidewalk
    rect(R.x0 - 40, GT - 300, R.x1 - R.x0 + 80, 50, pave);
    ctx.strokeStyle = rgba('#000000', 0.12); ctx.lineWidth = 2; ctx.beginPath(); cells(R, 80, (i, x) => { ctx.moveTo(x, GT - 300); ctx.lineTo(x - 10, GT - 250); }); ctx.stroke();
    rect(R.x0 - 40, GT - 250, R.x1 - R.x0 + 80, 14, T('#8a8a90')); seg(R.x0 - 40, GT - 300, R.x1 + 40, GT - 300, OL, 3); seg(R.x0 - 40, GT - 236, R.x1 + 40, GT - 236, OL, 3);
    // road
    rect(R.x0 - 40, GT - 236, R.x1 - R.x0 + 80, 220, road);
    ctx.fillStyle = T('#f2e9a6'); cells(R, 220, (i, x) => ctx.fillRect(x, GT - 130, 110, 8));
    // crosswalk
    cells(R, 2400, (i, x) => { const cx = x + 1980; ctx.fillStyle = T('#f4f4f0'); for (let k = 0; k < 7; k++) { const y0 = GT - 232 + k * 31; poly([cx - 70 - k * 4, y0, cx + 70 + k * 4, y0, cx + 72 + k * 5, y0 + 18, cx - 72 - k * 5, y0 + 18], ctx.fillStyle); } });
    // far sidewalk furniture: bus stop, trees, lamps, hydrant, bins
    cells(R, 2400, (i, x) => {
      const r = H(i, 152);
      const bx = x + 260, by = GT - 270;
      // bus stop shelter
      seg(bx, by, bx, by - 290, OL, 8); seg(bx + 330, by, bx + 330, by - 290, OL, 8);
      rect(bx, by - 280, 330, 250, rgba('#d8eef4', 0.35)); box(bx, by - 280, 330, 250, null, 3);
      box(bx - 20, by - 310, 370, 26, T('#3a4a5a'), 4, 4);
      const ad = E.night ? 1 : 0.4; box(bx + 230, by - 270, 90, 200, T('#2b2d33'), 3, 2); rect(bx + 236, by - 264, 78, 188, mix(T(r.pick(['#f2b632', '#5fa0d8', '#e86a8a'])), '#ffffff', 0.25 * ad)); if (E.night) glow(bx + 275, by - 170, 120, '#fff4d0', 0.3);
      box(bx + 30, by - 90, 180, 14, T('#8a6a4a'), 3, 3); seg(bx + 50, by - 76, bx + 50, by, OL, 5); seg(bx + 190, by - 76, bx + 190, by, OL, 5);
      seg(bx - 60, by, bx - 60, by - 330, OL, 6); box(bx - 90, by - 380, 60, 60, T('#2f6f9f'), 3, 30); txt('BUS', bx - 60, by - 350, 16, '#ffffff', 'center', SANS);
      // street trees in planters
      for (const tx of [x + 900, x + 1620]) { const sw = Math.sin(t * (E.wind ? 2.5 : 1) + tx) * (E.wind ? 8 : 2); box(tx - 40, by - 30, 80, 32, T('#8a8a90'), 3, 3); seg(tx, by - 30, tx + sw * 0.3, by - 300, OL, 12); seg(tx, by - 30, tx + sw * 0.3, by - 300, T('#6b4a33'), 7); const lc = T(r.pick(['#4f9e4a', '#5fae50', '#3f8f45'])); circle(tx + sw, by - 360, 90, lc, 4); circle(tx - 60 + sw, by - 310, 60, lc, 4); circle(tx + 60 + sw, by - 310, 60, lc, 4); circle(tx + sw, by - 340, 80, lc); circle(tx - 50 + sw, by - 300, 50, lc); circle(tx + 50 + sw, by - 300, 50, lc); circle(tx + 20 + sw, by - 380, 30, shade(lc, 0.12)); }
      for (const lx of [x + 700, x + 1350, x + 2100]) streetLamp(lx, by, 460, 0);
      // hydrant and bin
      const hx = x + 1150; box(hx - 16, by - 60, 32, 60, T('#d0443a'), 3, 8); ell(hx, by - 60, 20, 10, T('#d0443a'), 3); box(hx - 26, by - 44, 52, 12, T('#d0443a'), 3, 4);
      box(x + 1220, by - 90, 60, 90, T('#2e5a4a'), 3, 6); box(x + 1214, by - 98, 72, 12, T('#2b4a3a'), 3, 3);
    });
    // traffic: far lane drives left (behind), near lane drives right
    lane(R, GT - 150, -150, 0.78, 153, true);
    lane(R, GT - 30, 190, 0.86, 154, false);
    // near curb and sidewalk
    rect(R.x0 - 40, GT - 16, R.x1 - R.x0 + 80, 18, T('#a9a49a')); seg(R.x0 - 40, GT - 16, R.x1 + 40, GT - 16, OL, 3);
    const g = ctx.createLinearGradient(0, GT, 0, GT + 400); g.addColorStop(0, shade(pave, 0.04)); g.addColorStop(1, shade(pave, -0.1));
    ctx.fillStyle = g; ctx.fillRect(R.x0 - 40, GT + 2, R.x1 - R.x0 + 80, 1400);
    seg(R.x0 - 40, GT + 2, R.x1 + 40, GT + 2, OL, 3);
    ctx.strokeStyle = rgba('#000000', 0.1); ctx.lineWidth = 2; ctx.beginPath(); cells(R, 140, (i, x) => { ctx.moveTo(x, GT + 2); ctx.lineTo(x + (x - R.cx) * 0.5, GT + 600); }); for (const y of [GT + 60, GT + 140, GT + 240]) { ctx.moveTo(R.x0 - 40, y); ctx.lineTo(R.x1 + 40, y); } ctx.stroke();
    // traffic light at the crosswalk (near curb)
    cells(R, 2400, (i, x) => {
      const lx = x + 1860, cyc = ((t + (E.seed % 20)) % 22 + 22) % 22;
      const state = cyc < 10 ? 'g' : cyc < 12.5 ? 'y' : 'r';
      box(lx - 8, GT - 560, 16, 560, T('#3b3f48'), 3); box(lx - 26, GT - 20, 52, 24, T('#3b3f48'), 3, 4);
      box(lx - 30, GT - 700, 60, 160, T('#2b2d33'), 4, 10);
      const L = [['r', '#ff4a3a', GT - 668], ['y', '#ffc23a', GT - 620], ['g', '#4fe07a', GT - 572]];
      for (const [k, c, y] of L) { const on = state === k; circle(lx, y, 18, on ? c : shade(c, -0.7), 3); if (on) glow(lx, y, 80, c, 0.45); }
      // pedestrian signal
      box(lx + 14, GT - 470, 44, 60, T('#2b2d33'), 3, 6);
      const walk = state === 'r';
      ctx.fillStyle = walk ? '#f4f4f0' : '#ff6a3a';
      if (walk) { circle(lx + 36, GT - 456, 5, ctx.fillStyle); seg(lx + 36, GT - 450, lx + 34, GT - 432, '#f4f4f0', 4); seg(lx + 34, GT - 432, lx + 28, GT - 420, '#f4f4f0', 4); seg(lx + 34, GT - 432, lx + 42, GT - 420, '#f4f4f0', 4); }
      else { rect(lx + 26, GT - 456, 20, 26, '#ff6a3a'); }
    });
  });
}

// ================================================================== HOME (living room)
function sofa3(x, by, w, col, r) {
  const T = E.T, c = T(col), d = shade(c, -0.12);
  box(x + 30, by - 250, w - 60, 130, d, 4, 26);
  for (let k = 0; k < 3; k++) box(x + 44 + k * (w - 88) / 3, by - 236, (w - 88) / 3 - 8, 110, shade(c, -0.05), 3, 20);
  box(x + 10, by - 140, w - 20, 70, c, 4, 18);
  for (let k = 1; k < 3; k++) seg(x + 10 + k * (w - 20) / 3, by - 136, x + 10 + k * (w - 20) / 3, by - 74, rgba(OL, 0.4), 3);
  box(x - 20, by - 190, 64, 140, c, 4, 24); box(x + w - 44, by - 190, 64, 140, c, 4, 24);
  box(x, by - 74, w, 40, d, 4, 10);
  for (const lx of [x + 20, x + w - 34]) poly([lx, by - 34, lx + 14, by - 34, lx + 10, by, lx + 4, by], T('#5a3a26'), 3);
  // throw pillows + knitted throw
  for (const [px, pc, rot] of [[x + 70, r.pick(['#e0b48a', '#f4efe4', '#c9a45a']), -0.2], [x + w - 150, r.pick(['#7a9a8a', '#c46a5a', '#8a7aaa']), 0.15]]) { ctx.save(); ctx.translate(px + 40, by - 160); ctx.rotate(rot); box(-40, -40, 80, 76, T(pc), 3, 18); ctx.restore(); }
  const th = T(r.pick(['#d9c9a8', '#c46a5a', '#6a8aaa']));
  poly([x + w - 240, by - 252, x + w - 150, by - 252, x + w - 140, by - 74, x + w - 170, by - 40, x + w - 230, by - 40, x + w - 236, by - 140], th, 3);
  ctx.strokeStyle = rgba(OL, 0.25); ctx.lineWidth = 2; ctx.beginPath(); for (let k = 1; k < 6; k++) { ctx.moveTo(x + w - 240 + k * 16, by - 250); ctx.lineTo(x + w - 232 + k * 14, by - 42); } ctx.stroke();
}
function floorLampArc(x, by, on, dir = 1) {
  const T = E.T;
  const hx = x + 230 * dir, hy = by - 470;
  if (on > 0) { glow(hx, hy + 30, 300, '#ffcf80', 0.38 * on); cone(hx, hy + 30, 90, 360, 300, '#ffd890', 0.22 * on); }
  ell(x, by - 6, 50, 12, T('#2b2d33'), 3);
  ctx.lineWidth = 9; ctx.strokeStyle = OL; ctx.beginPath(); ctx.moveTo(x, by - 10); ctx.lineTo(x, by - 380); ctx.quadraticCurveTo(x + 10 * dir, by - 560, hx, hy - 10); ctx.stroke();
  ctx.lineWidth = 4; ctx.strokeStyle = T('#c9a45a'); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(hx - 50, hy + 30); ctx.quadraticCurveTo(hx - 48, hy - 26, hx, hy - 28); ctx.quadraticCurveTo(hx + 48, hy - 26, hx + 50, hy + 30); ctx.closePath();
  ctx.fillStyle = T('#c9a45a'); ctx.fill(); ctx.lineWidth = 4; ctx.strokeStyle = OL; ctx.stroke();
  ell(hx, hy + 32, 20, 8, on > 0.3 ? '#fff4cc' : T('#f4ead0'), 2);
}
function livingRoom() {
  const { T } = E, r0 = H(15);
  const M = 2700, OFF = -60;
  const base = T(r0.pick(['#efdcc0', '#d6e3ea', '#eed5d8', '#dbe6d0', '#e4dbed']));
  room(0.92, 0.8, (R) => {
    rect(R.x0 - 40, -1200, R.x1 - R.x0 + 80, GT + 1260, base);
    // panelled lower wall with chair rail
    const pc = shade(base, 0.25);
    rect(R.x0 - 40, GT - 250, R.x1 - R.x0 + 80, 300, pc);
    ctx.strokeStyle = rgba('#000000', 0.12); ctx.lineWidth = 3; cells(R, 220, (i, x) => ctx.strokeRect(x + 20, GT - 220, 180, 170));
    box(R.x0 - 40, GT - 262, R.x1 - R.x0 + 80, 16, shade(base, 0.35), 3);
    ceiling(R, T('#f7f3ec'), 30);
    cells(R, M, (i, x) => livingModule(i, x), OFF);
    baseboard(R, T('#f4efe6'), 26);
    ambience(R);
  });
  layer(1, (R) => woodFloor(R, r0.pick(['#c58b55', '#b07a4a', '#d0a070']), 32));
  room(1, 0.8, (R) => cells(R, M, (i, x) => {
    const r = H(i, 162), rc = T(r.pick(['#b8504a', '#4f6f8f', '#8a7a5a', '#6a8a7a']));
    poly([x + 600, GT + 40, x + 1500, GT + 40, x + 1600, GT + 240, x + 500, GT + 240], rc, 3);
    poly([x + 640, GT + 60, x + 1460, GT + 60, x + 1540, GT + 220, x + 560, GT + 220], null); ctx.lineWidth = 6; ctx.strokeStyle = rgba('#f4e0b0', 0.55); ctx.stroke();
    ctx.fillStyle = rgba('#f4e0b0', 0.35); for (let k = 0; k < 7; k++) { const cx = x + 700 + k * 120 + (k - 3) * 10, cy = GT + 140; poly([cx, cy - 30, cx + 30, cy, cx, cy + 30, cx - 30, cy], ctx.fillStyle); }
    floorLight(x + 120, 420); floorPool(x + 1210, 420, 0.4 * E.lamp); floorPool(x + 2300, 300, 0.3 * E.lamp);
    if (E.night) { ctx.save(); ctx.globalAlpha = 0.6 + 0.4 * Math.sin(E.t * 7 + i); floorPool(x + 1880, 260, 0.12, '#9fc4ff'); ctx.restore(); }
  }, OFF));
}
function livingModule(i, x) {
  const { t, T } = E, r = H(i, 161);
  const on = E.night ? 1 : E.sunset ? 0.55 : E.rain ? 0.3 : 0;
  // window with curtains, radiator and a plant
  const wx = x + 140, wy = GT - 680, ww = 340, wh = 420;
  windowAt(wx, wy, ww, wh, { view: r() < 0.6 ? 'trees' : 'city', cols: 2, rows: 3, frame: '#f6f1e8' });
  const cc = r.pick(['#b8504a', '#5a7a9a', '#c9a46a', '#6a8a6a', '#8a6a9a']);
  curtain(wx - 90, wy - 40, 120, wh + 130, cc, -1, t); curtain(wx + ww - 30, wy - 40, 120, wh + 130, cc, 1, t + 0.4);
  box(wx - 120, wy - 54, ww + 240, 12, T('#3a2a1e'), 3, 6);
  box(wx + 30, GT - 200, ww - 60, 110, T('#f0ece4'), 3, 4); for (let k = 1; k < 14; k++) seg(wx + 30 + k * (ww - 60) / 14, GT - 194, wx + 30 + k * (ww - 60) / 14, GT - 96, rgba(OL, 0.3), 2);
  plantPot(x + 70, GT + 6, 1.1, r.pick(['#c46a43', '#e8e0d0', '#3a3d46']), '#4f8f4a', t + i, 1);
  // gallery wall
  const fs = [[700, -660, 150, 120], [870, -700, 120, 160], [1010, -650, 200, 140], [1230, -690, 120, 120], [870, -520, 120, 90], [1230, -550, 120, 100], [700, -520, 150, 100]];
  fs.forEach(([fx, fy, fw, fh], k) => frame(x + fx, GT + fy, fw, fh, H(i, 170 + k), ['#c99a5b', '#2b2d33', '#f4efe4', '#8a5a3b'][k % 4]));
  // sofa, side table with lamp, coffee table
  sofa3(x + 660, GT + 6, 700, r.pick(['#5a7bd8', '#4f6f8a', '#8a9a7a', '#b86a5a', '#c9a46a', '#6a5a7a']), r);
  box(x + 560, GT - 150, 80, 156, T('#8a5a3b'), 4, 3); box(x + 552, GT - 160, 96, 14, T('#a57a52'), 3, 3);
  tableLamp(x + 600, GT - 160, '#f2e6c8', on);
  // coffee table
  box(x + 820, GT - 80, 380, 18, T('#6b4630'), 4, 4); for (const lx of [x + 840, x + 1164]) box(lx, GT - 62, 16, 66, T('#5a3a26'), 3);
  for (let k = 0; k < 3; k++) box(x + 860 + k * 3, GT - 94 - k * 12, 110 - k * 8, 12, T(['#3a6fae', '#c0503a', '#e8e2d6'][k]), 2.5, 2);
  box(x + 1040, GT - 116, 30, 36, T('#f4f0e6'), 3, 4); ctx.lineWidth = 3; ctx.strokeStyle = OL; ctx.beginPath(); ctx.arc(x + 1072, GT - 98, 9, -1.3, 1.3); ctx.stroke(); steam(x + 1055, GT - 118, 0.5, t + i, 0.4, 2);
  ell(x + 1130, GT - 84, 34, 8, T('#c9a45a'), 2.5); circle(x + 1120, GT - 94, 9, T('#e0403a'), 2); circle(x + 1140, GT - 92, 9, T('#f08a2c'), 2);
  floorLampArc(x + 1440, GT + 6, on, -1);
  // TV on the wall over a media console
  const tx = x + 1620, tw = 420, th = 240, ty = GT - 560;
  box(tx - 30, GT - 170, tw + 60, 176, T('#3a2a1e'), 4, 4);
  for (let k = 0; k < 3; k++) box(tx - 18 + k * (tw + 36) / 3, GT - 158, (tw + 36) / 3 - 12, 140, T('#4a3428'), 3, 3);
  for (let k = 0; k < 9; k++) rect(tx + 4 + k * 12, GT - 150, 9, 120, T(['#c0503a', '#2b2d33', '#e8c46a', '#3a6fae', '#f4f0e6'][k % 5]));
  box(tx + 300, GT - 210, 90, 40, T('#2b2d33'), 3, 4); ell(tx + 345, GT - 212, 36, 6, T('#1e1e24'), 2);
  plantPot(tx + 40, GT - 170, 0.55, '#e8e0d0', '#4f9e4a', t + i, 2);
  box(tx, ty, tw, th, T('#1e1f24'), 5, 8);
  const tvOn = E.night || E.sunset || r() < 0.4;
  if (tvOn) {
    ctx.save(); ctx.beginPath(); ctx.rect(tx + 10, ty + 10, tw - 20, th - 20); ctx.clip();
    const scene = Math.floor(t / 4 + i) % 3;
    if (scene === 0) { const g = ctx.createLinearGradient(0, ty, 0, ty + th); g.addColorStop(0, '#7ac0f0'); g.addColorStop(1, '#cfe8f8'); ctx.fillStyle = g; ctx.fillRect(tx, ty, tw, th); poly([tx, ty + th, tx + 120, ty + 120, tx + 240, ty + th], '#5f9e50'); poly([tx + 160, ty + th, tx + 300, ty + 90, tx + tw, ty + th], '#4f8e48'); circle(tx + 330 - (t * 8) % 60, ty + 60, 20, '#fff3a8'); }
    else if (scene === 1) { rect(tx, ty, tw, th, '#2b3a5a'); for (let k = 0; k < 5; k++) rect(tx + 30 + k * 76, ty + th - 30 - (40 + 60 * (0.5 + 0.5 * Math.sin(t * 1.5 + k))), 50, 40 + 60 * (0.5 + 0.5 * Math.sin(t * 1.5 + k)), ['#f0a030', '#3f7fd0', '#4fd07a', '#e06a8a', '#f2c230'][k]); }
    else { rect(tx, ty, tw, th, '#e8d8c0'); circle(tx + 150, ty + 110, 40, '#c98a6a'); ell(tx + 150, ty + 220, 70, 60, '#3f6f9f'); circle(tx + 290, ty + 120, 36, '#8a5a40'); ell(tx + 290, ty + 220, 64, 56, '#9f3f5f'); }
    ctx.fillStyle = `rgba(255,255,255,${(0.04 + 0.04 * Math.sin(t * 23)).toFixed(3)})`; ctx.fillRect(tx, ty, tw, th);
    ctx.restore();
    if (E.night) glow(tx + tw / 2, ty + th / 2, 380, '#9fc4ff', 0.16 + 0.05 * Math.sin(t * 7 + i));
  } else poly([tx + 30, ty + th - 10, tx + 90, ty + th - 10, tx + 200, ty + 10, tx + 140, ty + 10], 'rgba(255,255,255,0.08)');
  // reading corner: bookshelf and armchair
  const bx = x + 2160;
  box(bx, GT - 560, 420, 570, T('#8a5a3b'), 4, 3);
  for (let k = 0; k < 4; k++) {
    const sy = GT - 540 + k * 130; rect(bx + 14, sy, 392, 116, T('#5a3a26'));
    const rr = rng(E.seed + i * 19 + k); let px = bx + 20;
    while (px < bx + 390) {
      if (rr() < 0.12) { // decor object
        const kind = rr(); if (kind < 0.4) { circle(px + 22, sy + 96, 18, T(rr.pick(['#e8e2d6', '#7a9a8a', '#c46a43'])), 2.5); } else if (kind < 0.7) { box(px + 4, sy + 60, 40, 54, T('#c99a5b'), 2.5, 2); rect(px + 10, sy + 66, 28, 40, T('#a9cfe0')); } else { box(px + 8, sy + 70, 30, 44, T('#e8e0d0'), 2.5, 4); seg(px + 23, sy + 70, px + 23, sy + 40, T('#4f8f4a'), 3); }
        px += 52; continue;
      }
      const bw = 12 + rr() * 14, bh = 70 + rr() * 34; if (px + bw > bx + 402) break;
      rect(px, sy + 116 - bh, bw, bh, T(rr.pick(['#7a2e2e', '#2e4a6e', '#2e5a3e', '#a8742e', '#c9a45a', '#6a3a5a', '#e8e2d6', '#3e6a6a'])));
      rect(px + bw - 2, sy + 116 - bh, 2, bh, rgba('#000000', 0.25)); px += bw + 1;
    }
  }
  const ac = T(r.pick(['#c9a46a', '#7a9a8a', '#b86a5a', '#4f6f8a']));
  box(bx + 60, GT - 300, 260, 200, shade(ac, -0.08), 4, 40);
  box(bx + 40, GT - 130, 300, 70, ac, 4, 16); box(bx + 20, GT - 200, 60, 150, ac, 4, 22); box(bx + 300, GT - 200, 60, 150, ac, 4, 22);
  for (const lx of [bx + 50, bx + 316]) box(lx, GT - 60, 14, 64, T('#5a3a26'), 3);
  poly([bx + 140, GT - 140, bx + 220, GT - 146, bx + 226, GT - 132, bx + 146, GT - 126], T('#f4efe4'), 2.5);
  wallClock(x + 1830, GT - 690, 50);
}

// ================================================================== CITY (downtown plaza)
function tower(x, base, w, h, kind, r, hk) {
  const t = E.t;
  if (kind === 0) { // glass curtain wall
    const c = haze(r.pick(['#6f9fc0', '#5f8fae', '#7aa8b8', '#8a9fc0']), hk);
    rect(x, base - h, w, h + 400, c);
    ctx.fillStyle = rgba('#ffffff', E.night ? 0.03 : 0.14); poly([x, base - h * 0.3, x + w, base - h * 0.75, x + w, base - h * 0.6, x, base - h * 0.15], ctx.fillStyle);
    ctx.strokeStyle = rgba(shade(c, -0.3), 0.6); ctx.lineWidth = 2; ctx.beginPath();
    for (let y = base - h + 22; y < base; y += 22) { ctx.moveTo(x, y); ctx.lineTo(x + w, y); }
    for (let xx = x + 18; xx < x + w; xx += 18) { ctx.moveTo(xx, base - h); ctx.lineTo(xx, base); }
    ctx.stroke();
    if (E.night || E.sunset) { ctx.fillStyle = rgba(WARM, E.night ? 0.8 : 0.3); for (let y = base - h + 24; y < base - 4; y += 22) for (let xx = x + 2; xx < x + w - 16; xx += 18) if (litWindow(Math.floor(xx) * 13 + Math.floor(y)) < 0.35) ctx.fillRect(xx + 2, y + 2, 13, 17); }
  } else { // stone office block
    const c = haze(r.pick(['#c9b89a', '#b9a89a', '#a8a8b0', '#d6c8b0', '#b88a6a']), hk);
    rect(x, base - h, w, h + 400, c); rect(x - 6, base - h - 10, w + 12, 14, shade(c, -0.15));
    for (let y = base - h + 24; y < base - 10; y += 36) for (let xx = x + 12; xx < x + w - 20; xx += 26) { const on = E.night && litWindow(Math.floor(xx) * 7 + Math.floor(y) * 3) < 0.45; rect(xx, y, 14, 22, on ? WARM : shade(c, -0.28)); }
  }
  if (r() < 0.4) { const ax = x + w / 2; seg(ax, base - h, ax, base - h - 90, haze('#5a5f66', hk), 4); if (Math.sin(t * 2 + x) > 0.2) { glow(ax, base - h - 92, 30, '#ff4a3a', 0.6); circle(ax, base - h - 92, 4, '#ff5a4a'); } }
}
function hotdogCart(x, by) {
  const T = E.T, t = E.t;
  const sw = Math.sin(t * (E.wind ? 2 : 0.8)) * (E.wind ? 0.06 : 0.015);
  ctx.save(); ctx.translate(x, by - 300); ctx.rotate(sw);
  ctx.beginPath(); ctx.moveTo(-150, 40); ctx.quadraticCurveTo(0, -40, 150, 40); ctx.closePath(); ctx.fillStyle = T('#d0443a'); ctx.fill(); ctx.lineWidth = 4; ctx.strokeStyle = OL; ctx.stroke();
  ctx.save(); ctx.clip(); ctx.fillStyle = T('#f4efe4'); for (let k = -3; k < 3; k++) poly([k * 50, -40, k * 50 + 25, -40, k * 50 + 25, 40, k * 50, 40], ctx.fillStyle); ctx.restore();
  ctx.restore();
  seg(x, by - 270, x, by - 150, OL, 6);
  box(x - 120, by - 160, 240, 110, T('#c9ccd2'), 4, 8); rect(x - 116, by - 130, 232, 26, T('#f2c230')); txt('HOT DOGS', x, by - 117, 18, T('#c0392b'), 'center', SANS);
  for (const wx of [x - 80, x + 80]) { circle(wx, by - 36, 34, T('#2b2b33'), 4); circle(wx, by - 36, 12, T('#c9ccd2'), 2); }
  seg(x + 120, by - 120, x + 170, by - 140, OL, 6);
  steam(x - 60, by - 162, 0.7, t, 0.45, 2);
  if (E.night) glow(x, by - 200, 200, '#ffd890', 0.3);
}
function pigeon(x, y, k) {
  const T = E.T, t = E.t, peck = Math.max(0, Math.sin(t * 2.5 + k * 1.7)) * 8, dir = k % 2 ? 1 : -1;
  ctx.save(); ctx.translate(x + Math.sin(t * 0.4 + k) * 20, y); ctx.scale(dir, 1);
  ell(0, -16, 18, 12, T('#8a8f9f'), 2.5); ell(-6, -18, 10, 6, T('#6a6f7f'));
  circle(14, -26 + peck, 8, T('#7a7f8f'), 2.5); poly([20, -27 + peck, 28, -25 + peck, 20, -23 + peck], T('#e0a040'), 1.5); circle(16, -28 + peck, 1.6, OL);
  seg(-2, -6, -2, 0, T('#d07a6a'), 2.5); seg(5, -6, 5, 0, T('#d07a6a'), 2.5);
  ctx.restore();
}
function downtown() {
  const { t, T } = E, r0 = H(16);
  layer(0.06, (R) => cells(R, 260, (i, x) => { const r = H(i, 181); if (r() < 0.25) return; tower(x + r() * 60, GT - 60, 110 + r() * 80, 300 + r() * 420, r() < 0.5 ? 0 : 1, r, 0.55); }));
  layer(0.22, (R) => cells(R, 420, (i, x) => { const r = H(i, 182); if (r() < 0.2) return; tower(x + r() * 80, GT - 40, 180 + r() * 100, 260 + r() * 460, r() < 0.55 ? 0 : 1, r, 0.32); }));
  layer(0.22, (R) => birds(R, 200));
  // building bases: lobbies, columns, signage
  layer(0.8, (R) => {
    cells(R, 900, (i, x) => {
      const r = H(i, 183), w = 860, by = GT - 120, kind = ((i % 3) + 3) % 3;
      const stone = T(r.pick(['#d6c8b0', '#c9c0b0', '#b9b0a8', '#a8a0a0']));
      rect(x, -800, w, by + 860, stone); box(x, -800, w, by + 860, null, 4);
      for (let y = by - 260; y > -800; y -= 120) { rect(x, y, w, 8, shade(stone, -0.08)); for (let k = 0; k < 6; k++) { const wx = x + 40 + k * 136, on = E.night && litWindow(i * 97 + k * 7 + Math.floor(y)) < 0.5; box(wx, y - 96, 96, 84, on ? WARM : T('#7f9fb8'), 3, 2); if (!on) rect(wx + 6, y - 90, 20, 72, 'rgba(255,255,255,0.15)'); } }
      // lobby glass with revolving door
      const lit = E.night ? 1 : E.sunset ? 0.5 : 0;
      rect(x + 60, by - 230, w - 120, 230, lit ? mix(T('#f4e0b0'), '#ffe6b0', 0.5) : T('#8fb0c4'));
      if (lit) glow(x + w / 2, by - 120, 360, '#ffd890', 0.25 * lit);
      ctx.strokeStyle = OL; ctx.lineWidth = 3; ctx.beginPath(); for (let k = 1; k < 6; k++) { ctx.moveTo(x + 60 + k * (w - 120) / 6, by - 230); ctx.lineTo(x + 60 + k * (w - 120) / 6, by); } ctx.stroke();
      box(x + 60, by - 230, w - 120, 230, null, 4);
      const dx = x + w / 2; ctx.save(); ctx.beginPath(); ctx.arc(dx, by - 90, 70, Math.PI, 0); ctx.lineTo(dx + 70, by); ctx.lineTo(dx - 70, by); ctx.closePath(); ctx.fillStyle = lit ? 'rgba(255,240,200,0.6)' : 'rgba(220,240,250,0.5)'; ctx.fill(); ctx.lineWidth = 4; ctx.strokeStyle = OL; ctx.stroke(); ctx.restore();
      const a = t * 0.8; for (let k = 0; k < 4; k++) { const xx = dx + Math.cos(a + k * Math.PI / 2) * 64; seg(xx, by - 150, xx, by, rgba(OL, 0.6), 3); }
      for (const cx of [x + 30, x + w - 30]) { box(cx - 20, by - 280, 40, 280, shade(stone, 0.08), 4, 2); box(cx - 28, by - 290, 56, 16, shade(stone, -0.05), 3, 2); }
      box(x + 20, by - 300, w - 40, 54, T(['#2b3a4a', '#5a2e2e', '#2e4a3e'][kind]), 4, 2);
      txt(['CITY BANK', 'GRAND HOTEL', 'MUSEUM OF ART'][kind], x + w / 2, by - 272, 30, T('#e8c46a'), 'center', 'Georgia, "Times New Roman", serif');
      box(x + 40, by, w - 80, 20, shade(stone, -0.1), 3, 2);
      if (kind === 1) { for (const fx of [x + 140, x + w - 140]) { seg(fx, by - 300, fx, by - 420, OL, 3); const f = Math.sin(t * 2 + fx) * 6; poly([fx, by - 420, fx + 60, by - 410 + f, fx + 60, by - 380 + f, fx, by - 386], T(r.pick(['#c0392b', '#2f6f9f', '#f2c230'])), 2.5); } }
    });
  });
  // plaza furniture
  layer(0.92, (R) => {
    cells(R, 1800, (i, x) => {
      const r = H(i, 184);
      for (const tx of [x + 200, x + 1100]) { const sw = Math.sin(t * (E.wind ? 2.5 : 1) + tx) * (E.wind ? 8 : 2); box(tx - 70, GT - 60, 140, 66, T('#a8a4a0'), 4, 4); seg(tx, GT - 60, tx + sw * 0.3, GT - 320, OL, 12); seg(tx, GT - 60, tx + sw * 0.3, GT - 320, T('#6b4a33'), 7); const lc = T(r.pick(['#4f9e4a', '#5fae50', '#3f8f45'])); circle(tx + sw, GT - 380, 100, lc, 4); circle(tx - 70 + sw, GT - 320, 70, lc, 4); circle(tx + 70 + sw, GT - 320, 70, lc, 4); circle(tx + sw, GT - 350, 92, lc); circle(tx - 60 + sw, GT - 312, 60, lc); circle(tx + 60 + sw, GT - 312, 60, lc); circle(tx + 30 + sw, GT - 400, 32, shade(lc, 0.12)); }
      streetLamp(x + 650, GT + 4, 470, 1); streetLamp(x + 1550, GT + 4, 470, 1);
      // bench
      const bx = x + 360; box(bx, GT - 120, 220, 16, T('#8a5a3b'), 3, 4); box(bx, GT - 170, 220, 16, T('#8a5a3b'), 3, 4); for (const lx of [bx + 20, bx + 190]) { seg(lx, GT - 104, lx, GT, OL, 7); seg(lx, GT - 170, lx, GT - 120, OL, 5); }
      hotdogCart(x + 1350, GT + 4);
      // newspaper kiosk
      const kx = x + 830; box(kx, GT - 190, 110, 190, T('#2e5a4a'), 4, 6); rect(kx + 10, GT - 170, 90, 60, T('#f4efe4')); for (let k = 0; k < 4; k++) seg(kx + 18, GT - 160 + k * 12, kx + 90 - k * 10, GT - 160 + k * 12, rgba(OL, 0.5), 2); txt('NEWS', kx + 55, GT - 84, 18, T('#e8c46a'), 'center', SANS);
    });
  });
  // plaza paving and road
  layer(1, (R) => {
    const pave = T('#c9c4b8');
    rect(R.x0 - 40, GT, R.x1 - R.x0 + 80, 1400, pave);
    ctx.strokeStyle = rgba('#000000', 0.09); ctx.lineWidth = 2; ctx.beginPath();
    cells(R, 120, (i, x) => { ctx.moveTo(x, GT); ctx.lineTo(x + (x - R.cx) * 0.7, GT + 500); });
    for (let y = GT + 26, h = 26; y < GT + 400; h *= 1.25, y += h) { ctx.moveTo(R.x0 - 40, y); ctx.lineTo(R.x1 + 40, y); }
    ctx.stroke();
    ctx.fillStyle = rgba(T('#a89c8a'), 0.5); cells(R, 960, (i, x) => { poly([x + 380, GT + 60, x + 580, GT + 60, x + 640, GT + 140, x + 320, GT + 140], ctx.fillStyle); });
    seg(R.x0 - 40, GT, R.x1 + 40, GT, OL, 4);
    // pigeons
    cells(R, 1300, (i, x) => { const r = H(i, 185); if (r() < 0.4) return; for (let k = 0; k < 3; k++) pigeon(x + 300 + k * 50 + r() * 40, GT + 150 + r() * 30, i * 3 + k); });
    // road at the very front
    rect(R.x0 - 40, GT + 190, R.x1 - R.x0 + 80, 20, T('#a9a49a')); seg(R.x0 - 40, GT + 190, R.x1 + 40, GT + 190, OL, 3);
    rect(R.x0 - 40, GT + 210, R.x1 - R.x0 + 80, 1200, T('#55555f'));
    ctx.fillStyle = T('#f2e9a6'); cells(R, 220, (i, x) => ctx.fillRect(x, GT + 290, 110, 10));
  });
}

// ================================================================== registry
const PLACES = {
  kitchen: { interior: true, draw: kitchen },
  office: { interior: true, draw: office },
  cafe: { interior: true, draw: cafe },
  classroom: { interior: true, draw: classroom },
  bedroom: { interior: true, draw: bedroom },
  library: { interior: true, draw: library },
  hospital: { interior: true, draw: hospital },
  shop: { interior: true, draw: shop },
  workshop: { interior: true, draw: workshop },
  home: { interior: true, draw: livingRoom },
  city: { draw: downtown },
  station: { draw: station },
  garden: { draw: garden },
  farm: { draw: farm },
  lake: { draw: lake },
  rooftop: { draw: rooftop },
  street: { draw: street },
};
export const PLACE_KEYS = Object.keys(PLACES);
export function isPlace(p) { return !!PLACES[p]; }
export function isInteriorPlace(p) { return !!PLACES[p]?.interior; }
/** Draws a place. For exteriors the sky, sun/moon and clouds were already drawn by the caller. */
export function drawPlace(c, view, cam, sc, t, P) {
  ctx = c; E = env(view, cam, sc, t, P);
  ctx.save();
  PLACES[sc.setting.place].draw();
  ctx.restore();
  ctx = null;
}
/** Optional foreground for a place (drawn over the characters). */
export function drawPlaceForeground(c, view, cam, sc, t, P) {
  const f = PLACES[sc.setting.place]?.fg; if (!f) return;
  ctx = c; E = env(view, cam, sc, t, P);
  ctx.save(); f(); ctx.restore(); ctx = null;
}
