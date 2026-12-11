import { findProp } from './props.js';
import { COLOR_WORDS } from './util.js';
// Turns free-form story text (prose or a light screenplay format) into scenes, beats, characters,
// emotions and actions. Purely rule based: no AI, no network.

const RESERVED = new Set(['props', 'objects', 'items', 'title', 'scene', 'setting', 'characters', 'cast', 'narrator', 'the end', 'int', 'ext', 'note', 'chapter', 'music']);
const STOP_NAMES = new Set(['The', 'A', 'An', 'And', 'But', 'Then', 'When', 'One', 'Once', 'Suddenly', 'Finally', 'They', 'He', 'She', 'It', 'We', 'I', 'You',
  'In', 'On', 'At', 'After', 'Before', 'Later', 'Soon', 'Meanwhile', 'Everyone', 'Nobody', 'There', 'Here', 'This', 'That', 'What', 'Why', 'How', 'Who', 'Where',
  'Oh', 'Yes', 'No', 'Hello', 'Hi', 'Wow', 'Look', 'Come', 'Let', 'Don', 'Can', 'Please', 'Thank', 'Thanks', 'Okay', 'OK', 'Well', 'Hey', 'My', 'Our', 'Your', 'His', 'Her', 'Their',
  'Mr', 'Mrs', 'Ms', 'Dr', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday', 'So', 'Just', 'Not', 'If', 'All', 'Every', 'With', 'From', 'As', 'By', 'For', 'Up', 'Now', 'Good', 'Great',
  'Let\'s', 'I\'m', 'It\'s', 'Don\'t', 'Maybe', 'Together', 'Long', 'Far', 'Inside', 'Outside', 'Every', 'Some', 'Many', 'Mom', 'Dad', 'Grandma', 'Grandpa', 'God', 'Sorry', 'Wait', 'Stop', 'Run', 'Help', 'Quick']);

const EMOTION_WORDS = {
  happy: /\b(happy|happily|glad|yay|hooray|hurray|love|loved|lovely|wonderful|great|amazing|smil\w*|fun|awesome|delight\w*|joy\w*|beautiful|perfect|best|thank you|thanks|grin\w*|cheer\w*|celebrat\w*|proud|fantastic|brilliant|yippee|woohoo)\b/i,
  laugh: /\b(laugh\w*|giggl\w*|chuckl\w*|haha\w*|hehe\w*|funny|silly)\b/i,
  sad: /\b(sad|sadly|sorry|cry|cries|cried|crying|tear\w*|lost|miss\w*|alone|lonely|unhappy|sob\w*|gone|died|dead|never see|broke|broken|heartbroken|gloomy|wept|weep\w*|sigh\w*|frown\w*)\b/i,
  angry: /\b(angry|angrily|mad|furious|furiously|hate|how dare|stupid|enough|grr+|annoy\w*|rage|stomp\w*|yell\w*|shout\w* at|growl\w*|scowl\w*|unfair|go away)\b/i,
  scared: /\b(scared|afraid|fear\w*|help|monster|terrif\w*|trembl\w*|nervous\w*|ghost|danger\w*|shiver\w*|panic\w*|scream\w*|frighten\w*|creepy|spooky|hide|run away|worried|worry|anxious\w*)\b/i,
  surprised: /\b(wow|whoa|woah|really\?|can't believe|cannot believe|suddenly|gasp\w*|surpris\w*|amazed|astonish\w*|what\?!|what!|no way|look!|oh my)\b/i,
};
const ATTR_VERBS = 'said|says|asked|asks|replied|replies|answered|shouted|shouts|yelled|yells|cried|cries|whispered|whispers|laughed|laughs|giggled|sobbed|gasped|screamed|exclaimed|called|muttered|mumbled|sighed|added|began|continued|told|announced|groaned|squealed|cheered|growled|roared|barked|meowed|beeped|sang';
const VERB_EMOTION = { shouted: 'angry', yelled: 'angry', growled: 'angry', roared: 'angry', cried: 'sad', sobbed: 'sad', sighed: 'sad', whispered: 'scared', screamed: 'scared', gasped: 'surprised', exclaimed: 'surprised', laughed: 'laugh', giggled: 'laugh', cheered: 'happy', squealed: 'happy', groaned: 'sad', muttered: 'angry' };

// verb pattern -> action. Object activities come first so that, e.g., "jump rope" beats "jump".
const ACTIONS = [
  ['handshake', /\b(shak(e|es|ing) hands|shook hands|shak(e|es|ing) (his|her|their|\w+'s) hand|shook (his|her|their|\w+'s) hand)\b/i],
  ['propose', /\b(propos(e|es|ed|ing)|(kneel(s|ed|ing)?|knelt|gets? down|got down) on one knee)\b/i],
  ['kneel', /\b(kneel(s|ed|ing)?|knelt)\b/i],
  ['kiss', /\b(kiss(es|ed|ing)?)\b/i],
  ['photo', /\b((take|takes|took|taking|snap|snaps|snapped) (a |some |another )?(photo|picture|selfie|photograph)s?|photograph(s|ed|ing)?)\b/i],
  ['call', /\b(phon(es|ed|ing)|dial(s|ed|ing)?|answer(s|ed|ing)? (the|his|her|their) phone|on the phone|makes? a (phone )?call|made a (phone )?call|call(s|ed|ing)? (his|her|their) (mom|mother|dad|father|wife|husband|son|daughter|boss|friend|sister|brother|doctor)|picks? up the phone|picked up the phone)\b/i],
  ['text', /\b(text(s|ed|ing)|check(s|ed|ing)? (his|her|their|the) phone|scroll(s|ed|ing)?|looks? at (his|her|their) phone|looked at (his|her|their) phone)\b/i],
  ['type', /\b(typ(es|ed|ing)|works? on (the|his|her|their|a) (laptop|computer)|worked on (the|his|her|their|a) (laptop|computer)|open(s|ed)? (the|his|her|their|a) laptop)\b/i],
  ['water', /\bwater(s|ed|ing)? (the |her |his |their |some )?(plants|plant|flowers|garden|roses|tomatoes|lawn|seedlings)\b/i],
  ['sweep', /\b(sweep(s|ing)?|swept|mop(s|ped|ping)?)\b/i],
  ['hammer', /\b(hammer(s|ed|ing)|nail(s|ed|ing)|fix(es|ed|ing)|repair(s|ed|ing)?|build(s|ing)?|built|tinker(s|ed|ing)?)\b/i],
  ['toast', /\b(toast(s|ed|ing)?|rais(e|es|ed|ing) (his|her|their|a|the) (glass|glasses|cup|mug)|clink(s|ed)?)\b/i],
  ['pour', /\bpour(s|ed|ing)?\b/i],
  ['cook', /\b(cook(s|ed|ing)?|stir(s|red|ring)?|boil(s|ed)?|bak(e|es|ed|ing)|fr(y|ies|ied)|simmer(s|ed)?)\b/i],
  ['write', /\b(writ(e|es|ing)|wrote|scribbl(e|es|ed)|jot(s|ted)? down)\b/i],
  ['pace', /\b(pac(e|es|ed|ing)( back and forth| up and down| around)?)\b/i],
  ['checktime', /\b(check(s|ed)? (his|her|their|the) (watch|time|clock)|look(s|ed)? at (his|her|their|the) (watch|clock))\b/i],
  ['sigh', /\b(sigh(s|ed)?|let out a sigh)\b/i],
  ['carry', /\b(holding|carrying|carries|carried|holds|held)\b/i],
  ['flykite', /\b(fl(y|ies|ew|ying)) (the |a |her |his |their |a big |her new |his new )?kites?\b/i],
  ['release', /\b(let(s)? go( of)?|releas(e|es|ed)|snatch(es|ed)?|blew away|blows away)\b/i],
  ['skip', /\b(skip(s|ped|ping)? rope|skipping|jump(s|ed|ing)? rope)\b/i],
  ['juggle', /\bjuggl(e|es|ed|ing)\b/i],
  ['dribble', /\b(dribbl(e|es|ed|ing)|bounc(e|es|ed) the ball)\b/i],
  ['kick', /\bkick(s|ed|ing)?\b/i],
  ['throw', /\b(throw(s|n|ing)?|threw|toss(es|ed)?|pass(es|ed)? the|lob(s|bed)?)\b/i],
  ['catch', /\b(catch(es|ing)?|caught)\b/i],
  ['eat', /\b(eat(s|ing)?|ate|munch(es|ed)?|bites?|took a bite|takes a bite|nibbl(e|es|ed)|chomp(s|ed)?|gobbl(e|es|ed))\b/i],
  ['drink', /\b(drink(s|ing)?|drank|sip(s|ped)?|slurp(s|ed)?)\b/i],
  ['strum', /\b(play(s|ed|ing)? (the |a |his |her |their |some )?(guitar|ukulele|music|song|tune)|strum(s|med)?)\b/i],
  ['read', /\b(read(s|ing)?)\b/i],
  ['umbrella', /\b(open(s|ed)? (the |an |her |his |their )?umbrella|umbrella up)\b/i],
  ['pickup', /\b(pick(s|ed)? up|grab(s|bed)?|picks|picked|took|takes|fetch(es|ed)?|retriev(e|es|ed)|collect(s|ed)?)\b/i],
  ['putdown', /\b(put(s)? (it |the \w+ )?down|set(s)? (it |the \w+ )?down|drop(s|ped)?)\b/i],
  ['lift', /\b(lift(s|ed)?|heav(e|es|ed))\b/i],
  ['push', /\b(push(es|ed)?|shov(e|es|ed))\b/i],
  ['swing', /\b(swing(s)?|swung|slash(es|ed)?)\b/i],
  ['magic', /\b(cast(s|ed)? a spell|wav(e|es|ed) (his|her|their|the) (magic )?wand|zap(s|ped)?)\b/i],
  ['exercise', /\b(exercis(e|es|ed)|jumping jacks|work(s|ed)? out|warm(s|ed)? up)\b/i],
  ['exit', /\b(leaves|left|exit(s|ed)?|disappear(s|ed)?|ran away|runs away|walked away|walks away|went home|goes home|flew away)\b/i],
  ['enter', /\b(enter(s|ed)?|arriv(e|es|ed)|appear(s|ed)|came in|comes in|walked in|walks in|showed up|shows up)\b/i],
  ['hug', /\b(hug(s|ged|ging)?|embrac(e|es|ed))\b/i],
  ['run', /\b(run(s|ning)?|ran|rush(es|ed)?|dash(es|ed)?|rac(e|es|ed)|hurr(y|ies|ied)|sprint(s|ed)?|chas(e|es|ed))\b/i],
  ['walk', /\b(walk(s|ed|ing)?|stroll(s|ed)?|wander(s|ed)?|went (over )?to|goes (over )?to|approach(es|ed)?|step(s|ped)? (closer|toward|towards|forward|to)|came over|comes over|mov(e|es|ed) (closer|toward|towards|to))\b/i],
  ['jump', /\b(jump(s|ed|ing)?|leap(s|t|ed)?|hop(s|ped)?|bounc(e|es|ed))\b/i],
  ['wave', /\b(wav(e|es|ed|ing)|greet(s|ed)?|said hello|says hello)\b/i],
  ['dance', /\b(danc(e|es|ed|ing)|boogie|groov\w*)\b/i],
  ['cheer', /\b(cheer(s|ed)?|celebrat(e|es|ed)|rejoic\w*|pump(s|ed)? (his|her|their) fist)\b/i],
  ['clap', /\b(clap(s|ped)?|applaud\w*)\b/i],
  ['point', /\b(point(s|ed)?)\b/i],
  ['give', /\b(gave|give(s)?|hand(s|ed) (over|it|him|her|them)|offer(s|ed)?)\b/i],
  ['cry', /\b(cr(y|ies|ied)|sob(s|bed)?|weep(s)?|wept|burst into tears)\b/i],
  ['laugh', /\b(laugh(s|ed)?|giggl(e|es|ed)|chuckl(e|es|ed))\b/i],
  ['think', /\b(think(s)?|thought|wonder(s|ed)|ponder(s|ed)?|scratch(es|ed)? (his|her|their) head|had an idea|has an idea)\b/i],
  ['search', /\b(search(es|ed)?|look(s|ed)? (around|for)|hunt(s|ed)? for|seek(s)?|sought)\b/i],
  ['sleep', /\b(sleeps|sleeping|slept|fell asleep|falls asleep|go to sleep|goes to sleep|went to sleep|naps|napped|napping|doz(e|es|ed))\b/i],
  ['sit', /\b(sit(s)?|sat( down)?)\b/i],
  ['fall', /\b(fall(s)?|fell|trip(s|ped)?|stumbl(e|es|ed)|slip(s|ped)?|tumbl(e|es|ed))\b/i],
  ['spin', /\b(spin(s)?|spun|twirl(s|ed)?)\b/i],
  ['nod', /\b(nod(s|ded)?|agreed|agrees)\b/i],
  ['headshake', /\b(shook (his|her|their) head|shakes (his|her|their) head)\b/i],
  ['shrug', /\b(shrug(s|ged)?)\b/i],
  ['bow', /\b(bow(s|ed))\b/i],
  ['tremble', /\b(trembl(e|es|ed)|shiver(s|ed)?|shook with fear|shakes with fear|quiver(s|ed)?)\b/i],
  ['stomp', /\b(stomp(s|ed)?|stamp(s|ed)? (his|her|their) feet)\b/i],
  ['yawn', /\b(yawn(s|ed)?|stretch(es|ed)?)\b/i],
  ['look', /\b(look(s|ed)? at|stare(s|d)? at|watch(es|ed)?|turn(s|ed)? to|glanc(e|es|ed) at)\b/i],
];
const EMOTION_ACTIONS = { kiss: 'happy', propose: 'happy', toast: 'happy', handshake: 'happy', sigh: 'sad', pace: 'scared', cry: 'sad', laugh: 'laugh', cheer: 'happy', dance: 'happy', tremble: 'scared', stomp: 'angry', clap: 'happy', hug: 'happy', fall: 'surprised', eat: 'happy', strum: 'happy', juggle: 'happy', exercise: 'happy', magic: 'happy', flykite: 'happy' };
// which object an activity uses when the text does not name one
const DEFAULT_OBJ = { call: 'phone', text: 'phone', type: 'laptop', photo: 'camera', water: 'wateringcan', sweep: 'broom', hammer: 'hammer', toast: 'wineglass', pour: 'bottle', cook: 'pot', write: 'letter', propose: 'ringbox', throw: 'ball', catch: 'ball', kick: 'ball', dribble: 'ball', juggle: 'balls', skip: 'rope', eat: 'cookie', drink: 'cup', read: 'book', strum: 'guitar', flykite: 'kite', umbrella: 'umbrella', lift: 'box', push: 'box', swing: 'stick', magic: 'wand' };
const OBJ_ACTS = new Set([...Object.keys(DEFAULT_OBJ), 'pickup', 'putdown', 'give', 'release', 'carry']);

const PLACES = [
  ['space', /\b(outer space|space|spaceship|rocket|planet|galaxy|asteroid|on the moon)\b/i],
  ['underwater', /\b(underwater|under the sea|ocean floor|coral reef|deep sea)\b/i],
  ['hospital', /\b(hospital|clinic|ward|emergency room|doctor's office|waiting room)\b/i],
  ['station', /\b(train station|station|platform|subway|metro|railway|the train|bus station)\b/i],
  ['kitchen', /\b(kitchen|stove|fridge|oven)\b/i],
  ['office', /\b(office|desk|workplace|cubicle|meeting room|boardroom|at work)\b/i],
  ['cafe', /\b(cafe|café|coffee shop|coffeehouse|bistro|diner|restaurant|bar|pub)\b/i],
  ['classroom', /\b(classroom|lecture hall|school|class)\b/i],
  ['bedroom', /\b(bedroom|bed|nursery)\b/i],
  ['library', /\b(library|bookstore|bookshop)\b/i],
  ['shop', /\b(supermarket|grocery|shop|store|market|mall|bakery|checkout)\b/i],
  ['workshop', /\b(workshop|garage|shed|workbench)\b/i],
  ['rooftop', /\b(rooftop|roof)\b/i],
  ['castle', /\b(castle|palace|kingdom|throne)\b/i],
  ['farm', /\b(farm|barn|ranch|tractor|cornfield|countryside|vineyard)\b/i],
  ['lake', /\b(lake|pond|lakeside|dock|pier|canoe|mountain lake|river)\b/i],
  ['snow', /\b(snowy|snow|winter|arctic|north pole|ice|icy|frozen|igloo|mountain top|mountaintop)\b/i],
  ['desert', /\b(desert|sand dunes|dunes|oasis|pyramid)\b/i],
  ['beach', /\b(beach|seaside|sea|ocean|shore|island|harbor|harbour|boat)\b/i],
  ['garden', /\b(garden|backyard|yard|greenhouse|vegetable patch|flower bed)\b/i],
  ['street', /\b(street|road|sidewalk|crosswalk|bus stop|avenue|corner|traffic|downtown)\b/i],
  ['city', /\b(city|town|village|skyline)\b/i],
  ['cave', /\b(cave|cavern|tunnel|dungeon|mine)\b/i],
  ['home', /\b(house|home|room|living room|inside|indoors|apartment|flat|attic|lounge|sofa|couch)\b/i],
  ['forest', /\b(forest|woods|jungle|trees|grove|wilderness)\b/i],
  ['park', /\b(park|meadow|field|hill|hills|playground|grass|picnic)\b/i],
];
const TIMES = [
  ['night', /\b(night|midnight|nighttime|dark|moonlight|moonlit|stars came out|bedtime)\b/i],
  ['sunset', /\b(evening|sunset|dusk|twilight)\b/i],
  ['morning', /\b(morning|dawn|sunrise|breakfast)\b/i],
  ['day', /\b(day|afternoon|noon|sunny|daytime)\b/i],
];
const WEATHERS = [
  ['rain', /\b(rain\w*|storm\w*|thunder\w*|drizzl\w*|downpour)\b/i],
  ['snow', /\b(snowing|snowflakes|snowfall|blizzard|snow fell|snow falls)\b/i],
  ['wind', /\b(wind|windy|breeze|blowing)\b/i],
];

const FEMALE = /\b(she|her|hers|herself|girl|woman|lady|mother|mom|mum|mommy|grandma|granny|grandmother|princess|queen|sister|aunt|daughter|wife|witch|fairy|ma'am|miss|mrs|ms)\b/gi;
const MALE = /\b(he|him|his|himself|boy|man|gentleman|father|dad|daddy|grandpa|grandfather|prince|king|brother|uncle|son|husband|wizard|sir|mr)\b/gi;
const SPECIES = /\b(cat|kitten|kitty|dog|puppy|pup|doggy|bear|teddy|rabbit|bunny|hare|fox|robot|android|bot|mouse|owl|bird|panda|pig|piglet|frog|lion|tiger|monkey|elephant|wolf|duck|penguin|cow|sheep|horse|squirrel|alien|monster|dragon)\b/i;

/** The object an action refers to: the nearest prop noun after the verb, else before it, else a default. */
function objectNear(sentence, from, act) {
  const after = sentence.slice(from, from + 48);
  let f = findProp(after), src = after;
  if (!f) { src = sentence.slice(Math.max(0, from - 60), from); f = findProp(src); }
  const type = f ? f.type : DEFAULT_OBJ[act];
  if (!type) return null;
  if (!f) return { type, color: null, implied: true };
  let color = null;
  if (f) { const pre = src.slice(Math.max(0, f.index - 22), f.index).toLowerCase().split(/[^a-z-]+/).filter(Boolean); for (let i = pre.length - 1; i >= 0 && i >= pre.length - 2; i--) if (COLOR_WORDS[pre[i]]) { color = COLOR_WORDS[pre[i]]; break; } }
  return { type, color };
}
export function parseProps(text) {
  return text.split(/,|;| and /).map((part) => {
    const f = findProp(part); if (!f) return null;
    let color = null; for (const w of part.toLowerCase().split(/[^a-z-]+/)) if (COLOR_WORDS[w]) color = COLOR_WORDS[w];
    return { type: f.type, color, high: /\b(tree|high|shelf|up there|top|branch|roof|stuck)\b/i.test(part) };
  }).filter(Boolean);
}

export function detectEmotion(text, hint = '') {
  const t = text + ' ' + hint;
  const scores = { happy: 0, sad: 0, angry: 0, scared: 0, surprised: 0, laugh: 0 };
  for (const [k, re] of Object.entries(EMOTION_WORDS)) {
    const g = new RegExp(re.source, 'gi');
    scores[k] += (t.match(g) || []).length;
  }
  if (/\?!|!\?/.test(text)) scores.surprised += 1.2;
  const bangs = (text.match(/!/g) || []).length;
  if (bangs && scores.happy >= scores.sad) scores.happy += 0.3 * bangs;
  if (/\.\.\.|…/.test(text)) scores.sad += 0.3;
  if (/<laugh>|<chuckle>/i.test(text)) scores.laugh += 2;
  if (/<sigh>|<sniffle>|<groan>/i.test(text)) scores.sad += 1.5;
  if (/<gasp>/i.test(text)) scores.surprised += 2;
  let best = 'neutral', bv = 0.45;
  for (const [k, v] of Object.entries(scores)) if (v > bv) { best = k; bv = v; }
  const intensity = Math.min(1, 0.45 + 0.2 * bv + 0.12 * bangs);
  return { emotion: best, intensity: best === 'neutral' ? 0.3 : intensity };
}

function normalizeEmotion(s) {
  if (!s) return null;
  s = s.toLowerCase();
  const map = [
    ['happy', /happ|joy|cheer|excit|glad|smil|proud|delight|playful|warm|kind|friendly|hopeful|eager/],
    ['laugh', /laugh|giggl|amus|chuckl/],
    ['sad', /sad|cry|upset|tear|sorrow|gloom|lonely|disappoint|sigh|tired|sleepy|sorry/],
    ['angry', /ang|mad|furious|annoy|grump|frustrat|stern|shout|yell/],
    ['scared', /scar|afraid|fear|nervous|terrif|worr|anxious|whisper|panic|shy/],
    ['surprised', /surpris|shock|amaz|astonish|wow|gasp|confus|curious|puzzl/],
    ['neutral', /calm|neutral|normal|flat|serious|thought/],
  ];
  for (const [k, re] of map) if (re.test(s)) return k;
  return null;
}

function parseSetting(text, prev) {
  const s = { place: prev?.place || 'park', time: prev?.time || 'day', weather: 'clear', text };
  let found = false;
  for (const [k, re] of PLACES) if (re.test(text)) { s.place = k; found = true; break; }
  for (const [k, re] of TIMES) if (re.test(text)) { s.time = k; found = true; break; }
  for (const [k, re] of WEATHERS) if (re.test(text)) { s.weather = k; break; }
  if (s.place === 'space' || s.place === 'underwater' || s.place === 'cave') s.weather = 'clear';
  if (s.place === 'snow' && s.weather === 'clear' && /snow/i.test(text)) s.weather = 'snow';
  s.found = found;
  return s;
}

function splitSentences(p) {
  // keep quotes intact; split on . ! ? followed by space + capital/quote
  const out = [];
  let buf = '', inQ = false;
  for (let i = 0; i < p.length; i++) {
    const c = p[i];
    buf += c;
    if (c === '"' || c === '“' || c === '”') inQ = c === '“' ? true : c === '”' ? false : !inQ;
    if (!inQ && /[.!?…]/.test(c)) {
      const rest = p.slice(i + 1);
      if (/^["”']?\s+["“A-Z]/.test(rest) || rest.trim() === '') {
        while (/["”']/.test(p[i + 1] || '')) { buf += p[++i]; }
        out.push(buf.trim()); buf = '';
      }
    }
  }
  if (buf.trim()) out.push(buf.trim());
  return out;
}

export function parseStory(raw) {
  const text = String(raw ?? '')
    .replace(/^\ufeff/, '').replace(/\r/g, '').replace(/[‘’]/g, "'")
    .replace(/[\p{Extended_Pictographic}\u200d\ufe0f]/gu, '')       // emojis cannot be spoken or used as names
    .split('\n').map((l) => l.replace(/\*\*|__|`/g, '').replace(/^\s*#+\s*/, '').replace(/[ \t]+$/, '')).join('\n');
  const lines = text.split('\n');
  const story = { title: '', characters: new Map(), scenes: [] };
  const charOrder = [];
  let scene = null;
  let lastSpeakers = [];
  let lastMentioned = null;

  const addChar = (name, desc = '') => {
    name = name.trim().replace(/\s+/g, ' ').replace(/\s+([.,:;!?])/g, '$1');
    if (name === name.toLowerCase() || name === name.toUpperCase()) name = name.toLowerCase().replace(/(^|[\s.-])([a-z])/g, (m, a, b) => a + b.toUpperCase());
    if (!name) return null;
    const key = name.toLowerCase();
    if (key === 'narrator') return null;
    for (const c of story.characters.values()) if (c.key === key) { if (desc && !c.desc) c.desc = desc; return c; }
    const c = { name, key, desc: desc.trim(), mentions: 0 };
    story.characters.set(key, c);
    charOrder.push(c);
    return c;
  };
  const findChar = (word) => story.characters.get(word.toLowerCase());
  const newScene = (settingText) => {
    scene = { setting: parseSetting(settingText || '', scene?.setting), beats: [], cast: new Set() };
    story.scenes.push(scene);
    return scene;
  };
  const ensureScene = (hintText) => scene || newScene(hintText || '');

  // ---------------------------------------------------------- pass 1: headers & character declarations
  let mode = null;
  const body = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    let m;
    if ((m = line.match(/^title\s*[:\-]\s*(.+)$/i))) { story.title = m[1].trim(); mode = null; continue; }
    if ((m = line.match(/^(characters|cast)\s*:\s*(.*)$/i))) {
      mode = 'chars';
      if (m[2].trim()) for (const part of m[2].split(/,(?![^()]*\))|;/)) {
        const mm = part.trim().match(/^([^(\-–:]+?)\s*(?:\((.*)\)|[\-–:]\s*(.*))?$/);
        if (mm) addChar(mm[1], mm[2] || mm[3] || '');
      }
      continue;
    }
    if (mode === 'chars' && /^[-*•]?\s*(scene|setting|location|props|objects|items|title|narrator|int\.|ext\.)\b/i.test(line)) mode = null;
    if (mode === 'chars') {
      if (!line) { mode = null; continue; }
      const mm = line.match(/^[-*•]?\s*([A-Za-z][\w' .]{0,30}?)\s*(?:\((.*)\))?\s*(?:[:\-–]\s*(.*))?$/);
      if (mm && (/^[-*•]/.test(line) || mm[2] || mm[3])) { addChar(mm[1], [mm[2], mm[3]].filter(Boolean).join(', ')); continue; }
      mode = null;
    }
    body.push(line);
  }
  if (!story.title) {
    const first = body.find((l) => l);
    if (first && first.length < 60 && !/[.!?:"]$/.test(first) && !/^(scene|setting|\[)/i.test(first)) {
      story.title = first.replace(/^#+\s*/, '');
      body.splice(body.indexOf(first), 1);
    }
  }

  // ---------------------------------------------------------- pass 2: discover names in prose
  const joined = body.join('\n');
  const attrRe = new RegExp(`(?:\\b(?:${ATTR_VERBS})\\s+([A-Z][a-z]+(?: [A-Z][a-z]+)?))|(?:\\b([A-Z][a-z]+)\\s+(?:${ATTR_VERBS})\\b)`, 'g');
  for (const m of joined.matchAll(attrRe)) {
    const n = m[1] || m[2];
    if (n && !STOP_NAMES.has(n.split(' ')[0])) addChar(n);
  }
  for (const m of joined.matchAll(/^\s*[-*]?\s*([A-Z][A-Za-z']{1,20}(?: [A-Z][A-Za-z']{1,20})?)\s*(?:\(([^)]*)\))?\s*:/gm)) {
    if (!RESERVED.has(m[1].toLowerCase()) && !STOP_NAMES.has(m[1])) addChar(m[1]);
  }
  for (const m of joined.matchAll(/\b(?:a|an|the)\s+(?:[a-z]+ ){0,3}?(cat|kitten|dog|puppy|bear|rabbit|bunny|fox|robot|mouse|owl|panda|pig|frog|lion|monkey|alien|dragon|penguin|wolf|duck)\s+(?:named|called)\s+([A-Z][a-z]+)/g)) {
    const c = addChar(m[2]); if (c && !c.desc.includes(m[1])) c.desc = (c.desc + ' ' + m[1]).trim();
  }
  for (const m of joined.matchAll(/\b([A-Z][a-z]+),?\s+(?:(?:is|was) )?(?:the|a|an)\s+(?:[a-z]+ ){0,3}?(cat|kitten|dog|puppy|bear|rabbit|bunny|fox|robot|mouse|owl|panda|pig|frog|lion|monkey|alien|dragon|penguin|wolf|duck|girl|boy|woman|man|princess|prince|king|queen|wizard|witch|pirate)\b/g)) {
    if (STOP_NAMES.has(m[1])) continue;
    const c = addChar(m[1]); if (c && !c.desc.toLowerCase().includes(m[2])) c.desc = (c.desc + ' ' + m[2]).trim();
  }
  // recurring capitalized words mid-sentence are probably names too
  const counts = {};
  for (const m of joined.matchAll(/(?<=[a-z,;] )([A-Z][a-z]{2,})\b/g)) if (!STOP_NAMES.has(m[1])) counts[m[1]] = (counts[m[1]] || 0) + 1;
  for (const [n, c] of Object.entries(counts)) if (c >= 2 && !PLACES.some(([, re]) => re.test(n))) addChar(n);
  // ...and capitalized words that keep acting as a subject, even at the start of sentences
  const subj = {};
  const NOT_NAME = /ly$|^(It|This|That|There|These|Those|Its|Once|Soon|Today|Tomorrow|Tonight|Yesterday|Morning|Night|Everyone|Everybody|Nobody|Someone|Something|Nothing|Nobody|People)$/;
  for (const m of joined.matchAll(/(?:^|[.!?]\s+|\n|\b(?:and|with|to|at|for|but|then)\s+)([A-Z][a-z]{2,})\b(?=\s+(?:and\s+[A-Z]|\w+ed\b|was\b|is\b|had\b|has\b|went\b|ran\b|said\b|saw\b|took\b|gave\b|ate\b|threw\b|caught\b|swung\b|got\b|felt\b|made\b|kicks?\b|picks?\b|walks?\b|runs?\b|jumps?\b))/g)) {
    const n = m[1];
    if (STOP_NAMES.has(n) || NOT_NAME.test(n) || PLACES.some(([, re]) => re.test(n)) || TIMES.some(([, re]) => re.test(n))) continue;
    subj[n] = (subj[n] || 0) + 1;
  }
  for (const [n, c] of Object.entries(subj)) if (c >= 2 || joined.split(new RegExp(`\\b${n}\\b`)).length - 1 >= 2) addChar(n);

  const nameRe = () => {
    const names = [...story.characters.values()].map((c) => c.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).sort((a, b) => b.length - a.length);
    return names.length ? new RegExp(`\\b(${names.join('|')})\\b`, 'gi') : null;
  };
  let NAMES = nameRe();
  const namesIn = (s) => (NAMES ? [...s.matchAll(NAMES)].map((m) => ({ c: findChar(m[1]), i: m.index })) : []);

  /** Find actions in a sentence, with subject and optional target. */
  const actionsIn = (sentence, defaultWho) => {
    const out = [];
    const found = namesIn(sentence);
    for (const [act, re] of ACTIONS) {
      const g = new RegExp(re.source, 'gi');
      for (const m of sentence.matchAll(g)) {
        if (out.some((o) => Math.abs(o.at - m.index) < 3)) continue;
        let who = null;
        const before = found.filter((f) => f.i < m.index);
        const between = before.length ? sentence.slice(before[before.length - 1].i, m.index) : sentence.slice(0, m.index);
        if (/\b(they|both|everyone|everybody|together|all of them|(the |two |three |four |all )*friends)\b/i.test(between) || /\b(they|both|everyone|together)\b/i.test(sentence.slice(Math.max(0, m.index - 25), m.index))) who = '*';
        else if (act === 'carry' && found.length) who = found[0].c.name; // participle: belongs to the sentence subject
        else if (before.length) who = before[before.length - 1].c.name;
        else if (/\b(he|she|it)\b/i.test(sentence.slice(0, m.index))) who = lastMentioned || defaultWho;
        else if (/^\s*$/.test(sentence.slice(0, m.index))) who = defaultWho || lastMentioned; // "[jumps]": the stage direction's own subject
        else continue; // "some people arrive", "the wine was poured": nobody we know does this
        if (!who) continue;
        const after = found.filter((f) => f.i > m.index && f.i - m.index < 40 && f.c.name !== who);
        const target = after[0]?.c.name || (act === 'hug' || act === 'give' ? before.length > 1 ? before[before.length - 2].c.name : null : null);
        const obj = OBJ_ACTS.has(act) ? objectNear(sentence, m.index + m[0].length, act) : null;
        if (act === 'look' && obj) continue;
        out.push({ who, act, target, at: m.index, obj });
      }
    }
    return out.sort((a, b) => a.at - b.at).map(({ at, ...r }) => r);
  };

  const pushLine = (who, txt, emoHint, extraActs = []) => {
    const sc = ensureScene(txt);
    txt = txt.trim();
    if (!txt) return;
    const det = detectEmotion(txt, emoHint && !normalizeEmotion(emoHint) ? emoHint : '');
    let emotion = normalizeEmotion(emoHint) || det.emotion;
    let intensity = normalizeEmotion(emoHint) ? 0.85 : det.intensity;
    const acts = [...extraActs];
    if (who === 'Narrator') {
      for (const a of actionsIn(txt, lastMentioned)) acts.push(a);
      for (const f of namesIn(txt)) { sc.cast.add(f.c.name); f.c.mentions++; lastMentioned = f.c.name; }
    } else {
      sc.cast.add(who);
      lastMentioned = who;
      if (emotion === 'laugh' && !acts.some((a) => a.act === 'laugh')) acts.push({ who, act: 'laugh' });
    }
    for (const a of acts) if (a.who !== '*') sc.cast.add(a.who);
    sc.beats.push({ type: 'line', who, text: txt, emotion, intensity, acts });
  };

  // ---------------------------------------------------------- pass 3: walk the body
  let paragraph = [];
  const flushParagraph = () => {
    if (!paragraph.length) return;
    const p = paragraph.join(' ').replace(/\s+/g, ' ').trim();
    paragraph = [];
    if (!p) return;
    // a sentence that names a place can open a new scene
    const firstSentence = splitSentences(p)[0] || p;
    const st = parseSetting(firstSentence, scene?.setting);
    const placeChanged = st.found && (!scene || st.place !== scene.setting.place || st.time !== scene.setting.time);
    if (!scene) newScene(p);
    else if (st.found && scene.beats.length < 3) { scene.setting = { ...st, text: scene.setting.text + ' ' + firstSentence }; }
    else if (placeChanged && scene.beats.length >= 2 && /\b(in|at|to|into|inside|reached|arrived|went|came|that night|next morning|later|the next day)\b/i.test(firstSentence)) newScene(firstSentence);

    const parts = p.split(/(["“][^"”]+["”])/);
    for (let i = 0; i < parts.length; i++) {
      const seg = parts[i];
      if (!seg || !seg.trim()) continue;
      const isQuote = /^["“]/.test(seg);
      if (!isQuote) {
        // strip attribution fragments adjoining quotes; narrate the rest
        let s = seg;
        if (i > 0 && /^["“]/.test(parts[i - 1] || '')) s = s.replace(new RegExp(`^\\s*,?\\s*(?:(?:${ATTR_VERBS})\\s+[A-Z][a-z]+(?: [A-Z][a-z]+)?|(?:[A-Z][a-z]+|he|she|they|it)\\s+(?:${ATTR_VERBS}))[^.!?]*[.!?]?`, ''), '');
        if (i + 1 < parts.length) s = s.replace(new RegExp(`(?:[A-Z][a-z]+|he|she|they)\\s+(?:${ATTR_VERBS})(?:\\s+\\w+ly)?\\s*[,:]?\\s*$`), '');
        for (const sent of splitSentences(s)) {
          const words = sent.split(/\s+/).filter(Boolean).length;
          if (words >= 3 && /[A-Za-z]/.test(sent)) pushLine('Narrator', sent);
          else if (words) { const acts = actionsIn(sent, lastMentioned); if (acts.length) scene.beats.push({ type: 'act', acts }); }
        }
        continue;
      }
      // dialogue: find attribution next to the quote
      const quote = seg.slice(1, -1).trim().replace(/[,;]$/, '.');
      const after = parts[i + 1] || '', before = parts[i - 1] || '';
      let who = null, verb = null, adverb = null, m;
      const vRe = `(${ATTR_VERBS})`;
      if ((m = after.match(new RegExp(`^\\s*,?\\s*${vRe}\\s+([A-Z][a-z]+(?: [A-Z][a-z]+)?)(?:\\s+(\\w+ly))?`)))) { verb = m[1]; who = m[2]; adverb = m[3]; }
      else if ((m = after.match(new RegExp(`^\\s*,?\\s*([A-Z][a-z]+)\\s+${vRe}(?:\\s+(\\w+ly))?`)))) { who = m[1]; verb = m[2]; adverb = m[3]; }
      else if ((m = after.match(new RegExp(`^\\s*,?\\s*(he|she|they|it)\\s+${vRe}(?:\\s+(\\w+ly))?`, 'i')))) { who = lastMentioned; verb = m[2]; adverb = m[3]; }
      else if ((m = before.match(new RegExp(`([A-Z][a-z]+)\\s+${vRe}(?:\\s+(\\w+ly))?\\s*[,:]?\\s*$`)))) { who = m[1]; verb = m[2]; adverb = m[3]; }
      else if ((m = before.match(new RegExp(`\\b(he|she|they)\\s+${vRe}(?:\\s+(\\w+ly))?\\s*[,:]?\\s*$`, 'i')))) { who = lastMentioned; verb = m[2]; adverb = m[3]; }
      if (who && findChar(who)) who = findChar(who).name;
      else if (who && !STOP_NAMES.has(who)) { who = addChar(who).name; NAMES = nameRe(); }
      else who = null;
      if (!who) {
        // alternate between the last two speakers, else the last mentioned character
        if (lastSpeakers.length >= 2) who = lastSpeakers[lastSpeakers.length - 2];
        else if (lastSpeakers.length === 1) {
          const other = charOrder.find((c) => c.name !== lastSpeakers[0]);
          who = other ? other.name : addChar(lastSpeakers[0] === 'Friend' ? 'Hero' : 'Friend').name;
          NAMES = nameRe();
        }
        else who = lastMentioned || charOrder[0]?.name || addChar('Hero').name;
      }
      const hint = [VERB_EMOTION[verb] || '', adverb || ''].join(' ');
      // actions described right after the attribution belong to the speaker
      const tail = after.split(/[.!?]/)[0] || '';
      const acts = verb ? actionsIn(tail.replace(new RegExp(`\\b(${ATTR_VERBS})\\b`, 'g'), ''), who).filter((a) => a.act !== 'laugh' || verb === 'laughed') : [];
      pushLine(who, quote, hint, acts);
      lastSpeakers.push(who);
      if (lastSpeakers.length > 4) lastSpeakers.shift();
    }
  };

  for (const rawLine of body) {
    const line = rawLine.trim();
    let m;
    if (!line) { flushParagraph(); continue; }
    if ((m = line.match(/^(?:#+\s*)?(?:scene|setting|location|int\.|ext\.)\s*\d*\s*[:.\-–]?\s*(.*)$/i)) && !/^scene[a-z]/i.test(line)) {
      flushParagraph();
      newScene(m[1] || line);
      continue;
    }
    if (/^(the end|fin)\.?$/i.test(line)) { flushParagraph(); continue; }
    if ((m = line.match(/^(?:props|objects|items)\s*:\s*(.*)$/i))) { flushParagraph(); ensureScene(''); scene.props = [...(scene.props || []), ...parseProps(m[1])]; continue; }
    if ((m = line.match(/^[\[(](.+)[\])]$/))) {
      flushParagraph();
      ensureScene(m[1]);
      const acts = actionsIn(m[1], lastMentioned);
      for (const f of namesIn(m[1])) { scene.cast.add(f.c.name); lastMentioned = f.c.name; }
      if (acts.length) scene.beats.push({ type: 'act', acts, text: m[1] });
      else if (/\b(pause|beat|silence|wait)\b/i.test(m[1])) scene.beats.push({ type: 'pause', seconds: 1.2 });
      continue;
    }
    if ((m = line.match(/^[-*]?\s*([A-Za-z][A-Za-z' .]{0,30}?)\s*(?:\(([^)]*)\))?\s*:\s*(.+)$/)) && !RESERVED.has(m[1].toLowerCase().trim()) || (m && /^narrator$/i.test(m[1].trim()))) {
      flushParagraph();
      const name = m[1].trim();
      let txt = m[3];
      // inline stage directions inside dialogue: "Mia: (jumps) Look!" or "[waves]"
      const inline = [];
      txt = txt.replace(/[\[(]([^\])]+)[\])]/g, (_, d) => { inline.push(d); return ' '; }).trim();
      if (/^narrator$/i.test(name)) { pushLine('Narrator', txt, m[2]); continue; }
      const c = findChar(name) || addChar(name);
      NAMES = nameRe();
      const acts = [];
      let hint = m[2] || '';
      for (const d of inline) {
        const a = actionsIn(d, c.name);
        if (a.length) acts.push(...a.map((x) => ({ ...x, who: x.who === '*' ? '*' : x.who })));
        else hint += ' ' + d;
      }
      if (m[2]) { const a = actionsIn(m[2], c.name); if (a.length) acts.push(...a); }
      pushLine(c.name, txt, hint, acts);
      lastSpeakers.push(c.name);
      continue;
    }
    paragraph.push(line);
  }
  flushParagraph();

  if (!story.scenes.length) newScene('park');
  // ---------------------------------------------------------- finish characters
  const all = [...story.characters.values()];
  for (const c of all) {
    const ctx = joined.split('\n').filter((l) => !/^\s*[-*]?\s*[A-Za-z][\w' .]{0,30}?\s*(\([^)]*\))?\s*:/.test(l) || /^\s*narrator/i.test(l)).join(' ').replace(/"[^"]*"|“[^”]*”/g, ' ').split(/(?<=[.!?])\s+/).filter((s) => new RegExp(`\\b${c.name}\\b`, 'i').test(s) && namesIn(s).filter((f) => f.c !== c).length === 0).join(' ');
    const desc = c.desc.toLowerCase();
    let f = (desc.match(FEMALE) || []).length * 3, mm = (desc.match(MALE) || []).length * 3;
    f += (ctx.match(FEMALE) || []).length; mm += (ctx.match(MALE) || []).length;
    c.gender = f > mm ? 'f' : mm > f ? 'm' : 'n';
    const sp = (c.desc.match(SPECIES) || [])[1];
    c.species = sp ? sp.toLowerCase() : 'human';
  }
  story.characters = all.filter((c) => story.scenes.some((s) => s.cast.has(c.name)) || c.desc);
  for (const s of story.scenes) {
    s.cast = [...s.cast].filter((n) => story.characters.some((c) => c.name === n));
    for (const b of s.beats) if (b.acts) b.acts = b.acts.flatMap((a) => (a.who === '*' ? (a.obj ? [{ ...a, who: s.cast[0] }] : s.cast.map((n) => ({ ...a, who: n }))) : [a])).filter((a) => s.cast.includes(a.who));
  }
  story.scenes = story.scenes.filter((s) => s.beats.length);
  if (!story.title) story.title = 'My Cartoon';
  return story;
}

export { normalizeEmotion, EMOTION_ACTIONS };
