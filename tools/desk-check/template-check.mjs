import { basename, join } from 'node:path';
import { verdict } from './lesson.mjs';
export function runTemplateCheck({ text, itemId, path, root, published }) {
  try {
    return verdict(
      text,
      itemId,
      join(root, 'desk/items'),
      join(root, 'lessons'),
      basename(path),
      published ? root : undefined,
    );
  } catch (e) {
    return { stage: 'lesson', accepted: false, item_id: itemId, reason: e.message };
  }
}
