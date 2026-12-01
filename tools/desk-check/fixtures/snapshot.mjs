// Repository-free transport for gate integration tests. Snapshot real files
// including their modes, without following symlinks. Only tests import this.
import { createHash } from 'node:crypto';
import { lstatSync, readdirSync, readFileSync, readlinkSync } from 'node:fs';
import { join } from 'node:path';
export function snapshot(dir, prefix = '') {
  const entries = {};
  for (const name of readdirSync(join(dir, prefix))) {
    const path = prefix + name, full = join(dir, path), st = lstatSync(full);
    if (st.isDirectory()) {
      Object.assign(entries, snapshot(dir, path + '/'));
      continue;
    }
    const bytes = st.isSymbolicLink() ? Buffer.from(readlinkSync(full)) : readFileSync(full);
    entries[path] = {
      mode: st.isSymbolicLink() ? '120000' : '100644',
      oid: createHash('sha256').update(bytes).digest('hex'),
      bytes: bytes.toString('base64'),
    };
  }
  return entries;
}
export function nameStatus(base, head) {
  const records = [];
  for (const path of new Set([...Object.keys(base), ...Object.keys(head)])) {
    const before = base[path], after = head[path];
    if (!before) records.push('A', path);
    else if (!after) records.push('D', path);
    else if (before.oid !== after.oid || before.mode !== after.mode) records.push('M', path);
  }
  return records.join('\0') + '\0';
}
