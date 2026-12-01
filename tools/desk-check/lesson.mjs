#!/usr/bin/env node
import { createHash } from 'node:crypto';
import { enforceQuality, qualityProfile } from './lib/quality.mjs';
import { readdirSync, readFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { families, fields, integer, need, run } from '../../src/algorithms.js';
import { parseStrictJson } from './lib/strict-json.mjs';
import { decodeUtf8, finish } from './lib/common.mjs';
import { fingerprint } from './lib/fingerprint.mjs';
import { lessonByteLimit, readLessonBytes } from './lib/lesson-file.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const idPattern = /^a(?:00[1-9]|0[12][0-9]|03[0-3])$/;
export function parseLesson(text, id) {
  need(
    typeof text === 'string' && Buffer.byteLength(text) <= lessonByteLimit,
    `file too large to verify (${lessonByteLimit} bytes maximum)`,
  );
  const doc = parseStrictJson(text, { maxDepth: 4, maxLength: lessonByteLimit });
  fields(doc, ['id', 'title', 'statement', 'algorithm', 'input', 'question'], 'lesson');
  need(
    typeof id === 'string' && idPattern.test(id) && doc.id === id,
    'id must match the slot a001 through a033',
  );
  need(
    typeof doc.title === 'string' && doc.title.length <= 60 &&
      /^[A-Za-z0-9][A-Za-z0-9 ,'-]*$/.test(doc.title) && doc.title.trim() === doc.title,
    'title needs 1 to 60 plain characters, starting with a letter or digit',
  );
  need(
    typeof doc.statement === 'string' && doc.statement.length <= 180 &&
      /^[A-Z][a-zA-Z0-9 ,'-]*[a-zA-Z0-9]\.$/.test(doc.statement) &&
      doc.statement.split(/ +/).filter((word) => /[A-Za-z]/.test(word)).length >= 4,
    'statement needs one plain sentence of at least four words, beginning with a capital and ending with a period',
  );
  const result = run(doc.algorithm, doc.input);
  fields(doc.question, ['kind', 'answers', 'correct'], 'question');
  const { kind, answers, correct } = doc.question;
  need(kind === families[doc.algorithm].kind, 'question.kind must be ' + families[doc.algorithm].kind);
  let upper = result.size;
  if (['binary-search', 'insertion-sort', 'bfs'].includes(doc.algorithm)) upper--;
  if (doc.algorithm === 'dijkstra') upper = 30;
  need(
    Array.isArray(answers) && answers.length === 4 && answers.every((n) => integer(n, 0, upper)) &&
      new Set(answers).size === 4,
    'answers must be four different integers from 0 to ' + upper,
  );
  need(integer(correct, 0, 3), 'correct must be a zero-based answer index from 0 to 3');
  need(answers[correct] === result.answer, 'marked answer is wrong. The reference gives ' + result.answer);
  return { doc, result };
}
export function validateSpec(spec) {
  fields(spec, ['algorithm', 'property', 'target', 'size', 'quality'], 'base item spec');
  fields(spec.quality, ['moves', 'variety', 'grounded', 'distance'], 'base quality limits');
  for (const [key, limit] of Object.entries({ moves: 100, variety: 100, grounded: 3, distance: 100 })) {
    need(integer(spec.quality[key], 1, limit), 'invalid base quality limit for ' + key);
  }
  const { quality, ...original } = spec;
  validateOriginalSpec(original);
  return spec;
}
function validateOriginalSpec(spec) {
  fields(spec, ['algorithm', 'property', 'target', 'size'], 'original item spec');
  need(
    typeof spec.algorithm === 'string' && Object.hasOwn(families, spec.algorithm) &&
      families[spec.algorithm].properties.includes(spec.property),
    'invalid algorithm or property in base item spec',
  );
  need(
    integer(spec.target, 1, 100) && integer(spec.size, 3, 12),
    'invalid target or size in base item spec',
  );
  return spec;
}
const formatKey = fingerprint('binary-search', { values: [2, 5, 8, 11, 14], target: 14 });

export function checkOriginalLesson(text, id, spec, existing = []) {
  validateOriginalSpec(spec);
  const { doc, result } = parseLesson(text, id);
  need(doc.algorithm === spec.algorithm, 'this slot requires ' + spec.algorithm);
  need(result.size === spec.size, 'this slot requires size ' + spec.size + ' (found ' + result.size + ')');
  need(
    result.metrics[spec.property] === spec.target,
    'this slot requires ' + spec.property + ' = ' + spec.target + ' (found ' +
      result.metrics[spec.property] +
      ')',
  );
  const key = fingerprint(doc.algorithm, doc.input);
  const same = existing.find((e) => e.key === key);
  if (same) throw new Error('input is a relabelled copy of lessons/' + same.name);
  return { doc, result, key };
}
function evaluate(text, id, spec, existing, historical = false) {
  validateSpec(spec);
  const { quality, ...original } = spec;
  const { doc, result, key } = checkOriginalLesson(text, id, original, existing);
  const profile = qualityProfile(doc, result, quality.distance);
  if (!historical) {
    need(key !== formatKey, 'input is a relabelled copy of the reserved format illustration');
    enforceQuality(doc, result, profile, spec.quality, existing);
  }
  return { doc, result, key, profile };
}
export function checkLesson(text, id, spec, existing = []) {
  return evaluate(text, id, spec, existing);
}
export function checkPublishedLesson(text, id, spec, existing, root) {
  const legacy = JSON.parse(readFileSync(join(root, 'desk/legacy.json'), 'utf8'));
  const digest = createHash('sha256').update(text).digest('hex');
  return evaluate(text, id, spec, existing, legacy[id] === digest);
}
export function loadSpec(dir, id) {
  need(typeof id === 'string' && idPattern.test(id), 'invalid item id');
  const item = JSON.parse(readFileSync(join(dir, id + '.json'), 'utf8'));
  need(item.item_id === id, 'base item id mismatch');
  return validateSpec(item.spec);
}
function readText(path) {
  const bytes = readLessonBytes(path);
  need(bytes.length > 0, 'file is empty');
  const decoded = decodeUtf8(bytes);
  need(!decoded.reason, decoded.reason);
  return decoded.text;
}
export function loadExisting(dir, skipName, specs = join(ROOT, 'desk/items')) {
  const entries = [];
  for (const name of readdirSync(dir).sort()) {
    if (name === skipName || !/^a\d{3}\.json$/.test(name)) continue;
    const id = name.slice(0, -5);
    need(idPattern.test(id), 'unexpected lesson in the base collection');
    const { doc, result } = parseLesson(readText(join(dir, name)), id);
    const { distance } = loadSpec(specs, id).quality;
    entries.push({
      name,
      key: fingerprint(doc.algorithm, doc.input),
      profile: qualityProfile(doc, result, distance),
    });
  }
  return entries;
}
export function verdict(text, id, specs, existing, skip, publishingRoot) {
  const spec = loadSpec(specs, id);
  const peers = loadExisting(existing, skip, specs);
  const { result } = publishingRoot
    ? checkPublishedLesson(text, id, spec, peers, publishingRoot)
    : checkLesson(text, id, spec, peers);
  return {
    stage: 'lesson',
    accepted: true,
    item_id: id,
    summary: id + ' (' + spec.algorithm + ', size ' + result.size + ', ' + spec.property + ' ' +
      spec.target +
      ', ' + result.trace.length + ' moves)',
  };
}
function main() {
  let out;
  try {
    const { values: v, positionals } = parseArgs({
      allowPositionals: true,
      options: Object.fromEntries(
        ['gate', 'existing', 'specs', 'out', 'id'].map((k) => [k, { type: 'string' }]),
      ),
    });
    out = v.out;
    need(positionals.length === (v.gate ? 0 : 1), 'supply one lesson file or --gate');
    let file = positionals[0], id = v.id ?? basename(file ?? '', '.json');
    const existing = resolve(v.existing ?? join(ROOT, 'lessons'));
    let skip;
    if (v.gate) {
      const gate = JSON.parse(readFileSync(v.gate, 'utf8'));
      id = gate.item_id;
      need(
        typeof id === 'string' && idPattern.test(id) && gate.path === 'lessons/' + id + '.json',
        'gate needs a valid slot path and item id',
      );
      if (gate.kind === 'remove') {
        return finish(v.out, {
          stage: 'lesson',
          kind: 'remove',
          accepted: true,
          item_id: id,
          summary: 'removal of ' + gate.path + ' by the desk',
        });
      }
      need(gate.kind === 'add' && gate.file === 'submission.json', 'gate must name the extracted addition');
      need(v.existing && v.specs, 'gate mode requires --existing and --specs from base');
      file = join(dirname(v.gate), gate.file);
    } else if (file && resolve(file) === join(existing, id + '.json')) skip = id + '.json';
    return finish(out, verdict(readText(file), id, v.specs ?? join(ROOT, 'desk/items'), existing, skip));
  } catch (e) {
    return finish(out, { stage: 'lesson', accepted: false, reason: e.message });
  }
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = main();
}
