# Story → Cartoon

**Type a story and get an animated 2D cartoon film, with voices, music and sound, rendered entirely on your own computer.**

There are no downloaded images, sprites, fonts, music files or AI video generators. Every character, setting, object, note of music and sound effect is produced by code as the film plays. Voices come from a local text-to-speech engine. The result can be watched in the browser or exported as an MP4.

![Four scenes from the sample films: a station café at night, an office rooftop, a grandmother's kitchen, a proposal at a mountain lake](docs/images/hero.jpg)

<p align="center"><img src="docs/images/demo.gif" alt="Animated clip: a dog picks up a ball, throws it to a robot, who kicks it back" width="640"></p>

- **Write naturally.** Plain prose ("*'Can we eat it?' Oliver asked.*") or a light screenplay format both work. Characters, scenes, emotions, actions and objects are worked out from the text by rules, with no AI involved.
- **Characters are designed from your description.** "old man, glasses, white beard, brown jacket" or "little girl, curly red hair, yellow dress" each produces a matching character. There are 14 species, from human, cat and robot to fox and frog.
- **Expressive animation.** Feet stay planted while walking, the face shows emotion, lip-sync follows the real voice audio, and there are about 60 physical and everyday actions, from waving and jumping to cooking, typing, toasting and proposing.
- **A virtual director** places the characters, makes them face whoever is talking, keeps track of who holds which object, moves people out of each other's way, and chooses camera shots.
- **26 settings**, each animated and lit for morning, day, sunset and night, with rain, snow and wind.
- **A soundtrack composed in code:** cinematic, jazz, acoustic, lo-fi or playful, chosen to fit the story.
- **Grown-up or family films.** A cinematic look (letterbox, film grain, serif titles) or a bright storybook look.
- **Export to MP4** at 480p, 720p or 1080p and 24, 30 or 60 fps. Every frame is rendered, so none are ever dropped.

---

## Contents
- [Quick start](#quick-start)
- [Using the app](#using-the-app)
- [Writing stories](#writing-stories)
- [Sample films](#sample-films)
- [What's in the box](#whats-in-the-box)
- [How it works](#how-it-works)
- [Reusable packages](#reusable-packages)
- [Testing](#testing)
- [Project layout](#project-layout)
- [Limitations](#limitations)
- [Credits](#credits)
- [License](#license)

---

## Quick start

**Requirements**
- Python 3.9+ (standard library only)
- [ffmpeg](https://ffmpeg.org) on your `PATH`, with libx264 (needed for MP4 export)
- A recent Chrome, Edge, Safari or Firefox

```sh
git clone <this repo> story2cartoon && cd story2cartoon
./start.sh                 # or: python3 server.py   then open http://localhost:8765
```

That's enough to make films. Pick **No voices (quick draft)** or, on a Mac, **macOS say** as the voice engine.

**Optional: expressive neural voices (Apple Silicon Macs)**
```sh
./scripts/setup-tts.sh     # creates .venv-tts with mlx-audio and downloads the Orpheus model (~6 GB, once)
./start.sh                 # "Orpheus" now appears as the default voice engine
```
To use an mlx-audio Python you already have, run `MLX_PYTHON=/path/to/python ./start.sh` or `python3 server.py --mlx-python /path/to/python`.

**Optional: development tools**
```sh
npm install                # links the local packages (no downloads needed)
npm test                   # package tests + the story robustness suite
```

---

## Using the app

![The app: a story editor and cast panel on the left, the film player with export options on the right](docs/images/ui.jpg)

1. **Story.** Write or paste a story, or load one of the samples. The cast and scenes update as you type.
2. **Cast and voices.** Each character card shows its design. Edit the description ("tall, blue shirt, glasses") to redesign it, and pick a voice; choosing one plays a preview.
   - **Voice engine:** Orpheus (local neural, expressive), macOS `say` (fast), or No voices (timing only, for drafts).
   - **Score:** Auto, Cinematic, Jazz, Acoustic, Lo-fi or Playful. Auto picks from the story's tone, settings and moods.
   - **Look:** Auto, Cinematic or Storybook.
   - **Also:** subtitles, sound effects and music volume.
3. **Generate movie.** Lines are voiced (each one is cached, so regenerating is instant), the scenes are directed, and the music is composed and mixed. Play and scrub, or jump straight to a scene.
4. **Export MP4.** Choose the resolution, frame rate and quality. Files are saved to `exports/`.

> Orpheus voices sound the most natural but are slow to generate the first time (about 20 s per line on an M-series Mac). Every line is cached in `cache/tts/`, so only new or edited lines are voiced again.

---

## Writing stories

Both styles work and can be mixed.

**Script format** (the most control):
```text
Title: The Last Train
Characters:
- Elena: woman, long black hair, grey coat
- Walter: old man, glasses, white beard, brown jacket

Scene: train station, night, rain
Narrator: The last train out of the city had left two minutes early.
[Elena runs to the platform]
[Elena checks her watch]
Elena (angry): Two minutes early? Who leaves two minutes early?
Walter (happy): The 11:58 has always been impatient.
[Elena sits]
[Elena calls her mother]

Scene: cafe, night
Props: cake, bottle of wine
[Walter pours the coffee]
[Walter gives the cake to Elena]
[Elena eats the cake]
```

**Prose:**
```text
Luna, a curious little cat, lived in a cozy house with her best friend Oliver, a clumsy brown bear.

One night, Luna was reading a book about the moon. "The moon looks just like a giant cookie!" said Luna.
Oliver scratched his head. "Can we eat it?" Oliver asked.
```

The full reference is in **[docs/STORY_FORMAT.md](docs/STORY_FORMAT.md)**: every place, time, weather, emotion, action, object and appearance keyword, plus tips for getting what you mean.

---

## Sample films

Seven films come with the app (pick them from **Load a sample…**). Four are grown-up short films and three are family stories.

| | |
|---|---|
| ![The Last Train title card](docs/images/films/the-last-train-title.jpg) | **The Last Train** (drama). Two strangers stranded overnight at a rainy station: a retired train conductor, and a young woman who hasn't called her mother in three years. Station → café → dawn. |
| ![Office at night](docs/images/films/deadline-type.jpg) | **Deadline** (office comedy). A laptop crashes the night before the biggest pitch of the year. Office at 2 a.m. → rooftop sunrise. |
| ![Garden at sunset](docs/images/films/sunday-soup-water.jpg) | **Sunday Soup** (family drama). A grandmother teaches her grandson her soup recipe on the last Sunday before she moves. Kitchen → garden → dinner. |
| ![Lake picnic](docs/images/films/the-proposal-photo.jpg) | **The Proposal** (romantic comedy). A nervous man at a mountain lake keeps nearly losing the ring, and there's a twist. |
| ![The Lost Kite title card](docs/images/films/the-lost-kite-title.jpg) | **The Lost Kite** (family). A girl, a robot and a dog: kite flying, playing catch, and a rescue from a tall tree. |
| ![Wizard playing music](docs/images/films/the-grumpy-wizard-guitar.jpg) | **The Grumpy Wizard** (family). A midnight visitor, a talking rabbit and some magic. |
| ![Cat reading](docs/images/films/moon-cookies-read.jpg) | **Moon Cookies** (family, written as prose). A cat and a bear build a rocket to taste the moon. |

More stills:

| | | |
|---|---|---|
| ![Pacing on the platform](docs/images/films/the-last-train-pace.jpg) | ![Phone call in the café](docs/images/films/the-last-train-call.jpg) | ![Handshake at dawn](docs/images/films/the-last-train-handshake.jpg) |
| ![Rooftop toast](docs/images/films/deadline-toast.jpg) | ![Dinner toast](docs/images/films/sunday-soup-toast.jpg) | ![Kiss at sunset](docs/images/films/the-proposal-kiss.jpg) |
| ![Throwing the ball](docs/images/films/the-lost-kite-throw.jpg) | ![Jumping to grab the kite from the tree](docs/images/films/the-lost-kite-tree-grab.jpg) | ![End credits](docs/images/films/the-proposal-end.jpg) |

![Three family films in the storybook look](docs/images/family.jpg)

---

## What's in the box

### 26 settings, each lit for four times of day
![All settings by day](docs/images/places-day.jpg)
![All settings by night](docs/images/places-night.jpg)

kitchen · office · café · classroom · bedroom · library · train station · hospital · supermarket · workshop · street · rooftop · garden · farm · lake · living room · city · park · forest · beach · castle · snow · desert · cave · space · underwater

They include small live details: a train schedule at the station, traffic and a traffic-light cycle on the street, steam from the espresso machine, a ticking clock, a heart monitor, a turning windmill, ducks on the lake, and rain and snow seen through windows.

### Characters from a description
![A line-up of characters: girl, wizard, woman, man, grandmother, robot, dog, cat, rabbit, bear, fox, pirate, alien, frog](docs/images/characters.jpg)

- **14 species:** human, cat, dog, bear, rabbit, fox, mouse, pig, lion, robot, bird, frog, alien, monster.
- **Hair:** curly, long, ponytail, pigtails, bun, bob, spiky, swoop, bald.
- **Colours** of hair, skin, fur and clothes, taken from the description.
- **Dress or robe; glasses, beards, hats** (wizard, crown, cap, pirate…), **capes and scarves.**
- **Age:** kids are smaller with bigger heads; older characters stoop slightly.

### 52 everyday and playful objects
![All objects](docs/images/objects.png)

Objects keep their state through the film: lying on the floor, stuck high in a tree, held in one or both hands, thrown, rolling, floating away, eaten bite by bite, poured, flown on a string, juggled, or pushed. Characters walk over to pick things up, hand them over, keep their *own* cups and phones, put things down before two-handed tasks, and take an object out of a pocket if they only need it partway through a scene.

### About 60 actions
- **Everyday:** walk, run, sit (on a chair or bench indoors), pace, sigh, check the time, phone call, texting, typing, taking a photo, reading, writing, cooking, pouring, drinking, eating, toasting with a clink, watering plants, sweeping, hammering, carrying a suitcase, giving, hugging, kissing, shaking hands, kneeling to propose, waving, nodding, shrugging, bowing.
- **Playful:** jump, dance, cheer, clap, throw and catch, kick, dribble, juggle, skip rope, fly a kite, let go, lift, push, swing, cast magic, spin, fall, stomp, tremble, laugh, cry.
- **While talking,** characters also gesture on their own: "hello" gets a wave, "yes" a nod, "hmm" a thinking pose.

---

## How it works

```mermaid
flowchart LR
  A[Story text] -->|parser.js| B[Story structure<br/>scenes · beats · characters<br/>emotions · actions · objects]
  B -->|server.py + TTS| C[Voice clips<br/>+ lip-sync envelopes]
  B --> D
  C --> D[Director · timeline.js<br/>blocking · object continuity<br/>camera shots · sound and music cues]
  D -->|pose engine| E["Pose at time t<br/>(pure function of t)"]
  E -->|renderer| F[Canvas frame<br/>settings · characters · objects · effects]
  D -->|music + sound effects| G[Offline audio mix]
  F --> H[Preview in the browser]
  F -->|JPEG batches| I[ffmpeg → MP4]
  G --> I
```

- **Deterministic.** Every frame is a pure function of time `t`, so preview, scrubbing and frame-by-frame export always agree, and the same story always gives the same film.
- **Rule-based understanding.** Places, emotions, actions and objects are recognised from word lists and sentence patterns. It is fast, predictable and works offline.
- **A director that reasons about space and objects.** One action at a time per character; nobody walks into someone busy; an object can't be used before it arrives; each hand holds one thing; nobody turns around in the middle of a fall.
- **Animation quality.**
  - Leg IK keeps feet planted.
  - Step rate is derived from distance travelled, so feet never slide.
  - Poses are built in layers.
  - A smoothing filter over past *and* future frames removes hard edges without lag.
  - Follow-through on forearms and head, and secondary motion on hair, ears, tails and capes.

The full design is in **[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)**.

---

## Reusable packages

The self-contained engines are published from `packages/` as an npm workspace: plain ES modules, no build step, no external dependencies. The app uses them through one-line re-exports and an import map.

| Package | What it is |
|---|---|
| [`@story2cartoon/score`](packages/score) | Music composed in code for Web Audio (cinematic, jazz, acoustic, lo-fi) with synthesized piano, electric piano, guitar, upright bass, strings, drums and reverb |
| [`@story2cartoon/pose`](packages/pose) | Deterministic 2D pose engine: walk and run cycles with planted feet, layered emotions and actions, smoothing with no lag |
| [`@story2cartoon/cartoon-rig`](packages/cartoon-rig) | Procedural cartoon characters from a text description, drawn on canvas, with hand and body points |
| [`@story2cartoon/props`](packages/props) | 52 objects drawn in code, with animation states and word lists for finding them in text |
| [`@story2cartoon/lipsync`](packages/lipsync) | Mouth movement from speech samples, or from text alone |
| [`@story2cartoon/canvas-mp4`](packages/canvas-mp4) | Frame-perfect canvas → MP4 (rendering in the browser, ffmpeg encoding in Node) |
| [`@story2cartoon/strict-canvas`](packages/strict-canvas) | A canvas stand-in for tests that throws on NaN, Infinity and bad geometry, which real canvases silently ignore |
| [`@story2cartoon/util`](packages/util) | Seeded RNG, noise, easing, colour |

Each package has its own README, tests and licence. Not packaged yet, because they're still tied to the app: the story parser, the director and the settings.

---

## Testing

```sh
node tests/run.mjs                    # 28 tricky stories + 7 samples + 80 random stories
node tests/run.mjs 1500 --from 5000   # 3,000 random stories starting at seed 5000
node tests/inspect.mjs random-123     # how a story was understood, plus every object's and character's timeline
npm test --workspaces                 # each package's own tests
```

The robustness suite builds each film and checks **every frame**: objects never teleport, duplicate or vanish; nobody uses something they aren't holding; nobody stands inside anyone else; speakers are on stage and in shot; every number is finite. It also renders sampled frames through the strict canvas. The suite was used to find and fix several dozen engine bugs; on its last full runs every story passed, including thousands of random stories the fixes were never tuned on. Details: **[docs/TESTING.md](docs/TESTING.md)**.

---

## Project layout

```text
server.py              local server: static files, TTS endpoint, ffmpeg export (standard library only)
tts_worker.py          long-running Orpheus process (loads the model once)
start.sh               start the server and open the browser
scripts/setup-tts.sh   create .venv-tts with mlx-audio and download the Orpheus model
static/
  index.html, style.css
  js/parser.js         story text → story structure
  js/timeline.js       the director: blocking, object continuity, camera, sound and music cues
  js/renderer.js       frame compositor, effects, subtitles, transitions, title and end cards, cinematic look
  js/backgrounds.js    sky, weather and parallax; js/places.js: the 17 detailed indoor and everyday settings
  js/audio.js          TTS client, offline mix, sound effects, playful music
  js/app.js            the UI
  js/samples.js        the sample films
  js/{util,music,animate,characters,props}.js   re-exports of the packages
packages/              the reusable packages (npm workspace)
tests/                 robustness suite, tricky-story corpus, random story generators, inspect tool
docs/                  documentation and images
```

---

## Limitations

- **Understanding is rule-based.** Unusual prose can be misread (who did what, or which object is meant). The script format is the most reliable, and `tests/inspect.mjs` shows exactly how a story was understood.
- **2D, side-on staging** on a single ground line. Characters face the viewer at an angle and turn by mirroring, as in classic cut-out animation.
- **Orpheus voices need Apple Silicon** (they run on MLX). On other systems use macOS `say` (Mac only) or the silent draft mode, or add another engine to `server.py`.
- **Performance:** rendering is fast in Chrome with GPU acceleration. The most detailed settings take a few milliseconds per frame in software rendering. Export is frame by frame, so speed never affects quality.
- The settings code (`places.js`) and the director (`timeline.js`) are large single files and would benefit from being split up.

---

## Credits

### Built by Claude
This project — code, character and setting art (all drawn in code), music engine and score, sound design, sample stories, test suite and this documentation — was written by **Claude**, Anthropic's AI model (Claude Opus 5.5, working in [Claude Code](https://claude.com/claude-code)), over a series of working sessions with the repository owner, who set the goals, chose the priorities, reported problems and reviewed the results. Parts of the work (the everyday settings and the everyday objects) were done by Claude sub-agents working in parallel, then integrated, reviewed and tested.

The development history, including the bugs found and how they were fixed, is in [CHANGELOG.md](CHANGELOG.md).

### Third-party software
These are used at run time on your machine. None are bundled.
- [Orpheus TTS](https://github.com/canopyai/Orpheus-TTS) by Canopy Labs: expressive speech model (`mlx-community/orpheus-3b-0.1-ft-bf16`). See its model card for the licence.
- [mlx-audio](https://github.com/Blaizzy/mlx-audio) and [MLX](https://github.com/ml-explore/mlx): run Orpheus on Apple Silicon.
- [FFmpeg](https://ffmpeg.org) with x264: MP4 encoding.
- macOS `say`: the system speech voices.

---

## License

[MIT](LICENSE) © The story2cartoon authors. The licence covers this repository's code and documentation. Speech models and tools you install separately come with their own licences.
