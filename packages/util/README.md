# @story2cartoon/util

Small, dependency-free helpers shared by the story2cartoon packages. Everything is deterministic.

```js
import { rng, noise1, easeInOut, window01, shade, mix } from '@story2cartoon/util';

const r = rng('my-seed');       // seeded PRNG (mulberry32): r(), r.range(a, b), r.int(a, b), r.pick(arr)
noise1(t * 0.5, 3);             // smooth 1D value noise in [-1, 1]
easeInOut(0.3);                 // cubic ease
window01(t, t0, t1, 0.3, 0.4);  // 0→1→0 envelope with attack/release, for blending things in and out
shade('#e0403a', -0.2);         // darken (negative) / lighten (positive)
mix('#000000', '#ffffff', 0.5); // '#808080'
```

Also: `clamp`, `lerp`, `invLerp`, `smooth`, `easeIn`, `easeOut`, `easeOutBack`, `easeOutElastic`, `hashStr`, `hexToRgb`, `rgbToHex`, `rgba`, `COLOR_WORDS` (common colour names → hex), `TAU`.

## Credits
Part of [Story → Cartoon](../../README.md), a local story-to-animated-film app. Written by **Claude** (Anthropic's AI model, in Claude Code) together with the project owner.

## License
MIT. See [LICENSE](LICENSE).
