import test from 'node:test';
import assert from 'node:assert/strict';
import { createDeleteAccountHandler } from '../supabase/functions/delete-account/handler.ts';

function setup(options = {}) {
  const calls = [];
  const handler = createDeleteAccountHandler({
    verify: async token => { calls.push(['verify', token]); return options.invalid ? null : { id: 'signed-in-cook', email: 'cook@example.test' }; },
    reauthenticate: async (email, password) => { calls.push(['password', email, password]); return options.wrongPassword ? 'different-cook' : 'signed-in-cook'; },
    purgePhotos: async id => { calls.push(['photos', id]); if (options.purgeFails) throw new Error('private backend detail'); },
    deleteUser: async id => { calls.push(['delete', id]); if (options.deleteFails) throw new Error('private backend detail'); },
  });
  const request = (body = { password: 'test-password', confirmation: 'DELETE' }, auth = true) => new Request('https://example.test/delete-account', {
    method: 'POST', headers: auth ? { Authorization: 'Bearer test-token' } : {}, body: JSON.stringify(body),
  });
  return { handler, calls, request };
}

test('only POST mutates; preflight does not access auth', async () => {
  const { handler, calls } = setup();
  assert.equal((await handler(new Request('https://example.test', { method: 'OPTIONS' }))).status, 204);
  assert.equal((await handler(new Request('https://example.test'))).status, 405);
  assert.deepEqual(calls, []);
});
test('missing and invalid tokens never delete data', async () => {
  const { handler, calls, request } = setup({ invalid: true });
  assert.equal((await handler(request({}, false))).status, 401);
  assert.equal((await handler(request())).status, 401);
  assert.equal(calls.length, 1);
});
test('confirmation and password are required before any destructive call', async () => {
  for (const body of [null, {}, { confirmation: 'delete', password: 'x' }, { confirmation: 'DELETE', password: '' }]) {
    const { handler, calls, request } = setup();
    assert.equal((await handler(request(body))).status, 400);
    assert.deepEqual(calls.map(call => call[0]), ['verify']);
  }
});
test('reauthentication must match the verified session owner', async () => {
  const { handler, calls, request } = setup({ wrongPassword: true });
  assert.equal((await handler(request())).status, 403);
  assert.deepEqual(calls.map(call => call[0]), ['verify', 'password']);
});
test('target IDs supplied by callers cannot delete a different account', async () => {
  const { handler, calls, request } = setup();
  const response = await handler(request({ password: 'secret', confirmation: 'DELETE', userId: 'victim' }));
  assert.equal(response.status, 200);
  assert.deepEqual(calls.slice(-2), [['photos', 'signed-in-cook'], ['delete', 'signed-in-cook']]);
});
test('storage failures stop account deletion and do not expose private errors', async () => {
  const { handler, calls, request } = setup({ purgeFails: true });
  const response = await handler(request());
  assert.equal(response.status, 503);
  assert.equal(calls.some(call => call[0] === 'delete'), false);
  assert.doesNotMatch(await response.text(), /private backend detail/);
});
test('Auth deletion failures return a retryable failure, never success', async () => {
  const { handler, request } = setup({ deleteFails: true });
  assert.equal((await handler(request())).status, 503);
});
test('oversized bodies are rejected even without Content-Length', async () => {
  const { handler, calls, request } = setup();
  assert.equal((await handler(request({ password: 'x'.repeat(5000), confirmation: 'DELETE' }))).status, 413);
  assert.deepEqual(calls.map(call => call[0]), ['verify']);
});
