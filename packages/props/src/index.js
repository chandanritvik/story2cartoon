// Procedural objects (props) and their drawing. Every prop is drawn around its grip point in
// world units (1080-tall screen), upright, with +x being the holder's forward direction.
import { clamp, lerp, shade, rgba, TAU } from '@story2cartoon/util';

const OL = '#26222e';

export const PROP_TYPES = {
  ball: { grip: 'one', r: 24, color: '#e0403a', words: /\b(soccer ball|football|basketball|beach ball|ball)\b/ },
  balls: { grip: 'one', r: 14, color: '#f2c230', words: /\b(juggling balls|balls|beanbags)\b/ },
  kite: { grip: 'one', r: 40, color: '#e0403a', words: /\bkites?\b/ },
  balloon: { grip: 'one', r: 34, color: '#f05d8c', words: /\bballoons?\b/, world: true },
  book: { grip: 'one', r: 30, color: '#3a86d6', words: /\b(storybook|picture books?|book|diary)\b/ },
  cookie: { grip: 'one', r: 22, color: '#d9a05b', food: true, words: /\b(cookies?|biscuits?)\b/ },
  apple: { grip: 'one', r: 22, color: '#e0403a', food: true, words: /\bapples?\b/ },
  carrot: { grip: 'one', r: 26, color: '#f08a2c', food: true, words: /\bcarrots?\b/ },
  cake: { grip: 'one', r: 26, color: '#f7c6d9', food: true, words: /\b(cake|cupcake|pie)\b/ },
  icecream: { grip: 'one', r: 26, color: '#ffb3c6', food: true, words: /\b(ice[- ]cream|cone)\b/ },
  pizza: { grip: 'one', r: 26, color: '#f2c230', food: true, words: /\bpizza\b/ },
  banana: { grip: 'one', r: 26, color: '#f5d33a', food: true, words: /\bbananas?\b/ },
  sandwich: { grip: 'one', r: 26, color: '#e8c27a', food: true, words: /\bsandwich(es)?\b/ },
  cup: { grip: 'one', r: 20, color: '#f4f4f0', words: /\b(paper cups?|cup|mug|tea|milk|juice|cocoa|coffee|lemonade)\b/ },
  guitar: { grip: 'one', r: 60, color: '#c4622d', words: /\b(guitar|ukulele)\b/ },
  umbrella: { grip: 'up', r: 30, color: '#3a86d6', words: /\bumbrellas?\b/ },
  box: { grip: 'both', r: 40, color: '#c9965f', words: /\b(box|crate|package|parcel|chest)\b/ },
  gift: { grip: 'both', r: 34, color: '#9b59d0', words: /\b(gift|present)\b/ },
  flower: { grip: 'one', r: 20, color: '#ff6b8b', words: /\b(flowers?|rose|daisy flower|bouquet)\b/ },
  wand: { grip: 'one', r: 20, color: '#5b3a26', words: /\b(magic wand|wand)\b/ },
  sword: { grip: 'one', r: 20, color: '#c0c6cf', words: /\bswords?\b/ },
  stick: { grip: 'one', r: 20, color: '#8a5a3b', words: /\b(stick|branch|bat)\b/ },
  rope: { grip: 'one', r: 20, color: '#e0403a', words: /\b(jump rope|skipping rope|rope)\b/ },
  lantern: { grip: 'up', r: 22, color: '#f2c230', words: /\b(lantern|torch|flashlight|lamp)\b/ },
  rock: { grip: 'one', r: 24, color: '#8c8f96', words: /\b(rock|stone|pebble)\b/ },
  // everyday objects
  phone: { grip: 'one', r: 20, color: '#33364a', words: /\b(smart ?phones?|mobile phones?|cell ?phones?|telephones?|iphones?|phones?|mobiles?)\b/ },
  laptop: { grip: 'both', r: 44, color: '#b9c0cb', words: /\b(laptops?|notebook computers?|computers?)\b/ },
  newspaper: { grip: 'one', r: 34, color: '#f1ede2', words: /\b(newspapers?|papers?|magazines?)\b/ },
  letter: { grip: 'one', r: 26, color: '#f3e3c3', words: /\b(love letters?|letters?|envelopes?|note|postcards?)\b/ },
  bag: { grip: 'one', r: 34, color: '#c0563b', words: /\b(shopping bags?|paper bags?|handbags?|backpacks?|rucksacks?|schoolbags?|satchels?|purses?|bags?)\b/ },
  suitcase: { grip: 'one', r: 50, color: '#3d6fb0', words: /\b(suitcases?|luggage|baggage)\b/ },
  briefcase: { grip: 'one', r: 44, color: '#6b4128', words: /\bbriefcases?\b/ },
  keys: { grip: 'one', r: 16, color: '#d9b44a', words: /\b(car keys|house keys|keyrings?|key ring|keys|key)\b/ },
  camera: { grip: 'one', r: 30, color: '#2b2b33', words: /\bcameras?\b/ },
  bottle: { grip: 'one', r: 22, color: '#3f8f5a', words: /\b(wine bottles?|water bottles?|soda bottles?|bottles?|soda)\b/ },
  wineglass: { grip: 'one', r: 20, color: '#8e1b3a', words: /\b(wine ?glass(es)?|glass(es)? of (wine|champagne|bubbly)|champagne( glass(es)?| flutes?)?|wine|(raised?|raises|raising|made|make|propose[sd]?|proposing) (a |their |his |her )?toasts?|toasts? to)\b/ },
  plate: { grip: 'one', r: 36, color: '#f7f7f2', food: true, words: /\b(paper plates?|plates?|dish(es)?|dinner|meals?)\b/ },
  bread: { grip: 'one', r: 30, color: '#d99a4e', food: true, words: /\b(bread|loaf|loaves|baguettes?|croissants?|toast(?! to\b))\b/ },
  pot: { grip: 'one', r: 40, color: '#c8443a', words: /\b(saucepans?|frying pans?|cooking pots?|cauldrons?|pots?|pans?|soup|stew)\b/ },
  pen: { grip: 'one', r: 16, color: '#2f5fb8', words: /\b(pens?|pencils?|crayons?|quills?)\b/ },
  hammer: { grip: 'one', r: 24, color: '#8a9099', words: /\b(hammers?|mallets?)\b/ },
  broom: { grip: 'one', r: 30, color: '#b07a46', words: /\b(broomsticks?|brooms?|mops?)\b/ },
  wateringcan: { grip: 'one', r: 36, color: '#3aa57a', words: /\b(watering[- ]?cans?|watering pots?)\b/ },
  candle: { grip: 'one', r: 18, color: '#f4ecd8', words: /\b(candles?|candlesticks?)\b/ },
  ringbox: { grip: 'one', r: 16, color: '#8e1b3a', words: /\b(ring ?box(es)?|engagement rings?|wedding rings?|diamond rings?|(?<!\b(?:to|will|would|phone|phones|bell|bells|doorbell) )rings?(?!\s+(?:the|a|an|out|up|again|for|of|him|her|me|them|us|you|loudly)\b))\b/ },
  photo: { grip: 'one', r: 32, color: '#c8a060', words: /\b(photo ?frames?|picture frames?|photos?|photographs?|pictures?|portraits?|frames?)\b/ },
  toolbox: { grip: 'one', r: 46, color: '#d23b30', words: /\b(tool ?box(es)?|tool ?kits?|tools)\b/ },
  teddy: { grip: 'one', r: 30, color: '#b07a4a', words: /\b(teddy ?bears?|teddies|stuffed (animals?|toys?|bears?)|toy bears?|(a|the|his|her|my|their|your|our|its|old|little) teddy|toys?(?! ?box)|dolls?|plush(ies| toys?)?)\b/ },
  map: { grip: 'one', r: 34, color: '#f1e2b8', words: /\b(treasure maps?|maps?|atlas)\b/ },
  ticket: { grip: 'one', r: 20, color: '#f2c230', words: /\b(tickets?|boarding pass(es)?)\b/ },
  headphones: { grip: 'one', r: 28, color: '#2d2f3a', words: /\b(headphones|headset|earphones|earbuds)\b/ },
  clipboard: { grip: 'one', r: 34, color: '#8a5a3b', words: /\b(clipboards?|checklists?|charts?|(the|a|his|her|my|their|your|our) report)\b/ },
};
export const PROP_ORDER = [
  // multi-word / specific first: ties (same match position) go to the earlier type
  'wateringcan', 'ringbox', 'toolbox', 'teddy', 'laptop', 'headphones', 'bottle', 'wineglass', 'plate', 'briefcase', 'suitcase', 'clipboard', 'bag',
  'balls', 'ball', 'kite', 'balloon', 'book', 'cookie', 'apple', 'carrot', 'cake', 'icecream', 'pizza', 'banana', 'sandwich', 'cup', 'guitar', 'umbrella', 'box', 'gift', 'flower', 'wand', 'sword', 'stick', 'rope', 'lantern', 'rock',
  'phone', 'newspaper', 'letter', 'keys', 'camera', 'bread', 'pot', 'pen', 'hammer', 'broom', 'candle', 'photo', 'map', 'ticket',
];

function fs(ctx, fill, lw = 4) { ctx.lineJoin = 'round'; ctx.lineWidth = lw; ctx.strokeStyle = OL; ctx.stroke(); ctx.fillStyle = fill; ctx.fill(); }
function fsEvenOdd(ctx, fill, lw = 4) { ctx.lineJoin = 'round'; ctx.lineWidth = lw; ctx.strokeStyle = OL; ctx.stroke(); ctx.fillStyle = fill; ctx.fill('evenodd'); }
/** Circular food with bite marks taken out of the upper right as it is eaten. */
function bitten(ctx, r, stage, drawBody) {
  const bites = Math.min(3, Math.floor(stage * 3.999));
  ctx.beginPath();
  drawBody();
  const spots = [[0.85, -0.55], [1.0, 0.15], [0.55, 0.85]];
  for (let i = 0; i < bites; i++) { const [bx, by] = spots[i]; ctx.moveTo(bx * r + r * 0.42, by * r); ctx.arc(bx * r, by * r, r * 0.42, 0, TAU, true); }
}

/**
 * @param st {stage (0..1 eaten), open, spin, t, tilt, centered}
 * Held props are drawn with the grip at the origin; centered ones around their middle.
 */
export function drawProp(ctx, type, color, st = {}) {
  const c = color || PROP_TYPES[type]?.color || '#e0403a';
  const t = st.t || 0;
  ctx.save();
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  if (st.tilt) ctx.rotate(st.tilt);
  switch (type) {
    case 'ball': {
      const r = 24; if (!st.centered) ctx.translate(0, -r * 0.55);
      ctx.rotate(st.spin || 0);
      ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); fs(ctx, c);
      ctx.save(); ctx.clip();
      ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.ellipse(0, 0, r * 0.35, r * 1.2, 0, 0, TAU); ctx.fill();
      ctx.strokeStyle = OL; ctx.lineWidth = 2.5; ctx.stroke();
      ctx.restore();
      ctx.rotate(-(st.spin || 0)); ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.beginPath(); ctx.arc(-r * 0.4, -r * 0.4, r * 0.22, 0, TAU); ctx.fill();
      break;
    }
    case 'balls': for (const [x, y, cc] of [[-12, -10, '#e0403a'], [10, -14, '#3a86d6'], [0, -26, '#f2c230']]) { ctx.beginPath(); ctx.arc(x, y, 13, 0, TAU); fs(ctx, cc, 3); } break;
    case 'kite': {
      const s = st.small ? 0.55 : 1;
      ctx.scale(s, s);
      if (!st.centered) ctx.translate(0, -60);
      ctx.beginPath(); ctx.moveTo(0, -55); ctx.lineTo(40, -5); ctx.lineTo(0, 60); ctx.lineTo(-40, -5); ctx.closePath(); fs(ctx, c);
      ctx.fillStyle = shade(c, 0.35); ctx.beginPath(); ctx.moveTo(0, -55); ctx.lineTo(40, -5); ctx.lineTo(0, -5); ctx.closePath(); ctx.fill(); ctx.beginPath(); ctx.moveTo(0, -5); ctx.lineTo(-40, -5); ctx.lineTo(0, 60); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = OL; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(0, -55); ctx.lineTo(0, 60); ctx.moveTo(-40, -5); ctx.lineTo(40, -5); ctx.stroke();
      // tail
      ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(0, 60);
      const pts = []; for (let i = 1; i <= 5; i++) { const p = [Math.sin(t * 4 + i * 0.9) * 14, 60 + i * 26]; pts.push(p); ctx.lineTo(p[0], p[1]); } ctx.stroke();
      for (const [i, p] of pts.entries()) { ctx.fillStyle = ['#ffe066', '#3a86d6', '#43b05c'][i % 3]; ctx.beginPath(); ctx.moveTo(p[0], p[1]); ctx.lineTo(p[0] - 10, p[1] - 6); ctx.lineTo(p[0] - 10, p[1] + 6); ctx.closePath(); ctx.moveTo(p[0], p[1]); ctx.lineTo(p[0] + 10, p[1] - 6); ctx.lineTo(p[0] + 10, p[1] + 6); ctx.closePath(); ctx.fill(); }
      break;
    }
    case 'balloon': {
      ctx.beginPath(); ctx.ellipse(0, 0, 34, 42, 0, 0, TAU); fs(ctx, c);
      ctx.fillStyle = 'rgba(255,255,255,0.5)'; ctx.beginPath(); ctx.ellipse(-12, -14, 7, 12, -0.4, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.moveTo(-6, 46); ctx.lineTo(6, 46); ctx.lineTo(0, 40); ctx.closePath(); fs(ctx, shade(c, -0.15), 3);
      break;
    }
    case 'book': {
      if (st.open) {
        const flip = st.flip || 0;
        ctx.translate(0, -30);
        ctx.beginPath(); ctx.moveTo(-62, -36); ctx.quadraticCurveTo(-30, -44, 0, -36); ctx.lineTo(0, 36); ctx.quadraticCurveTo(-30, 28, -62, 36); ctx.closePath(); fs(ctx, '#fffaf0');
        ctx.beginPath(); ctx.moveTo(62, -36); ctx.quadraticCurveTo(30, -44, 0, -36); ctx.lineTo(0, 36); ctx.quadraticCurveTo(30, 28, 62, 36); ctx.closePath(); fs(ctx, '#fffaf0');
        ctx.strokeStyle = 'rgba(40,30,60,0.35)'; ctx.lineWidth = 2;
        for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.moveTo(-52, -22 + i * 14); ctx.lineTo(-10, -22 + i * 14); ctx.moveTo(10, -22 + i * 14); ctx.lineTo(52, -22 + i * 14); ctx.stroke(); }
        if (flip > 0 && flip < 1) { const w = Math.cos(flip * Math.PI) * 62; ctx.beginPath(); ctx.moveTo(0, -36); ctx.lineTo(w, -40); ctx.lineTo(w, 32); ctx.lineTo(0, 36); ctx.closePath(); fs(ctx, '#fff3d6', 3); }
        ctx.strokeStyle = c; ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(-64, 38); ctx.quadraticCurveTo(-30, 30, 0, 38); ctx.quadraticCurveTo(30, 30, 64, 38); ctx.stroke();
      } else {
        ctx.translate(0, -22);
        ctx.beginPath(); ctx.roundRect(-26, -34, 52, 68, 5); fs(ctx, c);
        ctx.fillStyle = '#fffaf0'; ctx.fillRect(18, -30, 6, 60);
        ctx.fillStyle = shade(c, 0.35); ctx.fillRect(-16, -18, 26, 8);
        ctx.fillStyle = '#ffe066'; ctx.beginPath(); ctx.arc(-3, 10, 7, 0, TAU); ctx.fill();
      }
      break;
    }
    case 'cookie': {
      const r = 22; ctx.translate(0, -r * 0.6);
      bitten(ctx, r, st.stage || 0, () => ctx.arc(0, 0, r, 0, TAU)); fsEvenOdd(ctx, c);
      ctx.fillStyle = '#5b3a26'; for (const [x, y] of [[-8, -6], [6, -10], [-2, 6], [10, 4], [-12, 8]]) if (Math.hypot(x - 18, y + 8) > 12 || (st.stage || 0) < 0.25) { ctx.beginPath(); ctx.arc(x, y, 3, 0, TAU); ctx.fill(); }
      break;
    }
    case 'apple': {
      const r = 22; ctx.translate(0, -r * 0.6);
      bitten(ctx, r, st.stage || 0, () => { ctx.moveTo(r, 0); ctx.arc(0, 2, r, 0, TAU); }); fsEvenOdd(ctx, c);
      ctx.strokeStyle = '#5b3a26'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(0, -r + 2); ctx.lineTo(3, -r - 10); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(12, -r - 6, 9, 5, -0.4, 0, TAU); fs(ctx, '#43b05c', 3);
      ctx.fillStyle = 'rgba(255,255,255,0.5)'; ctx.beginPath(); ctx.arc(-8, -6, 5, 0, TAU); ctx.fill();
      break;
    }
    case 'carrot': {
      const k = 1 - (st.stage || 0) * 0.75;
      ctx.rotate(-0.6); ctx.translate(0, -6);
      ctx.beginPath(); ctx.moveTo(-12, 0); ctx.lineTo(12, 0); ctx.lineTo(0, 70 * k); ctx.closePath(); ctx.translate(0, 0); fs(ctx, c);
      ctx.strokeStyle = shade(c, -0.25); ctx.lineWidth = 2; for (const y of [16, 30, 44]) if (y < 70 * k - 6) { ctx.beginPath(); ctx.moveTo(-6, y); ctx.lineTo(2, y); ctx.stroke(); }
      for (const a of [-0.4, 0, 0.4]) { ctx.save(); ctx.rotate(a); ctx.beginPath(); ctx.ellipse(0, -16, 5, 16, 0, 0, TAU); fs(ctx, '#43b05c', 3); ctx.restore(); }
      break;
    }
    case 'cake': {
      const k = 1 - (st.stage || 0) * 0.7;
      ctx.translate(0, -24); ctx.scale(k, 1);
      ctx.beginPath(); ctx.moveTo(-30, 20); ctx.lineTo(30, 20); ctx.lineTo(30, -6); ctx.lineTo(-30, -16); ctx.closePath(); fs(ctx, '#f6e2b3');
      ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(-30, -16); ctx.lineTo(30, -6); ctx.lineTo(30, 0); ctx.lineTo(-30, -8); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#e0403a'; ctx.beginPath(); ctx.arc(4, -18, 7, 0, TAU); ctx.fill(); ctx.stroke();
      break;
    }
    case 'icecream': {
      const k = 1 - (st.stage || 0) * 0.8;
      ctx.beginPath(); ctx.moveTo(-16, -30); ctx.lineTo(16, -30); ctx.lineTo(0, 16); ctx.closePath(); fs(ctx, '#e3a565');
      ctx.strokeStyle = shade('#e3a565', -0.3); ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(-10, -22); ctx.lineTo(6, -6); ctx.moveTo(10, -22); ctx.lineTo(-6, -6); ctx.stroke();
      if (k > 0.25) { ctx.beginPath(); ctx.arc(0, -36, 19 * k, 0, TAU); fs(ctx, c); }
      if (k > 0.6) { ctx.beginPath(); ctx.arc(0, -58 * k, 15, 0, TAU); fs(ctx, '#fff4d6'); }
      break;
    }
    case 'pizza': {
      const k = 1 - (st.stage || 0) * 0.75;
      ctx.rotate(-0.4); ctx.translate(0, -10);
      ctx.beginPath(); ctx.moveTo(-26, -40 * k); ctx.lineTo(26, -40 * k); ctx.lineTo(0, 20); ctx.closePath(); fs(ctx, c);
      ctx.strokeStyle = OL; ctx.lineWidth = 10; ctx.beginPath(); ctx.moveTo(-28, -40 * k); ctx.lineTo(28, -40 * k); ctx.stroke(); ctx.strokeStyle = '#d9a05b'; ctx.lineWidth = 6; ctx.stroke();
      ctx.fillStyle = '#c0392b'; for (const [x, y] of [[-8, -20], [8, -26], [0, -4]]) if (-y < 40 * k) { ctx.beginPath(); ctx.arc(x, y * k, 5, 0, TAU); ctx.fill(); }
      break;
    }
    case 'banana': {
      const k = 1 - (st.stage || 0) * 0.7;
      ctx.translate(0, -14); ctx.beginPath(); ctx.arc(10, -20, 40, Math.PI * 0.55, Math.PI * (0.55 + 0.55 * k)); ctx.arc(10, -26, 32, Math.PI * (0.55 + 0.55 * k), Math.PI * 0.55, true); ctx.closePath(); fs(ctx, c);
      break;
    }
    case 'sandwich': {
      const k = 1 - (st.stage || 0) * 0.7;
      ctx.translate(0, -24); ctx.scale(k, 1);
      ctx.beginPath(); ctx.roundRect(-30, -8, 60, 12, 5); fs(ctx, c);
      ctx.fillStyle = '#43b05c'; ctx.fillRect(-32, 3, 64, 5); ctx.fillStyle = '#e0403a'; ctx.fillRect(-30, 8, 60, 5);
      ctx.beginPath(); ctx.roundRect(-30, 12, 60, 12, 5); fs(ctx, c);
      break;
    }
    case 'cup': {
      ctx.translate(0, -26);
      ctx.beginPath(); ctx.roundRect(-18, -22, 36, 44, 6); fs(ctx, c);
      ctx.beginPath(); ctx.arc(20, 0, 10, -1.2, 1.2); ctx.strokeStyle = OL; ctx.lineWidth = 9; ctx.stroke(); ctx.strokeStyle = c; ctx.lineWidth = 4; ctx.stroke();
      ctx.fillStyle = '#e0403a'; ctx.fillRect(-18, -6, 36, 8);
      if (!st.tilt || Math.abs(st.tilt) < 0.4) { ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 3; for (const x of [-7, 5]) { ctx.beginPath(); ctx.moveTo(x, -28); ctx.quadraticCurveTo(x + 6 * Math.sin(t * 3 + x), -38, x, -48); ctx.stroke(); } }
      break;
    }
    case 'guitar': {
      ctx.rotate(st.play ? -0.55 : 1.2);
      ctx.translate(st.play ? 0 : -10, st.play ? 0 : 20);
      ctx.beginPath(); ctx.roundRect(-8, -130, 16, 100, 4); fs(ctx, '#5b3a26');
      ctx.beginPath(); ctx.roundRect(-12, -150, 24, 26, 5); fs(ctx, '#3b2a20');
      ctx.beginPath(); ctx.arc(0, -16, 30, 0, TAU); ctx.arc(0, 28, 38, 0, TAU); fs(ctx, c);
      ctx.beginPath(); ctx.arc(0, -16, 30, 0, TAU); ctx.fillStyle = c; ctx.fill();
      ctx.fillStyle = '#26222e'; ctx.beginPath(); ctx.arc(0, 4, 11, 0, TAU); ctx.fill();
      ctx.strokeStyle = '#f4f4f0'; ctx.lineWidth = 1.5; for (const x of [-4, 0, 4]) { ctx.beginPath(); ctx.moveTo(x, -140); ctx.lineTo(x, 46); ctx.stroke(); }
      ctx.fillStyle = '#3b2a20'; ctx.fillRect(-12, 40, 24, 7);
      break;
    }
    case 'umbrella': {
      if (st.open) {
        ctx.strokeStyle = OL; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(0, 30); ctx.lineTo(0, -150); ctx.stroke();
        ctx.beginPath(); ctx.arc(-8, 30, 8, 0, Math.PI); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(-120, -110); ctx.quadraticCurveTo(-110, -205, 0, -210); ctx.quadraticCurveTo(110, -205, 120, -110);
        for (let i = 0; i < 4; i++) { const x0 = 120 - i * 60; ctx.quadraticCurveTo(x0 - 30, -132, x0 - 60, -110); }
        fs(ctx, c);
        ctx.strokeStyle = shade(c, -0.3); ctx.lineWidth = 3; for (const x of [-60, 0, 60]) { ctx.beginPath(); ctx.moveTo(0, -208); ctx.quadraticCurveTo(x * 0.8, -170, x, -112); ctx.stroke(); }
      } else {
        ctx.beginPath(); ctx.moveTo(-6, -20); ctx.lineTo(6, -20); ctx.lineTo(3, -110); ctx.lineTo(-3, -110); ctx.closePath(); fs(ctx, c);
        ctx.strokeStyle = OL; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(0, -20); ctx.lineTo(0, 20); ctx.arc(-8, 20, 8, 0, Math.PI); ctx.stroke();
      }
      break;
    }
    case 'box': case 'gift': {
      if (!st.centered) ctx.translate(0, -10);
      const w = type === 'box' ? 92 : 70, h = type === 'box' ? 70 : 62;
      ctx.beginPath(); ctx.roundRect(-w / 2, -h / 2, w, h, 4); fs(ctx, c);
      if (type === 'box') { ctx.fillStyle = '#e8c98f'; ctx.fillRect(-8, -h / 2, 16, h); ctx.strokeStyle = shade(c, -0.3); ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(-w / 2 + 8, -h / 2 + 10); ctx.lineTo(-w / 2 + 24, -h / 2 + 10); ctx.stroke(); }
      else { ctx.fillStyle = '#ffe066'; ctx.fillRect(-7, -h / 2, 14, h); ctx.fillRect(-w / 2, -6, w, 12); ctx.beginPath(); ctx.ellipse(-14, -h / 2 - 8, 14, 9, 0.4, 0, TAU); ctx.ellipse(14, -h / 2 - 8, 14, 9, -0.4, 0, TAU); fs(ctx, '#ffe066', 3); }
      break;
    }
    case 'flower': {
      ctx.strokeStyle = '#3c8c3a'; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(0, 14); ctx.lineTo(0, -46); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(8, -14, 9, 4, -0.5, 0, TAU); fs(ctx, '#43b05c', 2);
      for (let k = 0; k < 6; k++) { const a = (k / 6) * TAU + t * 0.3; ctx.beginPath(); ctx.arc(Math.cos(a) * 11, -52 + Math.sin(a) * 11, 9, 0, TAU); fs(ctx, c, 2.5); }
      ctx.beginPath(); ctx.arc(0, -52, 8, 0, TAU); fs(ctx, '#ffe066', 2.5);
      break;
    }
    case 'wand': case 'sword': case 'stick': {
      // these point along the forearm (+y is "out of the fist")
      ctx.rotate(st.dir || 0);
      if (type === 'wand') {
        ctx.strokeStyle = OL; ctx.lineWidth = 10; ctx.beginPath(); ctx.moveTo(0, -14); ctx.lineTo(0, 64); ctx.stroke(); ctx.strokeStyle = c; ctx.lineWidth = 5; ctx.stroke();
        ctx.fillStyle = '#ffe066'; ctx.strokeStyle = OL; ctx.lineWidth = 3; star5(ctx, 0, 72, 16); ctx.fill(); ctx.stroke();
        if (st.glow) { ctx.fillStyle = `rgba(255,240,140,${0.35 + 0.25 * Math.sin(t * 12)})`; ctx.beginPath(); ctx.arc(0, 72, 30, 0, TAU); ctx.fill(); }
      } else if (type === 'sword') {
        ctx.beginPath(); ctx.moveTo(-7, 16); ctx.lineTo(7, 16); ctx.lineTo(6, 120); ctx.lineTo(0, 134); ctx.lineTo(-6, 120); ctx.closePath(); fs(ctx, c);
        ctx.beginPath(); ctx.roundRect(-22, 8, 44, 9, 4); fs(ctx, '#f2c230', 3); ctx.beginPath(); ctx.roundRect(-5, -16, 10, 26, 3); fs(ctx, '#5b3a26', 3);
      } else {
        ctx.strokeStyle = OL; ctx.lineWidth = 16; ctx.beginPath(); ctx.moveTo(0, -12); ctx.lineTo(3, 60); ctx.lineTo(-2, 110); ctx.stroke();
        ctx.strokeStyle = c; ctx.lineWidth = 10; ctx.stroke();
      }
      break;
    }
    case 'rope': {
      ctx.translate(0, -6); ctx.strokeStyle = OL; ctx.lineWidth = 9; for (const r of [14, 9]) { ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.stroke(); }
      ctx.strokeStyle = c; ctx.lineWidth = 4; for (const r of [14, 9]) { ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.stroke(); }
      break;
    }
    case 'lantern': {
      const g = ctx.createRadialGradient(0, 30, 4, 0, 30, 160); g.addColorStop(0, 'rgba(255,220,120,0.45)'); g.addColorStop(1, 'rgba(255,220,120,0)'); ctx.fillStyle = g; ctx.fillRect(-160, -130, 320, 320);
      ctx.strokeStyle = OL; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(0, 4, 10, Math.PI, 0); ctx.stroke();
      ctx.beginPath(); ctx.roundRect(-16, 10, 32, 44, 8); fs(ctx, '#ffe9a0'); ctx.fillStyle = '#ffb33a'; ctx.beginPath(); ctx.ellipse(0, 34, 6, 10 + Math.sin(t * 14) * 2, 0, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.roundRect(-20, 6, 40, 8, 3); fs(ctx, c, 3); ctx.beginPath(); ctx.roundRect(-20, 52, 40, 8, 3); fs(ctx, c, 3);
      break;
    }
    case 'rock': {
      if (!st.centered) ctx.translate(0, -16);
      ctx.beginPath(); ctx.moveTo(-24, 10); ctx.quadraticCurveTo(-26, -16, -4, -20); ctx.quadraticCurveTo(22, -22, 24, 4); ctx.quadraticCurveTo(20, 18, 0, 18); ctx.quadraticCurveTo(-20, 20, -24, 10); fs(ctx, c);
      ctx.fillStyle = 'rgba(255,255,255,0.25)'; ctx.beginPath(); ctx.ellipse(-6, -10, 8, 4, -0.3, 0, TAU); ctx.fill();
      break;
    }
    default: if (!drawObject(ctx, type, c, st, t)) { ctx.beginPath(); ctx.arc(0, -16, 16, 0, TAU); fs(ctx, c); }
  }
  ctx.restore();
}
function star5(ctx, x, y, r) { ctx.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, rr = i % 2 ? r * 0.45 : r; ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); } ctx.closePath(); }

/** Height of a prop's centre above the ground when it rests there. */
export function restHeight(type) { return { ball: 24, balloon: 60, kite: 20, box: 35, gift: 31, rock: 16, ...OBJ_REST }[type] ?? 14; }

/** Detect a prop mentioned in text. */
export function findProp(text) {
  const s = text.toLowerCase();
  let best = null;
  for (const type of PROP_ORDER) {
    const m = s.match(PROP_TYPES[type].words);
    if (m && (!best || m.index < best.index)) best = { type, index: m.index, word: m[0] };
  }
  return best;
}

// ------------------------------------------------------------------ everyday objects
// Centre height above the floor when resting; also used to place `centered` drawings so their base sits on the floor.
const OBJ_REST = {
  phone: 24, laptop: 12, newspaper: 22, letter: 22, bag: 47, suitcase: 65, briefcase: 40, keys: 8, camera: 26, bottle: 44, wineglass: 38,
  plate: 10, bread: 18, pot: 24, pen: 5, hammer: 16, broom: 28, wateringcan: 38, candle: 36, ringbox: 14, photo: 37, toolbox: 40, teddy: 40,
  map: 22, ticket: 8, headphones: 28, clipboard: 44,
};
// Stick-like objects that point along the forearm (+y = out of the fist): [back end, far end].
const LONG = { pen: [-20, 46], hammer: [-16, 86], broom: [-46, 162] };

function rr(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); }
function glow(ctx, x, y, r, rgb, a) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, `rgba(${rgb},${clamp(a, 0, 1)})`); g.addColorStop(1, `rgba(${rgb},0)`);
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
}
function line(ctx, pts, color, w) { ctx.strokeStyle = color; ctx.lineWidth = w; ctx.beginPath(); pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.stroke(); }
/** A stroke with a dark outline under it (for handles, straps, cords). */
function cord(ctx, draw, color, w) { ctx.beginPath(); draw(); ctx.strokeStyle = OL; ctx.lineWidth = w + 4; ctx.stroke(); ctx.strokeStyle = color; ctx.lineWidth = w; ctx.stroke(); }
function twinkle(ctx, x, y, r) { ctx.beginPath(); ctx.moveTo(x, y - r); ctx.quadraticCurveTo(x, y, x + r, y); ctx.quadraticCurveTo(x, y, x, y + r); ctx.quadraticCurveTo(x, y, x - r, y); ctx.quadraticCurveTo(x, y, x, y - r); ctx.fill(); }
const frac = (x) => ((x % 1) + 1) % 1;

/** Draws the everyday objects; returns false for unknown types. Same conventions as drawProp. */
function drawObject(ctx, type, c, st, t) {
  const stage = clamp(st.stage || 0, 0, 1);
  // centered: put the base `bot` (in the held frame) RH below the origin, horizontally centred on cx
  const ctr = (bot, cx = 0) => { if (st.centered) ctx.translate(-cx, (OBJ_REST[type] ?? 14) - bot); };
  if (LONG[type]) {
    const [a, b] = LONG[type];
    if (st.centered) { ctx.rotate(-Math.PI / 2); ctx.translate(0, -(a + b) / 2); } else ctx.rotate(st.dir || 0);
  }
  switch (type) {
    case 'phone': {
      ctr(6); ctx.translate(0, -16);
      if (st.on) glow(ctx, 0, -4, 70, '150,205,255', 0.35);
      rr(ctx, 12, -16, 3, 10, 1.5); fs(ctx, shade(c, -0.2), 2);
      rr(ctx, -12, -26, 24, 48, 6); fs(ctx, c, 3.5);
      rr(ctx, -9.5, -21.5, 19, 38, 2.5);
      if (st.on) {
        const g = ctx.createLinearGradient(0, -21, 0, 16); g.addColorStop(0, '#9ee0ff'); g.addColorStop(1, '#5a6cf0'); ctx.fillStyle = g; ctx.fill();
        const cols = ['#ffd84d', '#ff6b6b', '#5fd38a', '#ffffff', '#ff9f43', '#7ad0ff', '#c38bff', '#ffffff', '#5fd38a'];
        for (let i = 0; i < 9; i++) { ctx.fillStyle = cols[i]; rr(ctx, -7 + (i % 3) * 5.4, -15 + Math.floor(i / 3) * 6.5, 3.8, 3.8, 1); ctx.fill(); }
        ctx.fillStyle = 'rgba(255,255,255,0.8)'; rr(ctx, -7, 9, 14, 3, 1.5); ctx.fill();
      } else {
        ctx.fillStyle = '#171922'; ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.13)'; ctx.beginPath(); ctx.moveTo(-9.5, -6); ctx.lineTo(4, -21.5); ctx.lineTo(9.5, -21.5); ctx.lineTo(-9.5, 2); ctx.closePath(); ctx.fill();
      }
      ctx.fillStyle = '#111219'; rr(ctx, -4, -24.5, 8, 1.8, 0.9); ctx.fill();
      return true;
    }
    case 'laptop': {
      if (st.open) {
        ctr(15);
        glow(ctx, 0, -38, 120, '150,200,255', 0.22);
        rr(ctx, -46, -72, 92, 66, 6); fs(ctx, '#2a2d38', 3.5);
        rr(ctx, -41, -67, 82, 56, 2);
        const g = ctx.createLinearGradient(0, -67, 0, -11); g.addColorStop(0, '#3d78e0'); g.addColorStop(1, '#7cc6f7'); ctx.fillStyle = g; ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.3)'; ctx.fillRect(-41, -67, 82, 5);
        ctx.fillStyle = 'rgba(255,255,255,0.92)'; rr(ctx, -35, -57, 46, 40, 2); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.55)'; rr(ctx, 15, -57, 20, 17, 2); ctx.fill(); rr(ctx, 15, -36, 20, 19, 2); ctx.fill();
        ctx.fillStyle = '#3d78e0'; ctx.fillRect(-31, -53, 22, 3.5);
        const widths = [36, 30, 34, 22, 32, 26];
        const n = st.typing ? 2 + (Math.floor(t * 2) % 5) : 4;
        ctx.fillStyle = '#8a90a0';
        for (let i = 0; i < n; i++) { const last = st.typing && i === n - 1; const w = last ? widths[i] * clamp(frac(t * 2) * 1.3, 0.1, 1) : widths[i]; ctx.fillRect(-31, -45 + i * 5, w, 2.2); if (last && Math.sin(t * 14) > -0.2) { ctx.fillStyle = '#26222e'; ctx.fillRect(-30 + w, -46.5 + i * 5, 1.6, 5); ctx.fillStyle = '#8a90a0'; } }
        ctx.beginPath(); ctx.moveTo(-46, -6); ctx.lineTo(46, -6); ctx.lineTo(56, 10); ctx.lineTo(-56, 10); ctx.closePath(); fs(ctx, c, 3.5);
        ctx.fillStyle = shade(c, -0.3);
        for (let r = 0; r < 3; r++) { const y = -3.5 + r * 3.8, half = 40 + r * 3, n2 = 12; for (let k = 0; k < n2; k++) ctx.fillRect(-half + (k * 2 * half) / n2 + 0.8, y, (2 * half) / n2 - 1.6, 2.4); }
        rr(ctx, -56, 10, 112, 5, 2); fs(ctx, shade(c, -0.22), 3);
      } else {
        ctr(9);
        ctx.beginPath(); ctx.moveTo(-38, 0); ctx.lineTo(54, 0); ctx.lineTo(54, 9); ctx.lineTo(-38, 9); ctx.closePath(); fs(ctx, shade(c, -0.22), 3.5);
        line(ctx, [[-36, 4.5], [52, 4.5]], 'rgba(38,34,46,0.6)', 1.5);
        ctx.beginPath(); ctx.moveTo(-50, -16); ctx.lineTo(42, -16); ctx.lineTo(54, 0); ctx.lineTo(-38, 0); ctx.closePath(); fs(ctx, c, 3.5);
        ctx.fillStyle = shade(c, 0.4); ctx.beginPath(); ctx.ellipse(2, -8, 7, 3.5, 0, 0, TAU); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.3)'; ctx.beginPath(); ctx.moveTo(-44, -14); ctx.lineTo(-20, -14); ctx.lineTo(-30, -2); ctx.lineTo(-36, -2); ctx.closePath(); ctx.fill();
      }
      return true;
    }
    case 'newspaper': {
      const ink = 'rgba(38,34,46,0.75)', grey = 'rgba(38,34,46,0.28)';
      if (st.open) {
        ctr(16); ctx.translate(0, -30);
        for (const s of [-1, 1]) {
          ctx.beginPath(); ctx.moveTo(0, -44); ctx.quadraticCurveTo(s * 36, -50, s * 72, -44); ctx.lineTo(s * 72, 44); ctx.quadraticCurveTo(s * 36, 38, 0, 44); ctx.closePath(); fs(ctx, c, 3.5);
        }
        ctx.fillStyle = ink; ctx.fillRect(8, -38, 56, 8); ctx.fillRect(8, -25, 56, 4.5); ctx.fillRect(8, -18, 40, 4.5);
        ctx.fillStyle = '#9aa7b4'; ctx.fillRect(8, -9, 26, 20); ctx.fillStyle = '#c9a77a'; ctx.beginPath(); ctx.arc(21, 2, 6, Math.PI, 0); ctx.fill();
        ctx.fillStyle = grey; for (let i = 0; i < 6; i++) { ctx.fillRect(38, -9 + i * 4, 26, 1.8); ctx.fillRect(8, 15 + i * 4, i === 5 ? 34 : 56, 1.8); }
        ctx.fillStyle = ink; ctx.fillRect(-64, -38, 46, 4.5);
        ctx.fillStyle = grey; for (let i = 0; i < 14; i++) { ctx.fillRect(-64, -29 + i * 4.5, 26, 1.8); if (i > 6) ctx.fillRect(-34, -29 + i * 4.5, 26, 1.8); }
        ctx.fillStyle = shade(c, -0.12); rr(ctx, -34, -29, 26, 26, 1); ctx.fill();
        ctx.fillStyle = 'rgba(38,34,46,0.12)'; ctx.fillRect(-5, -44, 10, 88);
        line(ctx, [[0, -44], [0, 44]], OL, 2);
      } else {
        ctr(2);
        rr(ctx, -24, -64, 48, 66, 2); fs(ctx, c, 3.5);
        ctx.fillStyle = ink; ctx.fillRect(-19, -58, 38, 7); ctx.fillRect(-19, -47, 38, 3.5); ctx.fillRect(-19, -42, 26, 3.5);
        ctx.fillStyle = '#9aa7b4'; ctx.fillRect(-19, -35, 18, 15);
        ctx.fillStyle = grey; for (let i = 0; i < 4; i++) ctx.fillRect(2, -35 + i * 4, 17, 1.8); for (let i = 0; i < 4; i++) ctx.fillRect(-19, -16 + i * 4, i === 3 ? 26 : 38, 1.8);
        ctx.fillStyle = 'rgba(38,34,46,0.12)'; ctx.fillRect(16, -64, 8, 66);
        line(ctx, [[16, -63], [16, 1]], 'rgba(38,34,46,0.5)', 1.5);
      }
      return true;
    }
    case 'letter': {
      if (st.open) {
        ctr(-2);
        ctx.save(); ctx.rotate(-0.06);
        rr(ctx, -28, -90, 56, 88, 2); fs(ctx, '#fdfaf2', 3.5);
        ctx.fillStyle = 'rgba(38,34,46,0.07)'; ctx.fillRect(-28, -61, 56, 29);
        line(ctx, [[-28, -61], [28, -61]], 'rgba(38,34,46,0.18)', 1.2); line(ctx, [[-28, -32], [28, -32]], 'rgba(38,34,46,0.18)', 1.2);
        ctx.strokeStyle = 'rgba(40,60,140,0.75)'; ctx.lineWidth = 1.6;
        for (let i = 0; i < 8; i++) {
          const y = -80 + i * 8.5, w = i === 0 ? 20 : i === 7 ? 26 : 40 - (i % 3) * 4;
          ctx.beginPath(); ctx.moveTo(-20, y); for (let x = 0; x <= w; x += 2) ctx.lineTo(-20 + x, y + Math.sin(x * 0.9 + i * 2) * 1.4); ctx.stroke();
        }
        ctx.beginPath(); ctx.moveTo(2, -10); ctx.bezierCurveTo(8, -18, 10, -6, 14, -12); ctx.bezierCurveTo(16, -16, 18, -8, 22, -11); ctx.stroke();
        ctx.fillStyle = '#e0403a'; ctx.beginPath(); ctx.moveTo(-14, -12); ctx.bezierCurveTo(-14, -16, -8, -16, -8, -12); ctx.bezierCurveTo(-8, -9, -12, -7, -14, -5); ctx.bezierCurveTo(-16, -7, -20, -9, -20, -12); ctx.bezierCurveTo(-20, -16, -14, -16, -14, -12); ctx.fill();
        ctx.restore();
      } else {
        ctr(-2);
        rr(ctx, -32, -44, 64, 42, 3); fs(ctx, c, 3.5);
        line(ctx, [[-31, -3], [-6, -24]], 'rgba(38,34,46,0.25)', 2); line(ctx, [[31, -3], [6, -24]], 'rgba(38,34,46,0.25)', 2);
        ctx.beginPath(); ctx.moveTo(-31, -43); ctx.lineTo(0, -20); ctx.lineTo(31, -43); ctx.closePath(); fs(ctx, shade(c, -0.06), 2.5);
        ctx.beginPath(); ctx.arc(0, -21, 6, 0, TAU); fs(ctx, '#c0392b', 2.5);
        ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.beginPath(); ctx.arc(-2, -23, 2, 0, TAU); ctx.fill();
      }
      return true;
    }
    case 'bag': {
      ctr(92);
      cord(ctx, () => { ctx.moveTo(-17, 38); ctx.bezierCurveTo(-17, -8, 17, -8, 17, 38); }, shade(c, -0.25), 4);
      ctx.beginPath(); ctx.moveTo(-28, 34); ctx.lineTo(28, 34); ctx.lineTo(36, 84); ctx.quadraticCurveTo(36, 92, 28, 92); ctx.lineTo(-28, 92); ctx.quadraticCurveTo(-36, 92, -36, 84); ctx.closePath(); fs(ctx, c, 3.5);
      ctx.fillStyle = 'rgba(255,255,255,0.18)'; ctx.beginPath(); ctx.ellipse(-24, 68, 4, 14, 0.12, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.moveTo(-29, 34); ctx.lineTo(29, 34); ctx.lineTo(31, 52); ctx.quadraticCurveTo(0, 64, -31, 52); ctx.closePath(); fs(ctx, shade(c, -0.14), 3);
      rr(ctx, -5, 54, 10, 8, 2); fs(ctx, '#f2c230', 2.5);
      return true;
    }
    case 'suitcase': case 'briefcase': {
      const sc = type === 'suitcase';
      const hw = sc ? 15 : 14, top = sc ? 10 : 9;
      ctr(sc ? 124 : 76);
      cord(ctx, () => { ctx.moveTo(-hw, top + 2); ctx.lineTo(-hw, 0); ctx.quadraticCurveTo(-hw, -5, -hw + 5, -5); ctx.lineTo(hw - 5, -5); ctx.quadraticCurveTo(hw, -5, hw, 0); ctx.lineTo(hw, top + 2); }, '#34363f', 4);
      if (sc) {
        for (const x of [-30, 30]) { ctx.beginPath(); ctx.arc(x, 118, 6, 0, TAU); fs(ctx, '#3a3c44', 3); }
        rr(ctx, -44, 10, 88, 104, 10); fs(ctx, c, 3.5);
        for (const x of [-22, 0, 22]) line(ctx, [[x, 20], [x, 104]], shade(c, -0.22), 3);
        ctx.fillStyle = 'rgba(255,255,255,0.2)'; rr(ctx, -38, 16, 8, 92, 4); ctx.fill();
        for (const [x, y] of [[-44, 10], [44, 10], [-44, 114], [44, 114]]) { ctx.fillStyle = shade(c, -0.45); ctx.beginPath(); ctx.arc(x - Math.sign(x) * 5, y + (y < 50 ? 5 : -5), 5, 0, TAU); ctx.fill(); }
        line(ctx, [[hw, 4], [24, 16]], OL, 1.5);
        ctx.save(); ctx.translate(24, 16); ctx.rotate(Math.sin(t * 2.5) * 0.12 - 0.1); rr(ctx, -6, 0, 13, 20, 3); fs(ctx, '#f2c230', 2.5); ctx.fillStyle = OL; ctx.beginPath(); ctx.arc(0.5, 4, 1.6, 0, TAU); ctx.fill(); ctx.restore();
      } else {
        rr(ctx, -48, 10, 96, 66, 6); fs(ctx, c, 3.5);
        rr(ctx, -48, 10, 96, 18, 6); fs(ctx, shade(c, 0.1), 3);
        ctx.fillStyle = 'rgba(255,255,255,0.15)'; ctx.fillRect(-42, 34, 84, 3);
        for (const x of [-30, 20]) { rr(ctx, x, 22, 10, 11, 2); fs(ctx, '#e3b341', 2.5); }
        ctx.strokeStyle = 'rgba(255,255,255,0.25)'; ctx.lineWidth = 1.2; ctx.setLineDash([3, 3]); ctx.beginPath(); ctx.roundRect(-43, 15, 86, 56, 4); ctx.stroke(); ctx.setLineDash([]);
      }
      return true;
    }
    case 'keys': {
      if (st.centered) { ctx.translate(0, OBJ_REST.keys); ctx.rotate(-1.35); ctx.translate(0, -26); }
      ctx.beginPath(); ctx.arc(0, 4, 9, 0, TAU); ctx.strokeStyle = OL; ctx.lineWidth = 5.5; ctx.stroke(); ctx.strokeStyle = '#c9ced6'; ctx.lineWidth = 2.5; ctx.stroke();
      ctx.translate(0, 12); if (!st.centered) ctx.rotate(Math.sin(t * 3) * 0.22);
      const key = (a, col) => {
        ctx.save(); ctx.rotate(a);
        ctx.beginPath(); ctx.moveTo(-3, 12); ctx.lineTo(3, 12); ctx.lineTo(3, 40); ctx.lineTo(-3, 40); ctx.closePath(); fs(ctx, col, 2.5);
        ctx.beginPath(); ctx.moveTo(3, 26); ctx.lineTo(8, 27); ctx.lineTo(8, 30); ctx.lineTo(5, 31); ctx.lineTo(8, 33); ctx.lineTo(8, 37); ctx.lineTo(3, 38); fs(ctx, col, 2.5);
        ctx.beginPath(); ctx.arc(0, 6, 8, 0, TAU); fs(ctx, col, 2.5);
        ctx.fillStyle = OL; ctx.beginPath(); ctx.arc(0, 2, 2, 0, TAU); ctx.fill();
        ctx.restore();
      };
      ctx.save(); ctx.rotate(0.55); rr(ctx, -6, 0, 12, 24, 6); fs(ctx, '#c0563b', 2.5); ctx.fillStyle = 'rgba(255,255,255,0.3)'; ctx.fillRect(-3, 6, 2, 12); ctx.restore();
      key(-0.35, c); key(0.12, '#c9ced6');
      return true;
    }
    case 'camera': {
      ctr(-6);
      rr(ctx, -14, -57, 26, 14, 3); fs(ctx, c, 3);
      rr(ctx, 18, -54, 10, 8, 2); fs(ctx, '#e0403a', 2.5);
      rr(ctx, -34, -48, 68, 42, 8); fs(ctx, c, 3.5);
      ctx.save(); rr(ctx, -34, -48, 68, 42, 8); ctx.clip(); ctx.fillStyle = shade(c, 0.12); ctx.fillRect(-34, -36, 68, 18); ctx.restore();
      line(ctx, [[-34, -36], [34, -36]], 'rgba(0,0,0,0.35)', 1.2); line(ctx, [[-34, -18], [34, -18]], 'rgba(0,0,0,0.35)', 1.2);
      rr(ctx, -29, -45, 11, 7, 1.5); fs(ctx, '#e8eef5', 2);
      ctx.beginPath(); ctx.arc(7, -27, 17, 0, TAU); fs(ctx, '#6a6e78', 3.5);
      ctx.beginPath(); ctx.arc(7, -27, 11.5, 0, TAU); fs(ctx, '#15161c', 2.5);
      ctx.fillStyle = '#34518a'; ctx.beginPath(); ctx.arc(7, -27, 6, 0, TAU); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.75)'; ctx.beginPath(); ctx.arc(3, -31, 3, 0, TAU); ctx.fill();
      const f = st.flash === true ? 1 : clamp(+st.flash || 0, 0, 1);
      if (f > 0) {
        glow(ctx, -23, -42, 140 * f, '255,255,235', 0.85 * f);
        ctx.fillStyle = `rgba(255,255,255,${0.95 * f})`; ctx.beginPath();
        for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU, r = (i % 2 ? 9 : 34 + (i % 4) * 8) * f; ctx.lineTo(-23 + Math.cos(a) * r, -42 + Math.sin(a) * r); }
        ctx.closePath(); ctx.fill();
      }
      return true;
    }
    case 'bottle': {
      ctr(20);
      ctx.beginPath(); ctx.moveTo(-14, 16); ctx.lineTo(-14, -24); ctx.quadraticCurveTo(-14, -36, -6, -44); ctx.lineTo(-5, -62); ctx.lineTo(5, -62); ctx.lineTo(6, -44); ctx.quadraticCurveTo(14, -36, 14, -24); ctx.lineTo(14, 16); ctx.quadraticCurveTo(14, 20, 10, 20); ctx.lineTo(-10, 20); ctx.quadraticCurveTo(-14, 20, -14, 16); ctx.closePath(); fs(ctx, c, 3.5);
      rr(ctx, -6, -72, 12, 13, 2); fs(ctx, '#b8323a', 3);
      ctx.beginPath(); ctx.rect(-14, -22, 28, 26); fs(ctx, '#f4ecd8', 2.5);
      ctx.fillStyle = shade(c, -0.2); ctx.fillRect(-9, -15, 18, 3); ctx.fillRect(-6, -9, 12, 2); ctx.fillStyle = '#b8323a'; ctx.beginPath(); ctx.arc(0, -2, 2.6, 0, TAU); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.35)'; rr(ctx, -10, -36, 4, 12, 2); ctx.fill(); rr(ctx, -10, 7, 4, 10, 2); ctx.fill();
      return true;
    }
    case 'wineglass': {
      ctr(21);
      const glass = 'rgba(222,238,250,0.5)';
      ctx.beginPath(); ctx.ellipse(0, 20, 16, 4, 0, 0, TAU); fs(ctx, glass, 3);
      cord(ctx, () => { ctx.moveTo(0, 19); ctx.lineTo(0, -14); }, '#eaf4fb', 2.5);
      const bowl = () => { ctx.beginPath(); ctx.moveTo(-17, -58); ctx.bezierCurveTo(-19, -30, -10, -13, 0, -13); ctx.bezierCurveTo(10, -13, 19, -30, 17, -58); ctx.closePath(); };
      bowl(); ctx.fillStyle = glass; ctx.fill();
      const lvl = clamp(st.level ?? 0.55, 0, 1);
      if (lvl > 0.02) {
        ctx.save(); bowl(); ctx.clip();
        ctx.translate(0, -30); ctx.rotate(-(st.tilt || 0)); const y = 14 - 42 * lvl;
        ctx.fillStyle = c; ctx.fillRect(-60, y, 120, 90);
        ctx.fillStyle = shade(c, 0.3); ctx.fillRect(-60, y, 120, 2.5);
        ctx.restore();
      }
      bowl(); ctx.strokeStyle = OL; ctx.lineWidth = 3; ctx.stroke();
      ctx.beginPath(); ctx.ellipse(0, -58, 17, 3.5, 0, 0, TAU); ctx.lineWidth = 2.5; ctx.stroke();
      line(ctx, [[-11, -52], [-12.5, -38], [-7, -25]], 'rgba(255,255,255,0.8)', 2.5);
      return true;
    }
    case 'plate': {
      ctr(3);
      ctx.beginPath(); ctx.ellipse(0, -8, 42, 11, 0, 0, TAU); fs(ctx, c, 3.5);
      ctx.beginPath(); ctx.ellipse(0, -9, 30, 7, 0, 0, TAU); ctx.strokeStyle = shade(c, -0.15); ctx.lineWidth = 2; ctx.stroke();
      const gone = Math.min(3, Math.floor(stage * 3.999));
      if (gone < 3) { ctx.beginPath(); ctx.ellipse(11, -15, 15, 8, -0.15, 0, TAU); fs(ctx, '#9c5530', 2.5); ctx.strokeStyle = '#6e3a1f'; ctx.lineWidth = 2; for (const x of [4, 10, 16]) { ctx.beginPath(); ctx.moveTo(x - 3, -20); ctx.lineTo(x + 3, -11); ctx.stroke(); } }
      if (gone < 2) { ctx.beginPath(); ctx.moveTo(-28, -10); ctx.quadraticCurveTo(-27, -26, -14, -26); ctx.quadraticCurveTo(-1, -26, -2, -10); ctx.closePath(); fs(ctx, '#f6e6a8', 2.5); ctx.fillStyle = '#f2c230'; ctx.beginPath(); ctx.ellipse(-15, -24, 4, 2, 0, 0, TAU); ctx.fill(); }
      if (gone < 1) for (const [x, y] of [[-6, -5], [0, -3], [6, -5], [-2, -8], [12, -4]]) { ctx.beginPath(); ctx.arc(x, y, 3, 0, TAU); fs(ctx, '#5cb85c', 1.5); }
      if (gone === 3) { ctx.fillStyle = 'rgba(120,80,40,0.5)'; for (const [x, y] of [[-8, -9], [5, -7], [12, -11]]) { ctx.beginPath(); ctx.arc(x, y, 1.6, 0, TAU); ctx.fill(); } }
      return true;
    }
    case 'bread': {
      ctr(2); ctx.translate(0, -16);
      const k = 1 - stage * 0.8, xr = -36 + 72 * k;
      const loaf = () => rr(ctx, -36, -18, 72, 34, 16);
      ctx.save(); ctx.beginPath(); ctx.rect(-42, -30, xr + 42 + (stage > 0 ? 0 : 8), 60); ctx.clip();
      loaf(); fs(ctx, c, 3.5);
      ctx.save(); loaf(); ctx.clip(); ctx.fillStyle = shade(c, -0.18); ctx.fillRect(-40, 6, 80, 12); ctx.fillStyle = shade(c, 0.18); ctx.fillRect(-40, -18, 80, 6); ctx.restore();
      for (const x of [-20, -2, 16]) line(ctx, [[x - 5, -12], [x + 6, 0]], '#f6d79a', 4);
      ctx.restore();
      if (stage > 0) { ctx.beginPath(); ctx.ellipse(xr, -1, 5, 16.5, 0, 0, TAU); fs(ctx, '#f6e2b8', 3); ctx.fillStyle = 'rgba(160,110,50,0.35)'; for (const y of [-8, 0, 7]) { ctx.beginPath(); ctx.arc(xr, y, 1.2, 0, TAU); ctx.fill(); } }
      return true;
    }
    case 'pot': {
      ctr(38, 70);
      rr(ctx, -14, -4, 54, 9, 4); fs(ctx, '#2b2d38', 3);
      ctx.beginPath(); ctx.ellipse(70, -6, 34, 8, 0, 0, TAU); fs(ctx, '#3a2e2e', 3);
      ctx.fillStyle = '#e59a3a'; ctx.beginPath(); ctx.ellipse(70, -4, 30, 5.5, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.beginPath(); ctx.ellipse(62, -5, 8, 1.6, 0, 0, TAU); ctx.fill();
      if (st.stir) {
        const a = t * 5, bx = 70 + Math.cos(a) * 15, by = -3 + Math.sin(a) * 3;
        cord(ctx, () => { ctx.moveTo(bx, by); ctx.lineTo(bx + 10 + Math.cos(a) * 6, -64); }, '#c98a4b', 4);
      }
      ctx.beginPath(); ctx.moveTo(36, -6); ctx.lineTo(36, 26); ctx.quadraticCurveTo(36, 38, 48, 38); ctx.lineTo(92, 38); ctx.quadraticCurveTo(104, 38, 104, 26); ctx.lineTo(104, -6); ctx.ellipse(70, -6, 34, 8, 0, 0, Math.PI); ctx.closePath(); fs(ctx, c, 3.5);
      ctx.beginPath(); ctx.ellipse(70, -6, 34, 8, 0, 0.15, Math.PI - 0.15); ctx.strokeStyle = shade(c, 0.35); ctx.lineWidth = 3; ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.22)'; rr(ctx, 42, 6, 6, 26, 3); ctx.fill();
      rr(ctx, 100, 4, 12, 6, 3); fs(ctx, '#2b2d38', 2.5);
      ctx.strokeStyle = 'rgba(255,255,255,0.65)'; ctx.lineWidth = 3;
      for (const x of [58, 72, 86]) { const ph = frac(t * 0.6 + x * 0.013); ctx.globalAlpha = 1 - ph; ctx.beginPath(); ctx.moveTo(x, -14 - ph * 10); ctx.quadraticCurveTo(x + 7 * Math.sin(t * 3 + x), -28 - ph * 10, x, -42 - ph * 10); ctx.stroke(); }
      ctx.globalAlpha = 1;
      return true;
    }
    case 'pen': {
      rr(ctx, -4, -18, 8, 52, 3); fs(ctx, c, 3);
      rr(ctx, -4.5, -20, 9, 15, 3); fs(ctx, shade(c, -0.25), 2.5);
      ctx.fillStyle = '#d8dde3'; ctx.fillRect(3.5, -18, 2.5, 13);
      rr(ctx, -4, 28, 8, 6, 1); fs(ctx, '#3a3c44', 2.5);
      ctx.beginPath(); ctx.moveTo(-3.5, 34); ctx.lineTo(3.5, 34); ctx.lineTo(0.8, 45); ctx.lineTo(-0.8, 45); ctx.closePath(); fs(ctx, '#d8dde3', 2.5);
      ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.fillRect(-2.5, -2, 1.6, 28);
      return true;
    }
    case 'hammer': {
      rr(ctx, -5, -16, 10, 88, 4); fs(ctx, '#c08a52', 3);
      rr(ctx, -6.5, -17, 13, 30, 5); fs(ctx, '#3a3f4a', 3);
      ctx.beginPath(); ctx.moveTo(-8, 66); ctx.quadraticCurveTo(-24, 64, -34, 80); ctx.lineTo(-27, 83); ctx.quadraticCurveTo(-20, 74, -8, 80); ctx.closePath(); fs(ctx, c, 3);
      rr(ctx, -9, 62, 20, 24, 3); fs(ctx, c, 3);
      rr(ctx, 10, 64, 18, 20, 3); fs(ctx, shade(c, -0.08), 3);
      ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.fillRect(-6, 66, 14, 3);
      return true;
    }
    case 'broom': {
      cord(ctx, () => { ctx.moveTo(0, -46); ctx.lineTo(0, 110); }, c, 6);
      const bc = '#e2b850';
      ctx.beginPath(); ctx.moveTo(-11, 114); ctx.lineTo(11, 114); ctx.lineTo(30, 158); ctx.quadraticCurveTo(0, 166, -30, 158); ctx.closePath(); fs(ctx, bc, 3.5);
      ctx.strokeStyle = shade(bc, -0.28); ctx.lineWidth = 1.6; for (let x = -24; x <= 24; x += 6) { ctx.beginPath(); ctx.moveTo(x * 0.35, 120); ctx.lineTo(x, 158); ctx.stroke(); }
      rr(ctx, -12, 104, 24, 13, 3); fs(ctx, '#c0392b', 3);
      line(ctx, [[-12, 110.5], [12, 110.5]], 'rgba(38,34,46,0.4)', 1.5);
      return true;
    }
    case 'wateringcan': {
      ctr(66, 14);
      const own = st.pour && !st.tilt ? 0.55 : 0;
      if (own) ctx.rotate(own);
      ctx.beginPath(); ctx.moveTo(18, 44); ctx.lineTo(60, 2); ctx.lineTo(66, 9); ctx.lineTo(24, 58); ctx.closePath(); fs(ctx, c, 3);
      ctx.save(); ctx.translate(64, 4); ctx.rotate(-0.8); ctx.beginPath(); ctx.moveTo(-5, 6); ctx.lineTo(-9, -4); ctx.lineTo(9, -4); ctx.lineTo(5, 6); ctx.closePath(); fs(ctx, shade(c, -0.15), 3); ctx.restore();
      cord(ctx, () => { ctx.moveTo(-24, 18); ctx.bezierCurveTo(-26, -8, 12, -8, 12, 18); }, shade(c, -0.1), 5);
      rr(ctx, -32, 16, 56, 50, 8); fs(ctx, c, 3.5);
      ctx.fillStyle = shade(c, -0.15); ctx.fillRect(-30, 26, 52, 5); ctx.fillRect(-30, 54, 52, 5);
      ctx.fillStyle = 'rgba(255,255,255,0.25)'; rr(ctx, -26, 34, 6, 18, 3); ctx.fill();
      ctx.beginPath(); ctx.ellipse(-4, 17, 22, 4, 0, 0, TAU); fs(ctx, shade(c, -0.35), 2.5);
      if (st.pour) {
        ctx.save(); ctx.translate(68, 6); ctx.rotate(-((st.tilt || 0) + own));
        for (let i = 0; i < 12; i++) {
          const ph = frac(t * 1.8 + i * 0.083), x = ((i % 3) - 1) * 4 + ph * 14, y = 4 + ph * 110;
          ctx.fillStyle = `rgba(70,150,235,${0.95 - ph * 0.45})`; ctx.beginPath(); ctx.ellipse(x, y, 3, 5, -0.15, 0, TAU); ctx.fill();
        }
        ctx.restore();
      }
      return true;
    }
    case 'candle': {
      ctr(7);
      const fl = 1 + 0.12 * Math.sin(t * 13) + 0.08 * Math.sin(t * 7.7), sw = Math.sin(t * 9.3) * 1.5;
      glow(ctx, 0, -72, 95, '255,200,110', 0.32 + 0.06 * Math.sin(t * 11));
      ctx.beginPath(); ctx.arc(25, -1, 6, 0, TAU); ctx.strokeStyle = OL; ctx.lineWidth = 6; ctx.stroke(); ctx.strokeStyle = '#d9b44a'; ctx.lineWidth = 2.5; ctx.stroke();
      ctx.beginPath(); ctx.ellipse(0, 0, 22, 6, 0, 0, TAU); fs(ctx, '#d9b44a', 3);
      rr(ctx, -8, -58, 16, 58, 3); fs(ctx, c, 3);
      ctx.fillStyle = shade(c, -0.08); ctx.fillRect(3, -54, 3, 50);
      ctx.beginPath(); ctx.moveTo(-8, -56); ctx.lineTo(-2, -56); ctx.quadraticCurveTo(-1, -44, -4, -44); ctx.quadraticCurveTo(-7, -44, -8, -50); ctx.closePath(); ctx.fillStyle = shade(c, 0.4); ctx.fill();
      line(ctx, [[0, -58], [0, -64]], OL, 2);
      ctx.fillStyle = '#ffb33a'; ctx.beginPath(); ctx.moveTo(sw * 2, -64 - 22 * fl); ctx.quadraticCurveTo(8, -68, 0, -61); ctx.quadraticCurveTo(-8, -68, sw * 2, -64 - 22 * fl); ctx.fill();
      ctx.fillStyle = '#fff3b0'; ctx.beginPath(); ctx.moveTo(sw, -66 - 12 * fl); ctx.quadraticCurveTo(4, -66, 0, -62); ctx.quadraticCurveTo(-4, -66, sw, -66 - 12 * fl); ctx.fill();
      return true;
    }
    case 'ringbox': {
      ctr(-6); ctx.translate(0, -6);
      const satin = '#f4ecdc';
      if (st.open) { rr(ctx, -18, -50, 36, 28, 7); fs(ctx, c, 3.5); ctx.fillStyle = satin; rr(ctx, -14, -46, 28, 21, 5); ctx.fill(); }
      rr(ctx, -18, -22, 36, 22, 4); fs(ctx, c, 3.5);
      ctx.fillStyle = 'rgba(255,255,255,0.18)'; ctx.fillRect(-14, -18, 4, 14);
      if (st.open) {
        ctx.fillStyle = satin; rr(ctx, -14, -24, 28, 7, 3); ctx.fill(); ctx.strokeStyle = OL; ctx.lineWidth = 2; ctx.stroke();
        ctx.beginPath(); ctx.ellipse(0, -27, 7, 7.5, 0, 0, TAU); ctx.strokeStyle = OL; ctx.lineWidth = 5; ctx.stroke(); ctx.strokeStyle = '#f2c230'; ctx.lineWidth = 2.5; ctx.stroke();
        ctx.beginPath(); ctx.moveTo(-6, -36); ctx.lineTo(-3, -41); ctx.lineTo(3, -41); ctx.lineTo(6, -36); ctx.lineTo(0, -31); ctx.closePath(); fs(ctx, '#d6f1ff', 2);
        ctx.fillStyle = '#ffffff';
        [[13, -46], [-13, -40], [5, -52]].forEach(([x, y], k) => { const s = (Math.sin(t * 5 + k * 2.1) + 1) / 2; twinkle(ctx, x, y, 2 + 5 * s); });
      } else {
        rr(ctx, -19, -36, 38, 16, 8); fs(ctx, shade(c, 0.08), 3.5);
        line(ctx, [[-17, -21], [17, -21]], '#e3b341', 2);
        ctx.fillStyle = 'rgba(255,255,255,0.25)'; ctx.beginPath(); ctx.ellipse(-8, -31, 6, 2, 0, 0, TAU); ctx.fill();
      }
      return true;
    }
    case 'photo': {
      ctr(-4);
      rr(ctx, -32, -78, 64, 74, 3); fs(ctx, c, 3.5);
      ctx.strokeStyle = shade(c, 0.3); ctx.lineWidth = 2; ctx.beginPath(); ctx.roundRect(-28, -74, 56, 66, 2); ctx.stroke();
      ctx.save(); rr(ctx, -24, -70, 48, 58, 1); ctx.clip();
      ctx.fillStyle = '#a9dcf3'; ctx.fillRect(-24, -70, 48, 58);
      ctx.fillStyle = '#ffe066'; ctx.beginPath(); ctx.arc(13, -60, 5, 0, TAU); ctx.fill();
      ctx.fillStyle = '#6cbf5a'; ctx.beginPath(); ctx.ellipse(-6, -10, 40, 16, 0, 0, TAU); ctx.fill();
      for (const [x, h, col, skin] of [[-9, 0, '#e0403a', '#f1c7a3'], [7, 3, '#3a86d6', '#c68c62']]) {
        ctx.fillStyle = col; rr(ctx, x - 6, -38 + h, 12, 24, 5); ctx.fill();
        ctx.fillStyle = skin; ctx.beginPath(); ctx.arc(x, -44 + h, 6, 0, TAU); ctx.fill();
      }
      ctx.fillStyle = 'rgba(255,255,255,0.28)'; ctx.beginPath(); ctx.moveTo(-24, -40); ctx.lineTo(4, -70); ctx.lineTo(16, -70); ctx.lineTo(-24, -28); ctx.closePath(); ctx.fill();
      ctx.restore();
      ctx.strokeStyle = OL; ctx.lineWidth = 2; ctx.beginPath(); ctx.roundRect(-24, -70, 48, 58, 1); ctx.stroke();
      return true;
    }
    case 'toolbox': {
      ctr(72);
      for (const s of [-1, 1]) cord(ctx, () => { ctx.moveTo(s * 20, 2); ctx.lineTo(s * 24, 16); }, '#9aa0a8', 3);
      rr(ctx, -26, -5, 52, 10, 4); fs(ctx, '#34363f', 3);
      ctx.beginPath(); ctx.moveTo(-48, 28); ctx.lineTo(-43, 13); ctx.lineTo(43, 13); ctx.lineTo(48, 28); ctx.closePath(); fs(ctx, shade(c, 0.1), 3.5);
      rr(ctx, -50, 27, 100, 46, 4); fs(ctx, c, 3.5);
      ctx.fillStyle = shade(c, -0.2); ctx.fillRect(-46, 56, 92, 4);
      ctx.fillStyle = 'rgba(255,255,255,0.22)'; ctx.fillRect(-44, 32, 88, 3);
      for (const x of [-36, 26]) { rr(ctx, x, 22, 10, 12, 2); fs(ctx, '#c9ced6', 2.5); }
      return true;
    }
    case 'teddy': {
      ctr(9);
      const lt = shade(c, 0.45);
      for (const s of [-1, 1]) { ctx.beginPath(); ctx.ellipse(s * 11, 0, 9, 8, 0, 0, TAU); fs(ctx, c, 3); ctx.fillStyle = lt; ctx.beginPath(); ctx.ellipse(s * 11, 1, 5, 4.5, 0, 0, TAU); ctx.fill(); }
      ctx.beginPath(); ctx.ellipse(0, -22, 18, 21, 0, 0, TAU); fs(ctx, c, 3.5);
      ctx.fillStyle = lt; ctx.beginPath(); ctx.ellipse(0, -18, 10, 12, 0, 0, TAU); ctx.fill();
      for (const s of [-1, 1]) { ctx.beginPath(); ctx.ellipse(s * 18, -24, 7, 12, -s * 0.5, 0, TAU); fs(ctx, c, 3); }
      for (const s of [-1, 1]) { ctx.beginPath(); ctx.arc(s * 13, -70, 7, 0, TAU); fs(ctx, c, 3); ctx.fillStyle = lt; ctx.beginPath(); ctx.arc(s * 13, -70, 3.5, 0, TAU); ctx.fill(); }
      ctx.beginPath(); ctx.arc(0, -56, 17, 0, TAU); fs(ctx, c, 3.5);
      ctx.beginPath(); ctx.ellipse(0, -50, 8, 6, 0, 0, TAU); fs(ctx, lt, 2);
      ctx.fillStyle = OL; ctx.beginPath(); ctx.ellipse(0, -53, 3.5, 2.5, 0, 0, TAU); ctx.fill();
      for (const s of [-1, 1]) { ctx.beginPath(); ctx.arc(s * 6.5, -60, 2.3, 0, TAU); ctx.fill(); }
      ctx.strokeStyle = OL; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(0, -50.5); ctx.lineTo(0, -48); ctx.arc(-2.5, -48, 2.5, 0, Math.PI * 0.9); ctx.moveTo(0, -48); ctx.arc(2.5, -48, 2.5, Math.PI, Math.PI * 0.1, true); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, -38); ctx.lineTo(-10, -44); ctx.lineTo(-10, -32); ctx.closePath(); ctx.moveTo(0, -38); ctx.lineTo(10, -44); ctx.lineTo(10, -32); ctx.closePath(); fs(ctx, '#d63c4a', 2);
      ctx.beginPath(); ctx.arc(0, -38, 2.8, 0, TAU); fs(ctx, '#d63c4a', 2);
      return true;
    }
    case 'map': {
      const land = '#9fcf7a', sea = '#8ccbe8', route = '#d63c4a';
      if (st.open) {
        ctr(14); ctx.translate(0, -32);
        const W = 76, H = 46, n = 4, pw = (2 * W) / n;
        const edge = (i) => (i % 2 ? -3 : 3);
        for (let i = 0; i < n; i++) {
          const x0 = -W + i * pw, x1 = x0 + pw;
          ctx.beginPath(); ctx.moveTo(x0, -H + edge(i)); ctx.lineTo(x1, -H + edge(i + 1)); ctx.lineTo(x1, H + edge(i + 1)); ctx.lineTo(x0, H + edge(i)); ctx.closePath();
          ctx.fillStyle = i % 2 ? shade(c, -0.07) : c; ctx.fill();
        }
        ctx.save(); ctx.beginPath(); ctx.rect(-W, -H - 3, 2 * W, 2 * H + 6); ctx.clip();
        ctx.fillStyle = sea; ctx.beginPath(); ctx.moveTo(-W, -H - 4); ctx.lineTo(-30, -H - 4); ctx.quadraticCurveTo(-40, -10, -56, 4); ctx.quadraticCurveTo(-66, 30, -W, 40); ctx.closePath(); ctx.fill();
        ctx.fillStyle = land; ctx.beginPath(); ctx.ellipse(18, -14, 30, 18, 0.3, 0, TAU); ctx.fill(); ctx.beginPath(); ctx.ellipse(-12, 24, 22, 12, -0.2, 0, TAU); ctx.fill();
        ctx.fillStyle = '#a88a5c'; for (const [x, y] of [[10, -18], [22, -24], [32, -12]]) { ctx.beginPath(); ctx.moveTo(x - 7, y + 6); ctx.lineTo(x, y - 6); ctx.lineTo(x + 7, y + 6); ctx.closePath(); ctx.fill(); }
        line(ctx, [[-20, -H], [-10, -20], [-24, 4], [-14, H]], '#5aa9d6', 3);
        ctx.restore();
        ctx.strokeStyle = route; ctx.lineWidth = 3; ctx.setLineDash([6, 5]); ctx.beginPath(); ctx.moveTo(-50, 30); ctx.bezierCurveTo(-30, 10, -10, 40, 10, 14); ctx.quadraticCurveTo(26, -4, 44, 12); ctx.stroke(); ctx.setLineDash([]);
        line(ctx, [[39, 7], [49, 17]], route, 4); line(ctx, [[49, 7], [39, 17]], route, 4);
        ctx.fillStyle = OL; star5(ctx, 58, -30, 8); ctx.fill(); ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(58, -30, 2, 0, TAU); ctx.fill();
        ctx.strokeStyle = OL; ctx.lineWidth = 3.5; ctx.beginPath();
        for (let i = 0; i <= n; i++) ctx.lineTo(-W + i * pw, -H + edge(i)); for (let i = n; i >= 0; i--) ctx.lineTo(-W + i * pw, H + edge(i)); ctx.closePath(); ctx.stroke();
        ctx.strokeStyle = 'rgba(38,34,46,0.3)'; ctx.lineWidth = 1.5; for (let i = 1; i < n; i++) { ctx.beginPath(); ctx.moveTo(-W + i * pw, -H + edge(i)); ctx.lineTo(-W + i * pw, H + edge(i)); ctx.stroke(); }
      } else {
        ctr(0);
        rr(ctx, -24, -64, 48, 64, 2); fs(ctx, c, 3.5);
        ctx.save(); rr(ctx, -24, -64, 48, 64, 2); ctx.clip();
        ctx.fillStyle = sea; ctx.fillRect(-24, -64, 14, 64);
        ctx.fillStyle = land; ctx.beginPath(); ctx.ellipse(8, -36, 14, 18, 0.3, 0, TAU); ctx.fill();
        ctx.fillStyle = shade(c, -0.1); ctx.fillRect(-8, -64, 16, 64); ctx.fillStyle = 'rgba(159,207,122,0.6)'; ctx.beginPath(); ctx.ellipse(8, -36, 14, 18, 0.3, 0, TAU); ctx.fill();
        ctx.restore();
        ctx.strokeStyle = route; ctx.lineWidth = 2.5; ctx.setLineDash([4, 4]); ctx.beginPath(); ctx.moveTo(-16, -12); ctx.quadraticCurveTo(0, -30, 12, -46); ctx.stroke(); ctx.setLineDash([]);
        line(ctx, [[-8, -64], [-8, 0]], 'rgba(38,34,46,0.35)', 1.5); line(ctx, [[8, -64], [8, 0]], 'rgba(38,34,46,0.35)', 1.5);
        rr(ctx, -24, -64, 48, 64, 2); ctx.strokeStyle = OL; ctx.lineWidth = 3.5; ctx.stroke();
      }
      return true;
    }
    case 'ticket': {
      ctr(0, 18); ctx.rotate(-0.12);
      const path = () => { ctx.beginPath(); ctx.moveTo(-10, -32); ctx.lineTo(48, -32); ctx.lineTo(48, -21); ctx.arc(48, -17, 4, -Math.PI / 2, Math.PI / 2, true); ctx.lineTo(48, -2); ctx.lineTo(-10, -2); ctx.lineTo(-10, -13); ctx.arc(-10, -17, 4, Math.PI / 2, -Math.PI / 2, true); ctx.closePath(); };
      path(); fs(ctx, c, 3);
      ctx.save(); path(); ctx.clip(); ctx.fillStyle = '#d63c4a'; ctx.fillRect(32, -34, 20, 34); ctx.restore();
      path(); ctx.strokeStyle = OL; ctx.lineWidth = 3; ctx.stroke();
      ctx.strokeStyle = OL; ctx.lineWidth = 1.5; ctx.setLineDash([3, 3]); ctx.beginPath(); ctx.moveTo(32, -30); ctx.lineTo(32, -4); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = 'rgba(38,34,46,0.7)'; ctx.fillRect(-2, -26, 28, 4); ctx.fillStyle = 'rgba(38,34,46,0.35)'; ctx.fillRect(-2, -18, 22, 2.5); ctx.fillRect(-2, -12, 26, 2.5);
      ctx.fillStyle = '#fff3c4'; star5(ctx, 40, -17, 5); ctx.fill();
      return true;
    }
    case 'headphones': {
      ctr(56);
      cord(ctx, () => ctx.arc(0, 30, 28, Math.PI, 0), c, 6);
      ctx.beginPath(); ctx.arc(0, 30, 28, Math.PI * 1.3, Math.PI * 1.7); ctx.strokeStyle = OL; ctx.lineWidth = 13; ctx.stroke(); ctx.strokeStyle = shade(c, 0.25); ctx.lineWidth = 8; ctx.stroke();
      for (const s of [-1, 1]) {
        ctx.beginPath(); ctx.ellipse(s * 25, 40, 6, 13, 0, 0, TAU); fs(ctx, '#55586a', 2.5);
        ctx.beginPath(); ctx.ellipse(s * 31, 40, 9, 16, 0, 0, TAU); fs(ctx, c, 3.5);
        ctx.fillStyle = '#e0403a'; ctx.beginPath(); ctx.arc(s * 33, 40, 4, 0, TAU); ctx.fill();
      }
      return true;
    }
    case 'clipboard': {
      ctr(-4);
      rr(ctx, -28, -82, 56, 78, 5); fs(ctx, c, 3.5);
      rr(ctx, -22, -72, 44, 62, 1); fs(ctx, '#fbfbf7', 2);
      for (let i = 0; i < 5; i++) {
        const y = -60 + i * 11;
        ctx.strokeStyle = OL; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.rect(-17, y - 3.5, 7, 7); ctx.stroke();
        ctx.fillStyle = 'rgba(38,34,46,0.3)'; ctx.fillRect(-6, y - 1, i % 2 ? 18 : 23, 2.5);
        if (i < 3) line(ctx, [[-16, y], [-13.5, y + 2.5], [-9, y - 5]], '#2e9e4f', 2);
      }
      rr(ctx, -13, -88, 26, 13, 3); fs(ctx, '#c9ced6', 3);
      ctx.fillStyle = OL; rr(ctx, -5, -85, 10, 3, 1.5); ctx.fill();
      return true;
    }
  }
  return false;
}
