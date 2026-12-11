# Architecture

Story → Cartoon is a pipeline of plain data handed from stage to stage. Each stage is deterministic, and the frame stage is a **pure function of time `t`**: the same story always produces the same film, and preview, scrubbing and frame-by-frame export always agree.

```mermaid
flowchart TB
  subgraph Browser
    P[parser.js<br/>text → Story structure] --> V[audio.js<br/>fetch voices, lip-sync]
    V --> D[timeline.js · the director<br/>Story → Movie]
    P --> D
    D --> R[renderer.js<br/>frame at t]
    R --> BG[backgrounds.js + places.js]
    R --> CH["cartoon-rig + pose<br/>(characters)"]
    R --> PR["props<br/>(objects)"]
    D --> A[audio.js + score<br/>offline mix]
    R --> UI[app.js preview]
    R --> EX[export loop → JPEG batches]
  end
  subgraph Local server · server.py
    TTS[/api/tts<br/>Orpheus worker or macOS say<br/>loudness-normalised and cached/]
    ENC[/api/export<br/>ffmpeg image2pipe + WAV → MP4/]
  end
  V <--> TTS
  EX --> ENC
  A -->|WAV| ENC
```

| Stage | File(s) | Input → output |
|---|---|---|
| Parse | `static/js/parser.js` | story text → **Story** |
| Design characters | `packages/cartoon-rig` (`makeLook`) | description → appearance (`look`) |
| Voice | `static/js/audio.js` + `server.py` + `tts_worker.py` | line text → WAV clip + lip-sync envelope (`packages/lipsync`) |
| Direct | `static/js/timeline.js` | Story + clips → **Movie** |
| Pose | `packages/pose` (`poseAt`) | track + t → pose `P` |
| Render | `static/js/renderer.js`, `backgrounds.js`, `places.js`, `packages/cartoon-rig`, `packages/props` | Movie + t → canvas frame |
| Sound | `static/js/audio.js`, `packages/score` | Movie → stereo `AudioBuffer` (voices, music, sound effects, ducking, compressor) |
| Export | `static/js/app.js` export loop + `server.py` (or `packages/canvas-mp4`) | frames + WAV → MP4 |

---

## Data formats

### Story (parser output)
```js
{
  title: 'The Last Train',
  characters: [{ name: 'Elena', key: 'elena', desc: 'woman, long black hair, grey coat', gender: 'f' | 'm' | 'n', species: 'human' }],
  scenes: [{
    setting: { place: 'station', time: 'night', weather: 'rain', text },
    cast: ['Elena', 'Walter'],
    props: [{ type: 'ball', color: '#e0403a', high: false }],          // from "Props:" lines
    beats: [
      { type: 'line', who: 'Elena' | 'Narrator', text, emotion, intensity, acts: [...] },
      { type: 'act', acts: [{ who: 'Elena', act: 'run', target: null, obj: null }] },
      { type: 'pause', seconds: 1.2 },
    ],
  }],
}
```
An action is `{ who, act, target?, obj?: { type, color, implied } }`. `implied` means the object wasn't named in the text but filled in by default (e.g. "eats" → cookie), which lets the director substitute a better one (a plate of food at a dinner table).

### Movie (director output)
```js
{
  title, tone: 'adult' | 'family', look: 'cinematic' | 'storybook', musicStyle: 'cinematic' | 'jazz' | 'acoustic' | 'lofi' | 'playful',
  duration, titleEnd, endStart,
  scenes: [{ index, t0, t1, setting, cast, seed, features: [{ type: 'tree', x, y }] }],
  tracks: { Elena: {                         // one per character, all times in seconds
    look, seed, color, blinkPeriod, blinkOffset, doubleBlink,
    moves: [{ t0, t1, x0, x1, style: 'walk' | 'run' | 'push' | 'teleport' }],
    faces: [{ t, dir: 1 | -1 }],
    acts:  [{ t0, t1, type, hold?, seat?, target?, prop?, ... }],
    emos:  [{ t0, t1, emotion, k }],
    talks: [{ t0, t1, clip: { env, zcr, duration } }],
    looks: [{ t0, t1, target?, camera? }],
  }},
  props: { ball1: { key, type, color, eats: [{ t0, t1 }], segs: [
    { t, scene, mode: 'ground', x, y, high? },
    { t, scene, mode: 'held', who, hand: 'N' | 'F', open? },
    { t, t1, scene, mode: 'flight', from, to? | x1, h },
    { t, t1, scene, mode: 'roll', x0, x1, hop? },
    { t, scene, mode: 'float' | 'kiteFly' | 'dribble' | 'juggle' | 'rope' | 'pushed' | 'gone', ... },
  ]}},
  cams:  [{ t, from: { x, y, z }, to: { x, y, z }, dur, drift }],   // dur 0 = cut
  subs:  [{ t0, t1, who, text, color, narrator? }],
  voice: [{ t, clip }], sfx: [{ t, type, gain }], music: [{ t0, t1, mood }],
  shakes: [{ t0, t1, amp }], transitions: [{ t, type: 'fade' | 'iris' | 'wipe', dur }],
}
```

**World units:** the screen is 1920×1080 at zoom 1, characters stand on `y = GROUND` (880), the stage runs from about x 150 to x 1770, and an adult character is about 330 units tall.

---

## The parser (`parser.js`)

1. **Clean-up.** Strip the BOM, emojis and Markdown emphasis, and normalise quotes.
2. **Headers.** `Title`, `Characters`, `Scene`, `Props`. A section header always ends the character list.
3. **Finding names.**
   - from speech tags (*said X*, *X asked*) and `Name:` labels;
   - from "*a cat named X*" and "*X, a little cat*" / "*X was a cat*";
   - from capitalised words that recur mid-sentence or keep acting as the subject of a sentence.
4. **The body, line by line.**
   - Scene headers.
   - Stage directions `[...]`.
   - `Name (emotion): line`, with inline `(directions)`.
   - Prose paragraphs are split into quotes and narration. Quotes are attributed from neighbouring speech tags; unattributed quotes alternate between two voices.
5. **Actions.**
   - About 70 verb patterns, ordered so specific phrases win ("jump rope" before "jump", "waves his wand" before "wave").
   - The subject is the nearest preceding name, a pronoun, or "they" for the whole cast. A verb with no named subject in narration is ignored.
   - The target is the next name after the verb.
   - The object is the nearest object word after the verb (or before it), else a default.
6. **Emotion.** An explicit `(emotion)` wins; otherwise word lists plus `!`, `?!` and `...`.
7. **Gender.** Taken from the description and from narration *about* the character, never from what the character says.
8. **Setting.** Places are checked in a fixed priority order (specific before generic), plus time and weather.

## The director (`timeline.js`)

### Staging
- **Scene start.** Each scene places the cast in evenly spaced slots. Later scenes start with an establishing shot while the cast walks or runs in.
- **Dialogue.** The speaker turns to their listener (the previous speaker, someone they mention, or the nearest person) and the others turn to the speaker. Listeners react to strong emotions.
- **Gestures.** Characters gesture automatically from the words they say.
- **Exits.** A character who leaves walks just off stage. If they speak or act again, they walk back in first, and they never leave mid-sentence.

### Spacing (nobody stands inside anyone)
- **Make way:** when someone walks to a spot, a bystander standing there steps aside as they approach, and turns to face them.
- **Settle:** after each beat, any two characters closer than their combined body width are separated. Whoever is free and arrived last moves to the nearest clear spot; in crowds the spacing tightens rather than giving up.
- **Approach the free side:** picking up or kicking an object, characters stand on whichever side of it has room, waiting if someone busy is in the way.
- **Stepping back:** after a hug, kiss, handshake or hand-over, the pair steps back to a comfortable distance.

### Time rules (nothing happens out of order)
- **One thing at a time.** `freeAt(who, t)` returns when a character has finished all current actions *and walks*. A new action never starts before then, including the automatic "make way" and "settle" moves.
- **Interactions wait for the other person.** Giving, catching, hugging, kissing and casting magic wait until the partner is free.
- **Objects can't be used before they arrive.** `propReady(prop, t)`: anything new happening to an object comes after everything already planned for it.
- **Locked facing.** Nobody turns around in the middle of a fall, a kneel, sitting down or a push. A final pass postpones any turn that would overlap such an action.

### Objects
Every object is a time-ordered list of segments (see the [Movie format](#movie-director-output)).
- **Getting hold of an object.** `ensureHeld(who, obj)` makes sure a character holds an object. Depending on the case, they:
  - pick it up from the floor, jumping if it's up high;
  - have it handed over by whoever has it;
  - use their own, for personal items;
  - pull it out of a pocket;
  - have been carrying it since the scene started.
- **Placing an object.** `ensureGround` does the same for objects that are kicked, lifted or pushed.
- **Hands.** A two-hand model (`makeRoom`): the active item goes to the near hand, a second item to the far hand. Two-handed tasks put other things down first.
- **Sensible objects** (`FITS`, `fitObject`): eating needs food, skipping needs a rope, pouring uses a bottle, and so on.
- **Physics.** Only kites and balloons float away; other released objects drop and bounce. Thrown or kicked objects can't leave the stage.
- **Holding poses** (holding one item, two-handed, held up, a hanging bag, a kite string) are derived from the segments at the end.

### Camera
- **Shot types:** establishing wide, two-shot, single with lead room toward the listener, over-the-shoulder, and close-up for strong emotion.
- **Cuts and eases:** a cut when switching between singles of different people, a smooth ease otherwise. Close-ups get a slow push-in.
- **Framing:**
  - action beats frame the actors and their targets;
  - narration frames whoever it mentions;
  - a speaker who walks during their line is framed along the whole path;
  - characters off stage are never framed.
- **Life:** handheld drift, and impact shakes on falls and stomps.

### Sound and music cues
- **Voice clips** are placed at each line's start.
- **Sound effects** follow the actions: footsteps from the stride length, boings, thuds, clinks, the camera shutter, the phone beep, page turns, guitar chords…
- **Music:**
  - **Mood per scene:** happy, calm, romantic, sad, tense, mystery or triumphant, from emotions, actions and keywords.
  - **Tone:** grown-up or family, from the cast, the subjects and the settings.
  - **Score style:** chosen from the tone, the settings (city/indoor → jazz or lo-fi, nature → acoustic, drama or memory → cinematic) and the moods.

## Animation (`packages/pose`)

`poseAt(track, t)` builds the pose in layers, each blended in and out smoothly:

1. **Idle:** breathing, weight shift, small head movements, blinks and eye darts.
2. **Emotion:** posture and face.
3. **Walking and running:**
   - Leg targets are driven by **distance travelled**, so the foot on the ground never slides.
   - The hips bob as the knees bend, keeping the feet on the floor, and they sway.
   - The arms swing opposite the legs.
4. **Holding** an item, applied before other actions.
5. **Actions** (~60): keyframed with easing, or procedural (dribbling, skipping and juggling are timed to their objects).
6. **Talking:** the mouth follows the lip-sync envelope, and the arms gesture on a *smoothed* envelope so they don't twitch on every syllable.
7. **Turning:** continuous even when interrupted, with a weight dip and a blink.

Then a **temporal filter**: a centred Gaussian over samples from 0.16 s before to 0.12 s after removes every hard edge without lag, because the whole timeline is known in advance. Forearms and the head are delayed 40–50 ms for follow-through. The feet are exempt while walking, so the stride isn't rounded off. A damped spring response to body speed drives the secondary motion of hair, ears, tails and capes.

## Rendering (`renderer.js`)

**Layers, back to front:**
1. Sky, sun or moon, clouds.
2. Far, middle and near parallax layers (`backgrounds.js`; the detailed everyday settings are in `places.js`).
3. Scene features such as the tree something is stuck in.
4. Objects on the ground.
5. Chairs under seated characters.
6. Characters, with held objects drawn between the far and near arm so the hand wraps around them.
7. Objects in the air.
8. Effects (hearts, music notes, sparkles, thought bubbles, Zzz, magic streams).
9. Weather, colour grade and vignette.
10. Subtitles, transitions (iris, fade, wipe).
11. In the cinematic look: grain and letterbox.

**Object states** are computed per frame from the segments, with glides when something is grabbed or handed over. Releases start from wherever the object really was, and a kite trails the hand with inertia.

**Looks:**
- **Storybook:** a bouncy title card with the cast waving, cartoon symbols, rounded subtitles with name tags.
- **Cinematic:** a title over a darkened shot of the opening scene, "a short film", end credits, serif subtitles, a warm/cool colour grade, film grain, letterbox, and no cartoon symbols.

## Audio

- **Voices.** The server's `/api/tts` produces each clip with the Orpheus worker (one long-running process, so the model loads once) or macOS `say`. It trims silence, normalises loudness, caches by the hash of (engine, voice, text, rate), and returns a WAV. The browser decodes it and computes the lip-sync envelope.
- **The mix** is rendered offline in one `OfflineAudioContext` pass, so preview and export match exactly:
  - voices;
  - music (`packages/score`, or the playful synth in `audio.js`), ducked under every line;
  - sound effects;
  - a final compressor.

## Export

1. The browser renders frames at the chosen size and fps into an `OffscreenCanvas`, encodes them as JPEG, and posts batches of 10 frames to `/api/export/<id>/frames`, with at most one upload in flight.
2. The server pipes the batches into `ffmpeg -f image2pipe` together with the WAV, using x264 at CRF 16/20/26, `yuv420p` and `+faststart`.
3. Finishing the export returns the MP4's path.

`packages/canvas-mp4` is the same approach as a reusable library.

## Server API (`server.py`)

| Method | Route | Purpose |
|---|---|---|
| GET | `/api/voices` | available engines and voices |
| POST | `/api/tts` `{engine, voice, text, rate}` | `{url, seconds, cached}`, with the clip at `/cache/tts/<hash>.wav` |
| POST | `/api/export/start?fps&w&h&quality` (body: WAV) | `{id}`, which starts ffmpeg |
| POST | `/api/export/<id>/frames?n=` (body: concatenated JPEGs) | append frames |
| POST | `/api/export/<id>/finish` / `/cancel` | `{url, file, frames}` / abort |
| GET | `/`, `/js/*`, `/packages/<name>/src/*.js`, `/cache/tts/*`, `/exports/*` | static files |

It uses the standard library only and binds to `127.0.0.1`. `/packages` serves only `.js` files inside `packages/`.

## Performance

- **Frame rendering:** the JavaScript side of a frame is well under 2 ms. Detailed settings take a few milliseconds more in software rasterisation, and less with GPU canvas.
- **Pose:** about 0.015 ms per character per frame, including the temporal filter (9 pose samples).
- **Music:** 1.5–3 s of CPU per minute of score; instrument samples are cached per note.
- **Export:** about 50–60 frames per second at 480p in headless Chrome. A 2-minute film exports in under a minute.
