import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rng, noise1, easeInOut, clamp, shade, mix, hexToRgb, window01 } from '@story2cartoon/util';

test('rng is deterministic per seed and in [0,1)', () => {
  const a = rng('seed'), b = rng('seed'), c = rng('other');
  const xs = Array.from({ length: 1000 }, () => a());
  assert.deepEqual(xs.slice(0, 5), Array.from({ length: 5 }, () => b()));
  assert.notEqual(xs[0], c());
  assert.ok(xs.every((x) => x >= 0 && x < 1));
});
test('noise1 is smooth and bounded', () => {
  for (let x = 0; x < 50; x += 0.01) { const v = noise1(x, 3); assert.ok(v >= -1 && v <= 1); assert.ok(Math.abs(noise1(x + 0.001, 3) - v) < 0.01); }
});
test('easing and windows', () => {
  assert.equal(easeInOut(0), 0); assert.equal(easeInOut(1), 1); assert.equal(clamp(5, 0, 1), 1);
  assert.equal(window01(0.5, 0, 1, 0.2, 0.2), 1); assert.equal(window01(-1, 0, 1), 0);
});
test('colour helpers', () => {
  assert.deepEqual(hexToRgb('#ff0000'), [255, 0, 0]);
  assert.equal(shade('#808080', -1), '#000000');
  assert.equal(mix('#000000', '#ffffff', 0.5), '#808080');
});
