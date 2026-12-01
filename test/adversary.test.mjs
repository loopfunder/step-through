import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, truncateSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { checkLesson, checkOriginalLesson, loadExisting, parseLesson } from '../tools/desk-check/lesson.mjs';

const kinds = {
  'binary-search': 'last-probe',
  'insertion-sort': 'last-shifts',
  bfs: 'hops',
  dijkstra: 'cost',
  'union-find': 'merges',
  'interval-schedule': 'selected',
};

// Follow an insertion rank through successively sliced arrays. A miss sits
// between two ranks and can never equal an index.
function search({ values, target }) {
  const exact = values.indexOf(target);
  const rank = exact < 0 ? values.filter((value) => value < target).length - 0.5 : exact;
  let indexes = values.map((_, index) => index), last, probes = 0;
  while (indexes.length) {
    const middle = Math.ceil(indexes.length / 2) - 1;
    last = indexes[middle];
    probes++;
    if (rank === last) break;
    indexes = rank < last ? indexes.slice(0, middle) : indexes.slice(middle + 1);
  }
  const deepest = 2 ** (probes - 1) <= values.length && 2 ** probes > values.length;
  return {
    answer: last,
    size: values.length,
    metrics: { 'deep-hit': +(deepest && exact >= 0), 'deep-miss': +(deepest && exact < 0) },
  };
}

// The original last key is the last of its ties in the sorted row.
// Count adjacent exchanges with a bubble pass to get the total shifts.
function insertion({ values }) {
  const row = [...values];
  let shifts = 0;
  for (let end = row.length - 1; end > 0; end--) {
    for (let i = 0; i < end; i++) {
      if (row[i] <= row[i + 1]) continue;
      [row[i], row[i + 1]] = [row[i + 1], row[i]];
      shifts++;
    }
  }
  const answer = row.length - 1 - row.lastIndexOf(values.at(-1));
  return { answer, size: row.length, metrics: { shifts } };
}

// Dynamic programming by exact edge count. Each pass builds fresh costs and
// multiplicities from the previous length, with no priority queue or traversal.
function graph({ start, goal, edges }, weighted) {
  const vertices = new Set(edges.flatMap(([a, b]) => [a, b]));
  let layer = new Map([[start, { cost: 0, count: 1 }]]);
  let answer = Infinity, routes = 0;
  for (let length = 1; length < vertices.size; length++) {
    const next = new Map();
    for (const [a, b, weight = 1] of edges) {
      const prefix = layer.get(a);
      if (!prefix) continue;
      const cost = prefix.cost + weight;
      const prior = next.get(b);
      if (!prior || cost < prior.cost) next.set(b, { cost, count: prefix.count });
      else if (cost === prior.cost) prior.count += prefix.count;
    }
    const end = next.get(goal);
    if (end && end.cost < answer) ({ cost: answer, count: routes } = end);
    layer = next;
  }
  const metrics = weighted ? { saving: edges.find(([a, b]) => a === start && b === goal)[2] - answer } : { routes };
  return { answer, size: vertices.size, metrics };
}

function union({ pairs }) {
  const components = [...new Set(pairs.flat())].map((vertex) => [vertex]);
  const initial = components.length;
  for (const [a, b] of pairs) {
    const left = components.find((members) => members.includes(a));
    const right = components.findIndex((members) => members.includes(b));
    if (left !== components[right]) left.push(...components.splice(right, 1)[0]);
  }
  const answer = initial - components.length;
  return { answer, size: pairs.length, metrics: { redundant: pairs.length - answer } };
}

// For each time, either inherit the optimum or append an interval ending at it.
function schedule({ intervals }) {
  const best = [0];
  for (let time = 1; time <= 99; time++) {
    best[time] = best[time - 1];
    for (const [a, b] of intervals) if (b === time) best[time] = Math.max(best[time], 1 + best[a]);
  }
  return { answer: best[99], size: intervals.length, metrics: { skips: intervals.length - best[99] } };
}

const oracle = {
  'binary-search': search,
  'insertion-sort': insertion,
  bfs: (input) => graph(input, false),
  dijkstra: (input) => graph(input, true),
  'union-find': union,
  'interval-schedule': schedule,
};

function lesson(algorithm, input, id = 'a004', answer = oracle[algorithm](input).answer) {
  const candidates = [...new Set([answer, 0, 1, 2, 3])].slice(0, 4).reverse();
  return {
    id, algorithm, input,
    title: 'A boundary case',
    statement: 'The trace shows the computed result.',
    question: { kind: kinds[algorithm], answers: candidates, correct: candidates.indexOf(answer) },
  };
}

function readJson(path) {
  return JSON.parse(readFileSync(new URL(path, import.meta.url)));
}

function official(id, source = 'lessons') {
  return {
    doc: readJson(`../${source}/${id}.json`),
    spec: readJson(`../desk/items/${id}.json`).spec,
  };
}

function specimen(algorithm, input, id) {
  const expected = oracle[algorithm](input);
  return {
    doc: lesson(algorithm, input, id, expected.answer),
    expected,
    spec: {
      algorithm, size: expected.size,
      property: Object.keys(expected.metrics).find((name) => expected.metrics[name] > 0) ??
        Object.keys(expected.metrics)[0],
      target: Math.max(1, ...Object.values(expected.metrics)),
    },
  };
}

const encode = JSON.stringify;
const ROOT = new URL('../', import.meta.url);
const seeds = loadExisting(fileURLToPath(new URL('../lessons/', import.meta.url)));

function generator(seed) {
  let state = seed;
  const draw = (n) => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return Math.floor(state * n / 2 ** 32);
  };
  function shuffle(list) {
    const result = [...list];
    for (let i = result.length - 1; i > 0; i--) {
      const j = draw(i + 1);
      [result[i], result[j]] = [result[j], result[i]];
    }
    return result;
  }
  return { draw, shuffle };
}

function inputs(algorithm, { draw, shuffle }, trial) {
  const length = 4 + trial % 9;
  const vertices = shuffle('ABCDEFGHIJKLMNOPQRSTUVWXYZ').slice(0, 4 + trial % 4);
  const direct = [vertices[0], vertices.at(-1)];
  const ascendingPairs = vertices.flatMap((a, i) => vertices.slice(i + 1).map((b) => [a, b]));
  switch (algorithm) {
    case 'binary-search': {
      const values = shuffle(Array.from({ length: 197 }, (_, i) => i - 98)).slice(0, length).sort((a, b) => a - b);
      return { values, target: trial % 2 ? values[draw(length)] : trial % 3 ? draw(199) - 99 : 99 };
    }
    case 'insertion-sort':
      return { values: Array.from({ length }, () => trial % 3 ? draw(199) - 99 : draw(4)) };
    case 'bfs':
    case 'dijkstra': {
      // Mix diamonds and chains to vary shortest-route multiplicity, then add forward edges.
      const backbone = trial % 2
        ? vertices.slice(1, -1).flatMap((v) => [[direct[0], v], [v, direct[1]]])
        : vertices.slice(1).map((v, i) => [vertices[i], v]);
      const edges = ascendingPairs.filter(([a, b]) =>
        backbone.some(([u, v]) => a === u && b === v) ||
        (a === direct[0] && b === direct[1] ? algorithm === 'dijkstra' : draw(3) === 0)
      );
      return {
        start: direct[0], goal: direct[1],
        edges: shuffle(edges).map((edge) => algorithm === 'bfs' ? edge : [...edge, draw(31)]),
      };
    }
    case 'union-find':
      return { pairs: shuffle(ascendingPairs).slice(0, length).map((edge) => draw(2) ? edge.reverse() : edge) };
    case 'interval-schedule': {
      const points = trial % 2 ? [0, 1, 2, 3, 4, 5, 99] : [0, 7, 18, 22, 35, 50, 76, 99];
      return { intervals: shuffle(points.flatMap((a, i) => points.slice(i + 1).map((b) => [a, b]))).slice(0, length) };
    }
  }
}

for (const algorithm of Object.keys(oracle)) {
  test(`independent ${algorithm} oracle agrees on 144 generated lessons and their item verdicts`, () => {
    const random = generator(0xa56f3102 + Object.keys(oracle).indexOf(algorithm));
    let matches = 0, wrongTargets = 0;
    const signatures = new Set();
    for (let trial = 0; trial < 144; trial++) {
      const input = inputs(algorithm, random, trial);
      signatures.add(encode(input));
      const { doc, expected, spec } = specimen(algorithm, input);
      // Vary answer positions independently of the comparison algorithms.
      doc.question.answers = random.shuffle(doc.question.answers);
      doc.question.correct = doc.question.answers.indexOf(expected.answer);
      const { trace, ...actual } = parseLesson(encode(doc), doc.id).result;
      assert.deepEqual(actual, expected, `case ${trial}: ${encode(input)}`);
      assert.ok(trace.length >= 1 && trace.length <= 100);
      assert.throws(() => parseLesson(encode({
        ...doc, question: { ...doc.question, correct: (doc.question.correct + 1) % 4 },
      }), doc.id), /marked answer is wrong/);
      if (expected.metrics[spec.property] === spec.target) {
        assert.equal(checkOriginalLesson(encode(doc), doc.id, spec).result.answer, expected.answer);
        matches++;
      }
      assert.throws(() => checkOriginalLesson(encode(doc), doc.id, { ...spec, target: spec.target + 1 }), /slot requires/);
      wrongTargets++;
    }
    assert.ok(signatures.size >= 125);
    assert.ok(matches > 0);
    assert.equal(wrongTargets, 144);
  });
}

test('all official seeds and original launch witnesses agree with the independent judgement and copy catalogue', () => {
  const existing = [];
  const count = existsSync(new URL('../witnesses/build.mjs', import.meta.url)) ? 33 : 3;
  for (let n = 1; n <= count; n++) {
    const id = 'a' + String(n).padStart(3, '0');
    const { doc, spec } = official(id, n <= 3 ? 'lessons' : 'witnesses');
    const expected = oracle[doc.algorithm](doc.input);
    assert.equal(expected.metrics[spec.property], spec.target, id);
    assert.equal(doc.question.answers[doc.question.correct], expected.answer, id);
    const { quality, ...launchSpec } = spec;
    const check = n <= 3 ? checkLesson : checkOriginalLesson;
    const { key, profile } = check(encode(doc), id, n <= 3 ? spec : launchSpec, existing);
    existing.push({ key, profile, name: id + '.json' });
  }
});

test('escaped spellings, four container levels, and the inclusive byte and text limits', () => {
  const { doc, spec } = official('a003');
  doc.title = "0" + " W,'-W".repeat(9) + ' WW W';
  assert.equal(doc.title.length, 60);
  doc.statement = 'A B C ' + 'D'.repeat(173) + '.';
  assert.equal(doc.statement.length, 180);
  const escaped = encode(doc).replace('"title"', '"t\\u0069tle"').replace('"S"', '"\\u0053"');
  assert.equal(checkLesson(escaped.padEnd(4094, ' ') + '\r\n', doc.id, spec).doc.title, doc.title);
  assert.throws(() => checkLesson(escaped.padEnd(4097), doc.id, spec), /4096 bytes/);
  for (const [title, statement] of [
    ['Z', 'A B C D.'],
    ["0 A, B's 2-", 'A B C D2.'],
    ['7', 'A  B   C D.'],
  ]) {
    assert.doesNotThrow(() => checkLesson(encode({ ...doc, title, statement }), doc.id, spec));
  }
  for (const [key, choices] of Object.entries({
    title: ['', 'W'.repeat(61), ' W', 'W ', '-W', 'W\n', 'W\tW', 'Wé', 'W<', 'W.'],
    statement: [
      'A B C.', 'A B 2 D.', 'a B C D.', 'A B C D-.', 'A B C D .', 'A B C D. ',
      'A B C D.\n', 'A B C D', 'A B C. D.', 'A B C D\u0000.', 'A B C Dé.', doc.statement.replace('D.', 'DD.'),
    ],
  })) {
    for (const value of choices) {
      assert.throws(() => checkLesson(encode({ ...doc, [key]: value }), doc.id, spec), new RegExp(key));
    }
  }
});

test('malformed JSON rejects raw, escaped and equivalent numeric spellings', () => {
  const { doc } = official('a002');
  const good = encode(doc);
  for (const raw of [
    '', 'null', '[]', '{', good.slice(0, -1), good + 'null', good + '\u00a0',
    '\ufeff' + good, '\0' + good, good.replace('"id":', '"\\u0069d":"a002","id":'),
    good.replace('"input":{', '"input":{"values":[],"v\\u0061lues":[],"ignored":'),
    ...['__proto__', 'constructor', 'prototype', '\\u005f_proto__'].map(
      (key) => good.replace('"input":{', '"input":{"' + key + '":0,')
    ),
    good.replace('"title":', '"extra":' + '['.repeat(1500) + '0' + ']'.repeat(1500) + ',"title":'),
    good.replace('"Last', '"Bad\\uD800Last'),
    good.replace('"Last', '"Bad\\x41Last'),
    good.replace('"Last', '"Bad\nLast'),
    ...['-0', '-00', '01', '+1', '1.', '.1', '1.0000000000000000001', '1e0', '1E-9999',
      '1e9999', '0x1', 'Infinity', 'NaN', true, null, '"1"', '9'.repeat(1024)].map(
      (number) => good.replace('[1,2,3,4,5,0]', '[' + number + ',2,3,4,5,0]')
    ),
  ]) assert.throws(() => parseLesson(raw, doc.id), undefined, raw.slice(0, 100));
});

test('duplicate-key errors identify the offset without replaying untrusted display controls', () => {
  const { doc } = official('a002');
  const repeatedKey = encode({ ...doc, ['\u202eUNTRUSTED']: 0 }).replace(/}$/, ',"\\u202eUNTRUSTED":0}');
  assert.throws(() => parseLesson(repeatedKey, doc.id), /^Error: duplicate key at character \d+$/);
});

function answerBounds(doc, upper) {
  const correctAnswer = doc.question.answers[doc.question.correct];
  doc.question.answers = [...new Set([0, upper, correctAnswer, 1, 2])].slice(0, 4);
  const answerAt = doc.question.answers.indexOf(correctAnswer);
  [doc.question.answers[answerAt], doc.question.answers[3]] = [doc.question.answers[3], correctAnswer];
  doc.question.correct = 3;
  assert.doesNotThrow(() => parseLesson(encode(doc), doc.id));
  for (const change of [
    (q) => q.answers.pop(), (q) => q.answers.push(4), (q) => q.answers[0] = q.answers[1],
    (q) => q.answers[1] = upper + 1, (q) => q.answers[0] = -1,
    (q) => q.answers[0] = String(q.answers[0]), (q) => q.correct = 4,
    (q) => q.correct = -1, (q) => q.correct = '3', (q) => q.correct = 2,
    (q) => q.kind = 'invented-question', (q) => q.prompt = 'Pick a choice', (q) => delete q.kind,
  ]) {
    const bad = structuredClone(doc);
    change(bad.question);
    assert.throws(() => parseLesson(encode(bad), doc.id));
  }
}

test('numeric extremes, maximum useful trace, ties, and answer limits for each algorithm', () => {
  const full = [...'ABCDEFG'].flatMap((a, i, names) =>
    names.slice(i + 1).map((b, j) => [a, b, a === 'A' && b === 'G' ? 30 : j === 0 ? 0 : 29])
  );
  const pairs = full.slice(0, 12).map(([a, b]) => [a, b]);
  const intervals = [[0, 1], [0, 2], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 7], [7, 8], [8, 9], [9, 10], [10, 99]];
  const reverse = [99, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, -99];
  const edgeList = [['A', 'C'], ['C', 'Z']];
  const cases = [
    ['binary-search', { values: [-99, 0, 1, 99], target: -99 }, 3],
    ['binary-search', { values: reverse.toReversed(), target: 99 }, 11],
    ['insertion-sort', { values: [-99, 99, 99, -99] }, 3],
    ['insertion-sort', { values: reverse }, 11],
    ['bfs', { start: 'A', goal: 'Z', edges: [...edgeList, ['A', 'B'], ['B', 'Z']] }, 3],
    ['bfs', { start: 'A', goal: 'G', edges: full.map(([a, b]) => [a, b]) }, 6],
    ['dijkstra', { start: 'A', goal: 'Z', edges: [...edgeList.map((e) => [...e, 0]), ['A', 'Z', 30]] }, 30],
    ['dijkstra', { start: 'A', goal: 'G', edges: full }, 30],
    ['union-find', { pairs: [['A', 'B'], ['C', 'A'], ['B', 'C'], ['Z', 'A']] }, 4],
    ['union-find', { pairs }, 12],
    ['interval-schedule', { intervals: [[0, 2], [1, 2], [2, 98], [98, 99]] }, 4],
    ['interval-schedule', { intervals }, 12],
  ];
  for (const [algorithm, input, upper] of cases) answerBounds(lesson(algorithm, input), upper);
  const { doc } = specimen('insertion-sort', { values: reverse });
  assert.equal(parseLesson(encode(doc), doc.id).result.trace.length, 88);
  assert.equal(parseLesson(encode(lesson('dijkstra', cases[7][1])), 'a004').result.answer, 0);
});

test('tuple counts, vertex reachability, and bounds reject just outside their domains', () => {
  const inputsByAlgorithm = {
    'binary-search': [
      { values: [-99, 0, 99], target: 0 }, { values: Array.from({ length: 13 }, (_, i) => i), target: 12 },
      { values: [-100, 0, 1, 99], target: 0 }, { values: [-99, 0, 1, 100], target: 0 },
      { values: [-99, 0, 1, 99], target: -100 }, { values: [-99, 0, 1, 99], target: 100 },
      { values: [-99, 0, 0, 99], target: 0 }, { values: [-99, 1, 0, 99], target: 0 },
      { values: [-99, 0, 1, 99] }, { values: [-99, 0, 1, 99], target: 0, sorted: true },
    ],
    'insertion-sort': [
      { values: [0, 0, 0] }, { values: Array(13).fill(0) }, { values: ['0', 1, 2, 3] },
      { values: [0, 1, 1, 0], target: 0 },
    ],
    'interval-schedule': [
      { intervals: [[0, 1], [1, 2], [2, 3]] },
      { intervals: Array.from({ length: 13 }, (_, i) => [i, i + 1]) },
      ...[[-1, 2], [0, 100], [1, 1], [99, 2], [0, 1], ['0', 1], [3], [1, 2, 3]].map(
        (extra) => ({ intervals: [[0, 1], [1, 2], [2, 3], extra] })
      ),
    ],
    'union-find': [
      { pairs: [['A', 'B'], ['A', 'C'], ['B', 'C']] },
      { pairs: [...'ABCDEFG'].flatMap((a, i, nodes) => nodes.slice(i + 1).map((b) => [a, b])).slice(0, 13) },
      ...[['B', 'A'], ['A', 'A'], ['a', 'D'], ['AA', 'D'], ['Ａ', 'D'], ['A', 'D', 2], ['A', 1]].map(
        (extra) => ({ pairs: [['A', 'B'], ['A', 'C'], ['B', 'C'], extra] })
      ),
      { pairs: [['A', 'B'], ['C', 'D'], ['E', 'F'], ['G', 'H']] },
    ],
    bfs: [
      { start: 'A', goal: 'B', edges: [['A', 'B']] },
      { start: 'A', goal: 'B', edges: [['A', 'B'], ['B', 'A']] },
      { start: 'A', goal: 'H', edges: [...'ABCDEFG'].map((a, i) => [a, 'BCDEFGH'[i]]) },
      ...[[['B', 'A']], [['C', 'B']], [['A', 'D']], [['D', 'C']], [['D', 'E'], ['E', 'D']], [['A', 'C', 0]],
        [['A', 'B']], [['C', 'C']]].map((more) => ({ start: 'A', goal: 'C', edges: [['A', 'B'], ['B', 'C'], ...more] })),
      { start: 'A', goal: 'A', edges: [['A', 'B'], ['B', 'C']] },
      { start: 'A', goal: 'D', edges: [['A', 'B'], ['B', 'C']] },
      { start: 'A', goal: 'G', edges: [...'ABCDEFG'].flatMap((a, i, nodes) => nodes.slice(i + 1).map((b) => [a, b])).concat([['G', 'A']]) },
    ],
    dijkstra: [
      { start: 'A', goal: 'C', edges: [['A', 'B', 1], ['B', 'C', 1]] },
      ...[-1, 31, '0', null].map((weight) => ({
        start: 'A', goal: 'C', edges: [['A', 'B', 1], ['B', 'C', 1], ['A', 'C', weight]],
      })),
      { start: 'A', goal: 'C', edges: [['A', 'B', 1], ['B', 'C', 1], ['A', 'C']] },
    ],
  };
  for (const [algorithm, badInputs] of Object.entries(inputsByAlgorithm)) {
    for (const input of badInputs) {
      assert.throws(() => parseLesson(encode(lesson(algorithm, input, 'a004', 0)), 'a004'), undefined, encode(input));
    }
  }
  for (const id of ['a000', 'a034', 'A001', 'a001\n', '../a002']) {
    assert.throws(() => parseLesson(encode({ ...official('a002').doc, id }), id), /match the slot/);
  }
});

test('documented equivalences reject disguised seeds and matching lessons in each family', () => {
  const rename = (input) => {
    const names = [...new Set(input.edges.flatMap(([a, b]) => [a, b]))].sort();
    const letters = new Map(names.map((name, i) => [name, 'KLMNOPQ'[i]]));
    return {
      start: letters.get(input.start), goal: letters.get(input.goal),
      edges: input.edges.toReversed().map(([a, b, ...w]) => [letters.get(a), letters.get(b), ...w.map((v) => v * 2)]),
    };
  };
  for (const id of ['a001', 'a002', 'a003']) {
    const { doc, spec } = official(id);
    doc.title = 'Fresh wording';
    doc.statement = 'The numbers follow different names.';
    const selected = doc.question.answers[doc.question.correct];
    doc.question.answers.reverse();
    if (id === 'a002') doc.input.values = doc.input.values.map((v) => 9 * v - 70);
    else doc.input = rename(doc.input);
    if (id === 'a001') {
      doc.question.answers = doc.question.answers.map((v) => v * 2);
      spec.target *= 2; // Compare copy detection after the independently computed item passes.
    }
    doc.question.correct = doc.question.answers.indexOf(id === 'a001' ? selected * 2 : selected);
    assert.throws(() => checkLesson(encode(doc), id, spec, seeds), new RegExp('copy of lessons/' + id));
  }
  for (const [algorithm, original, disguised, distinct] of [
    ['binary-search', { values: [0, 2, 4, 6], target: 7 },
      { values: [-99, -2, 11, 90], target: 99 }, { values: [0, 2, 4, 6], target: 5 }],
    ['union-find', { pairs: [['A', 'B'], ['C', 'D'], ['B', 'C'], ['D', 'A']] },
      { pairs: [['Z', 'Y'], ['V', 'W'], ['W', 'Z'], ['Y', 'V']] },
      { pairs: [['A', 'B'], ['B', 'C'], ['C', 'D'], ['D', 'A']] }],
    ['interval-schedule', { intervals: [[0, 2], [1, 4], [2, 5], [5, 6]] },
      { intervals: [[80, 99], [8, 80], [3, 17], [0, 8]] },
      { intervals: [[0, 2], [1, 5], [2, 5], [5, 6]] }],
  ]) {
    const key = checkOriginalLesson(encode(specimen(algorithm, original).doc), 'a004', specimen(algorithm, original).spec).key;
    const existing = [{ key, name: 'a033.json' }];
    const comparable = (input) => {
      const { doc, spec } = specimen(algorithm, input);
      return () => checkOriginalLesson(encode(doc), doc.id, spec, existing);
    };
    assert.throws(comparable(disguised), /copy of lessons\/a033/);
    assert.doesNotThrow(comparable(distinct));
  }
});

function withFiles(run) {
  const directory = mkdtempSync(fileURLToPath(new URL('../.adversary-', import.meta.url)));
  try {
    return run(directory);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}

function checker(...args) {
  return spawnSync(process.execPath, ['tools/desk-check/lesson.mjs', ...args], {
    cwd: ROOT, encoding: 'utf8', timeout: 2500,
  });
}

function rejected(result, reason) {
  assert.ifError(result.error);
  assert.equal(result.status, 1);
  assert.equal(result.stderr, '');
  assert.equal(result.stdout.trim().split('\n').length, 1);
  assert.match(result.stdout, reason);
}

test('file CLI rejects invalid UTF-8, BOM, NUL, and a sparse 64 MiB file before parsing', () => withFiles((directory) => {
  const file = join(directory, 'a004.json');
  const valid = encode(specimen('binary-search', { values: [-99, 0, 1, 5, 99], target: 99 }).doc);
  for (const [bytes, reason] of [
    [Buffer.from([0xff]), /UTF-8/],
    [Buffer.from([0xc0, 0x80]), /UTF-8/],
    [Buffer.from([0xed, 0xa0, 0x80]), /UTF-8/],
    [Buffer.from([0xe2, 0x82]), /UTF-8/],
    [Buffer.from([0xff, 0xfe, 0x7b, 0x00]), /UTF-8/],
    [Buffer.from('\ufeff' + valid), /byte order mark/],
    [Buffer.from(valid + '\0'), /NUL/],
    [Buffer.alloc(0), /REJECTED/],
  ]) {
    writeFileSync(file, bytes);
    rejected(checker(file), reason);
  }
  truncateSync(file, 64 * 1024 * 1024);
  rejected(checker(file), /too large to verify/);
}));

test('file CLI refuses special files, symlinked files, and special files in the base catalogue', {
  skip: process.platform === 'win32',
}, () => withFiles((directory) => {
  const existing = join(directory, 'existing');
  mkdirSync(existing);
  const fifo = join(directory, 'a004.json'), valid = join(directory, 'regular.json');
  writeFileSync(valid, encode(specimen('binary-search', { values: [-99, 0, 1, 5, 99], target: 99 }).doc));
  const createFifo = (path) => assert.equal(spawnSync('mkfifo', [path]).status, 0);
  createFifo(fifo);
  rejected(checker(fifo), /regular file/);
  const link = join(directory, 'link.json');
  symlinkSync(valid, link);
  rejected(checker(link, '--id', 'a004'), /regular file/);
  rejected(checker(existing, '--id', 'a004'), /regular file/);
  createFifo(join(existing, 'a001.json'));
  rejected(checker(valid, '--id', 'a004', '--existing', existing), /regular file/);
}));

test('malformed checker invocations reject without a stack trace or ignored positional files', () => {
  rejected(checker('--unknown'), /REJECTED: /);
  rejected(checker('--id'), /REJECTED: /);
  rejected(checker('lessons/a001.json', 'lessons/a002.json'), /one lesson file/);
});
