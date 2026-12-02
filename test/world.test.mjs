import test from 'node:test';
import assert from 'node:assert/strict';

import * as world from '../src/world.js';

const at='2026-11-30T12:00:00Z', later='2026-12-01T14:00:00Z';
const page=(live=[],events=[])=>({cursor:'7',now:later,live,events});
const event=(seq,kind)=>({item_id:'a008',handle:'~ada',seq,kind,at});
const claim=(state,handle='~ada')=>({item_id:'a008',state,since:at,handle});

test('live snapshots, a deduplicated arrival and removal describe the same slot',()=>{
  let state=world.activityState(null,page([claim('claimed')]));
  assert.equal(state.live.get('a008').label,'Claimed by ~ada');
  for(const s of ['submitted','checked','agreeing']){
    state=world.activityState(state,page([claim(s)]));
    assert.match(state.live.get('a008').label,/Being checked/);
  }
  state=world.activityState(state,page([],[event(1,'accepted')]));
  assert.equal(state.live.size,0);
  assert.equal(state.changes.get('a008').kind,'accepted');
  state=world.activityState(state,page([],[event(1,'accepted'),event(2,'removed')]));
  assert.equal(state.changes.get('a008').kind,'removed');
  for(const kind of ['released','rejected']){
    state=world.activityState(state,page([claim('claimed')]));
    state=world.activityState(state,page([],[event(3,kind)]));
    assert.equal(state.live.size,0);
  }
  assert.throws(()=>world.activityState(state,{}));
  state=world.activityState(state,page([claim('claimed','<img>'),{...claim('claimed'),item_id:'../x'}]));
  assert.equal(state.live.size,1);
  assert.equal(state.live.get('a008').label,'Claimed');
});

test('the replay leaves removals out: a removed lesson never appears and a refill arrives normally',()=>{
  const published=[{id:'a030'},{id:'a001'},{id:'a005'}];
  const steps=world.replaySteps(published,[
    {item_id:'a008',accepted_at:at,removed_at:later},
    {item_id:'a005',accepted_at:at,removed_at:later},
    {item_id:'a030',accepted_at:later},
    {item_id:'a005',accepted_at:later},
    {item_id:'a010',accepted_at:later}, // desk ahead of the actual site
    {item_id:'../a021',accepted_at:at},
  ]);
  assert.deepEqual(steps.map(s=>[s.id,s.kind]),[['a005','accepted'],['a030','accepted'],['a001','published']]);
  assert.ok(steps.every(s=>s.kind!=='removed'));
  assert.equal(steps[0].at,later);
  assert.equal(steps.at(-1).at,null);
  assert.deepEqual(world.replaySteps(published,[]).map(s=>s.id),['a001','a005','a030']);
});

test('the count line separates founding lessons from contributors and takes open numbers from the board',()=>{
  const lessons=['a001','a002','a003','a004','a005','a030'].map(id=>({id}));
  const tickets=new Set(Array.from({length:30},(_,i)=>'a'+String(i+4).padStart(3,'0')));
  assert.equal(world.countLine(lessons,{open:23,merged:7,total:30,tickets}),
    '10 lessons built: 3 founding, 7 by contributors · 23 open of 30 lesson slots');
  assert.equal(world.countLine(lessons,null),'6 lessons built');
  assert.equal(world.countLine([{id:'a001'}],{open:30,merged:0,total:30,tickets}),
    '1 lesson built: 1 founding, 0 by contributors · 30 open of 30 lesson slots');
});

test('the board read rejects malformed counters so no stale or invented total is shown',async t=>{
  const reply={value:null};
  t.mock.method(globalThis,'fetch',async url=>{
    assert.equal(new URL(url).searchParams.get('action'),'board');
    return Response.json(reply.value);
  });
  reply.value={counters:{open:23,merged:7},items:[{item_id:'a004',state:'merged'},{item_id:'a008',state:'open'},{item_id:'x'}]};
  const board=await world.readBoard();
  assert.deepEqual([board.open,board.merged,board.total],[23,7,2]);
  reply.value={counters:{open:'23',merged:7},items:[]};
  await assert.rejects(world.readBoard());
});

function watcher(t, responses) {
  const doc = new EventTarget();
  doc.hidden = false;
  const original = Object.getOwnPropertyDescriptor(globalThis, 'document');
  Object.defineProperty(globalThis, 'document', {configurable:true, value:doc});
  t.mock.timers.enable({apis:['setTimeout']});
  const reads = [];
  t.mock.method(globalThis,'fetch',async (url, options) => {
    const action = String(url).startsWith('./') ? 'index' : new URL(url).searchParams.get('action');
    reads.push(action);
    assert.equal(options.credentials,'omit');
    return Response.json(responses(action));
  });
  const updates = [];
  const stop = world.watchGuide({lessons:[],open:[]},(index,state,offline)=>updates.push({index,state,offline}));
  t.after(stop);
  t.after(() => original ? Object.defineProperty(globalThis,'document',original) : delete globalThis.document);
  const settle = () => new Promise(resolve=>setImmediate(resolve));
  return {doc, reads, updates, settle, async tick(ms) { t.mock.timers.tick(ms); await settle(); }};
}

test('a visible guide polls every 15 seconds, pauses while hidden and stops after a persistent desk outage',async t=>{
  let failed = false;
  const w = watcher(t, action=>{
    if (action === 'index') return {lessons:[],open:[]};
    if (failed) throw Error('offline');
    return page();
  });
  await w.settle();
  await w.tick(14999);
  assert.deepEqual(w.reads,['activity']);
  await w.tick(1);
  assert.deepEqual(w.reads,['activity','activity']);
  w.doc.hidden=true; w.doc.dispatchEvent(new Event('visibilitychange'));
  await w.tick(180000);
  assert.equal(w.reads.length,2);
  failed=true;
  w.doc.hidden=false; w.doc.dispatchEvent(new Event('visibilitychange'));
  await w.settle(); await w.tick(30000); await w.tick(60000); await w.tick(3600000);
  assert.deepEqual(w.reads.slice(2),['activity','index','activity','index','activity','index']);
  assert.equal(w.updates.at(-1).offline,true);
});

test('a successful desk cannot make a lagging or broken registry retry forever',async t=>{
  const w=watcher(t, action=>{
    if (action==='index') throw Error('still publishing');
    return page([],[event(1,'accepted')]);
  });
  await w.settle();
  for(let i=0;i<12;i++) await w.tick(15000);
  assert.equal(w.reads.filter(a=>a==='index').length,3);
  assert.equal(w.updates.at(-1).state.changes.get('a008').kind,'accepted');
  assert.deepEqual(w.updates.at(-1).index.lessons,[]);
});

test('an incomplete fallback registry keeps the last playable collection', async t=>{
  const w=watcher(t, action=>{
    if (action==='index') return {lessons:[{id:'a008'}],open:[]};
    throw Error('desk unavailable');
  });
  await w.settle();
  assert.deepEqual(w.updates.at(-1).index.lessons,[]);
});
