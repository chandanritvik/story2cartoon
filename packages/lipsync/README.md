# @story2cartoon/lipsync

Mouth animation from speech. It needs no phoneme models and no Web Audio; it works on raw samples, so it runs anywhere.

- `envelope(samples, sampleRate, { fps = 100 })` returns `{ fps, env, zcr, duration }`.
  - `env` (0..1) is how open the mouth is: loudness normalised to the clip's loud parts, gated, with a fast attack and slower release so it doesn't flicker.
  - `zcr` (0..1) is how bright the sound is. High means s, f or ee sounds (narrow, wide mouth); low means oo or aa (rounder).
- `syntheticEnvelope(text)` gives plausible syllable-timed mouth movement when there is no audio yet (drafts, placeholders). It is deterministic per text.
- `mouthAt(track, t)` returns `{ open, wide }` at a time in seconds.

```js
import { envelope, mouthAt } from '@story2cartoon/lipsync';

const audio = await new AudioContext().decodeAudioData(await (await fetch('line.wav')).arrayBuffer());
const track = envelope(audio.getChannelData(0), audio.sampleRate);
function draw(t) { const { open, wide } = mouthAt(track, t); drawMouth(open, wide); }
```

It works well for cartoon styles. If you need exact visemes (lip shapes for M/B/P versus F/V), pair it with a phoneme aligner.

## Credits
Part of [Story → Cartoon](../../README.md), a local story-to-animated-film app. Written by **Claude** (Anthropic's AI model, in Claude Code) together with the project owner.

## License
MIT. See [LICENSE](LICENSE).
