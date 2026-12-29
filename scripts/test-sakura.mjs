// Run with Node 24 from the Sonora workspace.
import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { SongDirector, markRefrains } from '../src/features/visualizers/sakura/SongDirector.ts';

test('synced lyric pairs cue a build and a single petal release', () => {
  const director = new SongDirector();
  const dispose = markRefrains('test', [
    { text: 'One', startMs: 12000 },
    { text: 'Two', startMs: 16000 },
    { text: 'Three', startMs: 21000 },
    { text: 'One!', startMs: 51000 },
    { text: 'TWO', startMs: 54000 },
  ]);
  let bursts = 0;
  for (let t = 0; t < 30000; t += 50) {
    director.update(.05, 'test', t, 120000, true, false, false, false, .3, .16);
    if (t === 8000) assert.equal(director.section, 'build');
    if (t === 12000) assert.equal(director.section, 'chorus');
    if (director.bloom === 1) bursts++;
  }
  assert.equal(bursts, 1);
  dispose();
  director.update(.05, 'test', 12000, 120000, true, false, false, false, .3, .16);
  assert.equal(director.section, 'verse');
  assert.equal(director.bloom, 0);
});

test('onsets are gated, silence is quiet, and pause clears impulses', () => {
  const d = new SongDirector();
  const tick = (time, energy, active=true) =>
    d.update(.05, 'foo', time, 100000, active, true, true, false, energy, .85);
  tick(0, 0);
  assert.equal(d.pulse, 0);
  tick(50, .54);
  assert.ok(d.downbeat && d.pulse > .7);
  tick(100, .54);
  assert.equal(d.downbeat, false);
  tick(150, 0, false);
  assert.deepEqual([d.section, d.pulse, d.swell, d.bloom], ['idle', 0, 0, 0]);
});

test('sustained energy increase, track switch and outro', () => {
  const d = new SongDirector();
  for (let ms=0; ms<19000; ms+=50) {
    d.update(.05, 'foo', ms, 100000, true, true, false, false, ms<17000?.12:.9, .3);
  }
  assert.equal(d.section, 'chorus');
  d.update(.05, 'bar', 200, 100000, true, false, false, false, .3, .3);
  assert.equal(d.section, 'intro');
  assert.equal(d.bloom, 0);
  d.update(.05, 'bar', 99000, 100000, true, false, false, false, .3, .3);
  assert.equal(d.section, 'outro');
});
