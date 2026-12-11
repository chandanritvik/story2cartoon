# @story2cartoon/pose

A deterministic 2D character pose engine. `poseAt(track, t)` is a pure function of time, so scrubbing, previewing and frame-by-frame export always match.

What it does:
- **Walking and running:** cycles where the stance foot stays planted and the step rate follows the distance travelled. The hips bob and sway with the stride.
- **Layered poses:** idle breathing and weight shift, then emotions (happy, laugh, sad, angry, scared, surprised), then walking, then held objects, then about 60 actions (jump, wave, dance, hug, throw, catch, kick, eat, drink, read, type, call, toast, kneel, sit…), then lip-sync and gestures while talking.
- **Pose-to-pose keyframes** with easing (`keyPose`), used for throws, kicks, lifts and so on.
- **A smoothing filter with no lag.** A centred Gaussian over past *and* future samples removes hard edges without delaying anything. Forearms, hands and the head are delayed by 40–50 ms, so they trail the body.
- **Turns** are always continuous, even when a turn is interrupted halfway. Characters dip their weight and blink as they turn.
- **Secondary motion:** a value (`P.sec`) for hair, ears, tails and capes to follow.

```js
import { poseAt } from '@story2cartoon/pose';

const track = {
  look: { scale: 1, bodyW: 92, headR: 60, height: 330 },  // from @story2cartoon/cartoon-rig makeLook(), or your own
  seed: 42, blinkPeriod: 3.2, blinkOffset: 0,
  moves: [{ t0: 1, t1: 4, x0: 200, x1: 900, style: 'walk' }],     // walk | run | push | teleport
  faces: [{ t: 0, dir: 1 }],                                       // facing keys: +1 right, -1 left
  acts:  [{ t0: 4.2, t1: 5.3, type: 'jump' }, { t0: 5.5, t1: 7.4, type: 'wave' }],
  emos:  [{ t0: 0, t1: 8, emotion: 'happy', k: 0.8 }],
  talks: [{ t0: 2, t1: 3.5, clip: { env, zcr } }],                 // from @story2cartoon/lipsync
  looks: [],
};
const { P, x, facing, fx } = poseAt(track, 3.2, null);
// P: joint angles, foot targets, squash and stretch, face (eye, brow, mouth, smile, blush, tears…)
// draw it with @story2cartoon/cartoon-rig's drawCharacter(ctx, look, P, facing, t)
```

Also exported: `posAt`, `facingAt` and `ACTION_DUR` (the default length of each action). Units are world units on a screen 1080 tall, and a character is about 330 tall.

The full list of `act.type` values is in the `applyAction` switch in `src/index.js`. Look targets in `looks` (`{ target: name }`) need the third argument to be `{ tracks }`.

## Credits
Part of [Story → Cartoon](../../README.md), a local story-to-animated-film app. Written by **Claude** (Anthropic's AI model, in Claude Code) together with the project owner.

## License
MIT. See [LICENSE](LICENSE).
