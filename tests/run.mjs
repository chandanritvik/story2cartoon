// Robustness suite: node tests/run.mjs [randomCount] [--from seed] [--verbose] [--only name]
import { readdirSync, readFileSync } from 'node:fs';
import { auditStory, summarize } from './audit.mjs';
import { generateStory, generateProse } from './gen.mjs';
import { SAMPLES } from '../static/js/samples.js';

const args = process.argv.slice(2);
const count = +(args.find((a) => /^\d+$/.test(a)) || 40);
const verbose = args.includes('--verbose');
const only = args.includes('--only') ? args[args.indexOf('--only') + 1] : null;
const from = args.includes('--from') ? +args[args.indexOf('--from') + 1] : 0;
const dir = new URL('./corpus/', import.meta.url);
const cases = readdirSync(dir).filter((f) => f.endsWith('.txt')).sort().map((f) => ({ name: f, text: readFileSync(new URL(f, dir), 'utf8') }));
for (const [k, v] of Object.entries(SAMPLES)) cases.unshift({ name: 'sample: ' + k, text: v });
for (let i = from; i < from + count; i++) cases.push({ name: `random-${i}`, text: generateStory(i) });
for (let i = from; i < from + count; i++) cases.push({ name: `prose-${i}`, text: generateProse(i) });

const byKind = {};
let failed = 0;
const t0 = Date.now();
for (const c of cases) {
  if (only && !c.name.includes(only)) continue;
  const { issues, story } = auditStory(c.text);
  for (const i of issues) byKind[i.kind] = (byKind[i.kind] || 0) + 1;
  if (issues.length) failed++;
  if (issues.length || verbose) {
    console.log(`${issues.length ? '✗' : '✓'} ${c.name}  ${summarize(story)}`);
    for (const i of issues.slice(0, 8)) console.log(`    [${i.kind}] ${i.t0.toFixed(2)}${i.t1 > i.t0 ? '-' + i.t1.toFixed(2) : ''}s ${i.msg}`);
    if (issues.length > 8) console.log(`    … ${issues.length - 8} more`);
  }
}
console.log(`\n${cases.length - failed}/${cases.length} clean in ${((Date.now() - t0) / 1000).toFixed(1)}s`, JSON.stringify(byKind));
process.exitCode = failed ? 1 : 0;
