#!/usr/bin/env node
import { readFileSync, renameSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { studies } from './lesson-studies.mjs';
import { families } from '../../src/algorithms.js';

// Each row fixes a different challenge, so filling a slot leaves the other targets open.
const rows = [
  ['saving', 4, 5],
  ['shifts', 6, 5],
  ['routes', 4, 2],
  ['deep-hit', 5, 1],
  ['shifts', 4, 2],
  ['routes', 5, 2],
  ['saving', 3, 2],
  ['redundant', 4, 1],
  ['skips', 4, 1],
  ['deep-miss', 4, 1],
  ['shifts', 5, 3],
  ['saving', 4, 3],
  ['skips', 5, 2],
  ['routes', 6, 2],
  ['redundant', 6, 2],
  ['saving', 5, 4],
  ['shifts', 7, 9],
  ['deep-miss', 8, 1],
  ['skips', 7, 3],
  ['routes', 5, 3],
  ['deep-hit', 9, 1],
  ['redundant', 7, 2],
  ['shifts', 6, 8],
  ['routes', 7, 5],
  ['saving', 7, 9],
  ['redundant', 11, 5],
  ['skips', 10, 6],
  ['deep-miss', 12, 1],
  ['shifts', 12, 38],
  ['routes', 6, 4],
  ['saving', 6, 12],
  ['redundant', 12, 7],
  ['skips', 12, 7],
];
export function describe(property, target) {
  switch (property) {
    case 'deep-hit':
      return 'Find a present target on the deepest possible probe.';
    case 'deep-miss':
      return 'Search for an absent target using the maximum possible number of probes.';
    case 'shifts':
      return 'Make insertion sort shift a value right exactly ' + target + ' times in total.';
    case 'routes':
      return 'Give the start and goal exactly ' + target + ' different shortest routes.';
    case 'saving':
      return 'Make the cheapest route cost exactly ' + target + ' less than the direct edge.';
    case 'redundant':
      return 'Include exactly ' + target + ' redundant ' + (target === 1 ? 'request.' : 'requests.');
    case 'skips':
      return 'Make earliest-finish scheduling skip exactly ' + target + ' intervals.';
  }
}
const dir = fileURLToPath(new URL('../../desk/items/', import.meta.url));
const levels = ['starter', 'standard', 'showcase'];
const movesByFamily = {
  'binary-search': [3, 4, 4],
  'insertion-sort': [8, 18, 42],
  bfs: [8, 10, 15],
  dijkstra: [6, 9, 12],
  'union-find': [4, 6, 10],
  'interval-schedule': [4, 7, 10],
};
const varietyByFamily = {
  'binary-search': ['distinct gaps between adjacent values', 2, 3, 4],
  'insertion-sort': ['distinct key values', 4, 5, 7],
  bfs: ['different vertex roles, counted by incoming and outgoing edge counts', 3, 4, 4],
  dijkstra: ['different examined edge costs', 3, 4, 5],
  'union-find': ['consecutive runs of merge or redundant decisions', 2, 3, 4],
  'interval-schedule': ['consecutive runs of select or skip decisions', 2, 3, 4],
};
const effortReasons = {
  'binary-search': 'Trace the inclusive bounds and check which probe indices make believable alternate answers.',
  'insertion-sort': 'Balance the shift total across individual keys and reconstruct the final insertion.',
  bfs: 'Draw a directed map, count shortest approaches at each merge and check the queue order.',
  dijkstra: 'Compare complete route costs, then adjust competing legs and test the settlement order.',
  'union-find': 'Order distinct requests and reconstruct the changing components to verify every redundant join.',
  'interval-schedule': 'Arrange the endpoints, replay finish order and check which overlaps account for the skips.',
};
for (const [i, [property, size, target]] of rows.entries()) {
  const id = 'a' + String(i + 1).padStart(3, '0');
  const algorithm = Object.keys(families).find(k => families[k].properties.includes(property));
  const slot_path = 'lessons/' + id + '.json';
  const level = i < 13 ? 0 : i < 23 ? 1 : 2;
  const tier = levels[level];
  const tierName = tier[0].toUpperCase() + tier.slice(1);
  const unit = { bfs: 'vertices', dijkstra: 'vertices', 'union-find': 'pairs', 'interval-schedule': 'intervals' }[algorithm] ?? 'array entries';
  const quality = { moves: movesByFamily[algorithm][level], grounded: level + 1, variety: varietyByFamily[algorithm][level + 1], distance: [12, 16, 20][level] };
  const [title, summary] = studies[i];
  const needs = [
    'Use exactly ' + size + ' ' + unit + '. ' + describe(property, target),
    'Build a trace of at least ' + quality.moves + ' moves.',
    'Show at least ' + quality.variety + ' ' + varietyByFamily[algorithm][0] + '.',
    'Mark the correct answer. Ground ' + ['at least one wrong choice', 'at least two wrong choices', 'all three wrong choices'][level] + ' in this input.',
    'Reach ' + quality.distance + '% decision distance from family neighbours, or their minimum if higher.',
  ];
  const detail = {
    summary, tier,
    effort: { minutes: [7, 16, 32][level], model: ['light', 'standard', 'heavy'][level], why: effortReasons[algorithm] },
    preview: 'thumbs/' + (i < 3 ? '' : 'slot-') + id + '.svg',
    needs,
  };
  const item = {
    item_id: id, title,
    brief: summary + ' ' + tierName + ' requirements. ' + needs.join(' ') +
      ' Read docs/FORMAT.md and docs/QUALITY.md. Check with node tools/desk-check/local.mjs ' +
      slot_path + '. Use ' + id + ' as the pull request title.',
    acceptance: 'Add only ' + slot_path + '. ' + tierName + ' requirements. ' + needs.join(' ') +
      ' Supply four distinct answers. The local check must print ACCEPTED.',
    slot_path, check_kind: 'auto', points: [1, 3, 6][level], depends_on: [],
    spec: { algorithm, property, target, size, quality }, detail,
  };
  const path = dir + id + '.json';
  const output = JSON.stringify(item, null, 2) + '\n';
  if (process.argv.includes('--check')) {
    if (readFileSync(path, 'utf8') !== output) throw new Error('Regenerate ' + id + ' with tools/desk-check/make-items.mjs');
  } else {
    const temporary = path + '.' + process.pid + '.tmp';
    writeFileSync(temporary, output);
    renameSync(temporary, path);
  }
}
