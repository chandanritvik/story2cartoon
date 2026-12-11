import { test } from 'node:test';
import assert from 'node:assert/strict';
import { strictContext, CanvasError } from '@story2cartoon/strict-canvas';

test('valid drawing passes and counts calls', () => {
  const stats = { calls: 0 };
  const ctx = strictContext(stats);
  ctx.save(); ctx.beginPath(); ctx.arc(10, 10, 5, 0, Math.PI * 2); ctx.fill(); ctx.fillRect(0, 0, 4, 4); ctx.restore();
  assert.equal(stats.calls, 2); assert.equal(ctx.depth, 0);
});
test('throws on what real canvases silently ignore', () => {
  const ctx = strictContext();
  assert.throws(() => ctx.lineTo(NaN, 3), CanvasError);
  assert.throws(() => ctx.arc(0, 0, -1, 0, 1), CanvasError);
  assert.throws(() => ctx.ellipse(0, 0, 2, -3, 0, 0, 1), CanvasError);
  assert.throws(() => ctx.createRadialGradient(0, 0, -1, 0, 0, 5), CanvasError);
  assert.throws(() => { ctx.lineWidth = Infinity; }, CanvasError);
  assert.throws(() => { ctx.fillStyle = 'rgba(NaN,0,0,1)'; }, CanvasError);
  assert.throws(() => ctx.restore(), CanvasError);
});
