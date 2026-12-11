// Small math, easing, random and color helpers shared by every module.

export const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const invLerp = (a, b, v) => (b === a ? 0 : (v - a) / (b - a));
export const smooth = (t) => { t = clamp(t); return t * t * (3 - 2 * t); };
export const easeInOut = (t) => { t = clamp(t); return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; };
export const easeOut = (t) => 1 - Math.pow(1 - clamp(t), 3);
export const easeIn = (t) => Math.pow(clamp(t), 3);
export const easeOutBack = (t) => { t = clamp(t); const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); };
export const easeOutElastic = (t) => { t = clamp(t); if (t === 0 || t === 1) return t; return Math.pow(2, -10 * t) * Math.sin((t * 10 - 0.75) * (2 * Math.PI) / 3) + 1; };
export const TAU = Math.PI * 2;

/** Envelope that rises over `a` seconds after t0 and falls over `r` seconds before t1. */
export function window01(t, t0, t1, a = 0.25, r = 0.25) {
  if (t <= t0 || t >= t1) return 0;
  return smooth(Math.min((t - t0) / a, (t1 - t) / r, 1));
}

export function hashStr(s) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

export function rng(seed) {
  let a = (typeof seed === 'string' ? hashStr(seed) : seed) >>> 0 || 1;
  const f = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  f.range = (a, b) => a + (b - a) * f();
  f.int = (a, b) => Math.floor(a + (b - a + 1) * f());
  f.pick = (arr) => arr[Math.floor(f() * arr.length)];
  return f;
}

/** Smooth 1D value noise in [-1, 1], deterministic. */
export function noise1(x, seed = 0) {
  const i = Math.floor(x), f = x - i;
  const h = (n) => { const s = Math.sin((n + seed * 131.7) * 127.1) * 43758.5453; return (s - Math.floor(s)) * 2 - 1; };
  const u = f * f * (3 - 2 * f);
  return lerp(h(i), h(i + 1), u);
}

// ---------------------------------------------------------------- color
export function hexToRgb(hex) {
  hex = hex.replace('#', '');
  if (hex.length === 3) hex = hex.split('').map((c) => c + c).join('');
  const n = parseInt(hex, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
export const rgbToHex = (r, g, b) => '#' + [r, g, b].map((v) => Math.round(clamp(v, 0, 255)).toString(16).padStart(2, '0')).join('');
export function shade(hex, amt) {
  // amt < 0 darkens, > 0 lightens
  const [r, g, b] = hexToRgb(hex);
  const t = amt < 0 ? 0 : 255, p = Math.abs(amt);
  return rgbToHex(r + (t - r) * p, g + (t - g) * p, b + (t - b) * p);
}
export function mix(a, b, t) {
  const A = hexToRgb(a), B = hexToRgb(b);
  return rgbToHex(lerp(A[0], B[0], t), lerp(A[1], B[1], t), lerp(A[2], B[2], t));
}
export function rgba(hex, a) { const [r, g, b] = hexToRgb(hex); return `rgba(${r},${g},${b},${a})`; }

export const COLOR_WORDS = {
  red: '#e0403a', crimson: '#b8243a', scarlet: '#e8312a', blue: '#3a7bd5', navy: '#24396b', 'sky-blue': '#7cc3f0', skyblue: '#7cc3f0',
  green: '#3fae5a', lime: '#9ad83a', olive: '#7d8a3a', teal: '#2a9d8f', turquoise: '#3cc8c0', cyan: '#4fd3e0',
  yellow: '#f5c934', gold: '#e6b422', golden: '#e6b422', orange: '#f08a2c', purple: '#8a5cc7', violet: '#9b6ee0', lavender: '#b9a2e6',
  pink: '#f28bb5', magenta: '#d63fa0', brown: '#8a5a3b', chocolate: '#5e3a24', tan: '#c9a27a', beige: '#e3cfa8',
  black: '#2b2b33', white: '#f4f4f0', gray: '#8c8f96', grey: '#8c8f96', silver: '#c0c6cf',
  blonde: '#f2d27a', blond: '#f2d27a', ginger: '#d9642b', auburn: '#9c3b22', brunette: '#5a3a26', maroon: '#7a2333', cream: '#f3e7c9',
};
