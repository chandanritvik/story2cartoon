// A strict stand-in for CanvasRenderingContext2D. It throws where a browser would throw, and also on
// NaN / Infinity coordinates, which real canvases silently ignore (so the bug is invisible on screen).
export class CanvasError extends Error {}

const NUMERIC = new Set(['moveTo', 'lineTo', 'quadraticCurveTo', 'bezierCurveTo', 'arc', 'arcTo', 'ellipse', 'rect', 'roundRect', 'fillRect', 'strokeRect', 'clearRect',
  'translate', 'scale', 'rotate', 'setTransform', 'transform', 'fillText', 'strokeText', 'drawImage']);

export function strictContext(stats = { calls: 0 }) {
  const check = (name, args) => {
    args.forEach((a, i) => {
      if (typeof a === 'number' && !Number.isFinite(a)) throw new CanvasError(`${name} arg ${i} is ${a}`);
    });
    if (name === 'arc' && args[2] < 0) throw new CanvasError(`arc negative radius ${args[2]}`);
    if (name === 'ellipse' && (args[2] < 0 || args[3] < 0)) throw new CanvasError(`ellipse negative radius ${args[2]},${args[3]}`);
    if (name === 'roundRect') { const r = args[4]; if (typeof r === 'number' && r < 0) throw new CanvasError(`roundRect negative radius ${r}`); }
    if ((name === 'fillText' || name === 'strokeText') && typeof args[0] !== 'string') throw new CanvasError(`${name} text is ${typeof args[0]}`);
  };
  const gradient = (kind, args) => {
    check(kind, args);
    if (kind === 'createRadialGradient' && (args[2] < 0 || args[5] < 0)) throw new CanvasError(`radial gradient negative radius`);
    return { addColorStop(o, c) { if (!(o >= 0 && o <= 1)) throw new CanvasError(`addColorStop offset ${o}`); if (typeof c !== 'string' || /NaN|undefined/.test(c)) throw new CanvasError(`addColorStop color ${c}`); } };
  };
  let depth = 0;
  const state = { font: '10px sans-serif', globalAlpha: 1, lineWidth: 1 };
  const target = {
    canvas: { width: 1920, height: 1080 },
    save() { depth++; }, restore() { depth--; if (depth < 0) throw new CanvasError('restore without save'); },
    beginPath() {}, closePath() {}, fill() {}, stroke() {}, clip() {},
    createLinearGradient: (...a) => gradient('createLinearGradient', a),
    createRadialGradient: (...a) => gradient('createRadialGradient', a),
    measureText: (s) => ({ width: String(s).length * (parseFloat(/(\d+(\.\d+)?)px/.exec(state.font)?.[1] || 10) * 0.55) }),
    setLineDash() {}, get depth() { return depth; },
  };
  return new Proxy(target, {
    get(t, k) {
      if (k in t) return t[k];
      if (NUMERIC.has(k)) return (...args) => { stats.calls++; check(k, args); };
      return state[k];
    },
    set(t, k, v) {
      if ((k === 'lineWidth' || k === 'globalAlpha' || k === 'shadowBlur') && !Number.isFinite(v)) throw new CanvasError(`${String(k)} = ${v}`);
      if ((k === 'fillStyle' || k === 'strokeStyle') && typeof v === 'string' && /NaN|undefined|null/.test(v)) throw new CanvasError(`${String(k)} = ${v}`);
      state[k] = v; return true;
    },
  });
}
