import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeLook, drawCharacter, bodyPoints } from '@story2cartoon/cartoon-rig';
import { poseAt } from '@story2cartoon/pose';
import { strictContext } from '@story2cartoon/strict-canvas';

const people = [
  { name: 'Mia', desc: 'little girl, curly red hair, yellow dress', gender: 'f', species: 'human' },
  { name: 'Merlin', desc: 'old wizard, grey beard, purple robe', gender: 'm', species: 'human' },
  { name: 'Bolt', desc: 'robot, blue', species: 'robot' }, { name: 'Rex', desc: 'dog, brown', species: 'dog' },
  { name: 'Luna', desc: 'cat, orange, bow', gender: 'f', species: 'cat' }, { name: 'Daisy', desc: 'rabbit, white', species: 'rabbit' },
];
test('descriptions become appearances', () => {
  const mia = makeLook(people[0]);
  assert.equal(mia.dress, true); assert.equal(mia.kid, true); assert.equal(mia.hairStyle, 'curly');
  assert.equal(makeLook(people[1]).hat, 'wizard'); assert.equal(makeLook(people[2]).species, 'robot');
});
test('every species draws cleanly through a strict canvas, in many poses', () => {
  for (const c of people) {
    const look = makeLook(c);
    const tr = { look, seed: 3, moves: [{ t0: 0, t1: 3, x0: 0, x1: 600, style: 'run' }], faces: [{ t: 0, dir: 1 }, { t: 1.5, dir: -1 }], acts: [{ t0: 3, t1: 4, type: 'jump' }, { t0: 4, t1: 6, type: 'dance' }], emos: [{ t0: 0, t1: 6, emotion: 'scared', k: 1 }], talks: [], looks: [], blinkPeriod: 3, blinkOffset: 0 };
    for (let t = 0; t < 6; t += 0.37) {
      const p = poseAt(tr, t, null), ctx = strictContext();
      drawCharacter(ctx, look, p.P, p.facing, t);
      assert.equal(ctx.depth, 0);
      const b = bodyPoints(look, p.P, p.facing, p.x, 880);
      for (const pt of [b.handN, b.handF, b.head, b.mouth]) assert.ok(pt.every(Number.isFinite));
    }
  }
});
