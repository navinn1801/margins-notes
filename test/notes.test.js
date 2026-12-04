import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { createApp } from '../server/app.js';

async function serve(path) {
  const { app, close } = createApp(path);
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  return {
    request: (suffix = '', options) => fetch(`http://127.0.0.1:${server.address().port}/api/notes${suffix}`, options),
    close: async () => {
      await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
      close();
    },
  };
}

function json(method, value) {
  return { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(value) };
}

test('creates, reads, updates, persists across restarts, and deletes notes', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'margins-test-'));
  const file = join(dir, 'notes.sqlite');
  let server = await serve(file);
  try {
    assert.deepEqual(await (await server.request()).json(), []);
    const created = await server.request('', json('POST', { title: '  First note  ', content: 'Line one\nLine two' }));
    assert.equal(created.status, 201);
    const note = await created.json();
    const suffix = `/${note.id}`;
    assert.equal(created.headers.get('location'), `/api/notes${suffix}`);
    assert.equal(note.title, 'First note');
    assert.deepEqual(await (await server.request()).json(), [note]);
    assert.deepEqual(await (await server.request(suffix)).json(), note);

    const changed = await server.request(suffix, json('PUT', { title: 'Revised', content: 'New text' }));
    assert.equal(changed.status, 200);
    const updated = await changed.json();
    assert.equal(updated.title, 'Revised');
    assert.equal(updated.content, 'New text');
    assert.equal(updated.createdAt, note.createdAt);

    await server.close();
    server = await serve(file);
    assert.deepEqual(await (await server.request()).json(), [updated]);
    const deleted = await server.request(suffix, { method: 'DELETE' });
    assert.equal(deleted.status, 204);
    assert.equal((await server.request(suffix)).status, 404);
    assert.deepEqual(await (await server.request()).json(), []);
  } finally {
    await server.close();
    await rm(dir, { recursive: true, force: true });
  }
});

test('rejects invalid inputs without mutating records', async () => {
  const server = await serve(':memory:');
  try {
    const valid = { title: 'Note', content: 'Keep me' };
    const created = await server.request('', json('POST', valid));
    const note = await created.json();
    for (const invalid of [
      { ...valid, title: ' ' },
      { ...valid, content: 17 },
      { ...valid, title: 'x'.repeat(121) },
      { ...valid, content: 'x'.repeat(20001) },
    ]) {
      assert.equal((await server.request('', json('POST', invalid))).status, 400);
      assert.equal((await server.request(`/${note.id}`, json('PUT', invalid))).status, 400);
    }
    const malformed = await server.request('', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{',
    });
    assert.equal(malformed.status, 400);
    assert.equal((await server.request('/1junk')).status, 404);
    assert.equal((await server.request('/999', json('PUT', valid))).status, 404);
    assert.equal((await server.request('/999', { method: 'DELETE' })).status, 404);
    assert.deepEqual(await (await server.request()).json(), [note]);
  } finally {
    await server.close();
  }
});
