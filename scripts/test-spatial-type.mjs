// Run with node --test scripts/test-spatial-type.mjs (Node 24).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { compileSpatialCanvas, findActiveSpatialPosition } from '../src/utils/spatialTypeDirector.ts';

function timed(text, lineIndex, startMs = lineIndex * 4200, durationMs = 4200) {
  return {
    text, lineIndex, startMs, durationMs, endMs: startMs + durationMs,
    words: text.split(/\s+/),
  };
}

const lines = [
  timed('Drift down the river (down the river) follow the sunlight (hey)', 0),
  timed('a little bit further along the winding road', 1, 4200, 2100),
  timed('(a little bit farther along the winding road)', 2, 6300, 2100),
  timed('and still the stars shine (still they shine) in the night', 3, 8400),
  timed('we will reach the ocean by sunrise (oh yes)', 4, 12600),
  timed('let the water carry us', 5, 16800),
];

test('posters, backing vocals, tracking shots and a final accent follow phrase structure', () => {
  const blocks = compileSpatialCanvas(lines);
  assert.deepEqual(blocks.map((b) => b.archetype), [
    'mixed-poster', 'stacked-editorial', 'horizontal-ribbon', 'hero-climax', 'horizontal-ribbon',
  ]);
  assert.equal(blocks[0].rows.length, 4);
  assert.equal(blocks[1].rows.length, 4);
  assert.equal(blocks[3].rows.at(-2).words[0].text, 'SUNRISE');
  assert.equal(blocks[3].rows.at(-1).kind, 'response');
  assert.ok(blocks[4].words.some((word) => word.outline));
});

test('dense and multilingual lines keep every word once, in order, including after motion changes', () => {
  const long = Array.from({ length: 73 }, (_, i) => 'w' + i).join(' ');
  const input = [...lines, timed(long, 6), timed('तुम कहाँ हो (यहीं हूँ)', 7)];
  for (const reduced of [false, true]) {
    const blocks = compileSpatialCanvas(input, reduced);
    const words = blocks.flatMap((block) => block.rows.flatMap((row) => row.words));
    assert.deepEqual(words.map((w) => w.text.toLowerCase()), input.flatMap((l) => l.words).map((s) => s.toLowerCase()));
    assert.ok(blocks.every((b) => b.words.length <= 24));
    if (reduced) assert.ok(blocks.every((b) => b.archetype !== 'horizontal-ribbon'));
    for (let i = 1; i < words.length; i++) assert.ok(words[i].startMs >= words[i - 1].endMs);
  }
});

test('seeks, exact boundaries, gaps and unsynced loops resolve from the clock alone', () => {
  const blocks = compileSpatialCanvas([timed('Morning', 0, 500, 400), timed('Nightfall', 1, 3200, 500)]);
  const at = (time) => findActiveSpatialPosition(blocks, time, true);
  assert.equal(at(0).word, -1);
  assert.equal(at(500).word, 0);
  assert.equal(at(2000).gap, true);
  assert.equal(at(3200).index, 1);
  assert.equal(at(750).index, 0);
  assert.equal(findActiveSpatialPosition(blocks, 4200, false).time, 500);
  assert.equal(findActiveSpatialPosition([], 0, false).gap, true);
  const song = compileSpatialCanvas(lines);
  for (const block of song) {
    block.words.forEach((word, i) => {
      const pos = findActiveSpatialPosition(song, word.startMs, true);
      assert.equal(pos.index, block.index);
      assert.equal(pos.word, i);
    });
  }
});
