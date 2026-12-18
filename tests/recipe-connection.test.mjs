import test from 'node:test';
import assert from 'node:assert/strict';
import { checkRecipeConnection, waitForRecipeShare } from '../src/lib/recipeConnection.ts';

test('known offline states block sharing without probing the backend', async () => {
  for (const network of [{ isConnected:false },{ isInternetReachable:false }]) {
    let probes=0;
    await assert.rejects(() => checkRecipeConnection({ network:async () => network,
      probe:async () => { probes++; return { ok:true,status:200 }; } }), error => error.kind === 'offline');
    assert.equal(probes,0);
  }
});
test('being on Wi-Fi is insufficient; actual backend reachability is checked', async () => {
  await assert.rejects(() => checkRecipeConnection({ network:async () => ({ isConnected:true }),
    probe:async () => { throw new TypeError('Network request failed'); } }), error => error.kind === 'unreachable');
});
test('server and configuration errors are not mislabeled as no internet', async () => {
  for (const [status,kind] of [[503,'server'],[401,'configuration']]) {
    await assert.rejects(() => checkRecipeConnection({ network:async () => ({ isConnected:true }),
      probe:async () => ({ ok:false,status }) }), error => error.kind === kind);
  }
});
test('unknown network state can proceed if the backend responds', async () => {
  await checkRecipeConnection({ network:async () => { throw new Error('Native state unavailable'); },
    probe:async () => ({ ok:true,status:200 }) });
});
test('sharing has a finite wait and late completion never starts another upload', async () => {
  let complete; let attempts=0;
  const upload = new Promise(resolve => { attempts++; complete=resolve; });
  await assert.rejects(() => waitForRecipeShare(upload,5),/could not be confirmed/);
  complete({ id:-55 });
  assert.equal(attempts,1);
});
test('confirmed publishing returns the exact result without waiting for the deadline', async () => {
  const recipe = { id:-55 };
  assert.equal(await waitForRecipeShare(Promise.resolve(recipe),1000),recipe);
});
