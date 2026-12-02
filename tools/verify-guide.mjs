import assert from 'node:assert/strict';
import { mkdir, readFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { addedBy, buildLessonsIndex } from './registry/registry-format.mjs';
import { renderReplay } from './make-replay.mjs';
import { readItems, renderThumb } from './make-thumbs.mjs';

const { chromium } = createRequire(import.meta.url)(process.env.REPLAY_PLAYWRIGHT || 'playwright-core');
const root = fileURLToPath(new URL('../',import.meta.url)), site = 'https://guide.test/step-through/';
const base = '10aade529a300e9da38b62a3b6e231779644e888';
const git = args => execFileSync('git',args,{cwd:root,encoding:'utf8'});
const files = git(['ls-tree','--name-only',base+':lessons']).trim().split('\n');
const entries = files.filter(f => /^a\d{3}\.json$/.test(f)).map(file => ({
  file, text:git(['show',base+':lessons/'+file]), ...addedBy(file,root)
}));
const registry = buildLessonsIndex(entries);
const items = readItems();
const archive = registry.lessons.find(l=>l.id==='a030');
const earlier = buildLessonsIndex(entries.filter(e=>e.file!=='a030.json'));
const past = '2026-11-30T10:00:00Z', now = '2026-12-01T10:00:00Z';
const media = {'.html':'text/html','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.jpg':'image/jpeg','.webm':'video/webm'};
const fakeModule = `
export function join(p,opts){window.joined=p; opts.onChange({enabled:true,count:2,selfKey:'abc',visitors:[{key:'abc',slot:'a008',x:0,y:0},{key:'def',slot:'a009',x:.5,y:.5}]});return {active:true}}
export function leave(){window.left=true}
export function move(p){window.point=p}
`;
const browser = await chromium.launch({headless:true,args:['--single-process','--no-zygote','--disable-gpu']});
try {
  const page = await browser.newPage({reducedMotion:'reduce'});
  page.setDefaultTimeout(45000);
  const errors=[]; page.on('pageerror', e=>errors.push(e.message));
  let index, live, events, baseline, outage, counts;
  await page.route('**/*', async route => {
    const url=new URL(route.request().url());
    assert.equal(route.request().method(),'GET');
    if(url.origin==='https://loopfunder.com'){
      if(url.pathname==='/js/world-presence.js') return route.fulfill({contentType:'text/javascript',body:fakeModule,headers:{'access-control-allow-origin':'*'}});
      const action=url.searchParams.get('action');
      assert.equal(url.searchParams.get('project'),'step-through');
      assert.ok(['activity','timeline'].includes(action));
      counts[action]++;
      if(outage)return route.fulfill({status:503,body:''});
      const rows=[
        {item_id:'a030',accepted_at:now,removed_at:null},
        {item_id:'a008',accepted_at:past,removed_at:'2026-11-30T11:00:00Z'},
      ];
      return route.fulfill({json:action==='activity'?{now,cursor:String(counts.activity),live,events}:{project:'step-through',items:rows},headers:{'access-control-allow-origin':'*'}});
    }
    assert.ok(url.href.startsWith(site));
    const file=decodeURIComponent(url.pathname.slice('/step-through/'.length))||'index.html';
    if(file==='lessons/index.json'){counts.index++;return route.fulfill({json:index});}
    if(file.startsWith('thumbs/')){
      const id=file.match(/a\d{3}/)[0], item=items.find(i=>i.item_id===id);
      return route.fulfill({contentType:media['.svg'],body:renderThumb(item,index.lessons.find(l=>l.id===id))});
    }
    const body=baseline?execFileSync('git',['show',base+':'+file],{cwd:root}):await readFile(root+'/'+file);
    return route.fulfill({contentType:media[extname(file)],body});
  });
  // Observe the native keyboard/pointer activation before it leaves the project origin.
  await page.addInitScript(() => document.addEventListener('click', event => {
    const link=event.target.closest('a[href*="?claim="]');
    if (!link) return;
    event.preventDefault();
    window.activatedClaim=link.href;
  }));
  await page.clock.install({time:new Date(now)});
  const geometry=()=>page.evaluate(()=>Object.fromEntries(['nav','.brand','.edition','#theme','.intro','.specimen','.grid','.card','.card-link'].map(s=>{
    const {x,y,width,height}=document.querySelector(s).getBoundingClientRect();return [s,[x,y,width,height]];
  })));
  for(const width of [375,1440]){
    await page.setViewportSize({width,height:900});
    baseline=true;index=earlier;outage=false;live=[];events=[];counts={activity:0,index:0,timeline:0};
    await page.goto(site);await page.locator('.workshop .card').first().waitFor();
    const base=await geometry();
    baseline=false;
    const activity=(state)=>[{item_id:'a008',handle:'~ada',state,since:now}];
    live=activity('claimed');
    await page.reload();await page.locator('.workshop .card').first().waitFor();
    const claim=page.getByRole('link',{name:'Claim this spot',exact:true});
    assert.ok(await claim.count()>0,'open lessons need direct Claim this spot links');
    const slot=id=>page.locator('[data-slot="'+id+'"]').first();
    await page.waitForFunction(()=>document.body.innerText.includes('Claimed by ~ada'));
    assert.deepEqual(await geometry(),base,'existing navigation, hero and grid geometry');
    const jump=page.getByRole('navigation').getByRole('link',{name:'Activity',exact:true});
    assert.equal(await jump.count(),1,'activity is reachable at the start of the guide');
    await jump.press('Enter');
    assert.equal(await page.evaluate(()=>document.activeElement.getAttribute('aria-label')),'Happening now');
    if (process.argv[2]) {
      await mkdir(process.argv[2],{recursive:true});
      await page.evaluate(()=>document.getElementById('happening-now').scrollIntoView({block:'start'}));
      await page.screenshot({path:join(process.argv[2],'activity-'+width+'.jpg'),type:'jpeg',quality:85});
    }
    assert.equal(await slot('a008').getByRole('link',{name:'Claim this spot'}).count(),0);
    for(const [url,id] of await claim.evaluateAll(links=>links.map(a=>[a.href,a.closest('[data-slot]').dataset.slot]))){
      assert.equal(url,'https://loopfunder.com/help-build/step-through?claim='+id);
    }
    await slot('a009').getByRole('link',{name:'Claim this spot'}).focus();
    assert.equal(await page.evaluate(()=>document.activeElement.href),'https://loopfunder.com/help-build/step-through?claim=a009');
    const destination='https://loopfunder.com/help-build/step-through?claim=a009';
    await slot('a009').getByRole('link',{name:'Claim this spot'}).press('Enter');
    assert.equal(await page.evaluate(()=>window.activatedClaim),destination);
    await page.goto(site+'#a009');
    await page.waitForFunction(href=>document.activeElement.href===href,destination);
    assert.equal(await page.evaluate(()=>document.activeElement.href),destination,'a returning visitor lands on the named open lesson');
    await page.evaluate(()=>{window.activatedClaim=null;});
    const picture=slot('a009').locator('img');
    await picture.scrollIntoViewIfNeeded();
    const box=await picture.boundingBox();
    await page.mouse.click(box.x+box.width/2,box.y+box.height/2);
    assert.equal(await page.evaluate(()=>window.activatedClaim),destination);
    await page.goto(site);await page.locator('.workshop').waitFor();
    assert.equal(await page.evaluate(()=>window.joined),undefined);
    await page.getByRole('button',{name:'Show visitors'}).press('Enter');
    await page.getByText('2 people here',{exact:true}).waitFor();
    await slot('a009').locator('.visitor-marker').waitFor();
    await slot('a008').locator('summary').focus();
    assert.equal(await page.evaluate(()=>window.point.slot),'a008');
    await page.getByRole('button',{name:'Hide visitors'}).press('Enter');
    assert.equal(await page.locator('.visitor-marker').count(),0);
    async function tick() {
      const response = page.waitForResponse(r=>new URL(r.url()).searchParams.get('action')==='activity');
      await page.clock.runFor(15100);
      await (await response).finished();
    }
    for(const state of ['submitted','checked','agreeing']){
      live=activity(state);await tick();
      await page.locator('.workshop [data-slot="a008"][data-state="'+state+'"]').getByText(/Being checked/).waitFor();
    }
    live=[];events=[{seq:1,item_id:'a008',kind:'released',at:now}];await tick();
    await slot('a008').getByRole('link',{name:'Claim this spot'}).waitFor();
    events=[{seq:2,item_id:'a030',kind:'accepted',handle:'~wrong',at:now}];index=registry;await tick();
    await slot('a030').getByText('Placed by '+archive.author,{exact:true}).waitFor();
    await page.locator('.card-link[data-id="a030"]').press('Enter');
    await page.getByRole('heading',{name:archive.title,level:1,exact:true}).waitFor();
    await page.locator('.answer').first().press('Enter');
    await page.getByRole('button',{name:'Next →'}).press('Enter');
    assert.match(await page.locator('.current').innerText(),/Move 2/);
    await page.getByRole('link',{name:'← All lessons'}).press('Enter');
    await page.locator('.workshop').waitFor();
    events=[{seq:3,item_id:'a030',kind:'removed',at:now}];index=earlier;await tick();
    await slot('a030').getByRole('link',{name:'Claim this spot'}).waitFor();
    index=registry;events=[];live=activity('claimed');
    await page.goto(site+'?replay=1');
    const slider=page.getByRole('slider',{name:'Replay position'});
    await slider.waitFor();
    await slider.press('Home');assert.equal(await page.locator('.card-link').count(),0);
    await slider.press('ArrowRight');await page.getByText(/Previously published lesson/).waitFor();
    await slider.press('ArrowRight');assert.equal(await page.getByText(/Previously published lesson/).count(),0);
    await slider.press('End');assert.equal(await page.locator('.card-link').count(),registry.lessons.length);
    assert.ok(await page.getByText(/10 lessons/).count()>0);
    assert.equal(await slot('a008').getByRole('link',{name:'Claim this spot'}).count(),0,'a replay must not reopen a claimed lesson');
    await slider.press('Home');await page.getByRole('combobox',{name:'Replay speed'}).selectOption('16');
    await page.getByRole('button',{name:'Play',exact:true}).press('Enter');
    await page.clock.runFor(1500);
    assert.equal(await slider.inputValue(),await slider.getAttribute('max'));
    if (width === 1440 && process.argv[2]) await renderReplay(page,process.argv[2]);
    await page.getByRole('link',{name:'Back to live'}).press('Enter');
    await page.getByRole('heading',{name:'Happening now'}).waitFor();
    assert.equal(counts.timeline,1);
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    index=earlier;outage=true;await page.reload();await page.locator('.workshop').waitFor();
    await page.getByText('Showing the published collection.').waitFor();
    index=registry;await page.clock.runFor(30000);
    await page.locator('.card-link[data-id="a030"]').waitFor();
    assert.match(await slot('a030').innerText(),new RegExp('Placed by '+archive.author),'offline registry arrivals keep their published credit');
    for(let i=0;i<9;i++){await page.clock.runFor(120000);await page.waitForTimeout(20);}
    const exhausted={...counts};await page.clock.runFor(3600000);await page.waitForTimeout(30);
    assert.deepEqual(counts,exhausted,'offline requests stop');
    assert.ok(await page.locator('.card-link').count()===10);
    await page.goto(site+'?replay=1');
    await page.getByRole('slider',{name:'Replay position'}).press('End');
    assert.equal(await page.locator('.card-link').count(),registry.lessons.length);
    assert.match(await page.locator('.guide-activity').innerText(),/Publication date unavailable/);
    assert.deepEqual(errors,[]);
    console.log(width+'px verified: original geometry, exact claims, live transitions, registry credit, keyboard player, fake presence, history and bounded outage.');
  }
} finally {await browser.close();}
