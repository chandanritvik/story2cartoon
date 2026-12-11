# @story2cartoon/cartoon-rig

Procedural 2D cartoon characters for `<canvas>`, with no image assets.

- **`makeLook({ name, desc, gender, species })`** turns a plain description into an appearance:
  - **14 species:** human, cat, dog, bear, rabbit, fox, mouse, pig, lion, robot, bird, frog, alien, monster.
  - **Age and build:** age (kid, old) and build (tall, chubby).
  - **Hair styles:** curly, long, ponytail, pigtails, bun, bob, spiky, swoop, bald.
  - **Colours** of hair, skin, fur, shirt, dress and shoes.
  - **Accessories:** glasses, beard, mustache, hats (wizard, witch, crown, cap, top hat, pirate, chef), cape, scarf, bow.
- **`drawCharacter(ctx, look, P, facing, t, items?)`** draws the vector rig. Legs use IK; the arms have elbows. Faces have eyelids, brows, pupils, blush, tears, a lip-synced mouth and cel shading. `items` are held objects, drawn between the far arm and the near arm so the hand wraps around them.
- **`rig(look, P)`**, **`bodyPoints(look, P, facing, x, groundY)`** and **`toWorld(...)`** give hand, head, mouth and foot positions in world space, for attaching objects and effects.

```js
import { makeLook, drawCharacter } from '@story2cartoon/cartoon-rig';
import { poseAt } from '@story2cartoon/pose';

const look = makeLook({ name: 'Mia', desc: 'little girl, curly red hair, yellow dress', gender: 'f', species: 'human' });
const track = { look, seed: 1, moves: [], faces: [{ t: 0, dir: 1 }], acts: [{ t0: 0, t1: 2, type: 'wave' }], emos: [], talks: [], looks: [], blinkPeriod: 3, blinkOffset: 0 };
function frame(ctx, t) {
  const p = poseAt(track, t, null);
  ctx.save(); ctx.translate(400, 600); ctx.scale(0.8, 0.8);
  drawCharacter(ctx, look, p.P, p.facing, t);
  ctx.restore();
}
```

Characters are drawn around their ground point at the origin, about 330 units tall at `scale: 1`.

## Credits
Part of [Story → Cartoon](../../README.md), a local story-to-animated-film app. Written by **Claude** (Anthropic's AI model, in Claude Code) together with the project owner.

## License
MIT. See [LICENSE](LICENSE).
