#!/usr/bin/env node
import { credit, addedCredit } from './history.mjs';
import { loadProject } from '../desk-check/lib/common.mjs';
// Builds lessons/index.json from the lesson files and the git history. The file
// is never committed: .github/workflows/main.yml builds it when the site is
// deployed, and you build it locally to preview.
//   node tools/registry/build-lessons-index.mjs           write lessons/index.json
//   node tools/registry/build-lessons-index.mjs --check   exit 1 if it would change
//
// Author: the GitHub handle of whoever added the file, taken from the commit
// that added it (git log --diff-filter=A). A lesson can be removed by the desk
// and added again later, so the credit comes from the most recent addition:
// the file as it exists now. With squash merges made through the GitHub API
// that commit's author is the pull request author; the handle is read from the
// noreply e-mail when present, otherwise the author name is used if it looks
// like a handle.
//
// A builder without a GitHub account: the desk's GitHub App opens the pull
// request and squash-merges it with the message "Builder: ~name". Only when
// the adding commit was authored by that App (its noreply e-mail) and its
// message has that exact line is the author "~name". The same line in anyone
// else's commit is ignored.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readItems, writeThumbs } from '../make-thumbs.mjs';
import { checkPublishedLesson, loadSpec } from '../desk-check/lesson.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
export { handleFrom, parseLog } from './history.mjs';
export function authorFrom(record) {
  return credit(record, loadProject(join(ROOT, 'desk/project.json')).desk_bot_id);
}

// Build from the same checked data the player will consume. Fail the build if
// a trusted maintenance change accidentally invalidates a lesson or its slot.
export function buildLessonsIndex(entries) {
  const lessons = [], existing = [];
  const items = readItems();
  const itemsById = new Map(items.map(item => [item.item_id, item]));
  for (const e of [...entries].sort((a, b) => a.file.localeCompare(b.file))) {
    const id = e.file.slice(0, -5);
    const spec = loadSpec(join(ROOT, 'desk/items'), id);
    const { doc, result, key, profile } = checkPublishedLesson(e.text, id, spec, existing, ROOT);
    existing.push({ key, profile, name: e.file });
    lessons.push({
      ...doc,
      author: authorFrom(e) ??
        (e.offline && ['a001', 'a002', 'a003'].includes(id) ? 'Step Through editors' : 'unknown'),
      preview: `thumbs/${id}.svg`,
      tier: itemsById.get(id).detail.tier,
      moves: result.trace.length,
      size: spec.size,
    });
  }
  const reserved = JSON.parse(readFileSync(join(ROOT,'desk/kit.json'),'utf8')).seedIds;
  const occupied = new Set([...reserved, ...lessons.map(l => l.id)]);
  const open = items.filter(item => !occupied.has(item.item_id))
    .map(({item_id, title, spec, detail}) => ({id:item_id, title, algorithm:spec.algorithm, ...detail}));
  return { version: 1, generated_by: 'tools/registry/build-lessons-index.mjs', lessons, open };
}

export function serialize(index) {
  return `${JSON.stringify(index, null, 2)}\n`;
}

export function addedBy(file, cwd = ROOT) {
  return addedCredit("lessons/" + file, cwd);
}

export function main() {
  const dir = join(ROOT, 'lessons');
  const files = readdirSync(dir).filter((f) => /^a[0-9]{3}\.json$/.test(f));
  const entries = files.map((file) => ({
    file,
    text: readFileSync(join(dir, file), 'utf8'),
    ...(process.argv.includes('--offline') ? { offline: true } : addedBy(file)),
  }));
  const index = buildLessonsIndex(entries);
  writeThumbs(readItems(), index.lessons, undefined, process.argv.includes('--check'));
  const next = serialize(index);
  const target = join(dir, 'index.json');
  let prev = '';
  try {
    prev = readFileSync(target, 'utf8');
  } catch {}
  if (process.argv.includes('--check')) {
    if (prev !== next) {
      console.log('lessons/index.json is out of date');
      process.exit(1);
    }
    return;
  }
  if (prev !== next) writeFileSync(target, next);
  console.log(`lessons/index.json: ${index.lessons.length} lessons${prev === next ? ' (unchanged)' : ''}`);
}
