#!/usr/bin/env node
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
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
      return 'Make exactly ' + target + ' distinct pairs join vertices that already share a group.';
    case 'skips':
      return 'Make earliest-finish scheduling skip exactly ' + target + ' intervals.';
  }
}
const dir = fileURLToPath(new URL('../../desk/items/', import.meta.url));
mkdirSync(dir, { recursive: true });
for (const [i, [property, size, target]] of rows.entries()) {
  const id = 'a' + String(i + 1).padStart(3, '0');
  const algorithm = Object.keys(families).find((k) => families[k].properties.includes(property));
  const slot_path = 'lessons/' + id + '.json';
  const tier = i < 13 ? 0 : i < 23 ? 1 : 2;
  const unit = {
    bfs: 'vertices',
    dijkstra: 'vertices',
    'union-find': 'pairs',
    'interval-schedule': 'intervals',
  }[algorithm] ?? 'array entries';
  const task = describe(property, target) + ' Use exactly ' + size + ' ' + unit + '.';
  const item = {
    item_id: id,
    title: i < 3 ? 'Course seed' : ['A warm-up', 'A closer look', 'A challenge'][tier],
    brief: families[algorithm].name + '. ' + task +
      ' Read docs/FORMAT.md for the input and question. Check with node tools/desk-check/local.mjs ' +
      slot_path + '. Use ' + id + ' as the pull request title.',
    acceptance: 'Add only ' + slot_path + '. ' + task +
      ' Supply four distinct answers with the computed answer marked, and an original input. The local check must print ACCEPTED.',
    slot_path,
    check_kind: 'auto',
    points: (tier + 1) * 10,
    depends_on: [],
    spec: { algorithm, property, target, size },
  };
  writeFileSync(dir + id + '.json', JSON.stringify(item, null, 2) + '\n');
}
