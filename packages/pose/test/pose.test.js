import { test } from 'node:test';
import assert from 'node:assert/strict';
import { poseAt, posAt, facingAt } from '@story2cartoon/pose';

const look = { scale: 1, bodyW: 92, headR: 60, height: 330 };
const track = (extra = {}) => ({ name: 'A', look, seed: 7, moves: [], faces: [{ t: 0, dir: 1 }], acts: [], emos: [], talks: [], looks: [], blinkPeriod: 3, blinkOffset: 0, ...extra });

test('every pose field is finite, standing and walking', () => {
  const tr = track({ moves: [{ t0: 1, t1: 4, x0: 200, x1: 900, style: 'walk' }], emos: [{ t0: 0, t1: 5, emotion: 'happy', k: 0.8 }], acts: [{ t0: 4.5, t1: 5.5, type: 'jump' }] });
  for (let t = 0; t < 6; t += 1 / 30) { const p = poseAt(tr, t, null); for (const [k, v] of Object.entries(p.P)) assert.ok(Number.isFinite(v), `${k} at ${t}`); }
});
test('moves interpolate and end exactly where planned', () => {
  const tr = track({ moves: [{ t0: 1, t1: 3, x0: 100, x1: 500, style: 'walk' }] });
  assert.equal(posAt(tr, 0.5).x, 100); assert.equal(posAt(tr, 3.5).x, 500);
  const mid = posAt(tr, 2).x; assert.ok(mid > 100 && mid < 500);
});
test('turns are continuous, even when interrupted', () => {
  const tr = track({ faces: [{ t: 0, dir: 1 }, { t: 1, dir: -1 }, { t: 1.12, dir: 1 }] });
  let prev = facingAt(tr, 0.9);
  for (let t = 0.9; t < 2; t += 1 / 60) { const f = facingAt(tr, t); assert.ok(Math.abs(f - prev) < 0.25, `jump at ${t}`); prev = f; }
});
test('walking keeps the planted foot still', () => {
  const tr = track({ moves: [{ t0: 0, t1: 6, x0: 0, x1: 1400, style: 'walk' }] });
  let prev = null, slide = 0, n = 0;
  for (let t = 1; t < 5; t += 1 / 30) {
    const p = poseAt(tr, t, null), foot = p.x + (look.bodyW * 0.22 + p.P.fNx);
    if (prev && p.P.fNy === 0 && prev.fNy === 0) { slide += Math.abs(foot - prev.foot); n++; }
    prev = { foot, fNy: p.P.fNy };
  }
  assert.ok(n > 10); assert.ok(slide / n < 0.5, `slide ${slide / n}`);
});
