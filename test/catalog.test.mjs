import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { checkLesson, loadSpec } from '../tools/desk-check/lesson.mjs';
import { loadProject, matchSlot } from '../tools/desk-check/lib/common.mjs';
test('the base catalogue reserves three seeds and thirty unique achievable lessons', () => {
  const project = loadProject('desk/project.json');
  assert.equal(project.slug, 'step-through');
  assert.equal(readdirSync('desk/items').length, 33);
  const existing = [];
  for (let n = 1; n <= 33; n++) {
    const id = 'a' + String(n).padStart(3, '0');
    const item = JSON.parse(readFileSync('desk/items/' + id + '.json'));
    assert.deepEqual(Object.keys(item).sort(), [
      'acceptance',
      'brief',
      'check_kind',
      'depends_on',
      'item_id',
      'points',
      'slot_path',
      'spec',
      'title',
    ]);
    assert.equal(item.item_id, id);
    assert.ok(item.title.length <= 120 && item.brief.length <= 12000 && item.acceptance.length <= 8000);
    assert.ok(item.acceptance.includes('ACCEPTED'));
    assert.equal(item.slot_path, 'lessons/' + id + '.json');
    assert.equal(matchSlot(project, item.slot_path)?.itemId, id);
    assert.equal(item.points, n <= 13 ? 10 : n <= 23 ? 20 : 30);
    assert.deepEqual(item.depends_on, []);
    assert.equal(item.check_kind, 'auto');
    for (const k of ['brief', 'title', 'acceptance']) assert.ok(item[k].trim());
    assert.ok(
      item.brief.includes('docs/FORMAT.md') &&
        item.brief.includes('node tools/desk-check/local.mjs ' + item.slot_path),
    );
    const spec = loadSpec('desk/items', id);
    if (n > 3 && !existsSync('witnesses/build.mjs')) continue; // Private launch witnesses stay outside releases.
    const text = readFileSync((n < 4 ? 'lessons/' : 'witnesses/') + id + '.json', 'utf8');
    const { key } = checkLesson(text, id, spec, existing);
    existing.push({ name: id + '.json', key });
  }
  for (const id of ['a000', 'a034', 'a100']) {
    assert.equal(matchSlot(project, 'lessons/' + id + '.json'), null);
  }
});
