// Seeded random story generator: mixes every verb, object, emotion, setting and species the engine knows.
import { rng } from '../static/js/util.js';

const NAMES = ['Ava', 'Bo', 'Cleo', 'Dex', 'Elle', 'Finn', 'Gia', 'Hugo', 'Isla', 'Jax', 'Kiki', 'Leo', 'Mo', 'Nia', 'Oz', 'Pia', 'Quinn', 'Rui', 'Sol', 'Tess'];
const DESCS = ['girl, ponytail, blue shirt', 'boy, spiky hair, red shirt', 'cat, orange', 'dog, brown', 'robot, silver', 'old wizard, grey beard', 'rabbit, white', 'bear, chubby', 'fox', 'little girl, curly hair, pink dress', 'man, glasses, green jacket', 'woman, long black hair', 'alien, green', 'mouse, grey', 'frog', 'princess, yellow dress', 'pirate, black hat', 'penguin', 'monster, purple', 'grandma, glasses'];
const PLACES = ['park', 'forest', 'beach', 'city', 'home', 'castle', 'snow', 'desert', 'cave', 'space', 'underwater', 'kitchen', 'office', 'cafe', 'classroom', 'bedroom', 'library', 'train station', 'hospital', 'supermarket', 'garden', 'farm', 'lake', 'rooftop', 'workshop', 'street'];
const TIMES = ['morning', 'day', 'sunset', 'night'];
const WEATHER = ['', '', '', 'rain', 'snow', 'windy'];
const EMOS = ['', '', 'happy', 'sad', 'angry', 'scared', 'surprised', 'laugh', 'excited', 'nervous'];
const LINES = ['Look at that!', 'I am so happy today!', 'Oh no, what happened?', 'Hello there!', 'Yes, of course.', 'No way!', 'Hmm, I wonder...', 'Thank you so much!', 'Stop it right now!', 'Help! Help!', 'Hooray, we did it!', "I don't know.", 'Can we go home now?', 'Wow, that is amazing.', '<laugh> That is so funny!', 'I miss my friend...'];
const PROPS = ['phone', 'laptop', 'newspaper', 'letter', 'suitcase', 'bag', 'keys', 'camera', 'bottle of wine', 'wine glass', 'plate', 'bread', 'pot', 'hammer', 'broom', 'watering can', 'candle', 'ring box', 'photo', 'map', 'ticket', 'teddy bear', 'toolbox', 'ball', 'red ball', 'kite', 'balloon', 'book', 'cookie', 'apple', 'cake', 'cup of tea', 'guitar', 'umbrella', 'box', 'gift', 'flower', 'wand', 'stick', 'rope', 'lantern', 'rock', 'juggling balls'];
const SOLO = ['paces', 'sighs', 'checks his watch', 'kneels', 'sits', 'jumps', 'waves', 'dances', 'cheers', 'claps', 'cries', 'laughs', 'thinks', 'searches around', 'sits', 'sleeps', 'falls', 'spins', 'nods', 'shrugs', 'bows', 'trembles', 'stomps', 'yawns', 'does jumping jacks', 'leaves', 'enters', 'juggles', 'skips rope', 'dribbles the ball'];
const WITH_TARGET = ['kisses', 'shakes hands with', 'proposes to', 'runs to', 'walks to', 'hugs', 'points at', 'looks at', 'throws the ball to', 'kicks the ball to', 'waves his wand at'];
const WITH_OBJ = ['calls on the', 'checks the', 'types on the', 'takes a photo with the', 'waters the plants with the', 'sweeps with the', 'hammers with the', 'raises the', 'pours the', 'cooks with the', 'writes the', 'picks up the', 'eats the', 'drinks the', 'reads the', 'plays the', 'flies the', 'lets go of the', 'opens the', 'puts down the', 'lifts the', 'pushes the', 'swings the', 'holds the', 'gives the'];

export function generateStory(seed) {
  const r = rng('story' + seed);
  const n = r.int(1, 5);
  const names = [...NAMES].sort(() => r() - 0.5).slice(0, n);
  let s = `Title: Random Story ${seed}\nCharacters:\n` + names.map((nm) => `- ${nm}: ${r.pick(DESCS)}`).join('\n') + '\n\n';
  const scenes = r.int(1, 3);
  for (let k = 0; k < scenes; k++) {
    s += `Scene: ${r.pick(PLACES)}, ${r.pick(TIMES)}${(() => { const w = r.pick(WEATHER); return w ? ', ' + w : ''; })()}\n`;
    if (r() < 0.5) s += `Props: ${Array.from({ length: r.int(1, 3) }, () => r.pick(PROPS) + (r() < 0.2 ? ' (stuck high in a tree)' : '')).join(', ')}\n`;
    const beats = r.int(3, 12);
    for (let b = 0; b < beats; b++) {
      const who = r.pick(names), other = r.pick(names);
      const roll = r();
      if (roll < 0.35) { const e = r.pick(EMOS); s += `${who}${e ? ` (${e})` : ''}: ${r.pick(LINES)}\n`; }
      else if (roll < 0.5) s += `[${who} ${r.pick(SOLO)}]\n`;
      else if (roll < 0.65) s += `[${who} ${r.pick(WITH_TARGET)} ${other}]\n`;
      else if (roll < 0.85) { const v = r.pick(WITH_OBJ); s += `[${who} ${v} ${r.pick(PROPS)}${v.startsWith('gives') ? ' to ' + other : ''}]\n`; }
      else if (roll < 0.93) s += `Narrator: ${who} ${r.pick(SOLO)} while ${other} ${r.pick(WITH_OBJ)} ${r.pick(PROPS)}.\n`;
      else s += `[${who} ${r.pick(WITH_OBJ)} ${r.pick(PROPS)} and ${r.pick(SOLO)}]\n`;
    }
    s += '\n';
  }
  return s;
}

// Prose stories: quotes with and without attribution, pronouns, actions inside sentences, place changes.
const SAY = ['said', 'asked', 'shouted', 'whispered', 'laughed', 'cried', 'replied', 'gasped'];
const ADV = ['', '', ' happily', ' sadly', ' angrily', ' nervously', ' quietly'];
const PROSE_ACTS = ['called her mother on the phone', 'typed on the laptop', 'took a photo', 'watered the plants', 'swept the floor', 'fixed the chair with a hammer', 'poured the wine', 'raised a glass to {o}', 'cooked soup', 'wrote a letter', 'proposed to {o}', 'kissed {o}', 'shook hands with {o}', 'paced back and forth', 'sighed', 'checked his watch', 'sat down', 'carried a suitcase', 'read the newspaper','picked up the ball', 'threw the ball to {o}', 'kicked the ball to {o}', 'ate an apple', 'drank some tea', 'read a book', 'played the guitar', 'flew a kite',
  'let go of the kite', 'hugged {o}', 'ran to {o}', 'walked to {o}', 'jumped', 'danced', 'waved at {o}', 'opened an umbrella', 'juggled', 'skipped rope', 'lifted a heavy box',
  'pushed the box', 'gave {o} a cookie', 'cried', 'laughed', 'sat down', 'fell asleep', 'fell', 'spun around', 'left', 'came back'];
const PLACES_PROSE = ['in the kitchen', 'at the office', 'in a little cafe', 'at the train station', 'in the hospital', 'on the rooftop', 'in the garden', 'at the farm', 'by the lake', 'in the workshop', 'on a busy street', 'in the library', 'in the bedroom','in the park', 'at the beach', 'in the dark forest', 'in the big city', 'at home', 'in the snowy mountains', 'in outer space', 'in the castle', 'in a cave', 'under the sea', 'in the desert'];
export function generateProse(seed) {
  const r = rng('prose' + seed);
  const kinds = ['girl', 'boy', 'cat', 'dog', 'bear', 'rabbit', 'fox', 'robot', 'mouse', 'old man', 'little girl'];
  const n = r.int(1, 4);
  const cast = [...NAMES].sort(() => r() - 0.5).slice(0, n).map((nm) => ({ nm, kind: r.pick(kinds) }));
  const pro = (c) => (/girl|woman/.test(c.kind) ? 'She' : /boy|man/.test(c.kind) ? 'He' : 'It');
  let s = r() < 0.5 ? `The ${r.pick(['Big', 'Lost', 'Funny', 'Brave', 'Secret'])} ${r.pick(['Day', 'Ball', 'Adventure', 'Kite', 'Picnic'])}\n\n` : '';
  s += cast.map((c) => `${c.nm} was a ${r.pick(['curious', 'brave', 'little', 'clumsy', 'happy'])} ${c.kind}.`).join(' ') + '\n\n';
  const paras = r.int(2, 6);
  for (let p = 0; p < paras; p++) {
    const sents = [];
    if (r() < 0.4) sents.push(`${r.pick(['One morning', 'That night', 'Later', 'The next day', 'Suddenly'])}, they were ${r.pick(PLACES_PROSE)}.`);
    for (let k = r.int(1, 4); k > 0; k--) {
      const c = r.pick(cast), o = r.pick(cast).nm;
      const roll = r();
      if (roll < 0.35) sents.push(`"${r.pick(LINES).replace(/<[^>]+>\s*/g, '')}" ${r.pick(SAY)} ${c.nm}${r.pick(ADV)}.`);
      else if (roll < 0.5) sents.push(`${c.nm} ${r.pick(SAY)}, "${r.pick(LINES).replace(/<[^>]+>\s*/g, '')}"`);
      else if (roll < 0.58) sents.push(`"${r.pick(LINES).replace(/<[^>]+>\s*/g, '')}"`);
      else if (roll < 0.8) sents.push(`${c.nm} ${r.pick(PROSE_ACTS).replace('{o}', o)}.`);
      else if (roll < 0.9) sents.push(`${pro(c)} ${r.pick(PROSE_ACTS).replace('{o}', o)}.`);
      else sents.push(`${c.nm} and ${o} ${r.pick(['danced', 'laughed', 'jumped', 'cheered'])} together.`);
    }
    s += sents.join(' ') + '\n\n';
  }
  return s;
}
