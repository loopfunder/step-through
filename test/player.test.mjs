import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const player = await import('../src/player.js');
const lesson = JSON.parse(readFileSync(new URL('../lessons/a001.json', import.meta.url)));
test('a prediction unlocks exactly one replayable trace with bounded forward and backward moves', () => {
  assert.equal(typeof player.practice, 'function');
  const session = player.practice(lesson);
  assert.equal(session.frame, null);
  session.move(1);
  assert.equal(session.frame, null);
  assert.equal(session.predict(0), false);
  assert.equal(session.index, 0);
  const first = session.frame;
  session.move(-1);
  assert.equal(session.frame, first);
  session.move(1);
  assert.notEqual(session.frame, first);
  session.move(-1);
  assert.equal(session.frame, first);
  for (let i = 0; i < 100; i++) session.move(1);
  assert.equal(session.index, session.total - 1);
  assert.match(session.frame.move, /Settle T at distance 3/);
  session.reset();
  assert.equal(session.frame, null);
  assert.equal(session.predict(1), true);
});

test('an unsuccessful binary search explains the empty final window', () => {
  const session = player.practice({
    algorithm: 'binary-search',
    input: {values: [2,4,6,8],target: 7},
    question: {answers:[0,1,2,3]},
  });
  session.predict(3);
  while (session.index < session.total-1) session.move(1);
  assert.match(session.frame.move,/absent/i);
});
