# @story2cartoon/props

About 50 everyday and playful objects drawn in code for `<canvas>`. Each comes with animation states, a grip (one hand, both hands, or held up) and a word list for finding it in text.

**Everyday:** phone, laptop, newspaper, letter, map, book, camera, keys, bag, suitcase, briefcase, ticket, headphones, clipboard, cup, bottle, wine glass, plate, bread, pot, pen, hammer, broom, watering can, candle, ring box, photo, toolbox, umbrella, lantern, flower, gift, box.
**Playful:** ball, juggling balls, kite, balloon, cookie, apple, carrot, cake, ice cream, pizza, banana, sandwich, guitar, wand, sword, stick, rope, rock, teddy bear.

```js
import { drawProp, findProp, PROP_TYPES, restHeight } from '@story2cartoon/props';

findProp('she poured a glass of wine')   // → { type: 'wineglass', index, word }
findProp("I can't open it")              // → null (word boundaries: no 'can', 'pen' or 'ring' false hits)

ctx.save(); ctx.translate(handX, handY);  // the grip point; +x is the holder's forward direction
drawProp(ctx, 'laptop', null, { open: true, typing: true, t });
ctx.restore();
drawProp(ctx, 'ball', '#3a86d6', { centered: true, spin: angle });  // resting or in flight
```

| State flag | Used by |
|---|---|
| `open` | book, newspaper, letter, map, umbrella, laptop, ring box |
| `stage` (0..1 eaten) | foods |
| `tilt` | cup, bottle, wine glass |
| `pour` | watering can |
| `flash` | camera |
| `stir` | pot |
| `on`, `typing` | phone, laptop |
| `dir` | stick-like objects point along the forearm |
| `play` | guitar |
| `glow` | wand |
| `small` | kite |

Every object also takes `t` (for subtle animation) and `centered`. `restHeight(type)` gives the height of an object's centre when it rests on the floor. Scale is world units on a screen 1080 tall, and a character is about 330 tall.

## Credits
Part of [Story → Cartoon](../../README.md), a local story-to-animated-film app. Written by **Claude** (Anthropic's AI model, in Claude Code) together with the project owner.

## License
MIT. See [LICENSE](LICENSE).
