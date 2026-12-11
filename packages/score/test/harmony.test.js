import { test } from 'node:test';
import assert from 'node:assert/strict';
import { harmony, MUSIC_STYLES } from '@story2cartoon/score';

test('styles and progressions exist for every mood', () => {
  assert.deepEqual(MUSIC_STYLES, ['cinematic', 'jazz', 'acoustic', 'lofi']);
  for (const mood of ['happy', 'calm', 'romantic', 'sad', 'tense', 'mystery', 'triumphant']) {
    assert.ok(harmony.PROGRESSIONS[mood]?.length, mood);
    for (const prog of harmony.PROGRESSIONS[mood]) for (const [, q] of prog) assert.ok(harmony.CHORDS[q], `${mood}: ${q}`);
  }
});
test('voice leading keeps chords in range and moves little', () => {
  let center = 62, prev = null, totalMove = 0;
  for (const [root, q] of harmony.PROGRESSIONS.romantic[0].concat(harmony.PROGRESSIONS.romantic[0])) {
    const notes = harmony.voice(harmony.CHORDS[q].map((iv) => (60 + root + iv) % 12), center);
    assert.ok(notes.every((m) => m >= 52 && m <= 74));
    const c = notes.reduce((s, m) => s + m, 0) / notes.length;
    if (prev != null) totalMove += Math.abs(c - prev);
    prev = center = c;
  }
  assert.ok(totalMove / 7 < 4, `average voice movement ${totalMove / 7} semitones`);
});
test('equal temperament', () => { assert.equal(harmony.mtof(69), 440); assert.ok(Math.abs(harmony.mtof(81) - 880) < 1e-9); });
