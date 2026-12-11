import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PROP_TYPES, findProp, drawProp, restHeight } from '@story2cartoon/props';
import { strictContext } from '@story2cartoon/strict-canvas';

test('spots objects in text, avoiding word traps', () => {
  const yes = { 'she answered her phone': 'phone', 'he poured a glass of wine': 'wineglass', 'she picked up the watering can': 'wateringcan', 'he opened the ring box': 'ringbox', 'a teddy bear': 'teddy', 'he read the newspaper': 'newspaper', 'she kicked the red ball': 'ball', 'he flew a kite': 'kite' };
  for (const [s, type] of Object.entries(yes)) assert.equal(findProp(s)?.type, type, s);
  for (const s of ["I can't open it", 'bring the string', 'the panda wore pants', 'she put on her glasses', 'the monkey pressed the keyboard', 'the spotted potato']) assert.equal(findProp(s), null, s);
});
test('every object draws through a strict canvas, held and resting, in its states', () => {
  for (const type of Object.keys(PROP_TYPES)) {
    assert.ok(restHeight(type) > 0, type);
    for (const st of [{}, { centered: true }, { open: true }, { tilt: -0.9 }, { stage: 0.5 }, { stage: 1 }, { pour: true }, { flash: 1 }, { stir: true }, { on: true, typing: true }, { dir: 1.2, t: 2.3 }]) {
      const ctx = strictContext(); drawProp(ctx, type, null, { t: 1, ...st }); assert.equal(ctx.depth, 0, type);
    }
  }
});
