import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, stat } from 'node:fs/promises';

test('the static share card includes a compact, locally shipped illustration', async () => {
  const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
  const image = html.match(/<meta property="og:image" content="(\.\/src\/[^"<>]+)"/);
  assert.ok(image, 'the share image must be inside the Pages artifact');
  const asset = await stat(new URL('../' + image[1], import.meta.url));
  assert.ok(asset.size > 0 && asset.size <= 200_000);
  assert.match(html, /<meta name="twitter:card" content="summary_large_image"/);
});
