// Test-process preload. The unchanged CLI asks its usual read-only plumbing
// questions. This transport returns their bytes from captured directory states.
import childProcess from 'node:child_process';
import { syncBuiltinESMExports } from 'node:module';
import { readFileSync } from 'node:fs';
const { base, head } = JSON.parse(readFileSync(process.env.DESK_SNAPSHOT, 'utf8'));
childProcess.execFileSync = (program, args) => {
  if (program !== 'git' || args[0] !== '--git-dir' || args[2] !== '--literal-pathspecs') {
    throw Error('unexpected transport');
  }
  const [command, ...rest] = args.slice(3);
  if (command === 'ls-tree') {
    const [zero, full, rev, dash, path] = rest;
    if (zero !== '-z' || full !== '--full-tree' || dash !== '--' || !['HEAD', 'HEAD^1'].includes(rev)) {
      throw Error('unexpected tree query');
    }
    const e = (rev === 'HEAD' ? head : base)[path];
    return Buffer.from(e ? e.mode + ' blob ' + e.oid + '\t' + path + '\0' : '');
  }
  if (command === 'cat-file') {
    const entry = Object.values(head).find((e) => e.oid === rest[1]);
    const bytes = Buffer.from(entry.bytes, 'base64');
    if (rest[0] === '-s') return Buffer.from(String(bytes.length) + '\n');
    if (rest[0] === 'blob') return bytes;
  }
  throw Error('unexpected object query');
};
syncBuiltinESMExports();
