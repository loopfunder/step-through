import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import {
  checkLesson,
  checkOriginalLesson,
  checkPublishedLesson,
  loadSpec,
} from '../tools/desk-check/lesson.mjs';
import { decisionDistance } from '../tools/desk-check/lib/quality.mjs';

const source = (name) => readFileSync(new URL(name, import.meta.url), 'utf8');
for (
  const [tier, id, deficit] of [
    ['starter', 'a007', '2 distinct examined edge costs, this slot needs at least 3 (1 more)'],
    ['standard', 'a019', '2 runs of select or skip decisions, this slot needs at least 3 (1 more)'],
    ['showcase', 'a029', '0 grounded wrong choices, this slot needs at least 3 (3 more)'],
  ]
) {
  test(tier + ' independently authored study clears its limits, shortcut fails', () => {
    const spec = loadSpec('desk/items', id);
    const check = (suffix) => checkLesson(source('./fixtures/quality/' + id + suffix + '.json'), id, spec);
    assert.ok(check('').profile);
    const { quality, ...original } = spec;
    assert.ok(checkOriginalLesson(source('./fixtures/quality/' + id + '-lazy.json'), id, original).key);
    assert.throws(() => check('-lazy'), { message: deficit });
  });
}
test('one change over twelve decisions remains a near-copy', () => {
  const a = Array.from({ length: 12 }, (_, i) => String(i));
  const b = [...a];
  b[8] = 'x';
  assert.equal(decisionDistance(a, b), 8);
  assert.equal(decisionDistance(a, a), 0);
});

test('a different fare with the same lesson decisions fails even with original text and answers', () => {
  const id = 'a007', spec = loadSpec('desk/items', id);
  const text = source('./fixtures/quality/a007.json');
  const peer = { ...checkLesson(text, id, spec), name: 'a031.json' };
  const doc = JSON.parse(text);
  doc.input.edges[1][2] = 4;
  doc.input.edges[2][2] = 3;
  doc.question.answers = [4, 9, 3, 7];
  assert.throws(
    () => checkLesson(JSON.stringify(doc), id, spec, [peer]),
    /0 percent decision distance.*at least 12/,
  );
});

test('only publication of the exact archived bytes receives historical admission', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'step-through-history-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  mkdirSync(join(root, 'desk'));
  const id = 'a007', spec = loadSpec('desk/items', id);
  const text = source('./fixtures/quality/a007-lazy.json');
  writeFileSync(
    join(root, 'desk/legacy.json'),
    JSON.stringify({ [id]: createHash('sha256').update(text).digest('hex') }),
  );
  assert.ok(checkPublishedLesson(text, id, spec, [], root).profile);
  assert.throws(() => checkPublishedLesson(text + ' ', id, spec, [], root), /2 distinct examined/);
  assert.throws(() => checkLesson(text, id, spec), /2 distinct examined/);
  const peer = { ...checkPublishedLesson(text, id, spec, [], root), name: 'a001.json' };
  assert.throws(() => checkPublishedLesson(text, id, spec, [peer], root), /relabelled copy/);
});

test('omitting a trusted limit fails closed even for a polished input', () => {
  const id = 'a007', text = source('./fixtures/quality/a007.json');
  for (const key of ['moves', 'variety', 'grounded', 'distance']) {
    const spec = loadSpec('desk/items', id);
    delete spec.quality[key];
    assert.throws(() => checkLesson(text, id, spec), /base quality limits/);
  }
});

test('a finished peer retains its stricter distance requirement when a later slot is easier', () => {
  const spec = loadSpec('desk/items', 'a029'), text = source('./fixtures/quality/a029.json');
  const peer = { ...checkLesson(text, 'a029', spec), name: 'a029.json' };
  const next = JSON.parse(text);
  next.id = 'a023';
  next.input.values.splice(0, 3, 6, 12, 8);
  const proposed = JSON.stringify(next);
  const easier = { ...spec, quality: { ...spec.quality, distance: 16 } };
  const candidate = checkLesson(proposed, next.id, easier);
  assert.equal(decisionDistance(candidate.profile.series, peer.profile.series), 18);
  assert.throws(
    () => checkLesson(proposed, next.id, easier, [peer]),
    /18 percent decision distance.*at least 20/,
  );
});
