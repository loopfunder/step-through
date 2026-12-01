import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { loadProject, matchSlot } from '../tools/desk-check/lib/common.mjs';

const root = loadProject('desk/project.json');
const files = readdirSync('desk/items').sort();
const tiers = { starter: [1, 'light'], standard: [3, 'standard'], showcase: [6, 'heavy'] };

test('all 33 commissioning records satisfy the desk contract', () => {
  assert.equal(root.slug, 'step-through');
  assert.equal(files.length, 33);
  const counts = { starter: 0, standard: 0, showcase: 0 };
  const summaries = new Set();
  for (const file of files) {
    const item = JSON.parse(readFileSync('desk/items/' + file));
    const { detail, item_id: id, slot_path: path } = item;
    assert.deepEqual(Object.keys(item).sort(), ['acceptance','brief','check_kind','depends_on','detail','item_id','points','slot_path','spec','title']);
    assert.equal(id + '.json', file);
    assert.equal(path, 'lessons/' + file);
    assert.equal(matchSlot(root, path)?.itemId, id);
    assert.deepEqual(item.depends_on, []);
    assert.equal(item.check_kind, 'auto');
    assert.ok(item.title.trim() && item.title.length <= 120);
    assert.ok(item.brief.includes('docs/FORMAT.md') && item.brief.includes('node tools/desk-check/local.mjs ' + path));
    assert.ok(item.brief.length <= 12000 && item.acceptance.length <= 8000 && item.acceptance.includes('ACCEPTED'));
    assert.deepEqual(Object.keys(detail).sort(), ['effort','needs','preview','summary','tier']);
    assert.ok(Object.hasOwn(tiers, detail.tier));
    counts[detail.tier]++;
    assert.equal(item.points, tiers[detail.tier][0]);
    assert.ok(detail.summary.length >= 20 && detail.summary.length <= 600);
    assert.ok(!summaries.has(detail.summary));
    summaries.add(detail.summary);
    assert.deepEqual(Object.keys(detail.effort).sort(), ['minutes','model','why']);
    assert.equal(detail.effort.model, tiers[detail.tier][1]);
    assert.ok(Number.isInteger(detail.effort.minutes) && detail.effort.minutes >= 1 && detail.effort.minutes <= 600);
    assert.ok(detail.effort.why.trim() && detail.effort.why.length <= 200);
    assert.match(detail.preview, new RegExp('^thumbs/(slot-)?' + id + '[.]svg$'));
    assert.ok(detail.needs.length >= 1 && detail.needs.length <= 8);
    assert.ok(detail.needs.every(s => typeof s === 'string' && s.trim() && s.length <= 120 && !s.includes('\n')));
  }
  assert.ok(counts.standard >= 10 && counts.showcase >= 6);
  for (const id of ['a000','a034','a100']) assert.equal(matchSlot(root, 'lessons/' + id + '.json'), null);
});

test('the generator reproduces each item, including its contributor brief', () => {
  const check = spawnSync(process.execPath, ['tools/desk-check/make-items.mjs', '--check'], {encoding:'utf8'});
  assert.equal(check.status, 0, check.stderr || check.stdout);
});
