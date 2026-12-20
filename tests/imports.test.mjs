import test from 'node:test';
import assert from 'node:assert/strict';
import { validBank, prepareBank } from '../app/imports.js';
import { hashBytes } from '../app/store.js';

const old = { name: 'DI', params: { 'amp.on': false } };
const bank = [old, { ...old, board: [{ type: 'gate', uid: 'g' }] }];
test('legacy and current presets round trip', async () => {
  assert(validBank(bank));
  assert.deepEqual(await prepareBank({app: 'profondo', version: 1, bank}), []);
});
test('incomplete records and duplicate pedals are rejected before import', () => {
  for (const bad of [null, [], [null], [{...old, params: []}], [{...old, board: [null]}],
      [{...old, board: [{type:'gate',uid:'g'}, {type:'gate',uid:'g'}]}]])
    assert.equal(validBank(bad), false);
});
test('embedded assets are matched to the exported library ID', async () => {
  const bytes = new Uint8Array([1, 2, 3]);
  const id = 'ir-' + await hashBytes(bytes);
  const pack = {app:'profondo', bank, files:{[id]: {kind:'ir', name:'studio', bytes:'AQID'}}};
  const [item] = await prepareBank(pack);
  assert.deepEqual(new Uint8Array(item.bytes), bytes);
  pack.files[id].bytes = 'AQIE';
  await assert.rejects(prepareBank(pack), /ID mismatch/);
});
