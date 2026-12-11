# Story format reference

Story → Cartoon understands two styles of writing, and you can mix them:

- a **light screenplay**, the most predictable;
- **plain prose**, which is more natural.

Everything is recognised by rules: word lists and sentence patterns, with no AI. If something isn't understood the way you meant, `node tests/inspect.mjs` shows exactly how a story was read (see [TESTING.md](TESTING.md)).

- [Screenplay format](#screenplay-format)
- [Prose](#prose)
- [Characters and how they look](#characters-and-how-they-look)
- [Places, times and weather](#places-times-and-weather)
- [Emotions](#emotions)
- [Actions](#actions)
- [Objects](#objects)
- [How objects behave](#how-objects-behave)
- [Voices and expressive tags](#voices-and-expressive-tags)
- [Tips](#tips)

---

## Screenplay format

```text
Title: The Proposal
Characters:
- Sam: man, curly black hair, green jacket
- Noor: woman, long brown hair, yellow dress

Scene: lake, morning
Props: red ball, kite (stuck high in a tree)
Narrator: Sam had planned everything.
[Sam holds a ring box]
[Sam paces]
Sam (scared): Okay. Okay. Noor, from the moment I met you...
[Noor walks to Sam]
Noor (happy): There you are! (waves)
```

| Line | Meaning |
|---|---|
| `Title: …` | Film title. Without it, a short first line with no full stop is used, otherwise "My Cartoon". |
| `Characters:` then `- Name: description` lines | The cast, with descriptions used to design each character. The list ends at a blank line or the next header. `Characters: Mia (girl, red hair), Bolt (robot)` on one line also works. |
| `Scene: place, time, weather` | Starts a new scene. `Setting:`, `Location:`, `INT.` and `EXT.` also work. A place or time left out is carried over from the previous scene; weather goes back to clear unless you name it. |
| `Props: …` | Objects already in the scene, comma separated. Add *high*, *in a tree*, *on the roof* or *stuck* to place one up high; a tree is drawn for it, and characters jump to reach it. |
| `Name: line` / `Name (emotion): line` | Dialogue. The emotion in brackets is optional; it is otherwise guessed from the words and punctuation. |
| `Narrator: …` | Narration, read by the narrator voice. Actions inside it are performed, as long as they name who does them. |
| `[Name does something]` or `(Name does something)` | A stage direction, on its own line. |
| `Name: (waves) Hello!` | A stage direction inside a line of dialogue. |
| `[pause]` | A short silent beat. |

Section headers can be written in Markdown style (`# Title`, `**Characters:**`). Emojis are ignored. Names typed all in lower or upper case are tidied ("jo" → "Jo", "PETE" → "Pete").

## Prose

```text
Luna, a curious little cat, lived in a cozy house with her best friend Oliver, a clumsy brown bear.

One night, Luna was reading a book about the moon. "The moon looks just like a giant cookie!" said Luna.
Oliver scratched his head. "Can we eat it?" Oliver asked.

Far away in outer space, the two friends floated among the stars.
```

**Dialogue**
- Quoted text becomes dialogue.
- The speaker comes from the words next to the quote: *said Luna*, *Luna said*, *she whispered*, *Oliver asked nervously*.
- The verb and adverb set the emotion: *shouted* → angry, *whispered* → scared, *sobbed* → sad, *laughed* → laugh, *happily*, *sadly*…
- When no speaker is named, two voices take turns.

**Narration and characters**
- Other sentences become narration, and the actions in them are performed: "Oliver laughed and clapped his paws".
- Characters are found from speech tags, from "*a cat named Luna*" or "*Oliver, a clumsy brown bear*", and from names that keep acting as the subject of sentences ("*Jack and Jill went…*").

**Scene changes**
- A new paragraph that names a new place starts a new scene: "Far away in outer space…", "That night, in the kitchen…".

**Pronouns and groups**
- *He*, *she* and *it* refer to the most recently mentioned character.
- *They*, *both*, *everyone*, *together* and *the friends* mean the whole cast. For actions involving an object, only one character does it, so three people don't fly the same kite.

## Characters and how they look

A character's description, from the `Characters:` list or from prose like "Luna, a little cat", decides how they look:

| Aspect | Keywords |
|---|---|
| Species | human (default), **cat** (kitten, tiger), **dog** (puppy, wolf), **bear** (teddy, panda, monkey), **rabbit** (bunny), **fox** (squirrel), **mouse**, **pig**, **lion**, **robot** (android), **bird** (owl, duck, penguin), **frog**, **alien**, **monster** (dragon) |
| Gender (used for voice and hair defaults) | girl, woman, lady, mother, grandma, princess, queen, she… / boy, man, father, grandpa, king, wizard, he… |
| Age and build | little, kid, child, young, baby (smaller, big head) · old, elderly, grandpa, grandma (grey hair, stoop) · tall, giant · chubby, round |
| Hair | curly, afro · long hair · ponytail · pigtails, braids · bun · bob · spiky · short hair · bald |
| Colours | any of red, blue, green, yellow, purple, pink, orange, brown, black, white, grey, gold, silver, teal, navy, crimson, lavender, beige, blonde, ginger, auburn… placed before a noun: *red hair*, *yellow dress*, *green jacket*, *brown fur*, *blue eyes* |
| Clothes | dress, gown, skirt, robe, shirt, jacket, hoodie, sweater, overalls, cape, scarf (animals wear clothes only if you mention them) |
| Accessories | glasses (also professor, scientist, grandma) · beard, mustache (also wizard, grandpa) · hats: wizard, witch, crown (king, queen, princess), cap, top hat, pirate, chef · bow, ribbon · cape, superhero |

You can edit any description in the cast panel; the character is redrawn immediately.

## Places, times and weather

When several places match, the first one in this list wins. So "the kitchen of their house" is a kitchen, not the living room.

| Place | Words that select it |
|---|---|
| space | outer space, spaceship, rocket, planet, galaxy, on the moon |
| underwater | underwater, under the sea, coral reef, deep sea |
| hospital | hospital, clinic, ward, emergency room, waiting room |
| station | train station, station, platform, subway, metro, railway |
| kitchen | kitchen, stove, fridge, oven |
| office | office, desk, workplace, cubicle, meeting room, at work |
| cafe | cafe, café, coffee shop, bistro, diner, restaurant, bar, pub |
| classroom | classroom, lecture hall, school, class |
| bedroom | bedroom, bed, nursery |
| library | library, bookstore, bookshop |
| shop | supermarket, grocery, shop, store, market, mall, bakery, checkout |
| workshop | workshop, garage, shed, workbench |
| rooftop | rooftop, roof |
| castle | castle, palace, kingdom, throne |
| farm | farm, barn, ranch, tractor, countryside, vineyard |
| lake | lake, pond, dock, pier, canoe, river |
| snow | snow, winter, arctic, ice, frozen, mountain top |
| desert | desert, dunes, oasis, pyramid |
| beach | beach, seaside, sea, ocean, shore, island, harbour, boat |
| garden | garden, backyard, yard, greenhouse, flower bed |
| street | street, road, sidewalk, crosswalk, bus stop, avenue, traffic, downtown |
| city | city, town, village, skyline |
| cave | cave, cavern, tunnel, dungeon, mine |
| home (living room) | house, home, room, living room, apartment, flat, sofa |
| forest | forest, woods, jungle, trees |
| park (default) | park, meadow, field, hill, playground, grass, picnic |

**Time of day:**
- **night:** night, midnight, dark, moonlight, bedtime
- **sunset:** evening, sunset, dusk, twilight
- **morning:** morning, dawn, sunrise, breakfast
- **day:** day, afternoon, noon, sunny

**Weather:**
- **rain:** rain, storm, thunder, drizzle
- **snow:** snowing, snowflakes, blizzard
- **wind:** wind, windy, breeze

Indoors, rain and snow are shown through the windows.

## Emotions

Written explicitly as `Name (emotion): …`, or guessed from the words, the punctuation (`!`, `?!`, `...`) and the voice tags.

| Emotion | Explicit forms understood | What you see |
|---|---|---|
| happy | happy, joyful, excited, glad, proud, warm, friendly, hopeful | smile, bright eyes, gentle bounce |
| laugh | laugh, giggling, amused | eyes closed in a laugh, shaking shoulders |
| sad | sad, crying, upset, lonely, disappointed, tired | droopy brows, slump, looks down |
| angry | angry, mad, furious, annoyed, grumpy, stern | V-shaped brows, red face, fists |
| scared | scared, afraid, nervous, worried, panicked, shy | wide eyes, tiny pupils, cowering |
| surprised | surprised, shocked, amazed, confused, curious | raised brows, "o" mouth |

Listeners react to a speaker's strong emotion, and an angry speaker makes the others a little scared. Grown-up films (see [Voices](#voices-and-expressive-tags)) skip the cartoon "!" and anger symbols.

## Actions

Write them in stage directions (`[Mia jumps]`), in narration ("*Oliver lifted a heavy box*"), or inside dialogue (`Mia: (waves) Hi!`). Most take a target ("*runs to Bolt*", "*throws the ball to Rex*") and many take an object ("*eats an apple*").

**Moving and gestures**

| Action | Example phrasing |
|---|---|
| walk / run | walks to Ana, strolls, approaches, goes over to · runs, rushes, dashes, chases |
| enter / leave | enters, arrives, appears, walks in · leaves, exits, walks away, goes home (a character who left walks back in before speaking again) |
| sit / sleep | sits, sat down (on a chair or bench indoors and in town, on the ground outside) · sleeps, falls asleep, naps |
| pace | paces, paces back and forth |
| jump, spin, fall | jumps, hops · spins, twirls · falls, trips, slips |
| wave, nod, shake head, shrug, bow, point | waves, greets · nods, agrees · shakes his head · shrugs · bows · points at |
| hug, kiss, shake hands | hugs, embraces · kisses · shakes hands with, shakes her hand |
| propose / kneel | proposes to, gets down on one knee (with a ring box) · kneels |
| dance, cheer, clap | dances · cheers, celebrates · claps, applauds |
| cry, laugh, think, sigh | cries, sobs, weeps · laughs, giggles · thinks, wonders, scratches his head · sighs |
| search, look | searches, looks around, looks for · looks at, stares at, turns to |
| check the time | checks his watch, looks at the clock |
| tremble, stomp, yawn | trembles, shivers · stomps · yawns, stretches |
| exercise | does jumping jacks, exercises, warms up |

**With objects** (the default object, if none is named, is in brackets)

| Action | Example phrasing |
|---|---|
| pick up / put down | picks up, grabs, takes, fetches, collects · puts down, sets down, drops |
| give | gives the cake to Elena, hands it over, offers |
| carry | holding a lantern, carries a suitcase |
| throw / catch | throws the ball to Rex, tosses, passes the ball · catches |
| kick / dribble | kicks the ball to Zoe · dribbles, bounces the ball (ball) |
| eat / drink | eats, munches, takes a bite (cookie; a plate of food at home, in a kitchen or in a café) · drinks, sips (cup) |
| read / write | reads the newspaper, a letter, a map (book) · writes a note, scribbles (letter) |
| call / text | calls her mother, answers the phone, makes a call · texts, checks her phone (phone) |
| type | types, works on the laptop, opens the laptop (laptop) |
| take a photo | takes a photo, snaps a picture, photographs Ana (camera; the subject poses) |
| cook / pour | cooks, stirs, bakes, fries (pot) · pours the wine, pours the coffee (bottle) |
| toast | raises his glass, toasts, clinks (wine glass; everyone nearby holding a glass joins in and clinks) |
| water / sweep / hammer | waters the plants (watering can) · sweeps, mops (broom) · hammers, fixes, repairs, builds (hammer) |
| play music | plays the guitar, strums (guitar; others may dance) |
| fly a kite / let go | flies the kite · lets go of the balloon, releases (kites and balloons float away; anything else drops and bounces) |
| umbrella | opens her umbrella |
| juggle / skip rope | juggles (juggling balls) · skips rope (rope) |
| lift / push | lifts, heaves (box) · pushes the box (box; stops short of anyone in the way) |
| swing | swings the stick, slashes (stick) |
| magic | waves his wand at Daisy, casts a spell (wand; sparkles fly to the target) |

**While they talk,** characters also gesture on their own:

| Line starts with or contains | Gesture |
|---|---|
| hello, hi, hey, goodbye | wave |
| yes, okay, of course | nod |
| no, never | head shake |
| hmm, I wonder, maybe | think |
| look, over there | point |
| hooray, we did it | cheer |
| I don't know | shrug |
| thank you | bow |

Very sad lines about loss or tears make a character cry; other sad lines sometimes get a sigh.

## Objects

52 objects. The words that select each one are matched whole, so "can't" doesn't find a watering can, and "glasses" (the spectacles) doesn't find a wine glass.

| Object | Words | Object | Words |
|---|---|---|---|
| phone | phone, smartphone, mobile | laptop | laptop, computer |
| newspaper | newspaper, magazine | letter | letter, envelope, note, postcard |
| map | map | book | book, storybook |
| camera | camera | keys | keys, key |
| bag | bag, handbag, backpack, purse | suitcase | suitcase, luggage |
| briefcase | briefcase | ticket | ticket, boarding pass |
| headphones | headphones | clipboard | clipboard, chart, checklist, a report |
| cup | cup, mug, tea, coffee, milk, juice | bottle | bottle, wine bottle, water bottle, soda |
| wine glass | wine glass, glass of wine, wine, champagne, raise a toast | plate | plate, dish, dinner, meal |
| bread | bread, loaf, baguette, croissant, toast | pot | pot, pan, saucepan, soup |
| pen | pen, pencil | hammer | hammer, mallet |
| broom | broom, mop | watering can | watering can |
| candle | candle | ring box | ring, ring box, engagement ring |
| photo | photo, photograph, picture, frame | toolbox | toolbox, tools |
| teddy | teddy bear, toy, doll, plush | umbrella | umbrella |
| lantern | lantern, torch, flashlight, lamp | flower | flower, rose, bouquet |
| gift | gift, present | box | box, crate, package, parcel, chest |
| ball | ball, football, soccer ball, basketball | juggling balls | juggling balls, balls |
| kite | kite | balloon | balloon |
| guitar | guitar, ukulele | wand / sword / stick | wand · sword · stick, branch, bat |
| rope | rope, jump rope, skipping rope | rock | rock, stone, pebble |
| foods | cookie, apple, carrot, cake, cupcake, pie, ice cream, pizza, banana, sandwich | | |

A colour word right before an object sets its colour: "a **red** ball", "a **yellow** balloon".

## How objects behave

The director tracks every object through the film:

- **Fetching.** If someone needs an object that is lying around in the scene, they walk over and pick it up; if it is up high, they jump to grab it. If another character holds it, that character hands it over.
- **Carrying.** If the object hasn't appeared in the scene, the character has been carrying it all along. If they've already been busy with other things, they take it out of a pocket or bag instead.
- **Personal items** (cups, glasses, bottles, plates, food, phones, ring boxes, letters, bags, keys, tickets, laptops, newspapers) aren't shared. Each character uses their own unless the story says "gives".
- **Hands.** The object being used is in the near hand and a second object can go in the other. For two-handed tasks (lifting, reading, typing, juggling, skipping, playing guitar), other things are put down first.
- **Sensible objects.** Actions only use objects that make sense: eating needs food and skipping needs a rope. A mismatched object (e.g. "drinks the umbrella") is replaced with the usual one.
- **Staying in the scene.** Objects never leave the stage when thrown or kicked. They don't follow characters into the next scene unless they are used there.

## Voices and expressive tags

- **Casting.** Voices are cast automatically from gender, age and species. Change them in the cast panel; picking one plays a preview.
- **Orpheus tags.** With the Orpheus engine you can write `<laugh>`, `<chuckle>`, `<sigh>`, `<gasp>`, `<sniffle>`, `<groan>`, `<yawn>` or `<cough>` inside a line. They are performed by the voice and removed from the subtitles. With *Expressive voice tags* turned on, a strong emotion adds a fitting tag by itself.
- **Grown-up or family.** The story's *tone* is detected: everyday, grown-up subjects versus animals, magic and kids. A grown-up story gets the cinematic look and a cinematic, jazz, lo-fi or acoustic score chosen from its settings and moods; stories about memory and the passing of years get piano and strings. A family story gets the storybook look and the playful score. Both can be changed in the UI.

## Tips

- **Name the person who acts** in stage directions and narration. "*The wine was poured*" has no subject, so nothing happens on screen; "*Sam pours the wine*" works.
- **One idea per stage direction** gives the most control: `[Rex picks up the ball]` then `[Rex throws the ball to Bolt]`. Several actions in one line are done one after another by the same person.
- **Use `Props:`** to have objects waiting in a scene, especially things to be picked up or reached up high.
- **For prose,** naming the speaker in each quote ("*…,*" *said Luna*) avoids misattribution.
- **Scene headers can be short:** `Scene: cafe, night, rain` is enough.
