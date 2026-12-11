# @story2cartoon/strict-canvas

A strict `CanvasRenderingContext2D` stand-in for Node tests.

Real canvases quietly **draw nothing** when they receive NaN or Infinity coordinates or a negative radius, so a whole class of animation bugs never errors and shows up only as flickering or missing shapes. This context **throws** instead, so you can run your renderer headlessly over thousands of frames and catch those bugs.

```js
import { strictContext, CanvasError } from '@story2cartoon/strict-canvas';

const stats = { calls: 0 };
const ctx = strictContext(stats);
myRenderer(ctx, 1280, 720, t);           // throws CanvasError on the first bad call, naming the method and argument
assert.equal(ctx.depth, 0);              // save/restore balanced
```

It checks:
- non-finite arguments to path, transform, rect, text and image calls;
- negative `arc` and `ellipse` radii, and negative `roundRect` radii;
- negative radial-gradient radii, and `addColorStop` offsets outside 0..1 or invalid colours;
- non-finite `lineWidth`, `globalAlpha` or `shadowBlur`, and `fillStyle`/`strokeStyle` strings containing NaN or undefined;
- `restore()` without a matching `save()`.

`measureText` returns a plausible width. Unknown methods and properties are accepted, so you can run real rendering code unchanged. It doesn't rasterise anything; use it for checking correctness, not for pixel tests.

## Credits
Part of [Story → Cartoon](../../README.md), a local story-to-animated-film app. Written by **Claude** (Anthropic's AI model, in Claude Code) together with the project owner.

## License
MIT. See [LICENSE](LICENSE).
