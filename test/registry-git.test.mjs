import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { readFileSync, mkdtempSync, writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { addedBy, authorFrom, buildLessonsIndex, parseLog } from '../tools/registry/build-lessons-index.mjs';

const hasGit = process.env.DESK_NO_GIT !== '1' && spawnSync('git', ['--version']).status === 0;

function makeRepo() {
  const root = mkdtempSync(join(tmpdir(), 'registry-git-'));
  const repo = join(root, 'repo');
  mkdirSync(join(repo, 'lessons'), { recursive: true });
  const git = (email, name, date, ...args) =>
    execFileSync('git', ['-c', 'commit.gpgsign=false', '-c', 'core.hooksPath=/dev/null', ...args], {
      cwd: repo,
      env: { PATH: process.env.PATH, HOME: root, GIT_CONFIG_NOSYSTEM: '1', GIT_AUTHOR_NAME: name, GIT_AUTHOR_EMAIL: email, GIT_COMMITTER_NAME: name, GIT_COMMITTER_EMAIL: email, GIT_AUTHOR_DATE: date, GIT_COMMITTER_DATE: date },
      stdio: ['ignore', 'pipe', 'pipe'],
    }).toString();
  git('t@example.invalid', 't', '2026-01-01T00:00:00Z', 'init', '-q', '-b', 'main', '--template=');
  return { root, repo, git };
}

const ALICE = '11+alice@users.noreply.github.com';
const BOB = '22+bob@users.noreply.github.com';
const DESK = '363262555+loopfunder-desk[bot]@users.noreply.github.com';

test('registry includes computed stats and credits and refuses a corrupt lesson',()=>{
  const text=readFileSync(new URL('../lessons/a002.json',import.meta.url),'utf8');
  const entry={file:'a002.json',text,email:ALICE,name:'Alice'};
  const index=buildLessonsIndex([entry]);
  assert.equal(index.lessons[0].author,'alice');
  assert.equal(index.lessons[0].moves,15);
  assert.equal(index.lessons[0].title,'Last through the door');
  assert.throws(()=>buildLessonsIndex([{...entry,text:'{}'}]));
});

test('authorFrom honours Builder: ~name only from the desk App', () => {
  assert.equal(authorFrom({ email: DESK, name: 'loopfunder-desk[bot]', message: 'a004 (#1)\n\nBuilder: ~carol' }), '~carol');
  assert.equal(authorFrom({ email: ALICE, name: 'Alice', message: 'a004 (#1)\n\nBuilder: ~carol' }), 'alice');
});

const historyMode=hasGit?'real Git':'recorded history';
const record=(email,name,message)=>[email,name,message].join('\0')+'\x1e\n';
test(historyMode+': a lesson removed by the desk and added again is credited to the newest adder', () => {
  if (!hasGit) {
    const first=record(ALICE,'Alice','a004 (#1)');
    const second=record(BOB,'Bob','a004 (#3)')+first;
    const latest=record(DESK,'loopfunder-desk[bot]','a004 (#5)\n\nBuilder: ~carol')+second;
    assert.equal(authorFrom(parseLog(first)),'alice');
    assert.equal(authorFrom(parseLog(second)),'bob');
    assert.equal(authorFrom(parseLog(latest)),'~carol');
    return;
  }
  const { root, repo, git } = makeRepo();
  try {
    const commit = (email, name, date, msg) => (git(email, name, date, 'add', '-A'), git(email, name, date, 'commit', '-q', '-m', msg));
    writeFileSync(join(repo, 'lessons', 'a004.json'), '{"id":"a004","v":1}');
    commit(ALICE, 'Alice', '2026-02-01T00:00:00Z', 'a004 (#1)');
    assert.equal(authorFrom(addedBy('a004.json', repo)), 'alice');

    rmSync(join(repo, 'lessons', 'a004.json'));
    commit(DESK, 'loopfunder-desk[bot]', '2026-03-01T00:00:00Z', 'Remove a004 (#2)');
    writeFileSync(join(repo, 'lessons', 'a004.json'), '{"id":"a004","v":2}');
    // Credit follows history, not dates: a re-adding commit with an earlier date is still the newest addition.
    commit(BOB, 'Bob', '2026-01-15T00:00:00Z', 'a004 (#3)');
    assert.equal(authorFrom(addedBy('a004.json', repo)), 'bob');

    rmSync(join(repo, 'lessons', 'a004.json'));
    commit(DESK, 'loopfunder-desk[bot]', '2026-04-01T00:00:00Z', 'Remove a004 (#4)');
    writeFileSync(join(repo, 'lessons', 'a004.json'), '{"id":"a004","v":3}');
    commit(DESK, 'loopfunder-desk[bot]', '2026-05-01T00:00:00Z', 'a004 (#5)\n\nBuilder: ~carol');
    assert.equal(authorFrom(addedBy('a004.json', repo)), '~carol');
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test(historyMode+': a lesson never removed keeps its only adder, and a missing file gives no author', () => {
  if (!hasGit) {
    assert.equal(authorFrom(parseLog(record(ALICE,'Alice','a004 (#1)'))),'alice');
    assert.deepEqual(parseLog(''),{});
    return;
  }
  const { root, repo, git } = makeRepo();
  try {
    writeFileSync(join(repo, 'lessons', 'a004.json'), '{}');
    git(ALICE, 'Alice', '2026-02-01T00:00:00Z', 'add', '-A');
    git(ALICE, 'Alice', '2026-02-01T00:00:00Z', 'commit', '-q', '-m', 'a004 (#1)');
    writeFileSync(join(repo, 'lessons', 'a004.json'), '{"edited":true}');
    git(BOB, 'Bob', '2026-03-01T00:00:00Z', 'commit', '-q', '-am', 'edit a004');
    assert.equal(authorFrom(addedBy('a004.json', repo)), 'alice', 'an edit is not an addition');
    assert.deepEqual(addedBy('a099.json', repo), {});
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('an empty catalogue offers each contribution slot and reserves every seed', () => {
  const {seedIds} = JSON.parse(readFileSync(new URL('../desk/kit.json',import.meta.url)));
  const {open} = buildLessonsIndex([]);
  const ids = open.map(slot=>slot.id);
  assert.equal(ids.length,33-seedIds.length);
  assert.equal(ids.some(id=>seedIds.includes(id)),false);
  assert.equal(new Set(ids).size,ids.length);
});
