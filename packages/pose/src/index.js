// Computes a character's pose at any time t from its compiled tracks. Pure function of t, so
// preview, scrubbing and frame-by-frame export always agree.
import { clamp, lerp, smooth, easeInOut, easeOut, window01, noise1, TAU } from '@story2cartoon/util';

export const ACTION_DUR = {
  jump: 1.05, wave: 1.9, dance: 3.2, cheer: 1.9, clap: 1.7, hug: 2.2, point: 1.6, give: 1.7, cry: 2.8, laugh: 2.0, think: 2.4,
  search: 2.6, sleep: 3.2, sit: 3.4, fall: 2.2, spin: 1.3, nod: 0.9, headshake: 1.2, shrug: 1.3, bow: 1.6, tremble: 2.0, stomp: 1.6, yawn: 2.2, look: 0.5,
  kiss: 2.0, handshake: 1.8, kneel: 2.6, sigh: 1.6, checktime: 1.6, pace: 4.0,
};

const BASE = () => ({
  x: 0, y: 0, rot: 0, sx: 1, sy: 1, crouch: 0, hipX: 0, spine: 0, headTilt: 0, headY: 0, headTurn: 0,
  shN: 0.1, elN: 0.12, shF: 0.1, elF: 0.12, handN: 0, handF: 0,
  fNx: 0, fNy: 0, fFx: 0, fFy: 0,
  eye: 1, lookX: 0.2, lookY: 0, brow: 0, browUp: 0, mouth: 0, mouthW: 0.5, smile: 0.15, blush: 0, tears: 0, squint: 0, eyesHappy: 0, pupil: 1, anger: 0,
  sec: 0, ear: 0,
});

function setTo(P, A, w) { for (const k in A) P[k] = lerp(P[k], A[k], w); }
/** Pose-to-pose keyframes: keys = [[u, {fields}], ...] with u in 0..1, eased between keys. */
function keyPose(P, keys, u, w = 1) {
  let i = 0;
  while (i < keys.length - 2 && u > keys[i + 1][0]) i++;
  const [u0, A] = keys[i], [u1, B] = keys[i + 1];
  const e = easeInOut(clamp((u - u0) / Math.max(1e-4, u1 - u0)));
  const out = {};
  for (const k of new Set([...Object.keys(A), ...Object.keys(B)])) out[k] = lerp(k in A ? A[k] : P[k], k in B ? B[k] : P[k], e);
  setTo(P, out, w);
}
const HOLD_ONE = { shN: 0.35, elN: 1.05 };
const HOLD_BOTH = { shN: 0.75, elN: 0.95, shF: -0.75, elF: -0.95 };
function addTo(P, A, w) { for (const k in A) P[k] += A[k] * w; }

// ---------------------------------------------------------------- track lookups
export function posAt(tr, t) {
  const m = tr.moves;
  let x = m.length ? m[0].x0 : 0;
  // the latest move that has started wins (a scene's placement overrides anything left over)
  let last = -1;
  for (let i = 0; i < m.length; i++) { if (m[i].t0 > t) break; last = i; }
  for (let i = Math.max(0, last); i <= last; i++) {
    const mv = m[i];
    if (t >= mv.t1) { x = mv.x1; continue; }
    const u = (t - mv.t0) / (mv.t1 - mv.t0);
    // short acceleration / deceleration ramps keep velocity mostly constant
    const ramp = Math.min(0.25, 0.35 / Math.max(0.4, mv.t1 - mv.t0));
    const e = rampEase(u, ramp);
    return { x: lerp(mv.x0, mv.x1, e), move: mv, u };
  }
  return { x, move: null, u: 0 };
}
function rampEase(u, r) {
  // trapezoid velocity profile, normalized
  const v = 1 / (1 - r);
  if (u < r) return (v * u * u) / (2 * r);
  if (u > 1 - r) { const q = 1 - u; return 1 - (v * q * q) / (2 * r); }
  return (v * r) / 2 + v * (u - r);
}
export function facingAt(tr, t) {
  const f = tr.faces;
  let cur = f.length ? f[0].dir : 1, from = cur, t0 = -1;
  // only real changes of direction start a turn, and each turn starts from wherever the previous
  // one had got to, so a turn that is interrupted half way never snaps
  for (const k of f) {
    if (k.t > t) break;
    if (k.dir === cur) continue;
    const v = t0 < 0 || k.t - t0 >= TURN ? cur : lerp(from, cur, easeInOut((k.t - t0) / TURN));
    from = v; cur = k.dir; t0 = k.t;
  }
  if (t0 < 0) return cur;
  const p = (t - t0) / TURN;
  return p >= 1 ? cur : lerp(from, cur, easeInOut(p));
}
const TURN = 0.32;
/** 0..1..0 while a turn is in progress, used to add a weight dip. */
function turning(tr, t) {
  let cur = tr.faces.length ? tr.faces[0].dir : 1, tc = null;
  for (const k of tr.faces) { if (k.t > t) break; if (k.dir !== cur) { cur = k.dir; tc = k.t; } }
  if (tc == null) return 0;
  const p = (t - tc) / TURN;
  return p >= 0 && p < 1 ? Math.sin(Math.PI * p) : 0;
}
function active(list, t) { const out = []; for (const s of list) { if (s.t0 > t) break; if (t < s.t1) out.push(s); } return out; }
function sampleEnv(arr, i) {
  if (!arr) return 0;
  const j = Math.floor(i), f = i - j;
  const a = arr[clamp(j, 0, arr.length - 1)] || 0, b = arr[clamp(j + 1, 0, arr.length - 1)] || 0;
  return lerp(a, b, f);
}

// ---------------------------------------------------------------- emotions
function applyEmotion(P, e, k, t, seed) {
  if (k <= 0) return;
  const s = seed;
  switch (e) {
    case 'happy':
      setTo(P, { smile: 0.95, browUp: 0.35, blush: 0.35, brow: -0.05 }, k);
      addTo(P, { crouch: (0.5 - 0.5 * Math.cos(t * 3.4 + s)) * 4, headTilt: Math.sin(t * 1.7 + s) * 0.06, hipX: Math.sin(t * 1.7 + s + 0.8) * 3, spine: -0.05, shN: 0.12, shF: 0.12 }, k);
      break;
    case 'laugh':
      setTo(P, { smile: 1, eyesHappy: 1, mouth: 0.55 + 0.25 * (0.5 + 0.5 * Math.sin(t * 11)), mouthW: 0.9, blush: 0.6 }, k);
      addTo(P, { spine: -0.14 + Math.sin(t * 11) * 0.025, headTilt: -0.1 + Math.sin(t * 11 + 0.6) * 0.03, crouch: (0.5 + 0.5 * Math.sin(t * 11)) * 3 }, k);
      break;
    case 'sad':
      setTo(P, { smile: -0.75, brow: 0.9, eye: 0.78, lookY: 0.65, lookX: 0, shN: 0.03, shF: 0.03, elN: 0.05, elF: 0.05 }, k);
      addTo(P, { spine: 0.09, headTilt: 0.12, crouch: 5, headY: 4 }, k);
      break;
    case 'angry':
      setTo(P, { brow: -1, smile: -0.65, squint: 0.35, shN: 0.4, elN: 0.7, shF: 0.4, elF: 0.7, handN: 1, handF: 1, anger: 0.6 }, k);
      addTo(P, { spine: 0.12, headTilt: 0.06, crouch: 4, sy: Math.sin(t * 3.2 + s) * 0.018 }, k);
      break;
    case 'scared':
      setTo(P, { brow: 1, browUp: 0.7, eye: 1.25, pupil: 0.65, smile: -0.5, mouth: 0.18, mouthW: 0.8, shN: 0.75, elN: 1.9, shF: 0.75, elF: 1.9 }, k);
      addTo(P, { x: noise1(t * 7, s + 41) * 1.6, crouch: 12, spine: -0.06, rot: -0.04 }, k);
      break;
    case 'surprised':
      setTo(P, { browUp: 1, brow: 0.2, eye: 1.3, pupil: 0.8, mouth: 0.42, mouthW: 0.15, shN: 0.55, elN: 0.35, shF: 0.55, elF: 0.35 }, k);
      addTo(P, { spine: -0.1, headTilt: -0.08, ear: 1 }, k);
      break;
    default:
      break;
  }
}

// ---------------------------------------------------------------- actions
function applyAction(P, a, t, tr, ctx) {
  const u = t - a.t0, D = a.t1 - a.t0, p = clamp(u / D);
  let w = window01(t, a.t0, a.t1, 0.32, 0.4);
  const s = tr.seed;
  switch (a.type) {
    case 'jump': {
      w = 1;
      const prep = 0.22, air = 0.5, land = 0.22;
      const H = a.height || 120;
      if (u < prep) { const k = smooth(u / prep); setTo(P, { crouch: 26 * k, sy: 1 - 0.12 * k, sx: 1 + 0.1 * k, shN: -0.5 * k, shF: -0.5 * k, spine: 0.2 * k }, 1); }
      else if (u < prep + air) {
        const q = (u - prep) / air;
        P.y = -H * Math.sin(Math.PI * q);
        const st = q < 0.3 ? 1 + 0.16 * Math.sin((q / 0.3) * Math.PI) : 1;
        P.crouch = 26 * (1 - smooth(q / 0.22));
        // arms throw up through take-off and settle on the way down
        const up = smooth(q / 0.45), down = smooth((q - 0.6) / 0.4);
        // a grab keeps the arm up through the top of the jump, then brings it down before landing
        const arm = a.reach ? lerp(lerp(-0.5, 3.0, up), 0.6, smooth((q - 0.62) / 0.38)) : lerp(lerp(-0.5, 2.5, up), 0.6, down);
        setTo(P, { sy: st, sx: 2 - st, fNy: -26 * Math.sin(Math.PI * q), fFy: -22 * Math.sin(Math.PI * q), fNx: 10, fFx: -6, shN: arm, shF: arm, elN: 0.3 + 0.3 * (1 - up), elF: 0.3 + 0.3 * (1 - up), smile: 0.9, mouth: 0.35, browUp: 0.6 }, 1);
        P.ear = -1;
      } else if (u < prep + air + land) {
        const k = 1 - smooth((u - prep - air) / land);
        setTo(P, { crouch: 24 * k, sy: 1 - 0.14 * k, sx: 1 + 0.12 * k, shN: lerp(0.1, 0.6, k), shF: lerp(0.1, 0.6, k) }, 1); P.ear = 1.2 * k;
      }
      return;
    }
    case 'wave': {
      const q = window01(t, a.t0, a.t1, 0.25, 0.3);
      setTo(P, { shN: 2.55, elN: 0.45 + 0.45 * Math.sin(u * 11), smile: 0.9, browUp: 0.3, eye: 1.05 }, q);
      addTo(P, { headTilt: 0.08, spine: -0.04 }, q);
      return;
    }
    case 'dance': {
      const b = u * TAU * 2.0;
      setTo(P, { shN: 1.6 + Math.sin(b) * 1.0, elN: 1.0 + Math.sin(b + 1) * 0.6, shF: 1.6 - Math.sin(b) * 1.0, elF: 1.0 - Math.sin(b + 1) * 0.6, smile: 1, eyesHappy: 0.6 + 0.4 * Math.sin(b), mouth: 0.25 }, w);
      addTo(P, { crouch: (0.5 - 0.5 * Math.cos(2 * b)) * 14, hipX: Math.sin(b / 2) * 10, spine: Math.sin(b / 2) * 0.12, headTilt: Math.sin(b / 2 + 0.6) * 0.15, fNy: -Math.max(0, Math.sin(b)) * 20, fFy: -Math.max(0, -Math.sin(b)) * 20, sx: Math.sin(b) * 0.03, sy: -Math.sin(b) * 0.03 }, w);
      return;
    }
    case 'cheer': {
      const b = u * TAU * 2.2;
      setTo(P, { shN: 2.8 + Math.sin(b) * 0.15, elN: 0.2, shF: 2.8 + Math.sin(b + 0.5) * 0.15, elF: 0.2, smile: 1, mouth: 0.65, mouthW: 0.8, eyesHappy: 1, handN: 1, handF: 1 }, w);
      addTo(P, { y: -Math.abs(Math.sin(b)) * 28, fNy: -Math.abs(Math.sin(b)) * 14, fFy: -Math.abs(Math.sin(b)) * 14, spine: -0.08 }, w);
      return;
    }
    case 'clap': {
      const c = Math.abs(Math.sin(u * TAU * 3));
      setTo(P, { shN: 1.0, elN: 0.9 + c * 0.4, shF: -0.7 - c * 0.2, elF: -0.9 - c * 0.3, smile: 1, eyesHappy: 0.8, mouth: 0.3 }, w);
      addTo(P, { crouch: c * 3 }, w);
      return;
    }
    case 'hug': {
      const sq = Math.sin(u * 5) * 0.04;
      setTo(P, { shN: 1.35, elN: 1.1, shF: -1.25, elF: -1.0, smile: 1, eyesHappy: 1, blush: 0.8 }, w);
      addTo(P, { spine: 0.14, headTilt: 0.12, sx: sq, sy: -sq }, w);
      return;
    }
    case 'point': {
      setTo(P, { shN: 1.6, elN: 0.04, handN: 1, browUp: 0.5, mouth: 0.15 }, w);
      addTo(P, { spine: 0.05 }, w);
      return;
    }
    case 'give': {
      setTo(P, { shN: 1.25, elN: 0.35, smile: 0.8 }, w);
      addTo(P, { spine: 0.1, headTilt: 0.1 }, w);
      return;
    }
    case 'cry': {
      const sob = Math.sin(u * 15);
      setTo(P, { shN: 0.55, elN: 2.35, shF: 0.55, elF: 2.35, tears: 1, smile: -1, brow: 1, eye: 0.3, mouth: 0.4 + 0.15 * sob, mouthW: 0.85 }, w);
      addTo(P, { spine: 0.06, headTilt: 0.08, crouch: 6 + (0.5 + 0.5 * sob) * 4 }, w);
      return;
    }
    case 'laugh': {
      const b = Math.sin(u * 14);
      setTo(P, { shN: 0.45, elN: 1.7, eyesHappy: 1, smile: 1, mouth: 0.6 + 0.3 * Math.abs(b), mouthW: 0.9, blush: 0.7 }, w);
      addTo(P, { spine: -0.2 + b * 0.04, headTilt: -0.16, crouch: (0.5 + 0.5 * b) * 5 }, w);
      return;
    }
    case 'think': {
      setTo(P, { shN: 0.55, elN: 2.45, shF: -0.35, elF: -1.4, lookX: 0.6, lookY: -0.8, brow: 0.3, smile: -0.05, eye: 0.9 }, w);
      addTo(P, { headTilt: -0.1 + Math.sin(u * 2) * 0.03 }, w);
      return;
    }
    case 'search': {
      const sw = Math.sin(u * 2.6);
      setTo(P, { shN: 2.0, elN: 1.8, lookX: sw, lookY: -0.2, browUp: 0.4, headTurn: sw * 0.6 }, w);
      addTo(P, { spine: 0.06 }, w);
      return;
    }
    case 'sleep': case 'sit': {
      const k = smooth(Math.min(u / 0.5, (D - u) / 0.6, 1));
      const sleeping = a.type === 'sleep';
      // on a chair the hips stay at seat height; on the ground they go right down
      if (a.seat) setTo(P, { crouch: 44, fNx: 34, fFx: 26, fNy: 0, fFy: 0, shN: 0.45, elN: 0.9, shF: 0.45, elF: 0.9, spine: sleeping ? 0.2 : -0.02 }, k);
      else setTo(P, { crouch: 70, fNx: 46, fFx: 36, fNy: 0, fFy: 0, shN: 0.5, elN: 0.6, shF: 0.5, elF: 0.6, spine: sleeping ? 0.25 : 0.05 }, k);
      if (sleeping) { setTo(P, { eye: 0, smile: 0.3, mouth: 0.1 + 0.05 * Math.sin(u * 2) }, k); addTo(P, { headTilt: 0.3, sy: Math.sin(u * 2) * 0.02 }, k); }
      return;
    }
    case 'fall': {
      const f = u < 0.35 ? easeOut(u / 0.35) : u < D - 0.7 ? 1 : 1 - smooth((u - (D - 0.7)) / 0.7);
      setTo(P, { rot: -1.35 * f, eye: f > 0.9 ? 0.2 : 1.3, browUp: 1, mouth: 0.5 * f, shN: 2.2 * f, shF: 2.2 * f, fNy: -30 * f, fNx: 30 * f }, 1);
      P.y = Math.min(P.y, 0) - (f > 0.95 ? 0 : 0);
      return;
    }
    case 'spin': {
      // handled via facing override in poseAt
      setTo(P, { shN: 1.6, shF: 1.6, elN: 0.2, elF: 0.2, smile: 1, eyesHappy: 1 }, w);
      addTo(P, { y: -Math.sin(Math.PI * p) * 18 }, 1);
      return;
    }
    case 'nod': addTo(P, { headTilt: Math.sin(u * 14) * 0.17 * (1 - p), headY: Math.abs(Math.sin(u * 14)) * 3 }, w); setTo(P, { smile: 0.6 }, w); return;
    case 'headshake': setTo(P, { headTurn: Math.sin(u * 16) * 0.8, smile: -0.4, brow: 0.3 }, w); return;
    case 'shrug': {
      setTo(P, { shN: 0.75, elN: -1.3, shF: 0.75, elF: -1.3, browUp: 0.7, smile: -0.15, mouthW: 0.3 }, w);
      addTo(P, { headTilt: 0.15, headY: 6 }, w);
      return;
    }
    case 'bow': {
      const b = Math.sin(Math.PI * p);
      addTo(P, { spine: 0.85 * b, headTilt: 0.2 * b }, 1);
      setTo(P, { eye: 0.2, smile: 0.5, shN: -0.2, shF: -0.2 }, b);
      return;
    }
    case 'tremble': setTo(P, { brow: 1, eye: 1.3, pupil: 0.6, shN: 0.8, elN: 2.0, shF: 0.8, elF: 2.0, mouth: 0.2 }, w); addTo(P, { x: noise1(u * 9, s % 97) * 3, crouch: 14 }, w); return;
    case 'stomp': {
      const b = u * TAU * 2.4, up = Math.max(0, Math.sin(b));
      setTo(P, { brow: -1, squint: 0.4, smile: -0.8, anger: 0.8, shN: 0.4, elN: 0.8, shF: 0.4, elF: 0.8, handN: 1, handF: 1 }, w);
      addTo(P, { fNy: -up * 34, fFy: -Math.max(0, -Math.sin(b)) * 34, crouch: (0.5 - 0.5 * Math.cos(2 * b)) * 8, spine: 0.1 }, w);
      return;
    }
    // ------------------------------------------------ holding (long-running, applied before other actions)
    case 'holdOne': setTo(P, HOLD_ONE, w); return;
    case 'holdBoth': setTo(P, HOLD_BOTH, w); addTo(P, { spine: -0.04 }, w); return;
    case 'holdUp': setTo(P, { shN: 1.15, elN: 1.45 }, w); return;
    case 'holdOneF': setTo(P, { shF: -0.3, elF: -1.0 }, w); return;
    case 'holdHang': setTo(P, { shN: 0.16, elN: 0.06, handN: 1 }, w); addTo(P, { spine: -0.03 }, w); return; // carried by the handle, arm down
    case 'holdHangF': setTo(P, { shF: 0.16, elF: 0.06, handF: 1 }, w); return;
    case 'holdUpF': setTo(P, { shF: 0.9, elF: -0.4 }, w); return;
    case 'holdBalloon': setTo(P, { shN: 0.9, elN: 0.7 }, w); return;
    case 'holdKite': setTo(P, { shN: 2.05 + Math.sin(t * 2.3) * 0.08, elN: 0.25 + Math.sin(t * 3.1) * 0.08, lookY: -0.9, lookX: 0.5 }, w); addTo(P, { spine: -0.06, headTilt: -0.12 }, w); return;
    // ------------------------------------------------ object activities
    case 'pickup': case 'putdown': {
      const k = keyPose; // bend, reach to the floor, straighten up
      k(P, [[0, {}], [0.42, { spine: 0.95, crouch: 40, shN: -0.35, elN: 0.12, shF: 0.4, elF: 0.3, headTilt: 0.25, lookY: 0.9 }], [0.55, { spine: 0.9, crouch: 38, shN: -0.3, elN: 0.2, shF: 0.4, elF: 0.3, headTilt: 0.2, lookY: 0.8 }], [1, a.type === 'pickup' ? HOLD_ONE : {}]], p, w);
      return;
    }
    case 'fetch': keyPose(P, [[0, {}], [0.4, { shN: -0.25, elN: 0.5, lookY: 0.6, spine: 0.06 }], [1, HOLD_ONE]], p, w); return;
    case 'take': keyPose(P, [[0, {}], [0.35, { shN: 1.25, elN: 0.3, browUp: 0.5, smile: 0.8 }], [0.55, { shN: 1.2, elN: 0.4 }], [1, HOLD_ONE]], p, w); return;
    case 'throw':
      keyPose(P, [[0, HOLD_ONE], [0.36, { shN: -1.4, elN: 1.1, spine: -0.16, fNx: -14, fFx: -8, shF: 0.9, elF: 0.3, crouch: 6 }], [0.46, { shN: 2.4, elN: 0.15, spine: 0.25, fNx: 16, shF: 0.1, crouch: 4 }], [0.68, { shN: 1.3, elN: 0.2, spine: 0.18 }], [1, {}]], p, w);
      return;
    case 'catch':
      keyPose(P, [[0, {}], [0.45, { shN: 1.5, elN: 0.55, shF: -1.4, elF: -0.5, eye: 1.2, browUp: 0.6 }], [0.55, { shN: 1.1, elN: 0.9, shF: -1.0, elF: -0.9, crouch: 12, spine: -0.1 }], [1, HOLD_ONE]], p, w);
      return;
    case 'kick':
      keyPose(P, [[0, {}], [0.34, { fNx: -42, fNy: -24, fFx: 6, spine: -0.12, shN: 0.6, shF: 0.9, crouch: 8 }], [0.46, { fNx: 62, fNy: -42, spine: 0.14, shN: -0.4, shF: 1.1, crouch: 4 }], [0.62, { fNx: 36, fNy: -16, spine: 0.06 }], [1, {}]], p, w);
      return;
    case 'eat': {
      let bump = 0; for (const c of [0.25, 0.5, 0.75]) bump = Math.max(bump, Math.exp(-(((p - c) / 0.085) ** 2)));
      setTo(P, HOLD_ONE, w);
      setTo(P, { shN: 0.62, elN: 2.35 }, w * bump);
      const chew = p > 0.2 ? 0.12 + 0.13 * (0.5 + 0.5 * Math.sin(u * 26)) : 0;
      setTo(P, { mouth: Math.max(chew, bump * 0.55), smile: 0.8, eyesHappy: 0.6 * (1 - bump), blush: 0.4 }, w);
      addTo(P, { headTilt: 0.06 * bump }, w);
      return;
    }
    case 'drink': {
      keyPose(P, [[0, HOLD_ONE], [0.25, { shN: 0.7, elN: 2.45, headTilt: -0.25, eye: 0.3 }], [0.75, { shN: 0.72, elN: 2.5, headTilt: -0.3, eye: 0.25 }], [1, HOLD_ONE]], p, w);
      return;
    }
    case 'read':
      setTo(P, { shN: 0.75, elN: 1.45, shF: -0.75, elF: -1.45, lookY: 0.8, lookX: 0.3 + 0.3 * Math.sin(u * 1.5), eye: 0.85, smile: 0.4 }, w);
      addTo(P, { headTilt: 0.2, spine: 0.04 }, w);
      return;
    case 'strum': {
      const b = Math.sin(u * 15);
      setTo(P, { shN: 0.3 + b * 0.12, elN: 1.2 + b * 0.18, shF: -1.3, elF: -0.35, smile: 0.9, eyesHappy: 0.5, mouth: 0.2 }, w);
      addTo(P, { headTilt: Math.sin(u * 7.5) * 0.09, crouch: (0.5 + 0.5 * Math.sin(u * 15)) * 4 }, w);
      return;
    }
    case 'flykite': keyPose(P, [[0, HOLD_ONE], [0.25, { shN: 2.6, elN: 0.2, spine: -0.1, lookY: -0.9 }], [0.6, { shN: 2.1, elN: 0.3, lookY: -0.9, smile: 1 }], [1, { shN: 2.05, elN: 0.25, lookY: -0.9 }]], p, w); return;
    case 'release': keyPose(P, [[0, {}], [0.3, { shN: 2.6, elN: 0.05, handN: 0 }], [1, { shN: 1.6, elN: 0.2, lookY: -0.9, browUp: 1, eye: 1.25 }]], p, w); return;
    case 'umbrellaUp': keyPose(P, [[0, HOLD_ONE], [0.5, { shN: 1.4, elN: 1.0 }], [1, { shN: 1.15, elN: 1.45 }]], p, w); return;
    case 'juggle': {
      const c = Math.sin(u * TAU * 1.6);
      setTo(P, { shN: 0.55 + 0.25 * c, elN: 1.5, shF: -0.55 + 0.25 * c, elF: -1.5, lookY: -0.7, lookX: 0.5 * c, smile: 0.9, mouth: 0.1 }, w);
      addTo(P, { headTilt: -0.12, crouch: 3 * (0.5 + 0.5 * c) }, w);
      return;
    }
    case 'skip': {
      const q = (u % 0.55) / 0.55, hop = Math.sin(Math.PI * q);
      setTo(P, { shN: 0.55 + 0.25 * Math.cos(TAU * q), elN: 0.6, shF: 0.55 + 0.25 * Math.cos(TAU * q), elF: 0.6, fNy: -14 * hop, fFy: -14 * hop, fNx: 4, smile: 0.9 }, w);
      P.y = -30 * hop * w;
      addTo(P, { crouch: 6 * (1 - hop), sy: 0.04 * (hop - 0.5) }, w);
      return;
    }
    case 'dribble': {
      const q = (u % 0.5) / 0.5;
      setTo(P, { shN: 0.75, elN: 0.95 - 0.4 * Math.cos(TAU * q), shF: 0.4, lookY: 0.6, smile: 0.6 }, w);
      addTo(P, { crouch: 12, spine: 0.16, headTilt: 0.05 }, w);
      return;
    }
    case 'lift': {
      const sh = p > 0.3 && p < 0.8 ? noise1(u * 9, s % 31) * 0.05 : 0;
      keyPose(P, [[0, {}], [0.22, { crouch: 42, spine: 0.4, shN: 0.3, elN: 0.25, shF: -0.3, elF: -0.25, lookY: 0.8 }], [0.45, { crouch: 22, spine: 0.05, shN: 0.9, elN: 1.7, shF: -0.9, elF: -1.7, squint: 0.6 }], [0.7, { crouch: 4, spine: -0.06, shN: 2.85, elN: 0.15, shF: 2.85, elF: 0.15, squint: 0.4, lookY: -0.8 }], [0.82, { crouch: 4, shN: 2.85, elN: 0.15, shF: 2.85, elF: 0.15 }], [1, HOLD_BOTH]], p, w);
      addTo(P, { shN: sh, shF: sh, x: sh * 20 }, w);
      return;
    }
    case 'pushPrep': case 'push':
      setTo(P, { shN: 1.45, elN: 0.3, shF: -1.45, elF: -0.3, squint: 0.4, smile: -0.2 }, w);
      addTo(P, { spine: 0.38, crouch: 12, headTilt: -0.2 }, w);
      return;
    case 'swing':
      keyPose(P, [[0, HOLD_ONE], [0.38, { shN: 3.0, elN: 0.6, spine: -0.14, crouch: 6 }], [0.5, { shN: 0.8, elN: 0.05, spine: 0.24, fNx: 18 }], [0.72, { shN: 0.5, elN: 0.3, spine: 0.12 }], [1, HOLD_ONE]], p, w);
      return;
    case 'magic': {
      const c = Math.sin(u * 11), d = Math.cos(u * 11);
      keyPose(P, [[0, HOLD_ONE], [0.25, { shN: 2.2, elN: 0.5 }], [1, { shN: 1.75, elN: 0.25 }]], p, w);
      addTo(P, { shN: 0.12 * c, elN: 0.12 * d, spine: 0.04 }, w * smooth(p / 0.25));
      setTo(P, { browUp: 0.6, smile: 0.7 }, w);
      return;
    }
    case 'enchanted': setTo(P, { browUp: 1, eye: 1.25, smile: 0.9, mouth: 0.3, blush: 0.5 }, w); addTo(P, { crouch: -2 + 4 * Math.sin(u * 8) }, w); return;
    case 'exercise': {
      const q = (u % 0.7) / 0.7, open = 0.5 - 0.5 * Math.cos(TAU * q);
      setTo(P, { shN: 0.15 + 2.75 * open, elN: 0.15, shF: 0.15 + 2.75 * open, elF: 0.15, fNx: 26 * open, fFx: -26 * open, smile: 0.7 }, w);
      P.y += -Math.sin(Math.PI * ((q * 2) % 1)) * 10 * w;
      return;
    }
    // ------------------------------------------------ everyday activities
    case 'call': keyPose(P, [[0, HOLD_ONE], [0.15, { shN: 0.62, elN: 2.6, headTilt: 0.14, lookX: -0.3, lookY: 0.2 }], [0.85, { shN: 0.62, elN: 2.6, headTilt: 0.1 }], [1, HOLD_ONE]], p, w); addTo(P, { headTilt: Math.sin(u * 2.2) * 0.04 }, w); return;
    case 'text': setTo(P, { shN: 0.7, elN: 1.55, lookY: 0.8, lookX: 0.4 }, w); addTo(P, { headTilt: 0.2, elN: Math.sin(u * 18) * 0.03 }, w); return;
    case 'type': setTo(P, { shN: 0.8, elN: 1.25, shF: -0.8, elF: -1.25, lookY: 0.7, lookX: 0.4, eye: 0.9 }, w); addTo(P, { headTilt: 0.14, elN: Math.sin(u * 31) * 0.05, elF: Math.sin(u * 27 + 1) * 0.05 }, w); return;
    case 'photo': keyPose(P, [[0, {}], [0.3, { shN: 1.15, elN: 1.95, shF: -1.15, elF: -1.95, headTilt: -0.04 }], [0.75, { shN: 1.15, elN: 1.95, shF: -1.15, elF: -1.95 }], [1, HOLD_ONE]], p, w); if (p > 0.45 && p < 0.6) P.squint = Math.max(P.squint, 0.6); return;
    case 'pose': setTo(P, { smile: 1, eyesHappy: 0.2, shN: 2.3, elN: 0.8 }, w * window01(t, a.t0 + 0.3, a.t1, 0.3, 0.3)); addTo(P, { headTilt: 0.1, hipX: 4 }, w); return;
    case 'water': setTo(P, { shN: 0.95, elN: 0.25, lookY: 0.75, lookX: 0.6, smile: 0.4 }, w); addTo(P, { spine: 0.12, shN: Math.sin(u * 1.6) * 0.08 }, w); return;
    case 'sweep': { const sw = Math.sin(u * 4.2); setTo(P, { shN: 0.55 + 0.35 * sw, elN: 0.35, shF: -0.45 - 0.3 * sw, elF: -0.6, lookY: 0.85 }, w); addTo(P, { spine: 0.2, crouch: 6, hipX: sw * 5 }, w); return; }
    case 'hammer': { const q = (u % 0.5) / 0.5, hit = q < 0.6 ? smooth(q / 0.6) : 1 - smooth((q - 0.6) / 0.4); setTo(P, { shN: lerp(0.75, 2.5, 1 - hit), elN: lerp(0.35, 1.3, 1 - hit), shF: -0.5, elF: -0.9, lookY: 0.8, squint: 0.3 }, w); addTo(P, { spine: 0.28, crouch: 16, headTilt: 0.1 }, w); return; }
    case 'toast': keyPose(P, [[0, HOLD_ONE], [0.3, { shN: 1.95, elN: 0.5, smile: 1, browUp: 0.4 }], [0.45, { shN: 1.8, elN: 0.6, smile: 1 }], [0.72, { shN: 0.62, elN: 2.5, headTilt: -0.22, eye: 0.4 }], [1, HOLD_ONE]], p, w); return;
    case 'pour': keyPose(P, [[0, HOLD_ONE], [0.25, { shN: 1.15, elN: 0.45, lookY: 0.6, lookX: 0.6 }], [0.8, { shN: 1.15, elN: 0.45 }], [1, HOLD_ONE]], p, w); addTo(P, { spine: 0.06 }, w); return;
    case 'cook': setTo(P, { shN: 0.85, elN: 1.0, shF: -0.85, elF: -1.0, lookY: 0.75, smile: 0.4 }, w); addTo(P, { shN: Math.sin(u * 5) * 0.12, elN: Math.cos(u * 5) * 0.15, spine: 0.1, headTilt: 0.1 }, w); return;
    case 'write': setTo(P, { shN: 0.75, elN: 1.4, shF: -0.75, elF: -1.4, lookY: 0.8, lookX: 0.3, eye: 0.85 }, w); addTo(P, { headTilt: 0.16, shN: Math.sin(u * 9) * 0.05, elN: Math.sin(u * 13) * 0.06 }, w); return;
    case 'propose': case 'kneel': {
      const k = smooth(Math.min(u / 0.6, (D - u) / 0.6, 1));
      // one knee down: near foot planted forward, far knee on the floor
      setTo(P, { crouch: 64, fNx: 40, fNy: 0, fFx: -46, fFy: -4, spine: 0.02, lookY: -0.5, headTilt: -0.08 }, k);
      if (a.type === 'propose') setTo(P, { shN: 1.4, elN: 0.55, smile: 0.7, blush: 0.6, browUp: 0.5 }, k * smooth((u - 0.5) / 0.6));
      return;
    }
    case 'handshake': { const pump = u > 0.35 && u < 1.3 ? Math.sin(u * 13) * 0.1 : 0; keyPose(P, [[0, {}], [0.25, { shN: 1.3, elN: 0.25, smile: 0.9 }], [0.8, { shN: 1.3, elN: 0.25, smile: 0.9 }], [1, {}]], p, w); addTo(P, { shN: pump, spine: 0.06 }, w); return; }
    case 'kiss': setTo(P, { eye: 0, smile: 0.9, blush: 0.9, shN: 0.6, elN: 1.4 }, w); addTo(P, { spine: 0.2, headTilt: 0.16 }, w); return;
    case 'sigh': keyPose(P, [[0, {}], [0.35, { spine: -0.06, headTilt: -0.12, eye: 0.7, mouth: 0.15 }], [0.7, { spine: 0.14, headTilt: 0.16, eye: 0.55, smile: -0.4 }], [1, {}]], p, w); return;
    case 'checktime': keyPose(P, [[0, {}], [0.3, { shF: -1.25, elF: -1.7, lookY: 0.55, lookX: -0.4, headTilt: 0.1 }], [0.75, { shF: -1.25, elF: -1.7, lookY: 0.55, lookX: -0.4 }], [1, {}]], p, w); return;
    case 'worry': setTo(P, { brow: 0.6, lookY: 0.6, smile: -0.3, shF: -0.4, elF: -1.6, shN: 0.5, elN: 2.2 }, w); return;
    case 'yawn': {
      const b = Math.sin(Math.PI * p);
      setTo(P, { shN: 2.9, shF: 2.9, elN: 0.5, elF: 0.5, eye: 1 - b, mouth: 0.9 * b, mouthW: 0.4 }, b);
      addTo(P, { spine: -0.15 * b, sy: 0.04 * b }, 1);
      return;
    }
    default:
  }
}

// ---------------------------------------------------------------- locomotion
// Stride lengths are in unscaled body units. One full cycle covers 4 * stride, so at the
// director's walking speed (230/s) a walk is ~1.4 cycles/s and a run (460/s) ~2 cycles/s.
function applyWalk(P, tr, mv, x, t) {
  const run = mv.style === 'run';
  const stride = run ? 54 : mv.style === 'push' ? 26 : 42;
  const dist = Math.abs(x - mv.x0) / tr.look.scale;
  const ph = (dist / (stride * 4)) % 1;
  const w = window01(t, mv.t0, mv.t1, 0.25, 0.3);
  const lift = run ? 34 : 16;
  const leg = (q) => {
    q = ((q % 1) + 1) % 1;
    if (q < 0.5) return [lerp(stride, -stride, q / 0.5), 0];          // stance: foot planted, slides back under the hip
    const sq = (q - 0.5) / 0.5;                                          // swing: lift, then reach forward
    return [lerp(-stride, stride, easeInOut(sq)), -Math.pow(Math.sin(Math.PI * sq), 1.4) * lift];
  };
  const [nx, ny] = leg(ph), [fx, fy] = leg(ph + 0.5);
  const b = ph * TAU;
  const swing = run ? 0.85 : 0.42;
  setTo(P, {
    fNx: nx, fNy: ny, fFx: fx, fFy: fy,
    // arms swing opposite to the legs; far arm angles are mirrored so the same formula swings it opposite
    shN: 0.1 - Math.sin(b) * swing, elN: run ? 1.35 : 0.25 + (0.5 + 0.5 * Math.sin(b)) * 0.35,
    shF: 0.1 - Math.sin(b) * swing, elF: run ? -1.35 : -0.25 - (0.5 - 0.5 * Math.sin(b)) * 0.35,
  }, w);
  // hips are lowest just after each foot lands and highest mid-stride (twice per cycle), smooth cos^2 shape
  const bob = Math.cos(2 * b + 0.6);
  addTo(P, {
    crouch: (run ? 16 : 10) + (0.5 - 0.5 * bob) * (run ? 9 : 5), // hips bob, feet stay planted
    spine: (run ? 0.2 : 0.06) + Math.sin(2 * b) * 0.015,
    hipX: Math.sin(b) * 2.5,
    headTilt: (run ? -0.08 : -0.02) - Math.sin(2 * b + 0.9) * 0.02,
    sy: bob * 0.01,
  }, w);
}

// ---------------------------------------------------------------- main
/** The pose from the tracks alone, before temporal filtering. */
function rawPose(tr, t, movie, full) {
  const P = BASE();
  const s = tr.seed % 100;
  // idle life: breathing, weight shift, micro head motion
  const br = Math.sin(t * 2.1 + s);
  P.sy = 1 + br * 0.012; P.sx = 1 - br * 0.006;
  P.spine = noise1(t * 0.35, s) * 0.03;
  P.headTilt = noise1(t * 0.5, s + 7) * 0.05;
  P.hipX = noise1(t * 0.25, s + 3) * 3;
  P.shN += br * 0.02; P.shF += br * 0.02;
  P.fNx = 2; P.fFx = -2;

  const pos = posAt(tr, t);
  let facing = facingAt(tr, t);
  const fx = full ? [] : null;

  for (const e of active(tr.emos, t)) applyEmotion(P, e.emotion, window01(t, e.t0, e.t1, 0.45, 0.6) * e.k, t, s);
  let walkW = 0;
  if (pos.move && pos.move.style !== 'teleport') { applyWalk(P, tr, pos.move, pos.x, t); walkW = window01(t, pos.move.t0, pos.move.t1, 0.25, 0.3); }
  // weight dips into a turn
  const tn = turning(tr, t);
  if (tn) addTo(P, { crouch: 7 * tn, spine: 0.05 * tn, sy: -0.03 * tn, sx: 0.02 * tn }, 1);

  let armBusy = false, nearBusy = false;
  const acts = active(tr.acts, t).sort((a, b) => (b.hold ? 1 : 0) - (a.hold ? 1 : 0));
  for (const a of acts) {
    applyAction(P, a, t, tr, movie);
    if (a.type === 'holdOne' || a.type === 'holdBalloon' || a.type === 'holdHang') nearBusy = true;
    else if (a.type !== 'nod' && a.type !== 'headshake' && a.type !== 'look' && a.type !== 'jump') armBusy = true;
    if (a.type === 'strum') fx?.push('notes');
    if (a.type === 'enchanted') fx?.push('sparkle');
    if (a.type === 'lift' || a.type === 'push') fx?.push('sweat');
    if (a.type === 'magic') fx?.push('magic');
    if (a.type === 'kiss' || (a.type === 'propose' && t - a.t0 > 1.2)) fx?.push('hearts');
    if (a.type === 'spin') {
      // spin away from whatever way the character faces now, landing on the way they face afterwards
      const q = clamp((t - a.t0) / (a.t1 - a.t0));
      const spun = Math.cos(easeInOut(q) * TAU * 2) * (Math.sign(facingAt(tr, a.t1)) || 1);
      facing = lerp(facing, spun, window01(t, a.t0, a.t1, 0.18, 0.18));
    }
    if (!fx) continue;
    if (a.type === 'think') fx.push('think');
    if (a.type === 'sleep') fx.push('sleep');
    if (a.type === 'dance') fx.push('notes');
    if (a.type === 'hug') fx.push('hearts');
    if (a.type === 'cheer') fx.push('sparkle');
    if (a.type === 'fall' && t - a.t0 > 0.4 && a.t1 - t > 0.7) fx.push('dizzy');
    if (a.type === 'tremble') fx.push('sweat');
    if (a.type === 'stomp') fx.push('anger');
  }
  if (fx) {
    const emoNow = active(tr.emos, t).sort((a, b) => b.k - a.k)[0];
    if (emoNow) {
      const since = t - emoNow.t0;
      if (emoNow.emotion === 'surprised' && since < 0.9 && emoNow.k > 0.5) fx.push('exclaim');
      if (emoNow.emotion === 'scared' && emoNow.k > 0.5) fx.push('sweat');
      if (emoNow.emotion === 'angry' && emoNow.k > 0.5) fx.push('anger');
      if ((emoNow.emotion === 'happy' || emoNow.emotion === 'laugh') && emoNow.k > 0.75 && since < 1.6) fx.push('sparkle');
    }
  }

  // talking: lip sync from the raw envelope, gestures from a slow envelope so arms don't twitch per syllable
  let talking = 0;
  for (const tk of active(tr.talks, t)) {
    const i = (t - tk.t0) * 100;
    const env = clamp(sampleEnv(tk.clip.env, i) * 1.05);
    const zc = sampleEnv(tk.clip.zcr, i);
    let slow = 0; for (let k = -30; k <= 30; k += 6) slow += sampleEnv(tk.clip.env, i + k); slow /= 11;
    talking = Math.max(talking, env);
    P.mouth = Math.max(P.mouth * 0.5, clamp(env * 0.95 + 0.02));
    P.mouthW = lerp(0.85, 0.25, clamp(zc * 2)) * 0.6 + P.mouthW * 0.4;
    P.eyesHappy = Math.min(P.eyesHappy, 0.4);
    const g = window01(t, tk.t0, tk.t1, 0.5, 0.6);
    const lt = t - tk.t0;
    const n1 = noise1(lt * 0.9, s + 11), n2 = noise1(lt * 0.7, s + 19);
    if (!armBusy) {
      if (!nearBusy) addTo(P, { shN: 0.35 + n1 * 0.4 + slow * 0.3, elN: 0.6 + n2 * 0.5 + slow * 0.35 }, g);
      const f = smooth((n2 - 0.1) / 0.4);
      addTo(P, { shF: 0.3 * f + slow * 0.2 * f, elF: 0.5 * f }, g);
    }
    addTo(P, { headTilt: noise1(lt * 1.4, s + 5) * 0.06 - slow * 0.04, headY: -slow * 3, spine: slow * 0.03, hipX: noise1(lt * 0.5, s + 23) * 3 }, g);
  }

  // look target
  let look = null;
  for (const l of tr.looks) { if (l.t0 > t) break; if (t < l.t1) look = l; }
  if (look && movie) {
    let tx = look.x;
    if (look.target && movie.tracks[look.target]) tx = posAt(movie.tracks[look.target], t).x;
    if (tx != null) P.lookX = lerp(P.lookX, clamp(((tx - pos.x) * Math.sign(facing || 1)) / 250, -1, 1), 0.8);
  }
  if (look?.camera) { P.lookX = lerp(P.lookX, -0.1, 0.8); P.lookY = lerp(P.lookY, 0, 0.5); }
  P.lookX += noise1(t * 0.7, s + 31) * 0.15;
  P.lookY += noise1(t * 0.6, s + 37) * 0.1;
  return { P, pos, facing, fx, talking, walkW };
}

// Temporal filter. The whole timeline is known, so a centered Gaussian over past AND future
// samples removes every hard edge without adding lag. A small delay on forearms, hands and the
// head makes them trail the body (follow-through / overlapping action).
const FEET = ['fNx', 'fNy', 'fFx', 'fFy'];
const OFFS = [-0.16, -0.12, -0.08, -0.04, 0, 0.04, 0.08, 0.12];
const GROUPS = [
  { keys: ['y', 'rot', 'sx', 'sy', 'crouch', 'hipX', 'spine', 'shN', 'shF', 'fNx', 'fNy', 'fFx', 'fFy'], sigma: 0.05, delay: 0 },
  { keys: ['elN', 'elF', 'handN', 'handF'], sigma: 0.06, delay: 0.05 },
  { keys: ['headTilt', 'headY', 'headTurn'], sigma: 0.07, delay: 0.04 },
  { keys: ['brow', 'browUp', 'smile', 'blush', 'tears', 'squint', 'anger', 'pupil', 'eyesHappy'], sigma: 0.06, delay: 0 },
  { keys: ['lookX', 'lookY'], sigma: 0.04, delay: 0.02 },
].map((g) => {
  const w = OFFS.map((o) => Math.exp(-((o + g.delay) ** 2) / (2 * g.sigma * g.sigma)));
  const sum = w.reduce((a, b) => a + b, 0);
  return { ...g, w: w.map((x) => x / sum) };
});

/**
 * @returns {{P, facing, x, head:{x,y}, fx:string[], talking:number}}
 */
export function poseAt(tr, t, movie) {
  const samples = OFFS.map((o) => (o === 0 ? null : rawPose(tr, t + o, movie, false).P));
  const center = rawPose(tr, t, movie, true);
  const P = center.P;
  samples[OFFS.indexOf(0)] = { ...P };
  const raw = samples[OFFS.indexOf(0)];
  for (const g of GROUPS) for (const k of g.keys) {
    let v = 0;
    for (let i = 0; i < OFFS.length; i++) v += samples[i][k] * g.w[i];
    P[k] = v;
  }
  // the walk cycle keeps planted feet exactly in place; filtering would round off the stride and make feet slip
  if (center.walkW > 0) for (const k of FEET) P[k] = lerp(P[k], raw[k], center.walkW);
  const { pos, fx, talking } = center;
  const facing = center.facing;
  const s = tr.seed % 100;

  // blink
  const bp = tr.blinkPeriod, bphase = (t + tr.blinkOffset) % bp;
  if (bphase < 0.16) P.eye *= 1 - Math.sin((bphase / 0.16) * Math.PI);
  else if (tr.doubleBlink && bphase > 0.28 && bphase < 0.42) P.eye *= 1 - Math.sin(((bphase - 0.28) / 0.14) * Math.PI);
  // blink on a turn, like real people do
  if (turning(tr, t) > 0.6) P.eye *= 0.15;

  // secondary motion: damped spring response to horizontal velocity and vertical jumps
  let sec = 0;
  for (let i = 0; i < 10; i++) {
    const t1 = t - i * 0.05, t2 = t1 - 0.05;
    const v = ((posAt(tr, t1).x - posAt(tr, t2).x) / 0.05) * Math.sign(facing || 1);
    sec += -v * 0.0014 * Math.exp(-i * 0.3) * Math.cos(i * 0.75);
  }
  P.sec = clamp(sec + Math.sin(t * 1.7 + s) * 0.08 + P.y * -0.002, -1.2, 1.2);

  const L = tr.look;
  const headY = -(L.height - L.headR * L.scale) * P.sy + P.y + P.crouch * L.scale;
  return { P, facing, x: pos.x, head: { x: pos.x + facing * L.headR * 0.2, y: headY }, fx, talking, moving: !!pos.move };
}
