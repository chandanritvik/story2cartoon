# Changelog

This project was written by **Claude** (Anthropic; Claude Opus 5.5 in Claude Code) over a series of working sessions with the repository owner, who set the goals, reported problems and reviewed the results. This file records how it developed, including the bugs found and how they were fixed.

## 0.6: Documentation and open-source preparation
- Full documentation: README with images, [story format](docs/STORY_FORMAT.md), [architecture](docs/ARCHITECTURE.md), [testing](docs/TESTING.md), [contributing](CONTRIBUTING.md), and a README for each package.
- Images in `docs/images/` are all rendered by the app itself.
- MIT licence in the repository and in each package.
- Repository hygiene: `.gitignore` (caches, exports, local environments). The TTS location is now project-relative (`.venv-tts` or `MLX_PYTHON`), and `scripts/setup-tts.sh` sets it up.

## 0.5: Reusable packages
- Eight self-contained engines were extracted into an npm workspace (`packages/`): `score`, `pose`, `cartoon-rig`, `props`, `lipsync`, `canvas-mp4`, `strict-canvas`, `util`. They are plain ES modules with no build step and no dependencies. Each has its own README and `node:test` tests (21 in total).
- The packages are the only copy of their code. The app reaches them through one-line re-exports, a browser import map and workspace links, so nothing is duplicated. The server serves `/packages/*.js` and refuses anything else.
- `lipsync` was rewritten as pure functions on raw samples. `canvas-mp4` adds a Node ffmpeg encoder with back-pressure.
- Left in the app because they are tightly coupled: the parser, the director and the settings.

## 0.4: Artistic quality and grown-up stories
- **15 new everyday settings**: kitchen, office, café, classroom, bedroom, library, train station, hospital, supermarket, garden, farm, mountain lake, rooftop, workshop and a busy street. The living room and city were rebuilt. Each is lit for four times of day, has small live details (a train schedule, traffic and traffic lights, steam, a heart monitor, a windmill, ducks), and shows weather through its windows. *(Drawn by a Claude sub-agent, then integrated and reviewed.)*
- **27 new everyday objects**: phone, laptop, newspaper, letter, map, camera, keys, bag, suitcase, briefcase, ticket, headphones, clipboard, bottle, wine glass, plate, bread, pot, pen, hammer, broom, watering can, candle, ring box, photo, toolbox, teddy bear. Each has animation states and word lists that avoid traps such as "can't", "bring the string" or "glasses". *(Drawn by a Claude sub-agent, then integrated and reviewed.)*
- **Everyday actions:** phone calls, texting, typing, photos (the subject poses), cooking, pouring, toasting with a clink (people nearby join in), writing, watering, sweeping, hammering, proposing on one knee, handshakes, kisses, pacing, sighing, checking the time. People sit on chairs or benches that suit the place.
- **A new music engine** (`score`):
  - **Instruments,** synthesized sample by sample: an inharmonic piano with a hammer transient, an FM electric piano, Karplus–Strong guitar and upright bass, string pads, brushed jazz drums and ride cymbal, lo-fi drums with vinyl crackle, and a generated reverb.
  - **Composition:** chord progressions with 7ths and 9ths, voice leading, motifs, swells and endings.
  - **Range:** four styles × seven moods, level-matched. Tuning was measured to within ±10 cents.
- **Tone detection** tells grown-up stories from family ones and picks the score and the look. Scene moods now include romantic, mystery and triumphant, and stories about memory and passing time get a cinematic score.
- **Cinematic look:** letterbox, film grain, a colour grade, a serif title card over the opening scene, end credits, refined subtitles, and no cartoon symbols.
- **UI:** Score and Look selectors.
- **Four grown-up films:** *The Last Train*, *Deadline*, *Sunday Soup*, *The Proposal*.
- **Story understanding:**
  - narration with no named subject no longer triggers actions;
  - gender is never inferred from a character's own dialogue;
  - pouring uses a bottle;
  - eating at a table means a plate of food;
  - personal items aren't shared ("Noor holds a ring box" gives her her *own* ring, which the twist depends on);
  - crying only on lines about loss.

## 0.3: Robustness campaign
- **The test suite:** a robustness suite (`tests/`) with a frame-by-frame audit, a strict canvas that throws on NaN and bad geometry, 28 tricky stories, random script and prose generators, and an `inspect` tool.
- **Parser:**
  - "Scene" or "Props" read as characters, and a scene lost, when `Scene:` followed the character list;
  - Markdown and emojis;
  - lower and upper case names;
  - names that only start sentences ("Jack and Jill went…");
  - "X was a cat";
  - two-voice alternation for unattributed dialogue.
- **Order of events:**
  - several actions in one line ran at once (a throw before the pick-up);
  - an object was used before it arrived;
  - a character started a new action mid-walk;
  - an interaction began while the partner was busy (a gift handed over mid-skip);
  - a later instruction rewrote an object's past.
- **Objects:**
  - releases now start from the real position;
  - only kites and balloons float;
  - objects and actions must fit each other;
  - pick-ups never grab a different kind of object;
  - thrown or kicked objects stay on stage;
  - hand switches take time.
- **Spacing:**
  - "make way" for bystanders and "settle" for anyone overlapping, with a crowd fallback;
  - approaching objects from the free side, and waiting for busy people in the way;
  - pushes stop before people;
  - stepping back after hugs, kisses, handshakes and hand-overs.
- **Turning:** turns continue smoothly when interrupted (repeated facing keys used to cut them short), spins start from the current facing, and no turning mid-fall, kneel or push.
- **Camera:** never frames characters who are off stage; a speaker who walks during a line stays in frame; exits wait for the end of the sentence.
- **Result:** 0 issues across more than 9,000 random stories, including fresh seed ranges that the fixes were never tuned on.

## 0.2: Objects, physical activities and a review pass
- **Objects** with continuous state through the film: on the ground, high in a tree, held, thrown, rolling, floating away, flown as a kite, dribbled, juggled, used for skipping, pushed, eaten. Grabs and hand-overs glide.
- **Physical activities:** pick up and put down, give and take, throw and catch, kick, dribble, juggle, skip rope, jumping jacks, lift, push, swing, magic, eat, drink, read, play guitar, fly a kite, let go, umbrella. A two-hand model; characters fetch objects before using them.
- **Bugs reported and fixed:** a released kite appeared to fly away twice (it restarted from the hand); the tree vanished once the kite was taken from it; characters stood inside each other.
- **Clarified:** every fix is made in the engine, never in a sample story. Checking new, unseen stories found the first sequencing bug.

## 0.1: First version, then smooth motion
- **The app:** a local web app that turns a story (prose or script) into a 2D cartoon. It has procedural characters (14 species), 11 animated settings, emotions, actions, lip-sync from the voice audio, a virtual director with camera shots, a title card and an end card, music and sound effects, local TTS (Orpheus via mlx-audio, or macOS `say`) and frame-perfect MP4 export through ffmpeg.
- **Motion rework,** after feedback that the movement wasn't smooth or natural:
  - stride and cadence were corrected (steps used to be 4× too short and 3× too fast);
  - bobbing now lowers the hips instead of lifting the feet;
  - constant jitter on angry and scared characters was removed;
  - jump take-off and landing no longer snap;
  - gestures follow a smoothed speech envelope;
  - a smoothing filter with no lag and follow-through on forearms and head;
  - feet stay planted while walking (measured: 0 px of slide).
