# Testing

Generative animation fails in ways unit tests rarely catch: an object teleporting for one frame, two characters standing inside each other, a kite that appears twice, a NaN coordinate that a real canvas silently refuses to draw. The test suite therefore **builds whole films and checks every frame against rules that must always hold**, across hand-written tricky stories and thousands of randomly generated ones.

```sh
node tests/run.mjs                      # corpus + samples + 40 random scripts + 40 random prose stories
node tests/run.mjs 1500                 # … with 1,500 of each (3,000+ stories, about 3 minutes)
node tests/run.mjs 1500 --from 50000    # fresh seeds the fixes have never seen
node tests/run.mjs 0 --verbose          # also print how each story was parsed (cast, species, scenes)
node tests/run.mjs --only kite          # only cases whose name contains "kite"
node tests/inspect.mjs <case>           # explain one case (see below)
npm test --workspaces                   # each package's own unit tests
npm test                                # both
```

It prints a line for each failing case, then a summary such as `3032/3032 clean in 166s {}`.

## What is checked (`tests/audit.mjs`)

For every story: parse → design the characters → direct with estimated voice timings → then for **every frame at 30 fps**:

| Check | Catches |
|---|---|
| **crash** | any exception while parsing, directing, posing or rendering |
| **movie** | zero-length scenes, gaps between scenes, non-finite duration |
| **camera** | non-finite camera keys, zoom outside 0.9–2.6 |
| **pose** | any NaN or Infinity in any pose field, position or facing |
| **talk / cast** | a character talking over themselves; a speaker who isn't in the scene |
| **jump** | an object moving more than 90 px between frames (95 in flight or rolling, 140 while its holder turns or spins) |
| **dup** | two copies of the same object visible at once. Personal items (cups, phones…) may exist once per hand of each person. |
| **vanish** | an object disappearing without being eaten or used up |
| **holder** | an object held by someone who isn't in the scene |
| **notheld** | someone eating, drinking, reading, throwing, playing… with nothing in hand |
| **overlap** | two characters standing still inside each other for over half a second, except during hugs, kisses, handshakes, hand-overs and catches |
| **offstage / offcam** | a speaker who is off stage, or out of the camera's view, while talking |
| **render** | sampled frames (every 9th, plus the title and end cards) drawn through `@story2cartoon/strict-canvas`, which throws on NaN or Infinity, negative radii and bad gradients, and checks that save and restore are balanced |

## The inputs

- **`tests/corpus/*.txt`**: 28 hand-written tricky stories:
  - empty input, whitespace only, a single word;
  - narration only, a one-character monologue, eight characters;
  - names that are common words (Will, Rose, Sky), prose built on pronouns, unattributed dialogue;
  - impossible actions ("eats the ball", "throws the box to himself"), speaking after leaving, late entrances;
  - very long lines, Windows line endings, a BOM, lower and upper case names, curly quotes, Markdown and emojis;
  - eleven scenes in a row, a chain of objects passed between four people, one character given far too many things to hold;
  - two kites, a target who isn't in the scene, objects stuck high up twice.
- **The seven sample films** from `static/js/samples.js`.
- **`tests/gen.mjs`**: seeded generators. `generateStory(seed)` writes scripts and `generateProse(seed)` writes prose; between them they use every place, time, weather, species, emotion, action and object, in random and often absurd combinations. They are deterministic, so `random-1234` is always the same story.

## Explaining a failure (`tests/inspect.mjs`)

```sh
node tests/inspect.mjs random-7294 99.5 101      # a generated case, plus an optional time window
node tests/inspect.mjs prose-131
node tests/inspect.mjs "sample: The Proposal" 88 95
node tests/inspect.mjs 12_exit_then_speak.txt
```
It prints:
- the story text;
- each scene's time range and cast;
- every object's full timeline (`0.00:ground@676 18.60:roll 20.23:held/Gia …`);
- each character's moves, actions and lines within the time window.

Almost every engine bug found so far was diagnosed this way.

## Package tests

Each package in `packages/` has `node:test` tests (`npm test --workspaces`):
- **util:** determinism and ranges.
- **strict-canvas:** throws exactly where it should.
- **lipsync:** opens on sound, closes on silence, brighter sounds give wider mouths.
- **score:** every mood's progression uses known chords; voice leading stays in range and moves little.
- **pose:** every field stays finite; moves end where planned; turns stay continuous even when interrupted; feet stay planted while walking.
- **cartoon-rig:** every species draws through the strict canvas.
- **props:** word matching, including the trap phrases, plus every object in every state.
- **canvas-mp4:** a real ffmpeg encode of the right length (skipped if ffmpeg is missing).

## How the suite was used

The suite was built after the first round of manual bug reports and then used to harden the engine:

1. Write tricky stories and generators.
2. Run them.
3. For each failing case, `inspect` it, find the **root cause in the engine** (never in the story), fix it, and rerun everything.
4. Check against **fresh seeds** the fixes were never tuned on, to confirm the fix is general.

Bugs found this way include:
- **Parser:** "Scene" read as a character; a missing scene after a character list; species from "X was a cat"; gender taken from a character's own dialogue.
- **Order of events:** a throw before the pick-up finished; an object used before it was handed over; a new action started mid-walk.
- **Objects:** a released kite restarting from the hand (the "second kite"); a tree disappearing with its kite; actions using the wrong object; balls floating away.
- **Spacing:** characters left standing inside each other in crowds; pushes into people; walking off stage after a bounced ball; people left close together after hugs and hand-overs.
- **Turning:** turns interrupted half way; spins starting mid-turn; turning round in the middle of a fall.
- **Camera:** framing someone who hadn't entered yet; a speaker walking out of shot.

Several "failures" were the checker being too strict (a red kite *and* a blue kite; a coiled rope becoming a skipping rope). Those check rules were changed only after confirming on screen that the film was right.

## Adding a test case

Put a `.txt` story in `tests/corpus/`. It runs automatically with the suite. Name it after the weakness it targets, for example `29_three_people_one_umbrella.txt`.
