import test from 'node:test';
import assert from 'node:assert/strict';
import { createRecipeDraftStore, createDraftId } from '../src/lib/recipeDrafts.ts';

const record = (id = createDraftId(), changes = {}) => ({ id, name: '', author: '', category: 'Meals', description: '',
  minutes: '', servings: '', ingredients: '  1 cup flour\n', steps: 'Still working on this…\n', updatedAt: '2026-12-18T12:00:00.000Z', ...changes });
function setup() {
  const values = new Map([['unrelated-account-data', 'keep']]);
  const storage = {
    getAllKeys: async () => [...values.keys()],
    multiGet: async keys => keys.map(key => [key, values.get(key) ?? null]),
    getItem: async key => values.get(key) ?? null,
    setItem: async (key,value) => { values.set(key,value); },
    removeItem: async key => { values.delete(key); },
  };
  return { values, storage, store: createRecipeDraftStore(storage) };
}
test('incomplete drafts preserve raw fields and durable photo references across reopening', async () => {
  const { store } = setup();
  const draft = record(undefined, { minutes: 'not yet', photoUri: 'recipe-photo-idb:photo-one',
    photoDetails: { width: 1000, height: 800, mimeType: 'image/png' } });
  await store.save(draft);
  assert.deepEqual(await store.get(draft.id),draft);
  assert.deepEqual(await store.list(),[draft]);
});
test('saving the same draft updates in place; independent concurrent drafts remain intact', async () => {
  const { store } = setup();
  const a = record(); const b = record();
  await Promise.all([store.save(a),store.save(b)]);
  await store.save({ ...a, name:'Sunday stew', updatedAt:'2026-12-19T12:00:00.000Z' });
  const drafts = await store.list();
  assert.equal(drafts.length,2);
  assert.equal(drafts[0].name,'Sunday stew');
  assert.deepEqual(await store.get(b.id),b);
});
test('storage failures keep the previous draft available', async () => {
  const { store, storage } = setup();
  const draft = record(); await store.save(draft);
  storage.setItem = async () => { throw new Error('Device full'); };
  await assert.rejects(() => store.save({ ...draft, name:'New changes' }));
  assert.deepEqual(await store.get(draft.id),draft);
});
test('deleting a draft leaves unrelated app data and other drafts intact', async () => {
  const { store,values } = setup();
  const a = record(); const b = record();
  await store.save(a); await store.save(b); await store.remove(a.id);
  assert.equal(await store.get(a.id),null);
  assert.deepEqual(await store.list(),[b]);
  assert.equal(values.get('unrelated-account-data'),'keep');
  await assert.rejects(() => store.remove('../unrelated-account-data'));
});
test('uncertain attempts survive restart; completed tombstones are hidden from the draft list', async () => {
  const { store } = setup();
  const draft = record(undefined,{ publishAttempt:'pending' });
  await store.save(draft);
  assert.equal((await store.list())[0].publishAttempt,'pending');
  await store.save({ ...draft,publishedRecipeId:-120 });
  assert.deepEqual(await store.list(),[]);
});
test('corrupt draft data is reported without overwriting its contents', async () => {
  const { store, values } = setup();
  const id = createDraftId(); const key = '@recipe_spot/drafts/v1/' + id;
  values.set(key,'{"broken":true}');
  await assert.rejects(() => store.list());
  assert.equal(values.get(key),'{"broken":true}');
});
