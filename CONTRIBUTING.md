# Contributing

Thanks for helping! This project draws everything in code, so most contributions are small, self-contained functions: a new place, object, action, music style or voice engine.

## Setup
```sh
./start.sh            # http://localhost:8765 (Python 3, ffmpeg)
npm install           # links the workspace packages (no downloads)
npm test              # package tests + robustness suite; run before every pull request
```
There is no build step. Edit a file and reload the page.

## Ground rules
- **Deterministic.**
  - Never use `Math.random()`, `Date` or anything else that varies between runs inside drawing, posing or directing code.
  - Use `rng(seed)` and `noise1(x, seed)` from `@story2cartoon/util`, with seeds from the scene, the character or the object.
  - Animate only with the time `t`.
- **No assets.** No image, font, audio or model files in the repository. Everything is drawn or synthesized in code.
- **World units.**
  - The screen is 1920×1080 at zoom 1, characters stand on `GROUND` (880), and an adult is about 330 units tall.
  - Outlines are `#26222e`, about 4 px wide in the character plane.
- **Keep the stage readable.** Nothing opaque may be drawn in front of the characters' area (x 150–1770, y 460–890) in the character plane.
- **Fix the engine, not the story.** If a story looks wrong, find the rule that's missing and add a case to `tests/corpus/`.

## Recipes

### A new place
1. **Draw it.** In `static/js/places.js`, write a function that draws it in parallax layers, using the shared helpers (windows with sky and weather, lamp glows, floors, cars, skyline). Light it for `morning`, `day`, `sunset` and `night`.
2. **Register it** in the `PLACES` table at the end of `places.js`: `myplace: { interior: true, draw: myplace }`. With `interior: true`, weather shows through the windows instead of over the scene.
3. **Teach the parser.** In `static/js/parser.js`, add `['myplace', /\b(word|other words)\b/i]` to `PLACES`. Order matters: put specific words before generic ones.
4. **Optional:** add it to `URBAN`, `NATURE` or `DRAMA` in `timeline.js` (to influence the score), and to the seat list in `timeline.js` (the `case 'sit'`) if people sit on chairs there.
5. **Test it:**
   - add it to `PLACES` in `tests/gen.mjs`;
   - run `node tests/run.mjs 300`;
   - look at it by day and night by pasting this into the browser console on the app page:
     ```js
     const { drawBackground } = await import('/js/backgrounds.js');
     const c = document.querySelector('#screen'), ctx = c.getContext('2d');
     for (const time of ['day', 'night']) { drawBackground(ctx, { W: c.width, H: c.height, s: c.height / 1080 }, { x: 960, y: 540, z: 1 }, { setting: { place: 'myplace', time, weather: 'clear' }, seed: 1 }, 0); await new Promise((r) => setTimeout(r, 1500)); }
     ```

### A new object
In `packages/props/src/index.js`:
1. **Register it.** Add `mything: { grip: 'one' | 'both' | 'up', r, color, words: /\b(…)\b/ }` to `PROP_TYPES`. Set `food: true` if it can be eaten.
2. **Order it.** Place it in `PROP_ORDER`, before any generic word it could be confused with.
3. **Draw it.** Add a `case 'mything':` to `drawProp`. Draw it around the grip point, honour `st.centered`, and add any states it needs (`open`, `tilt`, `stage`…).
4. **Rest height.** Add it to `restHeight`.
5. **Test it.** Add a positive sentence and a trap sentence to `packages/props/test/props.test.js`.

### A new action
1. **Parser:** add `['myact', /\b(verb forms)\b/i]` to `ACTIONS` in `parser.js`. Put it before any more general pattern that would also match. If it needs an object, add a default to `DEFAULT_OBJ`.
2. **Director** (`timeline.js`):
   - simple actions need nothing more, since the default case schedules them;
   - actions with objects go in `objectAct` (the `SIMPLE` table covers "hold X and do Y");
   - add the allowed objects to `FITS` / `DEFAULT_FOR`;
   - add a sound to the cue list.
3. **Pose** (`packages/pose/src/index.js`): add `case 'myact':` to `applyAction`. Use `keyPose(P, [[0, {}], [0.4, {...}], [1, {}]], p, w)` for pose-to-pose motion, and `ACTION_DUR.myact` for the default length.
4. **Optional:** add a sound effect to `sfx()` in `static/js/audio.js`; an effect to `drawEffects` in `renderer.js`; object states to `heldItems` in `renderer.js`.
5. **Test it:** add phrasing to `tests/gen.mjs` and run the suite.

### A new music style
In `packages/score/src/index.js`:
1. **Register it.** Add an entry to `STYLE` (tempo per mood, reverb amount) and to `MUSIC_STYLES`.
2. **Arrange it.** Add an arrangement branch in `scoreMovie`'s per-bar loop, reusing the instruments (`pianoNote`, `epNote`, `pluckNote`, `pad`, `DRUMS`).
3. **Level-match it.** Add it to the loudness table at the top of `scoreMovie`, so it plays at about the same RMS level as the other styles. Render a minute of each style in an `OfflineAudioContext` and compare.
4. **UI.** Expose it in the Score selector in `static/index.html`.

### A new voice engine
In `server.py`, add a branch to `tts()` that writes an audio file to `raw`. The rest (trimming, loudness, caching, duration) is shared. Then expose the engine and its voices in `/api/voices` and in the Voice engine selector.

## Pull requests
- Keep each one focused, and describe what was wrong or missing and how you checked it.
- For anything visual, include a before/after screenshot.
- `npm test` must pass. For changes to the director or pose engine, also run `node tests/run.mjs 1500 --from <some seed>`.
