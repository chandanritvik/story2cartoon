// Procedural, animated, parallax backgrounds for every setting. Infinite in x: items are generated
// per grid cell from a seeded RNG, only for the cells on screen.
import { rng, mix, shade, rgba, noise1, clamp, lerp } from './util.js';
import { GROUND } from './timeline.js';
import { star } from './characters.js';
import { isPlace, isInteriorPlace, drawPlace, drawPlaceForeground } from './places.js';

const OL = '#26222e';

const SKY = {
  day: ['#4fa8ec', '#bfe6ff'], morning: ['#86bff0', '#ffe2bd'], sunset: ['#4b3f99', '#ff8f5e', '#ffd27a'], night: ['#0b1030', '#26346b'],
};

export function palette(setting) {
  const { place, time, weather } = setting;
  let sky = SKY[time] || SKY.day;
  if (weather === 'rain') sky = sky.map((c) => mix(c, '#6d7686', 0.55));
  const night = time === 'night';
  const grass = { park: '#6cc24a', forest: '#4e9e3e', castle: '#6cb24a' }[place] || '#6cc24a';
  const tint = night ? 0.45 : time === 'sunset' ? 0.18 : 0;
  const tc = night ? '#1b2350' : '#ff8a4a';
  const T = (c) => (tint ? mix(c, tc, tint) : c);
  return { sky, night, T, grass: T(grass), tint, tc };
}

/** Draw a layer with parallax factor p (0 = infinitely far, 1 = the character plane). */
function layer(ctx, view, cam, p, fn) {
  const zl = 1 + (cam.z - 1) * p;
  const cx = 960 + (cam.x - 960) * p, cy = 540 + (cam.y - 540) * p;
  ctx.save();
  ctx.translate(view.W / 2, view.H / 2);
  ctx.scale(view.s * zl, view.s * zl);
  ctx.translate(-cx, -cy);
  const half = (view.W / 2) / (view.s * zl);
  fn({ x0: cx - half, x1: cx + half, y0: cy - (view.H / 2) / (view.s * zl), y1: cy + (view.H / 2) / (view.s * zl) });
  ctx.restore();
}
function cells(range, size, fn) {
  const a = Math.floor(range.x0 / size) - 1, b = Math.floor(range.x1 / size) + 1;
  for (let i = a; i <= b; i++) fn(i, i * size);
}

// ------------------------------------------------------------------ primitives
function cloud(ctx, x, y, s, color, shadow) {
  ctx.fillStyle = color;
  ctx.beginPath();
  for (const [dx, dy, r] of [[-60, 10, 38], [-20, -14, 50], [30, -6, 44], [70, 12, 32], [0, 18, 40]]) { ctx.moveTo(x + dx * s + r * s, y + dy * s); ctx.arc(x + dx * s, y + dy * s, r * s, 0, Math.PI * 2); }
  ctx.fill();
  ctx.fillStyle = shadow;
  ctx.beginPath(); ctx.ellipse(x + 5 * s, y + 34 * s, 95 * s, 14 * s, 0, 0, Math.PI * 2); ctx.fill();
}
function roundTree(ctx, x, y, s, r, t, sway, P, outline = true) {
  const lean = Math.sin(t * 1.3 + x * 0.01) * 0.025 * sway;
  ctx.save(); ctx.translate(x, y); ctx.rotate(lean);
  const trunk = P.T('#8a5a3b'), leaf = P.T(r.pick(['#4caf50', '#5cbf4a', '#3f9e4a', '#6ccf5a', '#7bc043']));
  ctx.lineWidth = outline ? 4 : 0; ctx.strokeStyle = OL;
  ctx.beginPath(); ctx.moveTo(-14 * s, 0); ctx.lineTo(-9 * s, -120 * s); ctx.lineTo(9 * s, -120 * s); ctx.lineTo(14 * s, 0); ctx.closePath();
  ctx.fillStyle = trunk; if (outline) ctx.stroke(); ctx.fill();
  const blobs = [[0, -190, 78], [-58, -150, 56], [58, -150, 56], [-30, -235, 50], [32, -232, 52]];
  ctx.beginPath(); for (const [bx, by, br] of blobs) { ctx.moveTo(bx * s + br * s, by * s); ctx.arc(bx * s, by * s, br * s, 0, Math.PI * 2); }
  if (outline) { ctx.lineWidth = 8; ctx.stroke(); } ctx.fillStyle = leaf; ctx.fill();
  ctx.fillStyle = shade(leaf, 0.18); ctx.beginPath(); ctx.arc(-25 * s, -215 * s, 26 * s, 0, Math.PI * 2); ctx.arc(30 * s, -180 * s, 18 * s, 0, Math.PI * 2); ctx.fill();
  if (r() < 0.35) { ctx.fillStyle = P.T('#e0403a'); for (let k = 0; k < 5; k++) { ctx.beginPath(); ctx.arc((r() - 0.5) * 120 * s, (-150 - r() * 90) * s, 6 * s, 0, Math.PI * 2); ctx.fill(); } }
  ctx.restore();
}
function pineTree(ctx, x, y, s, t, sway, color, snow, outline = true) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(Math.sin(t * 1.1 + x * 0.02) * 0.02 * sway);
  ctx.fillStyle = '#6b4630'; ctx.fillRect(-10 * s, -40 * s, 20 * s, 40 * s);
  for (let i = 0; i < 3; i++) {
    const w = (95 - i * 22) * s, yb = (-35 - i * 62) * s, h = 110 * s;
    ctx.beginPath(); ctx.moveTo(-w, yb); ctx.lineTo(0, yb - h); ctx.lineTo(w, yb); ctx.closePath();
    if (outline) { ctx.strokeStyle = OL; ctx.lineWidth = 4; ctx.lineJoin = 'round'; ctx.stroke(); }
    ctx.fillStyle = color; ctx.fill();
    if (snow) { ctx.fillStyle = '#f6fbff'; ctx.beginPath(); ctx.moveTo(-w * 0.45, yb - h * 0.55); ctx.lineTo(0, yb - h); ctx.lineTo(w * 0.45, yb - h * 0.55); ctx.quadraticCurveTo(0, yb - h * 0.4, -w * 0.45, yb - h * 0.55); ctx.fill(); }
  }
  ctx.restore();
}
function bush(ctx, x, y, s, color) {
  ctx.beginPath(); for (const [dx, dy, r] of [[-30, -10, 28], [0, -22, 34], [32, -10, 26]]) { ctx.moveTo(x + dx * s + r * s, y + dy * s); ctx.arc(x + dx * s, y + dy * s, r * s, 0, Math.PI * 2); }
  ctx.strokeStyle = OL; ctx.lineWidth = 7; ctx.stroke(); ctx.fillStyle = color; ctx.fill();
}
function flower(ctx, x, y, s, c, t) {
  const sw = Math.sin(t * 2 + x) * 3;
  ctx.strokeStyle = '#3c8c3a'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + sw, y - 10 * s, x + sw, y - 20 * s); ctx.stroke();
  ctx.fillStyle = c; for (let k = 0; k < 5; k++) { const a = (k / 5) * Math.PI * 2; ctx.beginPath(); ctx.arc(x + sw + Math.cos(a) * 6 * s, y - 20 * s + Math.sin(a) * 6 * s, 5 * s, 0, Math.PI * 2); ctx.fill(); }
  ctx.fillStyle = '#ffe066'; ctx.beginPath(); ctx.arc(x + sw, y - 20 * s, 4 * s, 0, Math.PI * 2); ctx.fill();
}
function hills(ctx, range, base, amp, freq, color, seed) {
  ctx.fillStyle = color; ctx.beginPath(); ctx.moveTo(range.x0 - 10, 2000);
  for (let x = range.x0 - 10; x <= range.x1 + 20; x += 20) ctx.lineTo(x, base - (noise1(x * freq, seed) * 0.5 + 0.5) * amp - Math.sin(x * freq * 0.37 + seed) * amp * 0.3);
  ctx.lineTo(range.x1 + 20, 2000); ctx.closePath(); ctx.fill();
}

// ------------------------------------------------------------------ main
export function drawBackground(ctx, view, cam, sc, t) {
  const S = sc.setting, P = palette(S), seed = sc.seed;
  const { W, H } = view;
  // sky
  // new interior places paint every pixel themselves, so skip the (costly) full-screen sky gradient
  if (isInteriorPlace(S.place)) return drawPlace(ctx, view, cam, sc, t, P);
  const g = ctx.createLinearGradient(0, 0, 0, H);
  const interior = S.place === 'home' || S.place === 'cave' || S.place === 'underwater' || S.place === 'space';
  if (S.place === 'space') { g.addColorStop(0, '#05030f'); g.addColorStop(0.6, '#1a1240'); g.addColorStop(1, '#2d1b55'); }
  else if (S.place === 'underwater') { g.addColorStop(0, '#3fb6e0'); g.addColorStop(1, '#0b3b73'); }
  else if (S.place === 'cave') { g.addColorStop(0, '#1d1a26'); g.addColorStop(1, '#3a3346'); }
  else P.sky.forEach((c, i) => g.addColorStop(i / (P.sky.length - 1), c));
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);

  if (S.place === 'home') return drawInterior(ctx, view, cam, sc, t, P);
  if (S.place === 'cave') return drawCave(ctx, view, cam, sc, t, P);
  if (S.place === 'underwater') return drawUnderwater(ctx, view, cam, sc, t, P);
  if (S.place === 'space') return drawSpace(ctx, view, cam, sc, t, P);

  // stars / sun / moon
  layer(ctx, view, cam, 0.03, (R) => {
    if (P.night) {
      cells(R, 90, (i, x) => { const r = rng(seed * 7 + i); for (let k = 0; k < 3; k++) { const tw = 0.5 + 0.5 * Math.sin(t * (1 + r() * 2) + r() * 9); ctx.fillStyle = `rgba(255,255,230,${0.35 + 0.6 * tw})`; const sx = x + r() * 90, sy = r() * 560; ctx.beginPath(); ctx.arc(sx, sy, 1 + r() * 2.2, 0, Math.PI * 2); ctx.fill(); } });
      const mx = 1450, my = 180;
      ctx.fillStyle = 'rgba(255,250,220,0.12)'; ctx.beginPath(); ctx.arc(mx, my, 120, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fff6d6'; ctx.beginPath(); ctx.arc(mx, my, 70, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#e9dfbb'; for (const [dx, dy, r] of [[-20, -15, 14], [18, 12, 10], [25, -25, 7]]) { ctx.beginPath(); ctx.arc(mx + dx, my + dy, r, 0, Math.PI * 2); ctx.fill(); }
    } else if (S.weather !== 'rain') {
      const sunset = S.time === 'sunset';
      const sx = sunset ? 1300 : 1500, sy = sunset ? 560 : 170, sr = sunset ? 110 : 70;
      for (let k = 3; k > 0; k--) { ctx.fillStyle = sunset ? `rgba(255,170,90,${0.12})` : `rgba(255,240,150,${0.12})`; ctx.beginPath(); ctx.arc(sx, sy, sr + k * 28 + Math.sin(t * 1.5) * 4, 0, Math.PI * 2); ctx.fill(); }
      ctx.fillStyle = sunset ? '#ffb15c' : '#ffe066'; ctx.beginPath(); ctx.arc(sx, sy, sr, 0, Math.PI * 2); ctx.fill();
    }
  });
  // clouds
  layer(ctx, view, cam, 0.12, (R) => {
    const cc = S.weather === 'rain' ? '#8d95a3' : P.night ? '#3a4682' : S.time === 'sunset' ? '#ffc2a0' : '#ffffff';
    const sh = S.weather === 'rain' ? '#6f7786' : P.night ? '#2c3770' : S.time === 'sunset' ? '#e79a8a' : '#d9ecfb';
    const drift = t * (S.weather === 'wind' ? 40 : 12);
    const RR = { x0: R.x0 - drift, x1: R.x1 - drift };
    cells(RR, 520, (i, x) => { const r = rng(seed * 13 + i); if (r() < (S.weather === 'rain' ? 0.95 : 0.6)) cloud(ctx, x + r() * 300 + drift, 90 + r() * 260, 0.7 + r() * 0.7, cc, sh); });
  });

  const place = S.place;
  if (isPlace(place)) return drawPlace(ctx, view, cam, sc, t, P);
  // far layer
  layer(ctx, view, cam, 0.25, (R) => {
    const haze = (c, k = 0.45) => mix(P.T(c), P.sky[P.sky.length - 1], k);
    if (place === 'city') {
      cells(R, 120, (i, x) => { const r = rng(seed * 3 + i); const h = 220 + r() * 300, w = 90 + r() * 30; ctx.fillStyle = haze(r.pick(['#7d86a8', '#8d7da8', '#6f8fa8'])); ctx.fillRect(x, GROUND - 120 - h, w, h + 200);
        if (P.night) { ctx.fillStyle = '#ffe9a0'; for (let wy = GROUND - 100 - h; wy < GROUND - 140; wy += 34) for (let wx = x + 12; wx < x + w - 14; wx += 24) if (r() < 0.45) ctx.fillRect(wx, wy, 10, 16); } });
    } else if (place === 'beach') {
      ctx.fillStyle = haze('#3c9be0', 0.2); ctx.fillRect(R.x0, GROUND - 260, R.x1 - R.x0, 600);
      ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 3;
      for (let k = 0; k < 6; k++) { ctx.beginPath(); const y = GROUND - 240 + k * 30; for (let x = R.x0; x < R.x1; x += 40) { const yy = y + Math.sin(x * 0.02 + t * 1.5 + k) * 3; if (x === R.x0) ctx.moveTo(x, yy); else ctx.lineTo(x, yy); } ctx.globalAlpha = 0.25 + k * 0.08; ctx.stroke(); ctx.globalAlpha = 1; }
      cells(R, 900, (i, x) => { const r = rng(seed + i * 5); if (r() < 0.5) { const bx = x + r() * 600, by = GROUND - 250 + Math.sin(t * 1.4 + i) * 4; ctx.fillStyle = '#f4f4f0'; ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(bx + 30, by - 70); ctx.lineTo(bx + 34, by); ctx.fill(); ctx.fillStyle = '#7a4b2e'; ctx.fillRect(bx - 20, by, 70, 12); } });
    } else if (place === 'desert') {
      hills(ctx, R, GROUND - 180, 160, 0.003, haze('#e6b878', 0.3), seed);
      cells(R, 1400, (i, x) => { const r = rng(seed + i); if (r() < 0.5) { const px = x + r() * 800; ctx.fillStyle = haze('#d9a45e', 0.35); ctx.beginPath(); ctx.moveTo(px - 160, GROUND - 160); ctx.lineTo(px, GROUND - 360); ctx.lineTo(px + 160, GROUND - 160); ctx.fill(); } });
    } else if (place === 'snow') {
      cells(R, 500, (i, x) => { const r = rng(seed + i * 9); const h = 250 + r() * 260, px = x + r() * 200; ctx.fillStyle = haze('#8ea7c9', 0.35); ctx.beginPath(); ctx.moveTo(px - 330, GROUND - 120); ctx.lineTo(px, GROUND - 120 - h); ctx.lineTo(px + 330, GROUND - 120); ctx.fill(); ctx.fillStyle = '#f6fbff'; ctx.beginPath(); ctx.moveTo(px - 92, GROUND - 120 - h * 0.72); ctx.lineTo(px, GROUND - 120 - h); ctx.lineTo(px + 92, GROUND - 120 - h * 0.72); ctx.lineTo(px + 40, GROUND - 120 - h * 0.66); ctx.lineTo(px, GROUND - 120 - h * 0.74); ctx.lineTo(px - 40, GROUND - 120 - h * 0.66); ctx.fill(); });
    } else if (place === 'castle') {
      hills(ctx, R, GROUND - 120, 90, 0.002, haze('#7cae6a', 0.3), seed);
      cells(R, 1600, (i, x) => { const r = rng(seed + i); if (r() < 0.6) drawCastleSil(ctx, x + r() * 600, GROUND - 160, 0.9, haze('#8e86a8', 0.35), P.night); });
    } else {
      hills(ctx, R, GROUND - 140, 170, 0.0022, haze(place === 'forest' ? '#3f7f4a' : '#6aa85a', 0.35), seed);
      if (place === 'forest') cells(R, 70, (i, x) => { const r = rng(seed + i * 3); pineTree(ctx, x + r() * 40, GROUND - 120 + r() * 20, 0.7 + r() * 0.4, t, 0, haze('#2f6b45', 0.4), false, false); });
    }
  });
  // mid layer
  layer(ctx, view, cam, 0.6, (R) => {
    if (place === 'city') {
      cells(R, 260, (i, x) => { const r = rng(seed * 5 + i); const h = 260 + r() * 260, w = 200 + r() * 50; const c = P.T(r.pick(['#e3a774', '#d9826b', '#b5c3d6', '#c7a6d9', '#9fc7b5', '#f0d78a'])); ctx.fillStyle = c; ctx.strokeStyle = OL; ctx.lineWidth = 4; ctx.beginPath(); ctx.rect(x, GROUND - 60 - h, w, h + 60); ctx.fill(); ctx.stroke();
        ctx.fillStyle = shade(c, -0.2); ctx.fillRect(x - 6, GROUND - 70 - h, w + 12, 14);
        for (let wy = GROUND - 30 - h; wy < GROUND - 140; wy += 62) for (let wx = x + 24; wx < x + w - 40; wx += 56) { ctx.fillStyle = P.night ? (r() < 0.6 ? '#ffe18a' : '#2c3360') : '#bfe3ff'; ctx.fillRect(wx, wy, 32, 40); ctx.strokeRect(wx, wy, 32, 40); }
        if (r() < 0.5) { ctx.fillStyle = r.pick(['#e0403a', '#3a86d6', '#43b05c']); ctx.beginPath(); ctx.moveTo(x + 20, GROUND - 160); ctx.lineTo(x + w - 20, GROUND - 160); ctx.lineTo(x + w - 10, GROUND - 120); ctx.lineTo(x + 10, GROUND - 120); ctx.fill(); ctx.stroke(); } });
    } else if (place === 'beach') {
      cells(R, 700, (i, x) => { const r = rng(seed + i * 11); if (r() < 0.6) palm(ctx, x + r() * 400, GROUND - 60, 0.9 + r() * 0.4, t, P, S.weather === 'wind' ? 3 : 1); });
    } else if (place === 'desert') {
      cells(R, 420, (i, x) => { const r = rng(seed + i * 11); if (r() < 0.55) cactus(ctx, x + r() * 200, GROUND - 70, 0.8 + r() * 0.5, P); else if (r() < 0.4) { ctx.fillStyle = P.T('#b08a6a'); ctx.beginPath(); ctx.ellipse(x, GROUND - 70, 50, 30, 0, Math.PI, 0); ctx.fill(); } });
    } else if (place === 'snow') {
      cells(R, 260, (i, x) => { const r = rng(seed + i * 11); if (r() < 0.6) pineTree(ctx, x + r() * 100, GROUND - 70, 0.9 + r() * 0.5, t, 1, P.T('#2f7a55'), true); else if (r() < 0.25) snowman(ctx, x + 80, GROUND - 70, P); });
    } else if (place === 'castle') {
      ctx.fillStyle = P.T('#a7a0b8'); ctx.strokeStyle = OL; ctx.lineWidth = 4;
      ctx.fillRect(R.x0 - 20, GROUND - 330, R.x1 - R.x0 + 40, 270);
      cells(R, 80, (i, x) => { ctx.fillStyle = P.T('#a7a0b8'); ctx.fillRect(x, GROUND - 370, 46, 44); ctx.strokeRect(x, GROUND - 370, 46, 44); });
      ctx.strokeStyle = rgba('#26222e', 0.25); ctx.lineWidth = 2;
      for (let y = GROUND - 320; y < GROUND - 60; y += 40) { ctx.beginPath(); ctx.moveTo(R.x0, y); ctx.lineTo(R.x1, y); ctx.stroke(); }
      cells(R, 560, (i, x) => { const r = rng(seed + i); const c = r.pick(['#d6333a', '#3a5fd6', '#8a3ad6']); const sw = Math.sin(t * 2 + i) * 6; ctx.fillStyle = P.T(c); ctx.beginPath(); ctx.moveTo(x, GROUND - 300); ctx.lineTo(x + 70, GROUND - 300); ctx.lineTo(x + 70 + sw, GROUND - 170); ctx.lineTo(x + 35 + sw, GROUND - 195); ctx.lineTo(x + sw, GROUND - 170); ctx.closePath(); ctx.fill(); ctx.strokeStyle = OL; ctx.lineWidth = 3; ctx.stroke(); ctx.fillStyle = '#f2c230'; star(ctx, x + 35 + sw * 0.6, GROUND - 255, 14);
        if (r() < 0.6) torch(ctx, x + 280, GROUND - 230, t + i); });
    } else {
      const forest = place === 'forest';
      cells(R, forest ? 210 : 420, (i, x) => { const r = rng(seed * 17 + i); if (r() < (forest ? 0.9 : 0.55)) { if (forest && r() < 0.45) pineTree(ctx, x + r() * 100, GROUND - 70, 1.1 + r() * 0.5, t, S.weather === 'wind' ? 3 : 1, P.T('#2f7a45'), false); else roundTree(ctx, x + r() * 150, GROUND - 70, 0.9 + r() * 0.5, r, t, S.weather === 'wind' ? 3 : 1, P); } else if (r() < 0.6) bush(ctx, x + 100, GROUND - 66, 1, P.T('#4f9e3e')); });
      if (place === 'park') cells(R, 1400, (i, x) => { const r = rng(seed + i * 31); if (r() < 0.5) fence(ctx, x, GROUND - 70, 300, P); });
    }
  });
  // ground
  layer(ctx, view, cam, 1, (R) => {
    const gTop = GROUND - 75;
    const gc = { beach: '#f3d99a', desert: '#eac17f', snow: '#f2f7ff', city: '#9a9aa8', castle: '#b7ae9a' }[place] || P.grass;
    const gcol = P.T(gc);
    const grd = ctx.createLinearGradient(0, gTop, 0, 1300);
    grd.addColorStop(0, gcol); grd.addColorStop(1, shade(gcol, -0.18));
    ctx.fillStyle = grd; ctx.fillRect(R.x0 - 20, gTop, R.x1 - R.x0 + 40, 1400);
    ctx.strokeStyle = OL; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(R.x0 - 20, gTop); ctx.lineTo(R.x1 + 20, gTop); ctx.stroke();
    if (place === 'city') {
      ctx.fillStyle = P.T('#c8c8d2'); ctx.fillRect(R.x0 - 20, gTop, R.x1 - R.x0 + 40, 30);
      ctx.fillStyle = P.T('#5c5c68'); ctx.fillRect(R.x0 - 20, GROUND + 60, R.x1 - R.x0 + 40, 400);
      cells(R, 220, (i, x) => { ctx.fillStyle = '#f2e9a6'; ctx.fillRect(x, GROUND + 140, 110, 12); });
      cells(R, 700, (i, x) => lamp(ctx, x + 300, gTop + 20, P, t));
    } else if (place === 'beach') {
      ctx.fillStyle = rgba('#ffffff', 0.5);
      const wy = gTop + 6 + Math.sin(t * 1.2) * 6;
      ctx.beginPath(); ctx.moveTo(R.x0, gTop); for (let x = R.x0; x < R.x1 + 40; x += 40) ctx.lineTo(x, wy + Math.sin(x * 0.03 + t * 2) * 5); ctx.lineTo(R.x1 + 40, gTop); ctx.fill();
      cells(R, 300, (i, x) => { const r = rng(seed + i * 41); if (r() < 0.4) shell(ctx, x + r() * 200, GROUND + 40 + r() * 120, r); });
    } else if (place !== 'castle') {
      cells(R, 46, (i, x) => { const r = rng(seed * 23 + i); const y = gTop + 18 + r() * 170;
        if (place === 'snow') { ctx.fillStyle = 'rgba(160,190,230,0.35)'; ctx.beginPath(); ctx.ellipse(x, y, 30, 6, 0, 0, Math.PI * 2); ctx.fill(); return; }
        if (place === 'desert') { if (r() < 0.2) { ctx.fillStyle = shade(gcol, -0.15); ctx.beginPath(); ctx.ellipse(x, y, 10, 5, 0, 0, Math.PI * 2); ctx.fill(); } return; }
        ctx.strokeStyle = shade(gcol, -0.22); ctx.lineWidth = 3; const sw = Math.sin(t * 2.4 + x * 0.05) * 3; ctx.beginPath(); ctx.moveTo(x - 6, y); ctx.lineTo(x - 3 + sw, y - 12); ctx.moveTo(x, y); ctx.lineTo(x + sw, y - 16); ctx.moveTo(x + 6, y); ctx.lineTo(x + 4 + sw, y - 11); ctx.stroke();
        if (r() < 0.12) flower(ctx, x + 14, y, 1, P.T(r.pick(['#ff6b8b', '#ffd23a', '#ffffff', '#b07cff'])), t); });
    } else {
      ctx.strokeStyle = rgba('#26222e', 0.2); ctx.lineWidth = 2;
      for (let y = gTop + 30; y < 1300; y += 40) { ctx.beginPath(); ctx.moveTo(R.x0, y); ctx.lineTo(R.x1, y); ctx.stroke(); }
      ctx.fillStyle = P.T('#b8333a'); ctx.fillRect(R.x0 - 20, GROUND - 25, R.x1 - R.x0 + 40, 70);
      ctx.fillStyle = P.T('#f2c230'); ctx.fillRect(R.x0 - 20, GROUND - 25, R.x1 - R.x0 + 40, 6); ctx.fillRect(R.x0 - 20, GROUND + 39, R.x1 - R.x0 + 40, 6);
    }
  });
}

/** Weather, foreground and tint; drawn over the characters. */
export function drawForeground(ctx, view, cam, sc, t) {
  const S = sc.setting, P = palette(S), seed = sc.seed;
  const { W, H } = view;
  const indoors = S.place === 'home' || isInteriorPlace(S.place);
  if (isPlace(S.place)) drawPlaceForeground(ctx, view, cam, sc, t, P);
  if (S.place === 'park' || S.place === 'forest') layer(ctx, view, cam, 1.35, (R) => {
    cells(R, 900, (i, x) => { const r = rng(seed * 29 + i); if (r() < 0.5) bush(ctx, x + r() * 400, GROUND + 260, 1.8, P.T(shade('#3f8e3a', -0.15))); });
  });
  if (S.place === 'underwater') {
    ctx.save(); ctx.globalAlpha = 0.6;
    for (let k = 0; k < 30; k++) { const r = rng(seed + k * 7); const x = (r() * W + Math.sin(t * 2 + k) * 10 * view.s); const y = H - ((t * (40 + r() * 60) * view.s + r() * H) % (H + 40)); ctx.strokeStyle = '#d8f6ff'; ctx.lineWidth = 2 * view.s; ctx.beginPath(); ctx.arc(x, y, (3 + r() * 6) * view.s, 0, Math.PI * 2); ctx.stroke(); }
    ctx.restore();
  }
  if (S.weather === 'rain' && !indoors) {
    ctx.save(); ctx.strokeStyle = 'rgba(200,220,255,0.55)'; ctx.lineWidth = 2 * view.s;
    for (let k = 0; k < 160; k++) { const r = rng(k * 13 + 7); const sp = 900 + r() * 500; const x = ((r() * W * 1.2 + t * 120 * view.s) % (W * 1.2)) - W * 0.1; const y = ((r() * H + t * sp * view.s) % (H + 60)) - 30; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - 6 * view.s, y + 26 * view.s); ctx.stroke(); }
    ctx.fillStyle = 'rgba(40,50,80,0.12)'; ctx.fillRect(0, 0, W, H);
    if (Math.sin(t * 0.7 + seed) > 0.995) { ctx.fillStyle = 'rgba(255,255,255,0.4)'; ctx.fillRect(0, 0, W, H); }
    ctx.restore();
  }
  if (!indoors && (S.weather === 'snow' || (S.place === 'snow' && S.weather !== 'clear'))) {
    ctx.save(); ctx.fillStyle = 'rgba(255,255,255,0.9)';
    for (let k = 0; k < 120; k++) { const r = rng(k * 31 + 3); const sz = (2 + r() * 4) * view.s; const x = ((r() * W + Math.sin(t * (0.5 + r()) + k) * 30 * view.s + t * 20 * view.s) % W + W) % W; const y = ((r() * H + t * (40 + r() * 70) * view.s) % (H + 20)) - 10; ctx.beginPath(); ctx.arc(x, y, sz, 0, Math.PI * 2); ctx.fill(); }
    ctx.restore();
  }
  if (S.weather === 'wind' && !indoors) {
    ctx.save();
    for (let k = 0; k < 14; k++) { const r = rng(k * 17 + seed); const x = W - ((t * (300 + r() * 300) * view.s + r() * W * 2) % (W * 1.4)); const y = r() * H * 0.8 + Math.sin(t * 3 + k) * 30 * view.s; ctx.fillStyle = P.T(r.pick(['#7bc043', '#e8a33a', '#d9642b'])); ctx.save(); ctx.translate(x, y); ctx.rotate(t * 4 + k); ctx.beginPath(); ctx.ellipse(0, 0, 9 * view.s, 4 * view.s, 0, 0, Math.PI * 2); ctx.fill(); ctx.restore();
      ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 2 * view.s; if (k % 3 === 0) { ctx.beginPath(); ctx.moveTo(x + 40 * view.s, y + 10 * view.s); ctx.quadraticCurveTo(x + 120 * view.s, y - 10 * view.s, x + 220 * view.s, y + 6 * view.s); ctx.stroke(); } }
    ctx.restore();
  }
  // color grade + vignette
  if (P.tint) { ctx.fillStyle = rgba(P.tc, (P.night ? 0.16 : 0.08) * (indoors ? 0.5 : 1)); ctx.fillRect(0, 0, W, H); }
  const v = ctx.createRadialGradient(W / 2, H / 2, H * 0.45, W / 2, H / 2, H * 1.05);
  v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, `rgba(10,5,30,${(P.night && !indoors) || S.place === 'cave' ? 0.5 : P.night ? 0.4 : 0.22})`);
  ctx.fillStyle = v; ctx.fillRect(0, 0, W, H);
}

// ------------------------------------------------------------------ props
function palm(ctx, x, y, s, t, P, sway) {
  const bend = Math.sin(t * 1.2 + x) * 0.03 * sway;
  ctx.save(); ctx.translate(x, y); ctx.rotate(bend);
  ctx.strokeStyle = OL; ctx.lineWidth = 4; ctx.fillStyle = P.T('#b9874f');
  ctx.beginPath(); ctx.moveTo(-14 * s, 0); ctx.quadraticCurveTo(20 * s, -150 * s, 40 * s, -300 * s); ctx.lineTo(60 * s, -296 * s); ctx.quadraticCurveTo(40 * s, -150 * s, 14 * s, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.translate(50 * s, -300 * s);
  for (let k = 0; k < 6; k++) { const a = -Math.PI / 2 + (k - 2.5) * 0.55 + Math.sin(t * 2 + k) * 0.05 * sway; ctx.save(); ctx.rotate(a); ctx.fillStyle = P.T(k % 2 ? '#3f9e4a' : '#52b35a'); ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(70 * s, -40 * s, 140 * s, 20 * s); ctx.quadraticCurveTo(70 * s, 0, 0, 0); ctx.fill(); ctx.stroke(); ctx.restore(); }
  ctx.fillStyle = '#6b4630'; for (const [cx, cy] of [[-10, 8], [8, 10], [0, 20]]) { ctx.beginPath(); ctx.arc(cx * s, cy * s, 10 * s, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); }
  ctx.restore();
}
function cactus(ctx, x, y, s, P) {
  ctx.fillStyle = P.T('#4fa35a'); ctx.strokeStyle = OL; ctx.lineWidth = 4; ctx.lineJoin = 'round';
  ctx.beginPath(); ctx.roundRect(x - 22 * s, y - 190 * s, 44 * s, 190 * s, 22 * s); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.roundRect(x - 70 * s, y - 140 * s, 22 * s, 70 * s, 11 * s); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.roundRect(x - 70 * s, y - 90 * s, 50 * s, 22 * s, 11 * s); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.roundRect(x + 48 * s, y - 160 * s, 22 * s, 60 * s, 11 * s); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.roundRect(x + 20 * s, y - 122 * s, 50 * s, 22 * s, 11 * s); ctx.fill(); ctx.stroke();
}
function snowman(ctx, x, y, P) {
  ctx.strokeStyle = OL; ctx.lineWidth = 4; ctx.fillStyle = '#ffffff';
  for (const [dy, r] of [[-45, 48], [-120, 36], [-178, 27]]) { ctx.beginPath(); ctx.arc(x, y + dy, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); }
  ctx.fillStyle = '#26222e'; ctx.beginPath(); ctx.arc(x - 9, y - 184, 4, 0, 7); ctx.arc(x + 9, y - 184, 4, 0, 7); ctx.fill();
  ctx.fillStyle = '#f08a2c'; ctx.beginPath(); ctx.moveTo(x, y - 176); ctx.lineTo(x + 30, y - 172); ctx.lineTo(x, y - 168); ctx.fill();
}
function fence(ctx, x, y, w, P) {
  ctx.fillStyle = P.T('#f4e6c8'); ctx.strokeStyle = OL; ctx.lineWidth = 3;
  ctx.fillRect(x, y - 60, w, 10); ctx.strokeRect(x, y - 60, w, 10); ctx.fillRect(x, y - 30, w, 10); ctx.strokeRect(x, y - 30, w, 10);
  for (let px = x; px <= x + w; px += 50) { ctx.beginPath(); ctx.moveTo(px, y); ctx.lineTo(px, y - 80); ctx.lineTo(px + 9, y - 92); ctx.lineTo(px + 18, y - 80); ctx.lineTo(px + 18, y); ctx.closePath(); ctx.fill(); ctx.stroke(); }
}
function lamp(ctx, x, y, P, t) {
  ctx.strokeStyle = OL; ctx.lineWidth = 4; ctx.fillStyle = '#3b3b48';
  ctx.fillRect(x - 6, y - 300, 12, 300); ctx.strokeRect(x - 6, y - 300, 12, 300);
  ctx.beginPath(); ctx.roundRect(x - 22, y - 340, 44, 44, 8); ctx.fill(); ctx.stroke();
  ctx.fillStyle = P.night ? '#ffe18a' : '#fff6d0'; ctx.fillRect(x - 14, y - 332, 28, 28);
  if (P.night) { const g = ctx.createRadialGradient(x, y - 318, 10, x, y - 318, 220); g.addColorStop(0, 'rgba(255,230,140,0.45)'); g.addColorStop(1, 'rgba(255,230,140,0)'); ctx.fillStyle = g; ctx.fillRect(x - 220, y - 540, 440, 600); }
}
function shell(ctx, x, y, r) { ctx.fillStyle = r.pick(['#ffb3a7', '#ffe0b3', '#f4f4f0']); ctx.strokeStyle = OL; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y, 12, Math.PI, 0); ctx.closePath(); ctx.fill(); ctx.stroke(); }
function torch(ctx, x, y, t) {
  ctx.fillStyle = '#6b4630'; ctx.fillRect(x - 5, y, 10, 40);
  const f = 1 + Math.sin(t * 17) * 0.1 + Math.sin(t * 23) * 0.08;
  const g = ctx.createRadialGradient(x, y - 10, 2, x, y - 10, 140); g.addColorStop(0, 'rgba(255,190,90,0.5)'); g.addColorStop(1, 'rgba(255,160,60,0)'); ctx.fillStyle = g; ctx.fillRect(x - 140, y - 150, 280, 280);
  ctx.fillStyle = '#ff9a2a'; ctx.beginPath(); ctx.ellipse(x, y - 14 * f, 12, 22 * f, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#ffe066'; ctx.beginPath(); ctx.ellipse(x, y - 8 * f, 6, 12 * f, 0, 0, Math.PI * 2); ctx.fill();
}
function drawCastleSil(ctx, x, y, s, c, night) {
  ctx.fillStyle = c;
  ctx.fillRect(x - 160 * s, y - 160 * s, 320 * s, 160 * s);
  for (const tx of [-170, 130]) { ctx.fillRect(x + tx * s, y - 260 * s, 40 * s, 260 * s); ctx.beginPath(); ctx.moveTo(x + (tx - 8) * s, y - 260 * s); ctx.lineTo(x + (tx + 20) * s, y - 320 * s); ctx.lineTo(x + (tx + 48) * s, y - 260 * s); ctx.fill(); }
  ctx.fillRect(x - 30 * s, y - 300 * s, 60 * s, 140 * s); ctx.beginPath(); ctx.moveTo(x - 40 * s, y - 300 * s); ctx.lineTo(x, y - 380 * s); ctx.lineTo(x + 40 * s, y - 300 * s); ctx.fill();
  if (night) { ctx.fillStyle = '#ffe18a'; ctx.fillRect(x - 8 * s, y - 260 * s, 16 * s, 24 * s); ctx.fillRect(x - 100 * s, y - 110 * s, 14 * s, 20 * s); ctx.fillRect(x + 80 * s, y - 110 * s, 14 * s, 20 * s); }
}

// ------------------------------------------------------------------ special places
function drawInterior(ctx, view, cam, sc, t, P) {
  const seed = sc.seed, r0 = rng(seed);
  const wall = P.T(r0.pick(['#f6d7a7', '#cfe3f2', '#f3c9d4', '#d8ecc8', '#e6d5f2']));
  const stripe = shade(wall, -0.06);
  layer(ctx, view, cam, 0.85, (R) => {
    ctx.fillStyle = wall; ctx.fillRect(R.x0 - 20, -400, R.x1 - R.x0 + 40, GROUND + 400);
    ctx.fillStyle = stripe; cells(R, 60, (i, x) => { if (i % 2 === 0) ctx.fillRect(x, -400, 30, GROUND + 400); });
    cells(R, 700, (i, x) => {
      const r = rng(seed * 3 + i);
      const kind = ((i % 3) + 3) % 3;
      if (kind === 0) { // window
        const wx = x + 150, wy = 220, ww = 300, wh = 280;
        const g = ctx.createLinearGradient(0, wy, 0, wy + wh); const sky = P.night ? ['#0b1030', '#26346b'] : P.sky; sky.forEach((c, k) => g.addColorStop(k / (sky.length - 1), c));
        ctx.fillStyle = g; ctx.fillRect(wx, wy, ww, wh);
        if (P.night) { ctx.fillStyle = '#fff6d6'; ctx.beginPath(); ctx.arc(wx + ww * 0.7, wy + 80, 34, 0, 7); ctx.fill(); ctx.fillStyle = '#fff'; for (let k = 0; k < 12; k++) { const tw = 0.5 + 0.5 * Math.sin(t * 2 + k); ctx.globalAlpha = tw; ctx.fillRect(wx + r() * ww, wy + r() * wh * 0.6, 3, 3); } ctx.globalAlpha = 1; }
        else { cloud(ctx, wx + ((t * 10 + r() * 200) % (ww + 100)) - 40, wy + 90, 0.45, '#fff', '#d9ecfb'); }
        ctx.strokeStyle = OL; ctx.lineWidth = 6; ctx.fillStyle = '#f6efe4'; ctx.strokeRect(wx, wy, ww, wh);
        ctx.fillRect(wx + ww / 2 - 6, wy, 12, wh); ctx.fillRect(wx, wy + wh / 2 - 6, ww, 12); ctx.strokeRect(wx + ww / 2 - 6, wy, 12, wh);
        const cc = r.pick(['#e0403a', '#3a86d6', '#9b59d0', '#43b05c']); const sw = Math.sin(t * 1.3) * 4;
        ctx.fillStyle = cc; ctx.lineWidth = 4;
        for (const side of [-1, 1]) { const cx = side < 0 ? wx - 40 : wx + ww + 40; ctx.beginPath(); ctx.moveTo(cx - 40, wy - 30); ctx.lineTo(cx + 40, wy - 30); ctx.quadraticCurveTo(cx + 30 + sw, wy + wh * 0.6, cx + 40, wy + wh + 40); ctx.lineTo(cx - 40, wy + wh + 40); ctx.quadraticCurveTo(cx - 30 + sw, wy + wh * 0.6, cx - 40, wy - 30); ctx.fill(); ctx.stroke(); }
        ctx.fillStyle = '#8a5a3b'; ctx.fillRect(wx - 100, wy - 40, ww + 200, 14); ctx.strokeRect(wx - 100, wy - 40, ww + 200, 14);
      } else if (kind === 1) { // pictures + shelf
        for (let k = 0; k < 2; k++) { const px = x + 120 + k * 220, py = 260 + k * 40; ctx.fillStyle = '#c99a5b'; ctx.strokeStyle = OL; ctx.lineWidth = 4; ctx.fillRect(px, py, 150, 120); ctx.strokeRect(px, py, 150, 120); ctx.fillStyle = r.pick(['#9fd3f0', '#f0c39f', '#b9e3a5']); ctx.fillRect(px + 14, py + 14, 122, 92); ctx.fillStyle = r.pick(['#4caf50', '#e0403a', '#3a86d6']); ctx.beginPath(); ctx.moveTo(px + 14, py + 106); ctx.lineTo(px + 70, py + 50); ctx.lineTo(px + 136, py + 106); ctx.fill(); }
        ctx.fillStyle = '#8a5a3b'; ctx.fillRect(x + 100, 560, 420, 16); ctx.strokeRect(x + 100, 560, 420, 16);
        for (let k = 0; k < 7; k++) { const bh = 50 + r() * 40; ctx.fillStyle = r.pick(['#e0403a', '#3a86d6', '#43b05c', '#f2b632', '#9b59d0']); ctx.fillRect(x + 120 + k * 30, 560 - bh, 24, bh); ctx.strokeRect(x + 120 + k * 30, 560 - bh, 24, bh); }
      } else { // clock
        const cx = x + 350, cy = 330; ctx.fillStyle = '#fff'; ctx.strokeStyle = OL; ctx.lineWidth = 6; ctx.beginPath(); ctx.arc(cx, cy, 60, 0, 7); ctx.fill(); ctx.stroke();
        ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(t * 0.3) * 40, cy + Math.sin(t * 0.3) * 40); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(t * 2) * 50, cy + Math.sin(t * 2) * 50); ctx.stroke();
      }
    });
    // baseboard
    ctx.fillStyle = '#f6efe4'; ctx.strokeStyle = OL; ctx.lineWidth = 4; ctx.fillRect(R.x0 - 20, GROUND - 110, R.x1 - R.x0 + 40, 36); ctx.strokeRect(R.x0 - 20, GROUND - 110, R.x1 - R.x0 + 40, 36);
    // furniture
    cells(R, 900, (i, x) => { const r = rng(seed * 7 + i); if (r() < 0.55) sofa(ctx, x + 200, GROUND - 76, P, r); else if (r() < 0.6) plant(ctx, x + 420, GROUND - 76, t, P); });
  });
  layer(ctx, view, cam, 1, (R) => {
    const gTop = GROUND - 75; const wood = P.T('#c58b55');
    ctx.fillStyle = wood; ctx.fillRect(R.x0 - 20, gTop, R.x1 - R.x0 + 40, 1400);
    ctx.strokeStyle = shade(wood, -0.25); ctx.lineWidth = 3;
    for (let y = gTop + 32; y < 1300; y += 34) { ctx.beginPath(); ctx.moveTo(R.x0, y); ctx.lineTo(R.x1, y); ctx.stroke(); }
    cells(R, 160, (i, x) => { for (let k = 0; k < 8; k++) { const y = gTop + k * 34; ctx.beginPath(); ctx.moveTo(x + (k % 2) * 80, y); ctx.lineTo(x + (k % 2) * 80, y + 34); ctx.stroke(); } });
    ctx.strokeStyle = OL; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(R.x0 - 20, gTop); ctx.lineTo(R.x1 + 20, gTop); ctx.stroke();
    // rug
    ctx.fillStyle = P.T('#d6505a'); ctx.beginPath(); ctx.ellipse(960, GROUND + 20, 520, 60, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = P.T('#f2c230'); ctx.lineWidth = 6; ctx.beginPath(); ctx.ellipse(960, GROUND + 20, 470, 44, 0, 0, Math.PI * 2); ctx.stroke();
  });
  if (P.night) { // lamp glow
    layer(ctx, view, cam, 0.85, (R) => { cells(R, 900, (i, x) => { const g = ctx.createRadialGradient(x + 700, 400, 10, x + 700, 400, 380); g.addColorStop(0, 'rgba(255,220,140,0.35)'); g.addColorStop(1, 'rgba(255,220,140,0)'); ctx.fillStyle = g; ctx.fillRect(x + 320, 20, 760, 760); }); });
  }
}
function sofa(ctx, x, y, P, r) {
  const c = P.T(r.pick(['#5a7bd8', '#d86a5a', '#4fae8f', '#9b6bd0', '#e0a03a']));
  ctx.strokeStyle = OL; ctx.lineWidth = 5; ctx.fillStyle = shade(c, -0.1);
  ctx.beginPath(); ctx.roundRect(x, y - 210, 380, 140, 30); ctx.fill(); ctx.stroke();
  ctx.fillStyle = c; ctx.beginPath(); ctx.roundRect(x - 20, y - 110, 420, 80, 24); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.roundRect(x - 40, y - 170, 60, 140, 26); ctx.fill(); ctx.stroke(); ctx.beginPath(); ctx.roundRect(x + 360, y - 170, 60, 140, 26); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#5a3a26'; ctx.fillRect(x, y - 30, 16, 30); ctx.fillRect(x + 364, y - 30, 16, 30);
}
function plant(ctx, x, y, t, P) {
  ctx.strokeStyle = OL; ctx.lineWidth = 4; ctx.fillStyle = '#d9823b';
  ctx.beginPath(); ctx.moveTo(x - 40, y - 90); ctx.lineTo(x + 40, y - 90); ctx.lineTo(x + 30, y); ctx.lineTo(x - 30, y); ctx.closePath(); ctx.fill(); ctx.stroke();
  for (let k = 0; k < 7; k++) { const a = -Math.PI / 2 + (k - 3) * 0.32 + Math.sin(t * 1.5 + k) * 0.04; ctx.save(); ctx.translate(x, y - 90); ctx.rotate(a); ctx.fillStyle = P.T(k % 2 ? '#3f9e4a' : '#5cbf4a'); ctx.beginPath(); ctx.ellipse(70, 0, 70, 18, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); ctx.restore(); }
}
function drawCave(ctx, view, cam, sc, t, P) {
  const seed = sc.seed;
  layer(ctx, view, cam, 0.5, (R) => {
    ctx.fillStyle = '#2c2738';
    cells(R, 160, (i, x) => { const r = rng(seed + i); ctx.beginPath(); ctx.moveTo(x, -200); ctx.lineTo(x + 80, 80 + r() * 200); ctx.lineTo(x + 160, -200); ctx.fill(); });
    cells(R, 380, (i, x) => { const r = rng(seed * 3 + i); if (r() < 0.6) { const cx = x + r() * 200, cy = GROUND - 140 - r() * 300; const c = r.pick(['#6fe3ff', '#c47cff', '#7dffb0']); const glow = 0.5 + 0.5 * Math.sin(t * 2 + i); const g = ctx.createRadialGradient(cx, cy, 2, cx, cy, 90); g.addColorStop(0, rgba(c, 0.35 * glow + 0.15)); g.addColorStop(1, rgba(c, 0)); ctx.fillStyle = g; ctx.fillRect(cx - 90, cy - 90, 180, 180); ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(cx, cy - 34); ctx.lineTo(cx + 12, cy); ctx.lineTo(cx, cy + 10); ctx.lineTo(cx - 12, cy); ctx.fill(); } });
  });
  layer(ctx, view, cam, 1, (R) => {
    const gTop = GROUND - 75; ctx.fillStyle = '#4a4258'; ctx.fillRect(R.x0 - 20, gTop, R.x1 - R.x0 + 40, 1400);
    ctx.strokeStyle = OL; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(R.x0, gTop); ctx.lineTo(R.x1, gTop); ctx.stroke();
    cells(R, 140, (i, x) => { const r = rng(seed + i * 7); ctx.fillStyle = '#3a3346'; ctx.beginPath(); ctx.ellipse(x + r() * 100, gTop + 40 + r() * 150, 30 + r() * 30, 10 + r() * 8, 0, 0, Math.PI * 2); ctx.fill(); });
    cells(R, 800, (i, x) => torch(ctx, x + 400, GROUND - 330, t + i));
  });
}
function drawUnderwater(ctx, view, cam, sc, t, P) {
  const seed = sc.seed, { W, H } = view;
  ctx.save(); ctx.globalAlpha = 0.18;
  for (let k = 0; k < 6; k++) { const x = (k / 6) * W + Math.sin(t * 0.4 + k) * 60 * view.s; ctx.fillStyle = '#e8fbff'; ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x + 80 * view.s, 0); ctx.lineTo(x + 260 * view.s, H); ctx.lineTo(x + 120 * view.s, H); ctx.fill(); }
  ctx.restore();
  layer(ctx, view, cam, 0.4, (R) => {
    cells(R, 300, (i, x) => { const r = rng(seed + i); const fx = x + ((t * (30 + r() * 40)) % 300), fy = 200 + r() * 400; ctx.fillStyle = r.pick(['#ffb03a', '#ff6b8b', '#ffe066', '#6fe3ff']); ctx.beginPath(); ctx.ellipse(fx, fy, 26, 14, 0, 0, Math.PI * 2); ctx.fill(); ctx.beginPath(); ctx.moveTo(fx - 22, fy); ctx.lineTo(fx - 42, fy - 12 + Math.sin(t * 8 + i) * 4); ctx.lineTo(fx - 42, fy + 12 + Math.sin(t * 8 + i) * 4); ctx.fill(); ctx.fillStyle = '#222'; ctx.beginPath(); ctx.arc(fx + 14, fy - 3, 3, 0, 7); ctx.fill(); });
  });
  layer(ctx, view, cam, 0.7, (R) => {
    cells(R, 120, (i, x) => { const r = rng(seed * 5 + i); const h = 150 + r() * 260; ctx.strokeStyle = r.pick(['#3fae5a', '#2a9d8f', '#5cbf4a']); ctx.lineWidth = 14; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(x, GROUND - 70); for (let k = 1; k <= 8; k++) ctx.lineTo(x + Math.sin(t * 1.5 + k * 0.6 + i) * k * 3, GROUND - 70 - (h * k) / 8); ctx.stroke(); });
    cells(R, 340, (i, x) => { const r = rng(seed + i * 9); ctx.fillStyle = r.pick(['#ff7f94', '#ffb03a', '#c47cff']); ctx.strokeStyle = OL; ctx.lineWidth = 4; for (let k = 0; k < 3; k++) { ctx.beginPath(); ctx.roundRect(x + 100 + k * 26, GROUND - 160 + k * 15, 22, 100 - k * 15, 11); ctx.fill(); ctx.stroke(); } });
  });
  layer(ctx, view, cam, 1, (R) => { const gTop = GROUND - 75; ctx.fillStyle = '#e8d29a'; ctx.fillRect(R.x0 - 20, gTop, R.x1 - R.x0 + 40, 1400); ctx.strokeStyle = OL; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(R.x0, gTop); ctx.lineTo(R.x1, gTop); ctx.stroke(); cells(R, 300, (i, x) => { const r = rng(seed + i * 41); if (r() < 0.5) shell(ctx, x + r() * 200, GROUND + 40 + r() * 120, r); }); });
}
function drawSpace(ctx, view, cam, sc, t, P) {
  const seed = sc.seed;
  layer(ctx, view, cam, 0.02, (R) => {
    cells(R, 80, (i, x) => { const r = rng(seed * 7 + i); for (let k = 0; k < 4; k++) { const tw = 0.5 + 0.5 * Math.sin(t * (1 + r() * 3) + r() * 9); ctx.fillStyle = `rgba(255,255,255,${0.3 + 0.7 * tw})`; ctx.beginPath(); ctx.arc(x + r() * 80, r() * 900, 0.8 + r() * 2.2, 0, Math.PI * 2); ctx.fill(); } });
    const g = ctx.createRadialGradient(500, 300, 10, 500, 300, 500); g.addColorStop(0, 'rgba(200,90,255,0.25)'); g.addColorStop(1, 'rgba(200,90,255,0)'); ctx.fillStyle = g; ctx.fillRect(0, -200, 1000, 1000);
  });
  layer(ctx, view, cam, 0.12, (R) => {
    ctx.strokeStyle = OL; ctx.lineWidth = 5;
    ctx.fillStyle = '#f08a5a'; ctx.beginPath(); ctx.arc(1450, 260, 130, 0, 7); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = '#ffd08a'; ctx.lineWidth = 12; ctx.beginPath(); ctx.ellipse(1450, 260, 230, 40, -0.3, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = '#6fb6ff'; ctx.strokeStyle = OL; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(380, 200, 50, 0, 7); ctx.fill(); ctx.stroke();
    const sx = ((t * 120) % 3000) - 600; ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(sx, 120 + sx * 0.1); ctx.lineTo(sx - 120, 108 + sx * 0.1); ctx.stroke();
  });
  layer(ctx, view, cam, 1, (R) => {
    const gTop = GROUND - 75; ctx.fillStyle = '#b8b8c8'; ctx.fillRect(R.x0 - 20, gTop, R.x1 - R.x0 + 40, 1400);
    ctx.strokeStyle = OL; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(R.x0, gTop); ctx.lineTo(R.x1, gTop); ctx.stroke();
    cells(R, 260, (i, x) => { const r = rng(seed + i * 3); const cx = x + r() * 120, cy = gTop + 40 + r() * 160, cr = 20 + r() * 40; ctx.fillStyle = '#9d9db0'; ctx.beginPath(); ctx.ellipse(cx, cy, cr, cr * 0.3, 0, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = '#7d7d90'; ctx.lineWidth = 3; ctx.stroke(); });
  });
}
