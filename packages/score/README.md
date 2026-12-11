# @story2cartoon/score

A soundtrack composed in code for the Web Audio API, in four styles:

| Style | Instruments |
|---|---|
| `cinematic` | piano, string pads, low swells, timpani-like booms |
| `jazz` | electric piano comping, walking upright bass, ride cymbal and brushes (a two-feel for ballads) |
| `acoustic` | fingerpicked guitar, shaker, soft pad |
| `lofi` | electric piano, boom-bap kick and snare, hi-hats, vinyl crackle |

It has seven moods: `happy`, `calm`, `romantic`, `sad`, `tense`, `mystery` and `triumphant`.

- **Instruments** are synthesized sample by sample in JS and cached per note. That covers an inharmonic piano with a hammer transient, an FM electric piano, plucked-string guitar and upright bass (Karplus–Strong with fractional delay), noise-based drums, and a generated reverb impulse.
- **Harmony:** 7th, 9th and 11th chords with smooth movement between chords.
- **Form:** a motif per section, varied over four-bar phrases, with a swell at the start of each section and an ending chord at the end.
- **Determinism:** the same seed always gives the same score.

```js
import { renderScore } from '@story2cartoon/score';

const ctx = new OfflineAudioContext(2, 44100 * 60, 44100);
const out = ctx.createGain(); out.connect(ctx.destination);
renderScore(ctx, out, [
  { t0: 0, t1: 20, mood: 'calm' },
  { t0: 20, t1: 40, mood: 'romantic' },
  { t0: 40, t1: 60, mood: 'triumphant' },
], 'jazz', 'any seed string');
const buffer = await ctx.startRendering(); // ~1.5–3 s of CPU per minute of music
```

- `renderScore(ctx, destination, sections, style, seed)` schedules everything into `destination`. Automate `destination.gain` if you want to duck the music under dialogue.
- `MUSIC_STYLES` lists the four styles.
- `harmony` holds pure helpers that need no audio: `CHORDS`, `PROGRESSIONS`, `voice(pitchClasses, center)` and `mtof`.

**Requirements:** an `AudioContext` or `OfflineAudioContext`, and the `AudioBuffer` constructor (any modern browser). Rendering works in an offline context, so you can render faster than real time and export.

## Credits
Part of [Story → Cartoon](../../README.md), a local story-to-animated-film app. Written by **Claude** (Anthropic's AI model, in Claude Code) together with the project owner.

## License
MIT. See [LICENSE](LICENSE).
