// Procedural cartoon characters: appearance from a text description, and a vector rig drawn on canvas.
import { COLOR_WORDS, hashStr, rng, shade, mix, clamp, lerp } from '@story2cartoon/util';

const SKINS = ['#fbd9bf', '#f3c6a0', '#e6ad84', '#cf9165', '#a8704a', '#80522f'];
const HAIRS = ['#3b2a20', '#2a1f1b', '#6b4226', '#e8c66e', '#c4622d', '#1d1d24', '#8a5a33'];
const SHIRTS = ['#e8524a', '#3a86d6', '#43b05c', '#f2b632', '#9b59d0', '#ef7aa6', '#24b3a6', '#f0853a', '#5a6fd8'];
const PANTS = ['#2f4a7a', '#3b3b48', '#5a4632', '#24557a', '#4a3a6b', '#2b5a4a'];
const OUTLINE = '#26222e';

const SPECIES_MAP = {
  cat: 'cat', kitten: 'cat', kitty: 'cat', tiger: 'cat', lion: 'lion', dog: 'dog', puppy: 'dog', pup: 'dog', doggy: 'dog', wolf: 'dog',
  bear: 'bear', teddy: 'bear', panda: 'bear', monkey: 'bear', elephant: 'bear', pig: 'pig', piglet: 'pig', rabbit: 'rabbit', bunny: 'rabbit', hare: 'rabbit',
  fox: 'fox', robot: 'robot', android: 'robot', bot: 'robot', mouse: 'mouse', owl: 'bird', bird: 'bird', duck: 'bird', penguin: 'bird',
  frog: 'frog', alien: 'alien', monster: 'monster', dragon: 'monster', squirrel: 'fox', cow: 'bear', sheep: 'bear', horse: 'dog', human: 'human',
};
const FUR = {
  cat: ['#f0a04b', '#8d8f99', '#3a3a42', '#f3e9dc', '#c98b4e'], dog: ['#b5824e', '#e6c48f', '#6b4a32', '#f2efe6', '#8d8f99'], bear: ['#8a5a3b', '#6b4630', '#b98a5e'],
  rabbit: ['#f4f1ea', '#c9b39a', '#9a9aa3'], fox: ['#e8782f'], mouse: ['#a9a9b3', '#c9b8a6'], robot: ['#9fb4c7', '#b9c3cf', '#7fa6c9'], bird: ['#5aa6e6', '#f2c230', '#33343d'],
  frog: ['#6fbf4a'], alien: ['#8fd16a', '#7fd0c8'], monster: ['#7f63c9', '#4fb27a', '#e0703f'], pig: ['#f5a9b8'], lion: ['#e5a63c'],
};

const ALL_NOUNS = new Set(['hair', 'beard', 'curls', 'ponytail', 'braids', 'pigtails', 'skin', 'eyes', 'fur', 'coat', 'body', 'feathers', 'metal', 'shirt', 'dress', 'jacket', 'hoodie', 'sweater', 't-shirt', 'top', 'robe', 'gown', 'vest', 'overalls', 'cape', 'skirt', 'tutu', 'pants', 'jeans', 'trousers', 'shorts', 'shoes', 'boots', 'sneakers', 'hat', 'cap', 'crown', 'bow', 'ribbon', 'scarf', 'collar', 'glasses']);
function colorFor(desc, nouns) {
  const words = desc.toLowerCase().replace(/[^a-z\s-]/g, ' ').split(/\s+/);
  for (let i = 0; i < words.length; i++) {
    const c = COLOR_WORDS[words[i]];
    if (!c) continue;
    for (let j = i + 1; j < Math.min(words.length, i + 4); j++) {
      if (nouns.includes(words[j])) return c;
      if (COLOR_WORDS[words[j]] || ALL_NOUNS.has(words[j])) break; // the color belongs to another noun
    }
  }
  return null;
}
const firstColor = (desc) => { for (const w of desc.toLowerCase().split(/[^a-z-]+/)) if (COLOR_WORDS[w]) return COLOR_WORDS[w]; return null; };

/** Build a full appearance from name, description, gender and species. */
export function makeLook(ch) {
  const d = (ch.desc || '').toLowerCase();
  const r = rng(ch.name + '|' + d);
  const speciesWord = ch.species || 'human';
  const species = SPECIES_MAP[speciesWord] || 'human';
  const kid = /\b(little|kid|child|young|girl|boy|baby|small|tiny|puppy|kitten|bunny|piglet)\b/.test(d);
  const old = /\b(old|elderly|grandpa|grandma|grandmother|grandfather|granny|ancient|wizard)\b/.test(d);
  const tall = /\b(tall|giant|big|huge)\b/.test(d);
  const chubby = /\b(chubby|fat|round|plump|big|bear|huge|clumsy)\b/.test(d) || species === 'bear' || species === 'pig';
  const g = ch.gender || 'n';
  const L = {
    name: ch.name, species, speciesWord, gender: g, kid, old,
    scale: kid ? 0.82 : tall ? 1.1 : old ? 0.95 : 1,
    seed: hashStr(ch.name),
    headR: kid ? 66 : 60, bodyW: chubby ? 112 : 92, torsoLen: kid ? 82 : 96, thigh: kid ? 44 : 52, shin: kid ? 42 : 50,
    upperArm: kid ? 44 : 50, foreArm: kid ? 40 : 46, armW: 17, legW: 20,
    outline: OUTLINE,
  };
  if (old) L.hunch = 0.12;
  // ---------------- colors
  if (species === 'human' || species === 'alien') {
    L.skin = species === 'alien' ? (colorFor(d, ['skin']) || r.pick(FUR.alien)) : (colorFor(d, ['skin']) || (/\b(dark|brown)[- ]skin/.test(d) ? SKINS[4] : /pale|fair/.test(d) ? SKINS[0] : r.pick(SKINS)));
    L.hair = colorFor(d, ['hair', 'beard', 'curls', 'ponytail', 'braids', 'pigtails']) || (/\b(blonde?|golden-haired)\b/.test(d) ? COLOR_WORDS.blonde : /\bginger|redhead\b/.test(d) ? COLOR_WORDS.ginger : old ? '#dcdcdc' : r.pick(HAIRS));
    let style = g === 'f' ? r.pick(['long', 'ponytail', 'bob', 'bun', 'curly', 'long', 'pigtails']) : g === 'm' ? r.pick(['short', 'spiky', 'short', 'curly', 'swoop']) : r.pick(['short', 'bob', 'curly', 'swoop', 'ponytail']);
    for (const [k, re] of [['curly', /curl|afro|frizz/], ['long', /long hair|long [a-z]+ hair/], ['ponytail', /ponytail/], ['pigtails', /pigtail|braid/], ['bun', /\bbun\b/], ['spiky', /spik/], ['bald', /bald/], ['short', /short hair|short [a-z]+ hair|buzz/], ['bob', /\bbob\b/]]) if (re.test(d)) { style = k; break; }
    if (old && g === 'm' && !/hair/.test(d)) style = 'bald';
    if (species === 'alien') style = 'none';
    L.hairStyle = style;
  } else {
    L.fur = colorFor(d, ['fur', 'coat', 'body', 'feathers', 'skin', 'metal']) || (species === 'robot' ? firstColor(d) : null) || firstColor(d.replace(/\b\w+ (shirt|dress|hat|scarf|bow|collar|eyes|cape|robe|jacket)\b/g, '')) || r.pick(FUR[species] || FUR.bear);
    if (speciesWord === 'panda') { L.fur = '#f4f4f0'; L.patch = '#2b2b33'; }
    if (speciesWord === 'tiger') L.stripes = '#3a2a1e';
    L.skin = L.fur;
    L.belly = species === 'robot' ? shade(L.fur, 0.25) : species === 'frog' ? '#d8eea0' : mix(L.fur, '#fff8ec', 0.6);
    L.hairStyle = species === 'lion' ? 'mane' : 'none';
    L.hair = species === 'lion' ? shade(L.fur, -0.35) : L.fur;
  }
  // ---------------- clothes
  const dress = /\b(dress|gown|skirt|robe|tutu)\b/.test(d) || (species === 'human' && g === 'f' && !/\b(shirt|pants|jeans|trousers|overalls|jacket|hoodie)\b/.test(d) && r() < 0.5);
  const animalNaked = species !== 'human' && species !== 'alien' && !/\b(shirt|dress|jacket|hoodie|sweater|overalls|coat|vest|robe|cape)\b/.test(d);
  L.clothed = !animalNaked;
  L.dress = dress && !animalNaked;
  L.robe = /\brobe|gown|cloak\b/.test(d);
  L.shirt = colorFor(d, ['shirt', 'dress', 'jacket', 'hoodie', 'sweater', 't-shirt', 'top', 'robe', 'gown', 'coat', 'vest', 'overalls', 'cape', 'skirt', 'tutu']) ||
    (species === 'human' ? firstColor(d.replace(/\b\w+ (hair|eyes|skin|hat|shoes|boots|beard)\b/g, '')) : null) || r.pick(SHIRTS);
  L.pants = colorFor(d, ['pants', 'jeans', 'trousers', 'shorts', 'skirt']) || r.pick(PANTS);
  L.shoes = colorFor(d, ['shoes', 'boots', 'sneakers']) || shade(r.pick(['#5a3a26', '#2b2b33', '#c0392b', '#f4f4f0']), 0);
  L.eyes = colorFor(d, ['eyes']) || null;
  // ---------------- accessories
  L.glasses = /\b(glasses|spectacles|professor|nerd|scientist|grandma|granny)\b/.test(d);
  L.beard = /\b(beard|bearded|wizard|santa|grandpa|pirate captain)\b/.test(d) && species === 'human';
  L.mustache = /\bmustache|moustache\b/.test(d) || (L.beard && r() < 0.7);
  L.hat = /\bwizard|witch\b/.test(d) ? (/\bwitch\b/.test(d) ? 'witch' : 'wizard') : /\b(king|queen|princess|prince|crown)\b/.test(d) ? 'crown' : /\bpirate\b/.test(d) ? 'pirate' : /\b(cap|baseball)\b/.test(d) ? 'cap' : /\btop hat|magician\b/.test(d) ? 'tophat' : /\bchef\b/.test(d) ? 'chef' : null;
  L.hatColor = colorFor(d, ['hat', 'cap', 'crown']) || (L.hat === 'wizard' ? (colorFor(d, ['robe']) || '#5b4bc4') : L.hat === 'witch' ? '#2b2b33' : L.hat === 'crown' ? '#f2c230' : L.hat === 'pirate' ? '#2b2b33' : L.hat === 'chef' ? '#f6f6f6' : shade(L.shirt, -0.1));
  L.bow = /\bbow|ribbon\b/.test(d) || (species !== 'human' && g === 'f' && r() < 0.5);
  L.bowColor = colorFor(d, ['bow', 'ribbon']) || '#f05d8c';
  L.scarf = /\bscarf\b/.test(d);
  L.cape = /\bcape|superhero|hero\b/.test(d);
  L.capeColor = colorFor(d, ['cape']) || '#d6333a';
  L.collar = species === 'dog' && !L.clothed;
  if (species === 'robot') { L.clothed = false; L.armW = 14; L.legW = 16; }
  if (species === 'bird') { L.legW = 10; L.thigh = 40; L.shin = 38; L.beak = speciesWord === 'owl' ? '#e5a63c' : '#f29b30'; }
  L.blushColor = species === 'robot' ? '#59d7ff' : '#ff7f94';
  L.height = (L.thigh + L.shin + L.torsoLen + L.headR * 2) * L.scale;
  return L;
}

// ------------------------------------------------------------------ drawing helpers
function limb(ctx, pts, w, color, ol, olc) {
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.strokeStyle = olc; ctx.lineWidth = w + ol * 2; ctx.stroke();
  ctx.strokeStyle = color; ctx.lineWidth = w; ctx.stroke();
}
function seg(ctx, a, b, w, color) { ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.strokeStyle = color; ctx.lineWidth = w; ctx.stroke(); }
function circle(ctx, x, y, r, fill, ol, olc) { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); if (ol) { ctx.lineWidth = ol * 2; ctx.strokeStyle = olc; ctx.stroke(); } ctx.fillStyle = fill; ctx.fill(); }
function fillStroke(ctx, fill, ol, olc) { ctx.lineJoin = 'round'; if (ol) { ctx.lineWidth = ol; ctx.strokeStyle = olc; ctx.stroke(); } ctx.fillStyle = fill; ctx.fill(); }

/** Two-bone IK with the knee bending toward +x. */
function ik(hx, hy, fx, fy, a, b) {
  let dx = fx - hx, dy = fy - hy;
  let d = Math.hypot(dx, dy);
  const maxD = a + b - 0.5;
  if (d > maxD) { fx = hx + (dx / d) * maxD; fy = hy + (dy / d) * maxD; dx = fx - hx; dy = fy - hy; d = maxD; }
  d = Math.max(d, Math.abs(a - b) + 1);
  const th = Math.atan2(dy, dx);
  const al = Math.acos(clamp((a * a + d * d - b * b) / (2 * a * d), -1, 1));
  const k1 = [hx + a * Math.cos(th - al), hy + a * Math.sin(th - al)];
  const k2 = [hx + a * Math.cos(th + al), hy + a * Math.sin(th + al)];
  return { knee: k1[0] > k2[0] ? k1 : k2, foot: [fx, fy] };
}

// ------------------------------------------------------------------ the rig
/**
 * Draw a character. ctx must be at the character's ground point. `P` is a pose (see animate.js),
 * `facing` in [-1, 1]. Units are world units (1080 tall screen).
 */
export function rig(L, P) {
  const S = L.scale, W = L.bodyW * S, R = L.headR * S;
  const thigh = L.thigh * S, shin = L.shin * S, torso = L.torsoLen * S;
  const a = P.spine + (L.hunch || 0);
  const hipH = (thigh + shin) * 0.985 + L.legW * S * 0.3 - P.crouch * S;
  const hip = [P.hipX * S, -hipH];
  const up = [Math.sin(a), -Math.cos(a)], rt = [Math.cos(a), Math.sin(a)];
  const at = (base, u, r) => [base[0] + up[0] * u + rt[0] * r, base[1] + up[1] * u + rt[1] * r];
  const neck = at(hip, torso, 0);
  const shN = at(hip, torso * 0.84, W * 0.36), shF = at(hip, torso * 0.84, -W * 0.36);
  const hipN = [hip[0] + W * 0.2, hip[1] + 4], hipF = [hip[0] - W * 0.2, hip[1] + 4];
  const legN = ik(hipN[0], hipN[1], W * 0.22 + P.fNx * S, P.fNy * S - (L.legW * S) * 0.3, thigh, shin);
  const legF = ik(hipF[0], hipF[1], -W * 0.18 + P.fFx * S, P.fFy * S - (L.legW * S) * 0.3, thigh, shin);
  const ua = L.upperArm * S, fa = L.foreArm * S;
  const armPts = (sh, s1, s2, sign) => {
    const p1 = a * 0.6 + sign * s1, p2 = p1 + sign * s2;
    const e = [sh[0] + Math.sin(p1) * ua, sh[1] + Math.cos(p1) * ua];
    return [sh, e, [e[0] + Math.sin(p2) * fa, e[1] + Math.cos(p2) * fa]];
  };
  const armN = armPts(shN, P.shN, P.elN, 1), armF = armPts(shF, P.shF, P.elF, -1);
  const headAng = a + P.headTilt;
  const hc = [neck[0] + Math.sin(headAng) * R * 0.86, neck[1] - Math.cos(headAng) * R * 0.86 + P.headY * S];
  const torsoMid = at(hip, torso * 0.3, W * 0.18);
  return { a, hip, neck, shN, shF, hipN, hipF, legN, legF, armN, armF, headAng, hc, torsoMid, up, rt };
}

/** World position of a local rig point, for a character standing at ground point (x, groundY). */
export function toWorld(P, facing, x, groundY, pt) {
  const fs = Math.sign(facing || 1) * Math.max(0.22, Math.abs(facing));
  const lx = pt[0] * P.sx, ly = pt[1] * P.sy;
  const c = Math.cos(P.rot), s = Math.sin(P.rot);
  const rx = lx * c - ly * s, ry = lx * s + ly * c + P.y;
  return [x + P.x + rx * fs, groundY + ry];
}
/** Hands, mouth and head in world space. */
export function bodyPoints(L, P, facing, x, groundY) {
  const J = rig(L, P), R = L.headR * L.scale;
  const w = (pt) => toWorld(P, facing, x, groundY, pt);
  const mouth = [J.hc[0] + R * 0.2, J.hc[1] + R * 0.42];
  return { handN: w(J.armN[2]), handF: w(J.armF[2]), elbowN: w(J.armN[1]), head: w(J.hc), mouth: w(mouth), hip: w(J.hip), footN: w(J.legN.foot), both: w([(J.armN[2][0] + J.armF[2][0]) / 2, (J.armN[2][1] + J.armF[2][1]) / 2]) };
}

/** Held items, drawn in the character's local space between the far arm and the near arm. */
function drawItems(ctx, items, J, t) {
  for (const it of items) {
    let p = J.armN[2], dir = 0;
    if (it.grip === 'both') p = [(J.armN[2][0] + J.armF[2][0]) / 2, (J.armN[2][1] + J.armF[2][1]) / 2 + 6];
    else if (it.grip === 'torso') p = J.torsoMid;
    else if (it.grip === 'F') p = J.armF[2];
    const arm = it.grip === 'F' ? J.armF : J.armN;
    const v = [arm[2][0] - arm[1][0], arm[2][1] - arm[1][1]];
    dir = Math.atan2(v[1], v[0]) - Math.PI / 2;
    ctx.save(); ctx.translate(p[0], p[1]);
    if (it.drawFn) it.drawFn(ctx, { ...it.st, dir, t });
    ctx.restore();
  }
}

export function drawCharacter(ctx, L, P, facing, t, items = []) {
  const S = L.scale, OL = 4.2;
  const W = L.bodyW * S, R = L.headR * S;
  const thigh = L.thigh * S, shin = L.shin * S, torso = L.torsoLen * S;
  const furry = L.species !== 'human' && L.species !== 'alien';
  const body = furry ? L.fur : L.skin;
  const air = Math.max(0, -P.y);

  // ground shadow
  ctx.save();
  const sh = 1 / (1 + air / 160);
  ctx.fillStyle = `rgba(20,16,40,${0.2 * sh})`;
  ctx.beginPath(); ctx.ellipse(P.x, 2, W * 0.75 * sh + 10, 11 * S * sh, 0, 0, Math.PI * 2); ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.translate(P.x, 0);
  const fs = Math.sign(facing || 1) * Math.max(0.22, Math.abs(facing));
  ctx.scale(fs, 1);
  ctx.translate(0, P.y);
  ctx.rotate(P.rot);
  ctx.scale(P.sx, P.sy);

  const J = rig(L, P);
  const { a, hip, neck, shN, shF, hipN, hipF, legN, legF, armN, armF, headAng, hc } = J;
  const dark = (c) => shade(c, -0.16);
  const aw = L.armW * S, lw = L.legW * S;
  const sleeve = L.clothed ? (L.robe ? L.shirt : L.shirt) : body;
  const handC = L.species === 'robot' ? shade(L.fur, -0.2) : body;

  // ---- cape (behind everything)
  if (L.cape) {
    const sway = P.sec * 0.6;
    ctx.beginPath();
    ctx.moveTo(shF[0] - 4, shF[1]); ctx.lineTo(shN[0] + 4, shN[1]);
    ctx.quadraticCurveTo(hip[0] + 10, hip[1] + 20, hip[0] - W * 0.4 - sway * 40, hip[1] + thigh * 1.3);
    ctx.quadraticCurveTo(hip[0] - W * 0.9 - sway * 50, hip[1] + thigh * 0.4, shF[0] - 4, shF[1]);
    fillStroke(ctx, dark(L.capeColor), OL, L.outline);
  }
  // ---- tail
  if (furry && L.species !== 'robot' && L.species !== 'bird' && L.species !== 'frog') drawTail(ctx, L, hip, W, S, P, t, OL);
  // ---- far arm
  drawArm(ctx, armF, aw, dark(sleeve), dark(handC), L, OL, P.handF);
  // ---- far leg then near leg
  drawLeg(ctx, hipF, legF, lw, L, dark, OL, true);
  drawLeg(ctx, hipN, legN, lw, L, dark, OL, false);
  // ---- torso
  ctx.save();
  ctx.translate(hip[0], hip[1]); ctx.rotate(a);
  const bw = W * 0.5, sw = W * 0.4, h = torso, rr = 16 * S;
  ctx.beginPath();
  if (L.species === 'robot') { ctx.roundRect(-bw, -h, bw * 2, h + 12, 14 * S); }
  else {
    ctx.moveTo(-sw, -h + rr); ctx.quadraticCurveTo(-sw, -h, -sw + rr, -h); ctx.lineTo(sw - rr, -h); ctx.quadraticCurveTo(sw, -h, sw, -h + rr);
    ctx.bezierCurveTo(sw * 1.15, -h * 0.45, bw * 1.1, -h * 0.12, bw, 8); ctx.quadraticCurveTo(0, 22 * S, -bw, 8);
    ctx.bezierCurveTo(-bw * 1.1, -h * 0.12, -sw * 1.15, -h * 0.45, -sw, -h + rr); ctx.closePath();
  }
  const torsoC = L.clothed ? L.shirt : body;
  fillStroke(ctx, torsoC, OL * 2, L.outline);
  ctx.save(); ctx.clip();
  ctx.fillStyle = 'rgba(30,20,60,0.13)'; ctx.beginPath(); ctx.ellipse(-bw * 1.05, -h * 0.4, bw * 0.55, h, 0, 0, Math.PI * 2); ctx.fill();
  if (!L.clothed && L.species !== 'robot') { ctx.fillStyle = L.belly; ctx.beginPath(); ctx.ellipse(W * 0.06, -h * 0.38, bw * 0.62, h * 0.48, 0, 0, Math.PI * 2); ctx.fill(); }
  if (L.patch) { ctx.fillStyle = L.patch; ctx.fillRect(-bw * 2, -h * 1.1, bw * 4, h * 0.45); }
  if (L.stripes) { ctx.strokeStyle = L.stripes; ctx.lineWidth = 6 * S; for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(-bw, -h * (0.2 + i * 0.25)); ctx.lineTo(-bw * 0.55, -h * (0.15 + i * 0.25)); ctx.stroke(); } }
  if (L.species === 'robot') {
    ctx.fillStyle = shade(L.fur, -0.3); ctx.beginPath(); ctx.roundRect(-bw * 0.5, -h * 0.72, bw * 1.1, h * 0.42, 8 * S); ctx.fill();
    const blink = (Math.sin(t * 5 + L.seed) > 0) ? '#ff5d5d' : '#5dff8a';
    circle(ctx, -bw * 0.22, -h * 0.52, 6 * S, blink); circle(ctx, bw * 0.08, -h * 0.52, 6 * S, '#ffd24a'); circle(ctx, bw * 0.36, -h * 0.52, 6 * S, '#59d7ff');
  }
  if (L.clothed && !L.dress && !L.robe) { // belt / pants top
    ctx.fillStyle = L.pants; ctx.fillRect(-bw * 1.3, -2, bw * 2.6, 30 * S);
  }
  if (L.robe) { ctx.strokeStyle = shade(L.shirt, -0.3); ctx.lineWidth = 3 * S; ctx.beginPath(); ctx.moveTo(W * 0.08, -h); ctx.lineTo(W * 0.08, 10); ctx.stroke(); }
  ctx.restore();
  if (L.collar) { ctx.strokeStyle = '#d6333a'; ctx.lineWidth = 9 * S; ctx.beginPath(); ctx.moveTo(-sw * 0.85, -h + 6 * S); ctx.quadraticCurveTo(0, -h + 18 * S, sw * 0.85, -h + 6 * S); ctx.stroke(); circle(ctx, W * 0.08, -h + 16 * S, 6 * S, '#f2c230', 2, L.outline); }
  if (L.scarf) { ctx.strokeStyle = L.bowColor === '#f05d8c' ? '#e0403a' : L.bowColor; ctx.lineWidth = 16 * S; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(-sw * 0.8, -h + 4); ctx.quadraticCurveTo(0, -h + 18 * S, sw * 0.8, -h + 4); ctx.stroke(); ctx.beginPath(); ctx.moveTo(sw * 0.4, -h + 12 * S); ctx.lineTo(sw * 0.55 - P.sec * 20, -h * 0.55); ctx.stroke(); }
  ctx.restore();
  // ---- skirt / robe
  if (L.dress || L.robe) {
    ctx.save(); ctx.translate(hip[0], hip[1]); ctx.rotate(a * 0.5);
    const len = L.robe ? (thigh + shin) * 0.92 : thigh * 1.15, flare = L.robe ? 1.25 : 1.55, sway = P.sec * 12;
    ctx.beginPath(); ctx.moveTo(-bw * 0.98, -h * 0.28); ctx.lineTo(bw * 0.98, -h * 0.28);
    ctx.lineTo(bw * flare + sway, len);
    for (let i = 0; i <= 6; i++) { const x = lerp(bw * flare, -bw * flare, i / 6) + sway; ctx.quadraticCurveTo(x + bw * flare / 6, len + 10 * S, x, len); }
    ctx.closePath();
    fillStroke(ctx, L.shirt, OL * 2, L.outline);
    ctx.restore();
  }
  // ---- head
  ctx.save();
  ctx.translate(hc[0], hc[1]); ctx.rotate(headAng);
  drawHead(ctx, L, P, R, S, t, OL);
  ctx.restore();
  // ---- held items, then the near arm so the hand wraps around them
  if (items.length) drawItems(ctx, items, J, t);
  drawArm(ctx, armN, aw, sleeve, handC, L, OL, P.handN);
  ctx.restore();
}

function drawLeg(ctx, hipP, leg, lw, L, dark, OL, far) {
  const pantsC = L.clothed && !L.dress && !L.robe ? L.pants : (L.species === 'human' || L.species === 'alien' ? L.skin : L.fur);
  const c = far ? dark(pantsC) : pantsC;
  if (L.species === 'robot') {
    limb(ctx, [hipP, leg.knee, leg.foot], lw * 0.7, far ? dark(shade(L.fur, -0.1)) : shade(L.fur, -0.1), OL, L.outline);
    circle(ctx, leg.knee[0], leg.knee[1], lw * 0.55, far ? dark(L.fur) : L.fur, OL * 0.8, L.outline);
  } else limb(ctx, [hipP, leg.knee, leg.foot], lw, c, OL, L.outline);
  // foot / shoe
  const [fx, fy] = leg.foot, S = L.scale;
  const fc = L.species === 'human' || L.species === 'alien' ? (far ? dark(L.shoes) : L.shoes) : L.species === 'bird' ? L.beak : L.species === 'robot' ? shade(L.fur, -0.35) : (far ? dark(L.fur) : L.fur);
  ctx.beginPath();
  ctx.ellipse(fx + 9 * S, fy + lw * 0.22, lw * 0.95, lw * 0.55, 0, 0, Math.PI * 2);
  fillStroke(ctx, fc, OL * 2, L.outline);
}

function drawArm(ctx, pts, w, color, handC, L, OL, fist) {
  const [s, e, h] = pts;
  if (L.species === 'robot') {
    limb(ctx, pts, w * 0.75, color, OL, L.outline);
    circle(ctx, e[0], e[1], w * 0.55, shade(L.fur, 0.1), OL * 0.8, L.outline);
  } else if (L.clothed && L.species !== 'robot') {
    limb(ctx, [s, e, h], w, handC, OL, L.outline);
    // sleeve over upper arm and a bit past the elbow
    const m = [e[0] + (h[0] - e[0]) * (L.robe ? 0.55 : 0.12), e[1] + (h[1] - e[1]) * (L.robe ? 0.55 : 0.12)];
    limb(ctx, [s, e, m], w * (L.robe ? 1.35 : 1.12), color, OL, L.outline);
  } else limb(ctx, pts, w, color, OL, L.outline);
  const hr = w * (L.species === 'robot' ? 0.75 : 0.72) * (fist ? 0.9 : 1);
  if (L.species === 'bird') return;
  circle(ctx, h[0], h[1], hr, handC, OL, L.outline);
}

function drawTail(ctx, L, hip, W, S, P, t, OL) {
  const sway = Math.sin(t * 3.1 + L.seed) * 0.35 + P.sec * 0.8;
  const base = [hip[0] - W * 0.42, hip[1] - 8 * S];
  ctx.save(); ctx.translate(base[0], base[1]);
  const sp = L.species;
  if (sp === 'rabbit' || sp === 'bear' || sp === 'pig') {
    if (sp === 'pig') { ctx.strokeStyle = L.outline; ctx.lineWidth = 4 * S; ctx.beginPath(); ctx.arc(-10 * S, -4 * S, 8 * S, 0, Math.PI * 1.6); ctx.stroke(); }
    else circle(ctx, -6 * S, 0, (sp === 'rabbit' ? 15 : 11) * S, sp === 'rabbit' ? '#ffffff' : L.fur, OL, L.outline);
    ctx.restore(); return;
  }
  const len = (sp === 'mouse' ? 110 : sp === 'fox' ? 80 : 70) * S;
  const tip = [-len * 0.75 + sway * 20, -len * 0.6 - sway * 25];
  const ctrl = [-len * 0.9, len * 0.1];
  const w = (sp === 'fox' ? 26 : sp === 'mouse' ? 6 : sp === 'lion' ? 9 : 14) * S;
  ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(ctrl[0], ctrl[1], tip[0], tip[1]);
  ctx.strokeStyle = L.outline; ctx.lineWidth = w + OL * 2; ctx.stroke();
  ctx.strokeStyle = L.fur; ctx.lineWidth = w; ctx.stroke();
  if (sp === 'fox') circle(ctx, tip[0], tip[1], w * 0.52, '#fff7ee');
  if (sp === 'lion') circle(ctx, tip[0], tip[1], 12 * S, L.hair, OL, L.outline);
  ctx.restore();
}

// ------------------------------------------------------------------ head & face
function drawHead(ctx, L, P, R, S, t, OL) {
  const sp = L.species;
  const furry = sp !== 'human' && sp !== 'alien';
  const skin = furry ? L.fur : L.skin;
  const fx = R * 0.16 * (1 - Math.abs(P.headTurn) * 0.2) + P.headTurn * R * 0.22; // 3/4 offset of features
  // --- behind-head layers
  if (L.hairStyle === 'mane') { ctx.beginPath(); for (let i = 0; i < 14; i++) { const an = (i / 14) * Math.PI * 2; ctx.moveTo(0, 0); ctx.arc(Math.cos(an) * R * 1.05, Math.sin(an) * R * 1.05, R * 0.42, 0, Math.PI * 2); } fillStroke(ctx, L.hair, OL * 2, L.outline); }
  drawHairBack(ctx, L, R, S, P, OL);
  drawEars(ctx, L, R, S, P, t, OL, true);
  if (sp === 'human' || sp === 'alien') { // human ears
    circle(ctx, -R * 0.96, R * 0.08, R * 0.2, shade(skin, -0.08), OL, L.outline);
  }
  // --- head shape
  ctx.beginPath();
  if (sp === 'robot') ctx.roundRect(-R * 1.02, -R * 0.95, R * 2.04, R * 1.85, R * 0.32);
  else if (sp === 'cat' || sp === 'lion') { ctx.ellipse(0, R * 0.04, R * 1.08, R * 0.92, 0, 0, Math.PI * 2); }
  else if (sp === 'frog') ctx.ellipse(0, R * 0.12, R * 1.12, R * 0.82, 0, 0, Math.PI * 2);
  else ctx.ellipse(0, 0, R, R * 0.97, 0, 0, Math.PI * 2);
  fillStroke(ctx, skin, OL * 2, L.outline);
  // cel shade
  ctx.save(); ctx.clip();
  ctx.fillStyle = 'rgba(40,20,70,0.12)'; ctx.beginPath(); ctx.arc(R * 0.55 + fx, -R * 0.15, R * 1.25, 0, Math.PI * 2); ctx.rect(R * 3, -R * 3, -R * 6, R * 6); ctx.fill('evenodd');
  if (L.patch) { ctx.fillStyle = L.patch; ctx.beginPath(); ctx.ellipse(fx - R * 0.33, -R * 0.02, R * 0.2, R * 0.27, 0.4, 0, Math.PI * 2); ctx.ellipse(fx + R * 0.33, -R * 0.02, R * 0.2, R * 0.27, -0.4, 0, Math.PI * 2); ctx.fill(); }
  if (L.stripes) { ctx.strokeStyle = L.stripes; ctx.lineWidth = 5 * S; for (const s of [-1, 1]) { ctx.beginPath(); ctx.moveTo(s * R, -R * 0.2); ctx.lineTo(s * R * 0.7, -R * 0.1); ctx.stroke(); } ctx.beginPath(); ctx.moveTo(fx, -R * 0.95); ctx.lineTo(fx, -R * 0.65); ctx.stroke(); }
  ctx.restore();
  drawEars(ctx, L, R, S, P, t, OL, false);
  // muzzle
  if (sp === 'dog' || sp === 'bear' || sp === 'fox' || sp === 'mouse' || sp === 'lion' || sp === 'cat' || sp === 'rabbit' || sp === 'pig') {
    const mw = sp === 'cat' || sp === 'rabbit' || sp === 'mouse' ? 0.36 : 0.44, mh = sp === 'cat' || sp === 'rabbit' ? 0.25 : 0.3;
    ctx.beginPath(); ctx.ellipse(fx + R * 0.04, R * 0.36, R * mw, R * mh, 0, 0, Math.PI * 2);
    fillStroke(ctx, sp === 'pig' ? shade(skin, -0.08) : L.belly, OL * 1.4, L.outline);
  }
  // blush
  if (P.blush > 0.02) {
    ctx.fillStyle = `rgba(255,110,140,${0.45 * P.blush})`;
    for (const s of [-1, 1]) { ctx.beginPath(); ctx.ellipse(fx + s * R * 0.56, R * 0.3, R * 0.17, R * 0.1, 0, 0, Math.PI * 2); ctx.fill(); }
  }
  if (P.anger > 0.02) { ctx.save(); ctx.globalAlpha = P.anger * 0.25; ctx.fillStyle = '#ff2a2a'; ctx.beginPath(); ctx.ellipse(0, 0, R, R * 0.97, 0, 0, Math.PI * 2); ctx.fill(); ctx.restore(); }
  // eyes
  const eyeY = sp === 'frog' ? -R * 0.62 : -R * 0.04;
  const sep = sp === 'robot' ? 0.38 : 0.34;
  drawEye(ctx, L, P, fx - R * sep, eyeY, R, 0.9, -1, t, OL);
  drawEye(ctx, L, P, fx + R * sep, eyeY, R, 1.04, 1, t, OL);
  // glasses
  if (L.glasses) {
    ctx.strokeStyle = L.outline; ctx.lineWidth = 4 * S;
    for (const s of [-1, 1]) { ctx.beginPath(); ctx.arc(fx + s * R * 0.34, eyeY, R * 0.26, 0, Math.PI * 2); ctx.stroke(); }
    ctx.beginPath(); ctx.moveTo(fx - R * 0.08, eyeY); ctx.lineTo(fx + R * 0.08, eyeY); ctx.stroke();
  }
  // nose
  if (sp === 'human') { ctx.strokeStyle = shade(skin, -0.35); ctx.lineWidth = 3.5 * S; ctx.lineCap = 'round'; ctx.beginPath(); ctx.arc(fx + R * 0.08, R * 0.16, R * 0.08, -0.3, 2.1); ctx.stroke(); }
  else if (sp === 'pig') { ctx.beginPath(); ctx.ellipse(fx + R * 0.05, R * 0.2, R * 0.22, R * 0.15, 0, 0, Math.PI * 2); fillStroke(ctx, shade(skin, 0.15), OL, L.outline); circle(ctx, fx - R * 0.03, R * 0.2, R * 0.04, L.outline); circle(ctx, fx + R * 0.13, R * 0.2, R * 0.04, L.outline); }
  else if (sp === 'bird') { ctx.beginPath(); ctx.moveTo(fx - R * 0.14, R * 0.16); ctx.quadraticCurveTo(fx + R * 0.4, R * 0.18, fx + R * 0.05, R * 0.5); ctx.closePath(); fillStroke(ctx, L.beak, OL * 1.4, L.outline); }
  else if (sp !== 'robot' && sp !== 'frog' && sp !== 'alien') {
    ctx.beginPath(); const nx = fx + R * 0.06, ny = R * 0.18, nw = sp === 'cat' || sp === 'rabbit' || sp === 'mouse' ? 0.09 : 0.14;
    ctx.moveTo(nx - R * nw, ny - R * 0.05); ctx.quadraticCurveTo(nx, ny - R * 0.1, nx + R * nw, ny - R * 0.05); ctx.quadraticCurveTo(nx + R * 0.02, ny + R * 0.12, nx, ny + R * 0.1); ctx.quadraticCurveTo(nx - R * 0.02, ny + R * 0.12, nx - R * nw, ny - R * 0.05);
    fillStroke(ctx, sp === 'cat' || sp === 'rabbit' || sp === 'mouse' ? '#f07a9a' : '#2b2b33', OL, L.outline);
    if (sp === 'cat' || sp === 'mouse' || sp === 'lion') { ctx.strokeStyle = L.outline; ctx.lineWidth = 2 * S; for (const s of [-1, 1]) for (const dy of [-0.04, 0.06]) { ctx.beginPath(); ctx.moveTo(nx + s * R * 0.22, ny + R * (0.1 + dy)); ctx.lineTo(nx + s * R * 0.62, ny + R * (0.05 + dy * 2)); ctx.stroke(); } }
  }
  // beard (before mouth so mouth shows)
  if (L.beard) {
    ctx.beginPath(); ctx.moveTo(-R * 0.88, R * 0.05); ctx.quadraticCurveTo(-R * 0.75, R * 0.9, fx - R * 0.05, R * 1.45 + P.mouth * R * 0.15);
    ctx.quadraticCurveTo(R * 0.85, R * 0.9, R * 0.9, R * 0.05); ctx.quadraticCurveTo(fx, R * 0.4, -R * 0.88, R * 0.05);
    fillStroke(ctx, L.hair, OL * 2, L.outline);
  }
  // mouth
  const my = sp === 'frog' ? R * 0.3 : furry && sp !== 'robot' && sp !== 'bird' ? R * 0.42 : R * 0.42;
  if (sp === 'robot') drawRobotMouth(ctx, L, P, fx, R * 0.48, R, S, OL);
  else drawMouth(ctx, L, P, fx + R * 0.03, my, R * (sp === 'frog' ? 0.75 : 0.36), S, OL);
  if (L.mustache) { ctx.beginPath(); ctx.ellipse(fx - R * 0.14, R * 0.31, R * 0.17, R * 0.08, 0.25, 0, Math.PI * 2); ctx.ellipse(fx + R * 0.18, R * 0.31, R * 0.17, R * 0.08, -0.25, 0, Math.PI * 2); fillStroke(ctx, L.hair, OL, L.outline); }
  // tears
  if (P.tears > 0.02) {
    ctx.fillStyle = `rgba(120,200,255,${0.9 * P.tears})`;
    for (const s of [-1, 1]) for (let k = 0; k < 2; k++) {
      const ph = ((t * 1.3 + k * 0.5 + (s > 0 ? 0.25 : 0)) % 1);
      const x = fx + s * R * 0.4, y = eyeY + R * 0.18 + ph * R * 0.75;
      ctx.beginPath(); ctx.moveTo(x, y - R * 0.1); ctx.quadraticCurveTo(x + R * 0.07, y + R * 0.02, x, y + R * 0.05); ctx.quadraticCurveTo(x - R * 0.07, y + R * 0.02, x, y - R * 0.1); ctx.fill();
    }
  }
  drawHairFront(ctx, L, R, S, P, OL, fx);
  drawHat(ctx, L, R, S, P, OL, fx);
  if (sp === 'robot') { // antenna
    ctx.strokeStyle = L.outline; ctx.lineWidth = 4 * S; ctx.beginPath(); ctx.moveTo(0, -R * 0.95); ctx.lineTo(P.sec * 8, -R * 1.35); ctx.stroke();
    circle(ctx, P.sec * 8, -R * 1.4, R * 0.12, (Math.sin(t * 6) > 0 || P.mouth > 0.2) ? '#ff5d5d' : '#ffb3b3', OL * 0.8, L.outline);
  }
  if (sp === 'alien') for (const s of [-1, 1]) { ctx.strokeStyle = L.outline; ctx.lineWidth = 4 * S; ctx.beginPath(); ctx.moveTo(s * R * 0.4, -R * 0.85); ctx.quadraticCurveTo(s * R * 0.6, -R * 1.3, s * R * 0.5 + P.sec * 6, -R * 1.45); ctx.stroke(); circle(ctx, s * R * 0.5 + P.sec * 6, -R * 1.5, R * 0.12, '#ffe066', OL * 0.8, L.outline); }
  if (sp === 'monster') for (const s of [-1, 1]) { ctx.beginPath(); ctx.moveTo(s * R * 0.35, -R * 0.82); ctx.quadraticCurveTo(s * R * 0.7, -R * 1.2, s * R * 0.62, -R * 1.45); ctx.quadraticCurveTo(s * R * 0.48, -R * 1.1, s * R * 0.12, -R * 0.92); fillStroke(ctx, '#f6ecd0', OL * 1.5, L.outline); }
}

function drawEars(ctx, L, R, S, P, t, OL, behind) {
  const sp = L.species, ec = L.fur, inner = '#f7a8bb', w = P.ear;
  if (behind) {
    if (sp === 'cat' || sp === 'fox' || sp === 'lion' && false) {
      for (const s of [-1, 1]) {
        ctx.beginPath(); ctx.moveTo(s * R * 0.2, -R * 0.8); ctx.lineTo(s * R * (0.78 + 0.05 * w), -R * (sp === 'fox' ? 1.42 : 1.28) + w * 6); ctx.lineTo(s * R * 0.92, -R * 0.38); ctx.closePath();
        fillStroke(ctx, ec, OL * 2, L.outline);
        ctx.beginPath(); ctx.moveTo(s * R * 0.38, -R * 0.75); ctx.lineTo(s * R * 0.76, -R * (sp === 'fox' ? 1.22 : 1.1) + w * 6); ctx.lineTo(s * R * 0.8, -R * 0.5); ctx.closePath();
        ctx.fillStyle = sp === 'fox' ? '#3a2a22' : inner; ctx.fill();
      }
    } else if (sp === 'bear' || sp === 'mouse' || sp === 'lion' || sp === 'pig') {
      const er = sp === 'mouse' ? 0.48 : sp === 'pig' ? 0.3 : 0.32;
      for (const s of [-1, 1]) {
        circle(ctx, s * R * 0.72, -R * 0.74, R * er, L.patch || ec, OL, L.outline);
        circle(ctx, s * R * 0.72, -R * 0.74, R * er * 0.55, sp === 'mouse' || sp === 'pig' ? inner : shade(ec, -0.15));
      }
    } else if (sp === 'rabbit') {
      for (const s of [-1, 1]) {
        ctx.save(); ctx.translate(s * R * 0.35, -R * 0.8); ctx.rotate(s * 0.15 + P.sec * 0.25 + Math.sin(t * 2.3 + s) * 0.05 - w * 0.2 * s);
        ctx.beginPath(); ctx.ellipse(0, -R * 0.6, R * 0.22, R * 0.68, 0, 0, Math.PI * 2); fillStroke(ctx, ec, OL * 2, L.outline);
        ctx.beginPath(); ctx.ellipse(0, -R * 0.6, R * 0.1, R * 0.5, 0, 0, Math.PI * 2); ctx.fillStyle = inner; ctx.fill(); ctx.restore();
      }
    }
  } else if (sp === 'dog') {
    for (const s of [-1, 1]) {
      ctx.save(); ctx.translate(s * R * 0.82, -R * 0.45); ctx.rotate(s * (0.25 + P.sec * 0.35 + w * 0.3));
      ctx.beginPath(); ctx.ellipse(0, R * 0.45, R * 0.26, R * 0.55, 0, 0, Math.PI * 2);
      fillStroke(ctx, shade(ec, -0.3), OL * 2, L.outline); ctx.restore();
    }
  }
}

function drawEye(ctx, L, P, x, y, R, size, side, t, OL) {
  const S = L.scale;
  const big = L.kid ? 1.12 : 1;
  const rx = R * 0.17 * size * big * (L.species === 'frog' ? 1.3 : 1), ryFull = R * 0.22 * size * big * (L.species === 'frog' ? 1.2 : 1);
  const open = clamp(P.eye, 0, 1.4);
  if (L.species === 'frog') { circle(ctx, x, y, rx * 1.35, L.fur, OL, L.outline); }
  if (P.eyesHappy > 0.5) {
    ctx.strokeStyle = L.outline; ctx.lineWidth = 4.5 * S; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(x - rx, y + ryFull * 0.2); ctx.quadraticCurveTo(x, y - ryFull * 1.1, x + rx, y + ryFull * 0.2); ctx.stroke();
    return;
  }
  const ry = ryFull * open;
  if (open < 0.14) {
    ctx.strokeStyle = L.outline; ctx.lineWidth = 4.5 * S; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(x - rx, y); ctx.quadraticCurveTo(x, y + ryFull * 0.35, x + rx, y); ctx.stroke();
  } else {
    ctx.save();
    ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    if (L.species === 'robot') { ctx.fillStyle = '#1b2a3a'; ctx.fill(); ctx.lineWidth = 3 * S; ctx.strokeStyle = L.outline; ctx.stroke(); }
    else fillStroke(ctx, '#ffffff', 3.5 * S, L.outline);
    ctx.clip();
    const pr = R * (L.species === 'robot' ? 0.12 : 0.115) * size * big * (P.pupil || 1);
    const px = x + P.lookX * rx * 0.45, py = y + P.lookY * ry * 0.4;
    if (L.species === 'robot') { ctx.shadowColor = '#59d7ff'; ctx.shadowBlur = 10; circle(ctx, px, py, pr, '#7fe7ff'); ctx.shadowBlur = 0; }
    else {
      if (L.eyes) circle(ctx, px, py, pr * 1.25, L.eyes);
      circle(ctx, px, py, pr * (L.eyes ? 0.7 : 1), '#1d1a24');
      circle(ctx, px + pr * 0.35, py - pr * 0.4, pr * 0.38, '#ffffff');
    }
    // eyelids for squint / sadness / anger
    const lid = P.squint;
    if (lid > 0.02 || P.brow !== 0) {
      const inner = side > 0 ? -1 : 1; // inner corner direction (toward nose)
      const angry = Math.max(0, -P.brow), sad = Math.max(0, P.brow);
      const yIn = y - ry + ry * 2 * (lid * 0.5 + angry * 0.45);
      const yOut = y - ry + ry * 2 * (lid * 0.5 + sad * 0.35);
      ctx.beginPath(); ctx.moveTo(x - rx * 1.4, y - ry * 1.5); ctx.lineTo(x + rx * 1.4, y - ry * 1.5);
      const xr = x + rx * 1.1, xl = x - rx * 1.1;
      const yr = inner > 0 ? yIn : yOut, yl = inner > 0 ? yOut : yIn;
      ctx.lineTo(xr, yr); ctx.lineTo(xl, yl); ctx.closePath();
      ctx.fillStyle = L.species === 'robot' ? shade(L.fur, -0.1) : (L.species === 'human' || L.species === 'alien' ? L.skin : L.fur);
      ctx.fill();
      ctx.strokeStyle = L.outline; ctx.lineWidth = 3.5 * S; ctx.beginPath(); ctx.moveTo(xl, yl); ctx.lineTo(xr, yr); ctx.stroke();
    }
    ctx.restore();
  }
  // brow
  if (L.species === 'robot' || L.species === 'bird' && false) return;
  const inner = side > 0 ? -1 : 1;
  const by = y - ryFull - R * 0.13 - P.browUp * R * 0.14;
  const tiltIn = -P.brow * R * 0.11; // brow<0 (angry): inner end down (positive y)
  const xi = x + inner * rx * 1.05, xo = x - inner * rx * 1.05;
  ctx.strokeStyle = (L.species === 'human' || L.species === 'alien') ? shade(L.hair === '#dcdcdc' ? '#9a9a9a' : L.hair, -0.25) : shade(L.fur, -0.45);
  ctx.lineWidth = R * 0.075; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(xo, by + R * 0.02); ctx.quadraticCurveTo(x, by - R * 0.05 + tiltIn * 0.3, xi, by - tiltIn); ctx.stroke();
}

function drawMouth(ctx, L, P, x, y, w, S, OL) {
  const open = clamp(P.mouth, 0, 1), smile = clamp(P.smile, -1, 1);
  const width = w * (0.55 + 0.45 * clamp(P.mouthW, 0, 1.3)) * (1 - open * 0.12);
  const lc = y - smile * w * 0.12, cx = x;
  if (open < 0.07) {
    ctx.strokeStyle = L.outline; ctx.lineWidth = 4.2 * S; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(cx - width / 2, lc); ctx.quadraticCurveTo(cx, y + smile * w * 0.42, cx + width / 2, lc); ctx.stroke();
    return;
  }
  const h = open * w * 0.85;
  const topY = y - h * 0.2 + Math.max(0, -smile) * h * 0.3, botY = y + h * 0.85 + smile * w * 0.12;
  ctx.beginPath();
  ctx.moveTo(cx - width / 2, lc);
  ctx.quadraticCurveTo(cx, topY - h * 0.1, cx + width / 2, lc);
  ctx.quadraticCurveTo(cx + width * 0.45, botY, cx, botY);
  ctx.quadraticCurveTo(cx - width * 0.45, botY, cx - width / 2, lc);
  ctx.closePath();
  fillStroke(ctx, '#5b1f2a', 4 * S, L.outline);
  ctx.save(); ctx.clip();
  if (smile > 0.1 && open > 0.25) { ctx.fillStyle = '#ffffff'; ctx.fillRect(cx - width, topY - h, width * 2, h * 0.38 + (lc - topY)); }
  ctx.fillStyle = '#f0768b'; ctx.beginPath(); ctx.ellipse(cx + width * 0.05, botY, width * 0.32, h * 0.38, 0, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

function drawRobotMouth(ctx, L, P, x, y, R, S, OL) {
  const w = R * 0.7, h = R * 0.2;
  ctx.beginPath(); ctx.roundRect(x - w / 2, y - h / 2, w, h, 6 * S); fillStroke(ctx, '#1b2a3a', 3 * S, L.outline);
  const n = 7;
  ctx.fillStyle = '#7fe7ff';
  for (let i = 0; i < n; i++) {
    const k = Math.sin((i / (n - 1)) * Math.PI);
    const bh = Math.max(0.12, P.mouth * (0.5 + 0.5 * k)) * h * 0.85 + (P.smile > 0.3 ? 0 : 0);
    const off = P.smile * (1 - k) * h * -0.25;
    ctx.fillRect(x - w / 2 + 6 * S + i * ((w - 12 * S) / n), y - bh / 2 + off, (w - 12 * S) / n - 3 * S, bh);
  }
}

function drawHairBack(ctx, L, R, S, P, OL) {
  const st = L.hairStyle, c = L.hair, sw = P.sec * R * 0.25;
  if (st === 'long') {
    ctx.beginPath(); ctx.moveTo(-R * 1.05, -R * 0.3);
    ctx.quadraticCurveTo(-R * 1.25, R * 1.0, -R * 0.95 + sw, R * 1.55); ctx.lineTo(R * 0.6 + sw, R * 1.5);
    ctx.quadraticCurveTo(R * 1.15, R * 0.8, R * 1.05, -R * 0.3); ctx.arc(0, -R * 0.1, R * 1.08, -0.1, Math.PI + 0.1, true);
    fillStroke(ctx, shade(c, -0.12), OL * 2, L.outline);
  } else if (st === 'curly') {
    ctx.beginPath();
    for (let i = 0; i < 11; i++) { const an = Math.PI * 0.9 + (i / 10) * Math.PI * 1.25; const rr = R * (1.02 + 0.04 * (i % 2)); ctx.moveTo(Math.cos(an) * rr + R * 0.33, Math.sin(an) * rr); ctx.arc(Math.cos(an) * rr, Math.sin(an) * rr, R * 0.33, 0, Math.PI * 2); }
    ctx.moveTo(-R * 0.6, R * 0.6); ctx.arc(-R * 0.95, R * 0.45, R * 0.32, 0, Math.PI * 2);
    fillStroke(ctx, shade(c, -0.08), OL * 2, L.outline);
  } else if (st === 'ponytail' || st === 'pigtails') {
    const tails = st === 'pigtails' ? [-1, 1] : [-1];
    for (const s of tails) {
      ctx.beginPath(); const bx = s * R * 0.95, by = -R * 0.35;
      ctx.moveTo(bx, by - R * 0.2);
      ctx.quadraticCurveTo(bx + s * R * 0.75 - sw, by + R * 0.2, bx + s * R * 0.4 - sw * 1.5, by + R * 1.25);
      ctx.quadraticCurveTo(bx + s * R * 0.1, by + R * 0.4, bx, by + R * 0.2); ctx.closePath();
      fillStroke(ctx, c, OL * 2, L.outline);
      circle(ctx, bx, by, R * 0.13, L.bowColor, OL * 0.8, L.outline);
    }
  } else if (st === 'bob') {
    ctx.beginPath(); ctx.moveTo(-R * 1.08, -R * 0.2); ctx.lineTo(-R * 1.1, R * 0.62); ctx.quadraticCurveTo(0, R * 0.8, R * 1.1, R * 0.62); ctx.lineTo(R * 1.08, -R * 0.2); ctx.arc(0, -R * 0.1, R * 1.09, -0.1, Math.PI + 0.1, true);
    fillStroke(ctx, shade(c, -0.12), OL * 2, L.outline);
  } else if (st === 'bun') {
    circle(ctx, -R * 0.15, -R * 1.02, R * 0.4, c, OL, L.outline);
  }
}

function drawHairFront(ctx, L, R, S, P, OL, fx) {
  const st = L.hairStyle, c = L.hair;
  if (st === 'none' || st === 'mane') return;
  ctx.beginPath();
  if (st === 'bald') {
    if (L.old) { for (const s of [-1, 1]) { ctx.moveTo(s * R * 0.98, -R * 0.1); ctx.ellipse(s * R * 0.9, -R * 0.12, R * 0.2, R * 0.3, 0, 0, Math.PI * 2); } fillStroke(ctx, c, OL * 1.5, L.outline); }
    return;
  }
  if (st === 'spiky') {
    ctx.moveTo(-R * 1.02, -R * 0.05);
    const n = 7;
    for (let i = 0; i <= n; i++) { const an = Math.PI + (i / n) * Math.PI; const r1 = R * 1.05, r2 = R * 1.42; const a2 = an + Math.PI / n / 2;
      ctx.lineTo(Math.cos(an) * r1, Math.sin(an) * r1 - R * 0.05); if (i < n) ctx.lineTo(Math.cos(a2) * r2 + R * 0.1, Math.sin(a2) * r2 - R * 0.05); }
    ctx.lineTo(R * 1.02, -R * 0.05);
    ctx.quadraticCurveTo(fx + R * 0.5, -R * 0.65, fx, -R * 0.45); ctx.quadraticCurveTo(fx - R * 0.5, -R * 0.65, -R * 1.02, -R * 0.05);
  } else {
    // cap
    ctx.moveTo(-R * 1.04, R * (st === 'long' || st === 'bob' ? 0.35 : 0.0));
    ctx.arc(0, -R * 0.02, R * 1.06, Math.PI * 0.98, Math.PI * 2.02);
    ctx.lineTo(R * 1.04, R * (st === 'long' || st === 'bob' ? 0.35 : 0.0));
    if (st === 'swoop') { ctx.quadraticCurveTo(R * 0.9, -R * 0.5, fx + R * 0.3, -R * 0.52); ctx.quadraticCurveTo(fx - R * 0.6, -R * 0.42, -R * 0.75, -R * 0.15); ctx.lineTo(-R * 1.04, 0); }
    else if (st === 'curly') { for (let i = 0; i <= 6; i++) { const x = lerp(R * 0.95, -R * 0.95, i / 6); ctx.quadraticCurveTo(x + R * 0.16, -R * 0.2, x, -R * 0.45 + (i % 2) * R * 0.08); } }
    else if (st === 'long' || st === 'bob') { ctx.quadraticCurveTo(R * 0.95, -R * 0.4, fx + R * 0.2, -R * 0.5); ctx.quadraticCurveTo(fx - R * 0.2, -R * 0.36, fx - R * 0.35, -R * 0.52); ctx.quadraticCurveTo(-R * 0.95, -R * 0.4, -R * 1.04, R * 0.35); }
    else { // short / ponytail / bun: fringe zigzag
      const n = 5; for (let i = 0; i <= n; i++) { const x = lerp(R * 0.98, -R * 0.98, i / n); const y = -R * (0.42 + (i % 2) * 0.12) + Math.abs(x - fx) * 0.12; ctx.lineTo(x + R * 0.05, y); }
    }
    ctx.closePath();
  }
  fillStroke(ctx, c, OL * 2, L.outline);
  // shine
  ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 5 * S; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.arc(0, -R * 0.05, R * 0.82, Math.PI * 1.25, Math.PI * 1.45); ctx.stroke();
  if (L.bow && st !== 'pigtails' && st !== 'ponytail') drawBow(ctx, R * 0.62, -R * 0.82, R * 0.3, L.bowColor, OL, L.outline);
}

function drawBow(ctx, x, y, s, color, OL, olc) {
  ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - s, y - s * 0.6); ctx.lineTo(x - s, y + s * 0.6); ctx.closePath();
  ctx.moveTo(x, y); ctx.lineTo(x + s, y - s * 0.6); ctx.lineTo(x + s, y + s * 0.6); ctx.closePath();
  fillStroke(ctx, color, OL * 1.5, olc); circle(ctx, x, y, s * 0.28, shade(color, -0.15), OL * 0.8, olc);
}

function drawHat(ctx, L, R, S, P, OL, fx) {
  const c = L.hatColor;
  if (!L.hat) { if (L.bow && L.hairStyle === 'none') drawBow(ctx, R * 0.45, -R * 0.88, R * 0.3, L.bowColor, OL, L.outline); return; }
  ctx.save();
  if (L.hat === 'wizard' || L.hat === 'witch') {
    const tip = [-R * 0.5 - P.sec * R * 0.4, -R * 2.7];
    ctx.beginPath(); ctx.moveTo(-R * 0.85, -R * 0.62); ctx.quadraticCurveTo(-R * 0.2, -R * 1.6, tip[0], tip[1]); ctx.quadraticCurveTo(R * 0.3, -R * 1.6, R * 0.85, -R * 0.62); ctx.closePath();
    fillStroke(ctx, c, OL * 2, L.outline);
    ctx.beginPath(); ctx.ellipse(0, -R * 0.62, R * (L.hat === 'witch' ? 1.5 : 1.25), R * 0.22, 0, 0, Math.PI * 2); fillStroke(ctx, shade(c, -0.12), OL * 2, L.outline);
    if (L.hat === 'wizard') { ctx.fillStyle = '#ffe066'; for (const [sx, sy] of [[-0.15, -1.2], [0.25, -0.9], [-0.35, -1.75]]) star(ctx, R * sx, R * sy, R * 0.12); }
  } else if (L.hat === 'crown') {
    ctx.beginPath(); ctx.moveTo(-R * 0.6, -R * 0.78); ctx.lineTo(-R * 0.7, -R * 1.35); ctx.lineTo(-R * 0.35, -R * 1.05); ctx.lineTo(0, -R * 1.45); ctx.lineTo(R * 0.35, -R * 1.05); ctx.lineTo(R * 0.7, -R * 1.35); ctx.lineTo(R * 0.6, -R * 0.78); ctx.closePath();
    fillStroke(ctx, c, OL * 1.5, L.outline); circle(ctx, 0, -R * 0.95, R * 0.09, '#e0403a', 2, L.outline);
  } else if (L.hat === 'cap') {
    ctx.beginPath(); ctx.arc(0, -R * 0.35, R * 0.95, Math.PI, 0); ctx.closePath(); fillStroke(ctx, c, OL * 2, L.outline);
    ctx.beginPath(); ctx.ellipse(R * 0.75, -R * 0.38, R * 0.6, R * 0.12, 0.05, 0, Math.PI * 2); fillStroke(ctx, shade(c, -0.15), OL * 2, L.outline);
  } else if (L.hat === 'tophat') {
    ctx.beginPath(); ctx.roundRect(-R * 0.6, -R * 1.9, R * 1.2, R * 1.2, 6); fillStroke(ctx, '#2b2b33', OL * 2, L.outline);
    ctx.beginPath(); ctx.ellipse(0, -R * 0.72, R * 1.0, R * 0.16, 0, 0, Math.PI * 2); fillStroke(ctx, '#2b2b33', OL * 2, L.outline);
    ctx.fillStyle = '#d6333a'; ctx.fillRect(-R * 0.6, -R * 1.0, R * 1.2, R * 0.16);
  } else if (L.hat === 'pirate') {
    ctx.beginPath(); ctx.moveTo(-R * 1.25, -R * 0.55); ctx.quadraticCurveTo(0, -R * 1.85, R * 1.25, -R * 0.55); ctx.quadraticCurveTo(0, -R * 0.85, -R * 1.25, -R * 0.55); fillStroke(ctx, c, OL * 2, L.outline);
    circle(ctx, 0, -R * 1.05, R * 0.14, '#f4f4f0', 2, L.outline);
  } else if (L.hat === 'chef') {
    ctx.beginPath(); ctx.arc(-R * 0.4, -R * 1.2, R * 0.42, 0, Math.PI * 2); ctx.arc(R * 0.1, -R * 1.4, R * 0.48, 0, Math.PI * 2); ctx.arc(R * 0.5, -R * 1.15, R * 0.4, 0, Math.PI * 2); fillStroke(ctx, c, OL * 2, L.outline);
    ctx.beginPath(); ctx.roundRect(-R * 0.75, -R * 1.05, R * 1.5, R * 0.45, 4); fillStroke(ctx, c, OL * 2, L.outline);
  }
  ctx.restore();
}

export function star(ctx, x, y, r) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5; const rr = i % 2 ? r * 0.45 : r; ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
  ctx.closePath(); ctx.fill();
}
