import test from 'node:test';
import assert from 'node:assert/strict';
import { createPhotoCleanupHandler } from '../supabase/functions/cleanup-photos/handler.ts';

function setup(options = {}) {
  const calls = [];
  const handler = createPhotoCleanupHandler({
    secret: () => options.unconfigured ? undefined : 'scheduler-only',
    now: () => Date.UTC(2026,11,18,12),
    jobs: async before => { calls.push(['jobs', before]); return options.jobs ?? [{ id: 1, bucket: 'avatars', path: 'cook/old.jpg' }]; },
    referenced: async (bucket,path) => { calls.push(['reference',bucket,path]); if (options.lookupFails) throw new Error('private error'); return !!options.referenced; },
    remove: async (bucket,path) => { calls.push(['remove',bucket,path]); return !options.removeFails; },
    finish: async id => { calls.push(['finish',id]); },
  });
  const request = token => new Request('https://example.test/cleanup-photos', { method: 'POST', headers: { Authorization: `Bearer ${token ?? 'scheduler-only'}` } });
  return { handler, calls, request };
}
test('cleanup requires the scheduler secret and rejects user tokens', async () => {
  const { handler,calls,request } = setup();
  assert.equal((await handler(request('ordinary-user-token'))).status,401);
  assert.equal((await handler(new Request('https://example.test'))).status,405);
  assert.deepEqual(calls,[]);
  const missing = setup({ unconfigured: true });
  assert.equal((await missing.handler(missing.request())).status,401);
});
test('current referenced photos are preserved and their tracking job is retired', async () => {
  const { handler,calls,request } = setup({ referenced:true });
  assert.equal((await handler(request())).status,200);
  assert.equal(calls.some(call => call[0] === 'remove'),false);
  assert.deepEqual(calls.at(-1),['finish',1]);
});
test('unreferenced photos are removed through storage after a 24-hour grace period', async () => {
  const { handler,calls,request } = setup();
  const response = await handler(request());
  assert.deepEqual(await response.json(),{ processed:1,removed:1 });
  assert.deepEqual(calls[0],['jobs','2026-12-17T12:00:00.000Z']);
  assert.deepEqual(calls.slice(-2),[['remove','avatars','cook/old.jpg'],['finish',1]]);
});
test('failed storage removal keeps the job available for retry', async () => {
  const { handler,calls,request } = setup({ removeFails:true });
  assert.deepEqual(await (await handler(request())).json(),{ processed:1,removed:0 });
  assert.equal(calls.some(call => call[0] === 'finish'),false);
});
test('reference lookup errors fail closed and never remove a photo', async () => {
  const { handler,calls,request } = setup({ lookupFails:true });
  const response = await handler(request());
  assert.equal(response.status,503);
  assert.equal(calls.some(call => call[0] === 'remove'),false);
  assert.doesNotMatch(await response.text(),/private error/);
});
test('unexpected buckets cannot be deleted by the worker', async () => {
  const { handler,calls,request } = setup({ jobs:[{ id:2,bucket:'unrelated-data',path:'private' }] });
  assert.equal((await handler(request())).status,200);
  assert.deepEqual(calls.map(call => call[0]),['jobs']);
});
