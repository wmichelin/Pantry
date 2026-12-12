import assert from 'node:assert/strict';

// Expo may put the public client settings in the shared chunk or in the entry
// bundle. Read only the same-origin scripts named by the deployed HTML.
export async function webBundle(origin) {
  const page = await fetch(origin);
  assert.equal(page.status, 200, 'Application entrypoint unavailable');
  const html = await page.text();
  const assets = [...html.matchAll(/src="(\/_expo\/static\/js\/web\/(?:__common|entry)-[a-f0-9]+\.js)"/g)]
    .map(match => match[1]);
  assert(assets.some(path => path.includes('/entry-')), 'Application bundle missing');
  const chunks = await Promise.all(assets.map(async path => {
    const response = await fetch(new URL(path, origin));
    assert.equal(response.status, 200, 'Application bundle unavailable');
    return response.text();
  }));
  return chunks.join('\n');
}
