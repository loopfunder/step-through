// End-to-end gate runs against real git repositories built in a temp folder,
// the way CI uses it: a merge commit whose first parent is base, a name-status
// listing written to a file, and the gate CLI reading the repository as data.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, mkdirSync, symlinkSync, readFileSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

import { snapshot,nameStatus } from '../fixtures/snapshot.mjs';
const preload=fileURLToPath(new URL('../fixtures/read-snapshot.mjs',import.meta.url));
const GATE = join(dirname(fileURLToPath(import.meta.url)), '..', 'gate.mjs');
const LESSON = join(dirname(fileURLToPath(import.meta.url)), '..', 'lesson.mjs');
const FINAL = join(dirname(fileURLToPath(import.meta.url)), '..', 'final.mjs');

const hasGit = process.env.DESK_NO_GIT !== '1' && spawnSync('git', ['--version']).status === 0;

const project = {
  slug: 'test-project',
  check_name: 'desk-check',
  slots: [{ pattern: '^lessons/(?<item>a[0-9]{3})\\.json$', item_id: '{item}', max_bytes: 4096 }],
  protected: ['tools/**', '.github/**', 'desk/**', 'package.json'],
};

const fixture = name => JSON.parse(readFileSync(new URL('../../../'+name, import.meta.url),'utf8'));
const BASE_LESSON = fixture('lessons/a001.json');
const GOOD_LESSON = fixture('lessons/a002.json');
const A002_ITEM = fixture('desk/items/a002.json');

function makeRepo(prChange, proj = project, extraBase) {
  const root = mkdtempSync(join(tmpdir(), 'desk-gate-'));
  const repo = join(root, 'repo');
  mkdirSync(repo);
  const scratch = join(root, 'scratch');
  mkdirSync(scratch);
  mkdirSync(join(repo, 'lessons'));
  writeFileSync(join(repo,'lessons','a001.json'),JSON.stringify(BASE_LESSON));
  extraBase?.(repo);
  writeFileSync(join(root,'project.json'),JSON.stringify(proj));
  if (!hasGit) {
    const base = snapshot(repo);
    prChange(repo);
    const head = snapshot(repo);
    writeFileSync(join(scratch,'name-status.z'),nameStatus(base,head));
    writeFileSync(join(root,'snapshot.json'),JSON.stringify({base,head}));
    return {root,repo,scratch};
  }
  const env = {
    ...process.env,
    HOME: root,
    GIT_CONFIG_NOSYSTEM: '1',
    GIT_AUTHOR_NAME: 't',
    GIT_AUTHOR_EMAIL: 't@example.invalid',
    GIT_COMMITTER_NAME: 't',
    GIT_COMMITTER_EMAIL: 't@example.invalid',
  };
  const git = (...args) => execFileSync('git', ['-c', 'commit.gpgsign=false', '-c', 'core.hooksPath=/dev/null', ...args], { cwd: repo, env, stdio: ['ignore', 'pipe', 'pipe'] }).toString();
  git('init', '-q', '-b', 'main', '--template=');
  git('add', '-A');
  git('commit', '-q', '-m', 'base');
  git('checkout', '-q', '-b', 'pr');
  prChange(repo, git);
  git('add', '-A');
  git('commit', '-q', '-m', 'pr');
  git('checkout', '-q', '--detach', 'main');
  git('merge', '-q', '--no-ff', '-m', 'merge', 'pr');
  writeFileSync(join(scratch, 'name-status.z'), execFileSync('git', ['diff', '--name-status', '-z', '--no-renames', 'HEAD^1', 'HEAD'], { cwd: repo, env, stdio: ['ignore', 'pipe', 'pipe'] }));
  return { root, repo, scratch };
}

function runGate({ root, repo, scratch }, title, facts = {}) {
  const r = spawnSync(process.execPath, [...(hasGit?[]:['--import',preload]), GATE, '--repo', join(repo, '.git'), '--name-status', join(scratch, 'name-status.z'), '--project', join(root, 'project.json'), '--out', scratch], {
    env: { DESK_SNAPSHOT: join(root,'snapshot.json'), PATH: process.env.PATH, TMPDIR: process.env.TMPDIR ?? tmpdir(), HOME: root, ...(title === undefined ? {} : { PR_TITLE: title }), ...facts },
    encoding: 'utf8',
  });
  return r;
}

// The two steps after the gate, as the workflow runs them: the lesson step only
// when the gate passed, the verdict step always.
function runRest({ root, scratch }, gateStatus, { existing, specs } = {}) {
  const opts = { env: { PATH: process.env.PATH }, encoding: 'utf8' };
  const baseLessons = join(root, 'base-lessons');
  const baseSpecs = join(root, 'base-specs');
  mkdirSync(baseLessons, { recursive: true });
  mkdirSync(baseSpecs, { recursive: true });
  for (const [name, text] of Object.entries(existing ?? { 'a001.json': JSON.stringify(BASE_LESSON) })) {
    writeFileSync(join(baseLessons, name), text);
  }
  for (const [name, text] of Object.entries(specs ?? { 'a001.json': JSON.stringify(fixture('desk/items/a001.json')), 'a002.json': JSON.stringify(A002_ITEM) })) {
    writeFileSync(join(baseSpecs, name), text);
  }
  const lesson =
    gateStatus === 0
      ? spawnSync(process.execPath, [LESSON, '--gate', join(scratch, 'gate.json'), '--existing', baseLessons, '--specs', baseSpecs, '--out', scratch], opts)
      : null;
  const final = spawnSync(process.execPath, [FINAL, '--out', scratch, '--stage', 'lesson'], opts);
  return { lesson, final };
}

test((hasGit?'real Git':'filesystem snapshots')+': a single added lesson passes gate and is extracted as data', () => {
  const ctx = makeRepo((repo) => writeFileSync(join(repo, 'lessons', 'a002.json'), '{"id":"a002"}'));
  try {
    const r = runGate(ctx, 'a002');
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.match(r.stdout, /^GATE OK: lessons\/a002\.json -> a002/m);
    assert.equal(readFileSync(join(ctx.scratch, 'submission.json'), 'utf8'), '{"id":"a002"}');
    const gate = JSON.parse(readFileSync(join(ctx.scratch, 'gate.json'), 'utf8'));
    assert.equal(gate.item_id, 'a002');
  } finally {
    rmSync(ctx.root, { recursive: true, force: true });
  }
});

test((hasGit?'real Git':'filesystem snapshots')+': a symlink in the slot is rejected', () => {
  const ctx = makeRepo((repo) => symlinkSync('/etc/passwd', join(repo, 'lessons', 'a002.json')));
  try {
    const r = runGate(ctx, 'a002');
    assert.notEqual(r.status, 0);
    assert.match(r.stdout, /^REJECTED: .*regular file/m);
    assert.equal(existsSync(join(ctx.scratch, 'submission.json')), false);
    const v = JSON.parse(readFileSync(join(ctx.scratch, 'verdict.json'), 'utf8'));
    assert.equal(v.accepted, false);
  } finally {
    rmSync(ctx.root, { recursive: true, force: true });
  }
});

test((hasGit?'real Git':'filesystem snapshots')+': modifying an existing lesson is rejected', () => {
  const ctx = makeRepo((repo) => writeFileSync(join(repo, 'lessons', 'a001.json'), '{"id":"a001","x":1}'));
  try {
    const r = runGate(ctx, 'a001');
    assert.notEqual(r.status, 0);
    assert.match(r.stdout, /^REJECTED: .*must be added/m);
  } finally {
    rmSync(ctx.root, { recursive: true, force: true });
  }
});

test((hasGit?'real Git':'filesystem snapshots')+': a file name with a command substitution is rejected and nothing runs', () => {
  const ctx = makeRepo((repo) => writeFileSync(join(repo, 'lessons', '$(touch PWNED).json'), '{}'));
  try {
    const r = runGate(ctx, 'a002');
    assert.notEqual(r.status, 0);
    assert.match(r.stdout, /^REJECTED: .*path/m);
    assert.equal(existsSync(join(ctx.root, 'PWNED')), false);
    assert.equal(existsSync(join(ctx.scratch, 'PWNED')), false);
    assert.equal(r.stdout.trim().split('\n').filter((l) => l.startsWith('REJECTED')).length, 1);
  } finally {
    rmSync(ctx.root, { recursive: true, force: true });
  }
});

test((hasGit?'real Git':'filesystem snapshots')+': two files are rejected', () => {
  const ctx = makeRepo((repo) => {
    writeFileSync(join(repo, 'lessons', 'a002.json'), '{}');
    writeFileSync(join(repo, 'package.json'), '{}');
  });
  try {
    const r = runGate(ctx, 'a002');
    assert.notEqual(r.status, 0);
    assert.match(r.stdout, /^REJECTED: .*exactly one file/m);
  } finally {
    rmSync(ctx.root, { recursive: true, force: true });
  }
});

test('gate CLI fails closed when the title is missing', () => {
  const ctx = makeRepo((repo) => writeFileSync(join(repo, 'lessons', 'a002.json'), '{}'));
  try {
    const r = runGate(ctx, undefined);
    assert.notEqual(r.status, 0);
    assert.match(r.stdout, /^REJECTED: /m);
  } finally {
    rmSync(ctx.root, { recursive: true, force: true });
  }
});

// Removals by the desk.
const DESK_BOT_ID = '363262555';
const withBot = { ...project, desk_bot_id: Number(DESK_BOT_ID) };
const deskEnv = () => ({ PR_AUTHOR_ID: DESK_BOT_ID, PR_HEAD_REPO: 'loopfunder/step-through', PR_BASE_REPO: 'loopfunder/step-through', PR_HEAD_REF: 'desk/remove-a001-0a1b2c3d' });
const removeA001 = (repo) => rmSync(join(repo, 'lessons', 'a001.json'));

test((hasGit?'real Git':'filesystem snapshots')+': a removal by the desk is accepted end to end (gate, lesson step, verdict)', () => {
  const ctx = makeRepo(removeA001, withBot);
  try {
    const r = runGate(ctx, 'remove a001', deskEnv());
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.match(r.stdout, /^GATE OK: removal of lessons\/a001\.json -> a001$/m);
    const gate = JSON.parse(readFileSync(join(ctx.scratch, 'gate.json'), 'utf8'));
    assert.equal(gate.kind, 'remove');
    assert.equal(gate.path, 'lessons/a001.json');
    assert.equal(gate.item_id, 'a001');
    assert.equal(gate.file, undefined, 'nothing is extracted for a removal');
    assert.equal(existsSync(join(ctx.scratch, 'submission.json')), false);
    const { lesson, final } = runRest(ctx, r.status);
    assert.equal(lesson.status, 0, lesson.stdout + lesson.stderr);
    assert.match(lesson.stdout, /^ACCEPTED: removal of lessons\/a001\.json by the desk$/m);
    const v = JSON.parse(readFileSync(join(ctx.scratch, 'verdict.json'), 'utf8'));
    assert.deepEqual([v.stage, v.accepted, v.kind], ['lesson', true, 'remove']);
    assert.equal(final.status, 0, final.stdout + final.stderr);
    assert.match(final.stdout, /^ACCEPTED: a001$/m);
  } finally {
    rmSync(ctx.root, { recursive: true, force: true });
  }
});

test((hasGit?'real Git':'filesystem snapshots')+': a removal fails the check when any one condition fails', () => {
  const cases = [
    ['wrong author id', withBot, { PR_AUTHOR_ID: '1' }, /author/],
    ['missing desk_bot_id', project, {}, /desk_bot_id/],
    ['a fork as head', withBot, { PR_HEAD_REPO: 'mallory/step-through' }, /head repository/],
    ['a branch not starting with desk/remove-', withBot, { PR_HEAD_REF: 'remove-a001' }, /branch/],
    ['facts missing from env', withBot, { PR_AUTHOR_ID: undefined, PR_HEAD_REPO: undefined, PR_BASE_REPO: undefined, PR_HEAD_REF: undefined }, /author/],
    ['a malformed author id', withBot, { PR_AUTHOR_ID: `${DESK_BOT_ID}\n::error::forged` }, /author/],
    ['a malformed branch', withBot, { PR_HEAD_REF: 'desk/remove-$(touch PWNED)' }, /branch/],
  ];
  for (const [name, proj, override, reason] of cases) {
    const ctx = makeRepo(removeA001, proj);
    try {
      const env = { ...deskEnv(), ...override };
      for (const k of Object.keys(env)) if (env[k] === undefined) delete env[k];
      const r = runGate(ctx, 'a001', env);
      assert.notEqual(r.status, 0, name);
      assert.match(r.stdout, reason, name);
      assert.equal(r.stdout.trim().split('\n').filter((l) => l.startsWith('REJECTED')).length, 1, name);
      assert.ok(!/^::/m.test(r.stdout), `${name}: no workflow command can be started from the output`);
      assert.equal(existsSync(join(ctx.scratch, 'gate.json')), false, name);
      assert.equal(existsSync(join(ctx.root, 'PWNED')), false);
      const { final } = runRest(ctx, r.status);
      assert.notEqual(final.status, 0, name);
      assert.match(final.stdout, /^REJECTED: /m);
    } finally {
      rmSync(ctx.root, { recursive: true, force: true });
    }
  }
});

test((hasGit?'real Git':'filesystem snapshots')+': two deleted files, a deleted non-slot file, and a delete plus an add are rejected', () => {
  const cases = [
    ['two deleted files', (repo) => (writeFileSync(join(repo, 'lessons', 'a002.json'), '{}'), null), (repo) => (rmSync(join(repo, 'lessons', 'a001.json')), rmSync(join(repo, 'lessons', 'a002.json'))), /exactly one file/],
    ['a deleted file outside a slot', (repo) => writeFileSync(join(repo, 'NOTES.md'), 'x'), (repo) => rmSync(join(repo, 'NOTES.md')), /not a slot/],
    ['a delete plus an add', null, (repo) => (rmSync(join(repo, 'lessons', 'a001.json')), writeFileSync(join(repo, 'lessons', 'a002.json'), '{}')), /exactly one file/],
  ];
  for (const [name, extraBase, change, reason] of cases) {
    const ctx = makeRepo(change, withBot, extraBase);
    try {
      const r = runGate(ctx, 'a001', deskEnv());
      assert.notEqual(r.status, 0, name);
      assert.match(r.stdout, reason, name);
      const { final } = runRest(ctx, r.status);
      assert.notEqual(final.status, 0, name);
    } finally {
      rmSync(ctx.root, { recursive: true, force: true });
    }
  }
});

test((hasGit?'real Git':'filesystem snapshots')+': an ordinary added lesson passes end to end (gate, lesson check, final)', () => {
  const text = JSON.stringify(GOOD_LESSON);
  for (const facts of [{}, deskEnv(), { PR_AUTHOR_ID: 'junk', PR_HEAD_REPO: 'mallory/fork', PR_BASE_REPO: '', PR_HEAD_REF: 'main' }]) {
    const ctx = makeRepo((repo) => writeFileSync(join(repo, 'lessons', 'a002.json'), text), withBot);
    try {
      const r = runGate(ctx, 'a002', facts);
      assert.equal(r.status, 0, r.stdout + r.stderr);
      assert.match(r.stdout, /^GATE OK: lessons\/a002\.json -> a002/m);
      assert.equal(JSON.parse(readFileSync(join(ctx.scratch, 'gate.json'), 'utf8')).kind, 'add');
      const rest = runRest(ctx, r.status);
      assert.equal(rest.lesson.status, 0, rest.lesson.stdout + rest.lesson.stderr);
      assert.match(rest.lesson.stdout, /^ACCEPTED: a002 \(insertion-sort, size 6, shifts 5, 15 moves\)$/m);
      assert.equal(rest.final.status, 0, rest.final.stdout + rest.final.stderr);
      assert.match(rest.final.stdout, /^ACCEPTED: a002$/m);
      // and the title rule still applies
      const bad = runGate(ctx, 'a003', facts);
      assert.notEqual(bad.status, 0);
      assert.match(bad.stdout, /title/);
    } finally {
      rmSync(ctx.root, { recursive: true, force: true });
    }
  }
});

test((hasGit?'real Git':'filesystem snapshots')+': a relabelled copy of a merged lesson passes the gate but fails the check', () => {
  const original = {...GOOD_LESSON,id:'a001'};
  const copy = {...GOOD_LESSON,input:{values:GOOD_LESSON.input.values.map(x=>2*x+1)}};
  const ctx = makeRepo((repo) => writeFileSync(join(repo, 'lessons', 'a002.json'), JSON.stringify(copy)));
  try {
    const r = runGate(ctx, 'a002');
    assert.equal(r.status, 0, r.stdout + r.stderr);
    const { lesson, final } = runRest(ctx, r.status, { existing: { 'a001.json': JSON.stringify(original) } });
    assert.notEqual(lesson.status, 0, lesson.stdout);
    assert.match(lesson.stdout, /^REJECTED: .*lessons\/a001\.json/m);
    assert.notEqual(final.status, 0);
    assert.match(final.stdout, /^REJECTED: .*lessons\/a001\.json/m);
  } finally {
    rmSync(ctx.root, { recursive: true, force: true });
  }
});

test('the lesson step refuses a gate.json of an unknown kind', () => {
  const root = mkdtempSync(join(tmpdir(), 'desk-lesson-'));
  try {
    for (const gate of [{ kind: 'weird', item_id: 'a001' }, { kind: 'remove', item_id: 'a001' }, { kind: 'remove', path: 'lessons/a001.json' }]) {
      writeFileSync(join(root, 'gate.json'), JSON.stringify(gate));
      const r = spawnSync(process.execPath, [LESSON, '--gate', join(root, 'gate.json'), '--out', root], { env: { PATH: process.env.PATH }, encoding: 'utf8' });
      assert.notEqual(r.status, 0, JSON.stringify(gate));
      assert.match(r.stdout, /^REJECTED: /m);
      assert.equal(JSON.parse(readFileSync(join(root, 'verdict.json'), 'utf8')).accepted, false);
    }
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
