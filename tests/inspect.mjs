// node tests/inspect.mjs <corpus-file | random-N> [from] [to]
import { readFileSync } from 'node:fs';
import { buildMovie } from './audit.mjs';
import { generateStory, generateProse } from './gen.mjs';
import { SAMPLES } from '../static/js/samples.js';
import { posAt } from '../static/js/animate.js';
const [name, from = 0, to = 1e9] = process.argv.slice(2);
const text = name.startsWith('random-') ? generateStory(+name.slice(7)) : name.startsWith('prose-') ? generateProse(+name.slice(6)) : name.startsWith('sample:') ? Object.entries(SAMPLES).find(([k]) => k.startsWith(name.slice(7).trim()))[1] : readFileSync(new URL('./corpus/' + name, import.meta.url), 'utf8');
const { story, movie } = buildMovie(text);
const inWin = (a, b) => b >= +from && a <= +to;
console.log(text.split('\n').filter(Boolean).map((l) => '  | ' + l).join('\n'));
movie.scenes.forEach((s, i) => console.log(`scene ${i} ${s.t0.toFixed(2)}-${s.t1.toFixed(2)} ${s.setting.place} cast=${s.cast}`));
for (const p of Object.values(movie.props)) console.log('prop', p.key, p.color, p.segs.map((g) => `${g.t.toFixed(2)}:${g.mode}${g.who ? '/' + g.who : ''}${g.hand === 'F' ? '(F)' : ''}${g.to ? '->' + g.to : ''}${g.x != null ? '@' + g.x.toFixed(0) : ''}`).join(' '));
for (const tr of Object.values(movie.tracks)) {
  console.log(`${tr.name}: moves ` + tr.moves.filter((m) => inWin(m.t0, m.t1)).map((m) => `${m.t0.toFixed(2)}-${m.t1.toFixed(2)} ${m.x0.toFixed(0)}->${m.x1.toFixed(0)} ${m.style}`).join(' | '));
  console.log(`   acts ` + tr.acts.filter((a) => inWin(a.t0, a.t1)).map((a) => `${a.type}@${a.t0.toFixed(2)}-${a.t1.toFixed(2)}`).join(' '));
  console.log(`   talks ` + tr.talks.filter((a) => inWin(a.t0, a.t1)).map((a) => `${a.t0.toFixed(2)}-${a.t1.toFixed(2)}`).join(' ') + `   x@from=${posAt(tr, +from).x.toFixed(0)}`);
}
