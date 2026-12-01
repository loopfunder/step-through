import { closeSync, constants, fstatSync, lstatSync, openSync, readSync } from 'node:fs';
import { need } from '../../../src/algorithms.js';

export const lessonByteLimit = 4096;
const regularFile = 'the lesson must be a regular file, not a symlink or folder';

export function readLessonBytes(path, maxBytes = lessonByteLimit) {
  need(lstatSync(path).isFile(), regularFile);
  const flags = constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0);
  let fd;
  try {
    fd = openSync(path, flags);
  } catch (error) {
    if (error.code === 'ELOOP' || error.code === 'EISDIR') throw new Error(regularFile);
    throw error;
  }
  try {
    const stat = fstatSync(fd);
    need(stat.isFile(), regularFile);
    const tooLarge = `file too large to verify (${maxBytes} bytes maximum)`;
    need(stat.size <= maxBytes, tooLarge);
    // A file can grow after fstat. Read at most the limit plus one byte.
    const bytes = Buffer.allocUnsafe(maxBytes + 1);
    let offset = 0;
    while (offset < bytes.length) {
      const length = readSync(fd, bytes, offset, bytes.length - offset, null);
      if (length === 0) break;
      offset += length;
    }
    need(offset <= maxBytes, tooLarge);
    return bytes.subarray(0, offset);
  } finally {
    closeSync(fd);
  }
}
