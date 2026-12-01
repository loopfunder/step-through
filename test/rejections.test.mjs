import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';
import { checkLesson, loadExisting, loadSpec, parseLesson } from '../tools/desk-check/lesson.mjs';
import { run } from '../src/algorithms.js';
import { fingerprint } from '../tools/desk-check/lib/fingerprint.mjs';
const seed = (id) => JSON.parse(readFileSync('lessons/' + id + '.json'));
const base = seed('a002'), text = JSON.stringify(base), spec = loadSpec('desk/items', 'a002');
const check = (doc, s = spec) => checkLesson(JSON.stringify(doc), 'a002', s);
const change = (fn) => {
  const d = structuredClone(base);
  fn(d);
  return d;
};

test('strict file boundary and lexical traps', () => {
  for (
    const bad of [
      '',
      '[]',
      'null',
      text + '{}',
      text.slice(0, -1),
      text + ' '.repeat(4096),
      '\ufeff' + text,
      '\0' + text,
      text.replace('"id"', '"id":"a002","\\u0069d"'),
      text.replace('"id"', '"__proto__":0,"id"'),
      text.replace('"id"', '"constructor":0,"id"'),
      text.replace('"id"', '"prototype":0,"id"'),
      text.replace('"id"', '"bogus":[[[[[0]]]]],"id"'),
      text.replace('"id"', '"bad":"\\u00z1","id"'),
      text.replace('"id"', '"bad":"\\g","id"'),
      text.replace('"Last', '"\nLast'),
      ...['1e1000', '1e-1000', '5.00000000000000001', '5e0', '-0', '01', 'NaN', 'Infinity'].map((n) =>
        text.replace('[1,2,3,4,5,0]', '[1,2,3,4,' + n + ',0]')
      ),
    ]
  ) {
    assert.throws(() => checkLesson(bad, 'a002', spec), undefined, bad.slice(0, 120));
  }
  assert.doesNotThrow(() => checkLesson(text.padEnd(4096), 'a002', spec));
  assert.throws(() => checkLesson(text.padEnd(4097), 'a002', spec), /large/);
});
test('only known fields and a single printable sentence are allowed', () => {
  for (
    const mutate of [
      (d) => delete d.statement,
      (d) => d.trace = [],
      (d) => d.spec = spec,
      (d) => d.author = 'Editor',
      (d) => d.id = 'a003',
      (d) => d.algorithm = 'toString',
      (d) => d.algorithm = ['insertion-sort'],
      (d) => d.input.target = 3,
      (d) => d.title = '',
      (d) => d.title = ' A title',
      (d) => d.title = 'Z'.repeat(61),
      (d) => d.title = 'x\u202ey',
      (d) => d.title = '<b>Hi</b>',
      (d) => d.title = 'www.example.org',
      (d) => d.statement = 'Two sentences. Here.',
      (d) => d.statement = 'Few words.',
      (d) => d.statement = 'A - - b.',
      (d) => d.statement = 'lower case in here.',
      (d) => d.statement = 'A ' + 'x '.repeat(90) + 'end.',
      (d) => d.statement = 'A word hides \u200bhere.',
      (d) => d.statement = 'This has no period',
      (d) => d.question.kind = 'cost',
      (d) => d.question.prompt = 'Pick zero',
      (d) => d.question.correct = '2',
      (d) => d.question.correct = -1,
      (d) => d.question.correct = 4,
      (d) => d.question.correct = 1,
      (d) => d.question.answers.pop(),
      (d) => d.question.answers[0] = 5,
      (d) => d.question.answers[0] = 6,
      (d) => d.question.answers[0] = -1,
      (d) => d.question.answers[0] = '0',
      (d) => d.question.answers = null,
      (d) => d.input.values = [],
      (d) => d.input.values = Array(13).fill(1),
      (d) => d.input.values[0] = 100,
      (d) => d.input.values[0] = -100,
      (d) => d.input.values[0] = false,
    ]
  ) assert.throws(() => check(change(mutate)));
  for (
    const s of [
      undefined,
      {},
      { ...spec, foo: 1 },
      { ...spec, size: 4 },
      { ...spec, target: 4 },
      { ...spec, target: 0 },
      { ...spec, algorithm: 'constructor' },
      { ...spec, property: 'constructor' },
      { ...spec, algorithm: 'bfs', property: 'routes' },
    ]
  ) assert.throws(() => checkLesson(text, 'a002', s));
  assert.throws(() => parseLesson(text, '../../a002'));
});
test('array ordering, interval endpoints and repeated intervals', () => {
  for (
    const item of [
      ['binary-search', { values: [1, 2, 2, 3], target: 2 }],
      ['binary-search', { values: [1, 3, 2, 4], target: 1 }],
      ['binary-search', { values: [1, 2, 3, 4], target: 100 }],
      ['binary-search', { values: [1, 2, 3, 4] }],
      ...[[-1, 2], [3, 3], [4, 3], [2, 100], ['0', 1], [1, 2, 3], [0, 1]].map(
        (p) => ['interval-schedule', { intervals: [[0, 1], [1, 3], [2, 4], p] }],
      ),
      ['interval-schedule', { intervals: [[0, 1]] }],
      ['interval-schedule', { intervals: Array(13).fill([0, 1]) }],
      ['union-find', { pairs: [['A', 'B'], ['B', 'A'], ['B', 'C'], ['C', 'A']] }],
      ['union-find', { pairs: [['A', 'B']] }],
    ]
  ) assert.throws(() => run(...item));
});
test('graph domains, reachability, direction, weights and cyclic padding', () => {
  const x = seed('a001').input;
  for (
    const part of [
      { start: 'X' },
      { goal: 'S' },
      { start: 'T', goal: 'S' },
      { edges: [] },
      { edges: [...x.edges, ...x.edges] },
      ...[['S', 'S', 1], ['a', 'T', 2], ['AA', 'T', 0], ['X', 'Y', 2], ['A', 'X', 2], ['X', 'T', 2], [
        'T',
        'A',
        2,
      ], ['B', 'A', 2, 4]].map((e) => ({ edges: [...x.edges, e] })),
      ...[-1, 31, 0.1, '2', null].map((v) => ({ edges: x.edges.map(([a, b]) => [a, b, v]) })),
      { edges: x.edges.slice(1) },
      { edges: [...x.edges, ['X', 'Y', 0], ['Y', 'X', 0]] },
      { edges: [...x.edges, ['A', 'B', 1], ['B', 'A', 0]] },
      { edges: Array(22).fill(['S', 'T', 1]) },
      { edges: [...x.edges, ...'CDEF'.split('').flatMap((v) => [['S', v, 1], [v, 'T', 1]])] },
    ]
  ) {
    assert.throws(() => run('dijkstra', { ...x, ...part }));
  }
  assert.throws(() => run('bfs', x));
});
function key(a, x) {
  run(a, x);
  return fingerprint(a, x);
}
test('exact copy equivalences ignore labels, presentation and ordering only where appropriate', () => {
  const a = 'insertion-sort';
  assert.equal(key(a, { values: [5, 2, 5, 1] }), key(a, { values: [15, 7, 15, -1] }));
  assert.notEqual(key(a, { values: [5, 2, 5, 1] }), key(a, { values: [5, 2, 4, 1] }));
  assert.equal(
    key('binary-search', { values: [3, 5, 7, 9], target: 6 }),
    key('binary-search', { values: [0, 1, 4, 6], target: 2 }),
  );
  const intervals = [[1, 4], [5, 8], [2, 6], [6, 10]];
  assert.equal(
    key('interval-schedule', { intervals }),
    key('interval-schedule', { intervals: intervals.toReversed().map((p) => p.map((t) => 2 * t + 3)) }),
  );
  const pairs = [['A', 'F'], ['C', 'B'], ['A', 'C'], ['F', 'B'], ['F', 'C']];
  const rename = (v) => ({ A: 'Z', F: 'Y', C: 'W', B: 'X' })[v];
  for (let mask = 0; mask < 32; mask++) {
    assert.equal(
      key('union-find', { pairs }),
      key('union-find', { pairs: pairs.map((p, i) => (mask >> i & 1 ? p.toReversed() : p).map(rename)) }),
    );
  }
  assert.notEqual(key('union-find', { pairs }), key('union-find', { pairs: pairs.toReversed() }));
  for (const id of ['a001', 'a003']) {
    const { algorithm, input } = seed(id);
    const rename = (v) => ({ S: 'A', A: 'T', B: 'Z', T: 'B' })[v];
    const edges = input.edges.toReversed().map(([u, v, ...w]) => [rename(u), rename(v), ...w]);
    assert.equal(key(algorithm, input), key(algorithm, { start: 'A', goal: 'B', edges }));
  }
  const changed = change((d) => {
    d.title = 'Another title';
    d.input.values = d.input.values.map((v) => v + 8);
  });
  assert.throws(
    () => checkLesson(JSON.stringify(changed), 'a002', spec, loadExisting('lessons')),
    /copy of lessons\/a002/,
  );
});
test('zero weights, equal keys, touching intervals and a last-probe miss', () => {
  assert.equal(
    run('dijkstra', { start: 'S', goal: 'T', edges: [['S', 'T', 3], ['S', 'A', 0], ['A', 'T', 0]] }).answer,
    0,
  );
  assert.equal(run('insertion-sort', { values: [2, 2, 2, 2] }).metrics.shifts, 0);
  assert.equal(run('interval-schedule', { intervals: [[0, 1], [1, 2], [2, 3], [3, 4]] }).answer, 4);
  assert.equal(run('binary-search', { values: [2, 4, 6, 8], target: 9 }).metrics['deep-miss'], 1);
});
test('trusted gate handoff and final verdict for add, wrong answer, copy, missing base and removal', () => {
  const dir = mkdtempSync(join(tmpdir(), 'lesson-test-'));
  const call = (name, ...args) =>
    spawnSync(process.execPath, ['tools/desk-check/' + name + '.mjs', ...args], { encoding: 'utf8' });
  try {
    const existing = join(dir, 'existing');
    mkdirSync(existing);
    const gate = join(dir, 'gate.json'), submission = join(dir, 'submission.json');
    const handoff = { kind: 'add', item_id: 'a002', path: 'lessons/a002.json', file: 'submission.json' };
    const check = (...extra) => call('lesson', '--gate', gate, '--out', dir, ...extra);
    const args = ['--existing', existing, '--specs', 'desk/items'];
    const final = () => call('final', '--out', dir, '--stage', 'lesson').status;
    assert.equal(final(), 1);
    writeFileSync(gate, JSON.stringify(handoff));
    writeFileSync(submission, text);
    assert.equal(check(...args).status, 0);
    assert.equal(final(), 0);
    for (
      const partial of [args.slice(0, 2), args.slice(2), [
        '--existing',
        existing,
        '--specs',
        join(dir, 'missing'),
      ]]
    ) {
      assert.equal(check(...partial).status, 1);
      assert.equal(final(), 1);
    }
    writeFileSync(submission, JSON.stringify(change((d) => d.question.correct = 0)));
    assert.equal(check(...args).status, 1);
    assert.equal(final(), 1);
    for (const bytes of [Buffer.from([0xff]), Buffer.from('\ufeff' + text), Buffer.from(text + '\0')]) {
      writeFileSync(submission, bytes);
      assert.equal(check(...args).status, 1);
    }
    writeFileSync(submission, text);
    writeFileSync(join(existing, 'a001.json'), JSON.stringify({ ...base, id: 'a001' }));
    assert.match(check(...args).stdout, /copy of lessons\/a001/);
    assert.equal(final(), 1);
    writeFileSync(join(existing, 'a001.json'), '{');
    assert.equal(check(...args).status, 1);
    assert.equal(final(), 1);
    writeFileSync(gate, JSON.stringify({ ...handoff, kind: 'remove' }));
    assert.equal(check().status, 0);
    assert.equal(final(), 0);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
test('changing every fare to another unit preserves the weighted lesson', () => {
  const x = seed('a001').input;
  const scaled = { ...x, edges: x.edges.map(([u, v, w]) => [u, v, w * 2]) };
  assert.equal(key('dijkstra', x), key('dijkstra', scaled));
  scaled.edges[0][2]++;
  assert.notEqual(key('dijkstra', x), key('dijkstra', scaled));
});
