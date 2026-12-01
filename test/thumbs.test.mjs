import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { writeThumbs } from '../tools/make-thumbs.mjs';

test('filling and reopening a lesson keeps the item preview current', () => {
  const destination = mkdtempSync(join(tmpdir(), 'step-plates-'));
  try {
    const item = {item_id:'a007',spec:{algorithm:'dijkstra',property:'saving',target:2,size:3},detail:{tier:'starter',preview:'thumbs/slot-a007.svg'}};
    const lesson = {id:'a007',title:'A detour',algorithm:'dijkstra',input:{start:'S',goal:'T',edges:[['S','T',6],['S','A',1],['A','T',3]]}};
    const read = name => readFileSync(join(destination,name),'utf8');
    writeThumbs([item], [], destination);
    const ghost = read('slot-a007.svg');
    assert.match(ghost,/starter/i);
    assert.match(ghost,/A007/);
    writeThumbs([item], [lesson], destination);
    assert.match(read('a007.svg'),/A detour/);
    assert.equal(read('a007.svg'),read('slot-a007.svg'));
    assert.ok(Buffer.byteLength(read('a007.svg')) < 20000);
    writeThumbs([item], [], destination);
    assert.equal(read('slot-a007.svg'),ghost);
    assert.deepEqual(readdirSync(destination),['slot-a007.svg']);
  } finally { rmSync(destination,{recursive:true,force:true}); }
});

test('actual input plates preserve edge endpoints, weights, values and target', async () => {
  const { renderThumb } = await import('../tools/make-thumbs.mjs');
  const item = {item_id:'a007'};
  const array = {algorithm:'binary-search',title:'Middle',input:{values:[-6,0,7,15],target:14}};
  const drawing = renderThumb(item,array);
  assert.match(drawing,/>-6<\/text>/);
  assert.match(drawing,/>target 14<\/text>/);
  assert.equal(renderThumb(item,array),drawing);
  const graph = {algorithm:'dijkstra',title:'Compare',input:{start:'S',goal:'T',edges:[['S','T',6],['S','A',1],['A','T',3]]}};
  const plate = renderThumb(item,graph);
  assert.equal((plate.match(/marker-end=/g) ?? []).length,3);
  assert.equal((plate.match(/<circle /g) ?? []).length,3);
  assert.match(plate,/>6<\/text>/);
});

test('slot sketches preserve the calibrated study size and decision count', () => {
  const studies = JSON.parse(readFileSync(new URL('../tools/slot-studies.json',import.meta.url)));
  for (const [id,study] of Object.entries(studies)) {
    const {spec} = JSON.parse(readFileSync(new URL('../desk/items/'+id+'.json',import.meta.url)));
    if (study.columns) {
      assert.equal(study.columns.reduce((a,b)=>a+b),spec.size,id);
      assert.ok(study.links.every(([a,b])=>a>=0 && b<spec.size && a<b),id);
    } else if (study.groups) {
      assert.equal(study.groups.length,spec.size,id);
      assert.equal(study.groups.filter((g,i)=>g===(i ? study.groups[i-1] : study.initial)).length,spec.target,id);
    } else if (study.bars) {
      assert.equal(study.bars.length,spec.size,id);
      assert.equal(study.bars.filter(([, ,picked])=>!picked).length,spec.target,id);
    } else if (study.windows) {
      assert.deepEqual(study.windows[0].slice(1),[0,spec.size-1],id);
      assert.equal(study.windows.length,Math.floor(Math.log2(spec.size))+1,id);
    } else {
      assert.equal(study.shifts.length,spec.size,id);
      assert.equal(study.shifts.reduce((a,b)=>a+b),spec.target,id);
    }
  }
});
