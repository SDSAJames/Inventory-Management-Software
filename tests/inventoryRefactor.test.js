import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { createLoanMatchIndex } from '../shared/loanIdentity.js';
import { indexAssetCustody } from '../shared/assetReturns.js';
import { assetsWithHistory } from '../server/lib/assetRows.js';
import { importRegisterAssets, mergeInventory } from '../src/lib/inventoryImports.js';
import { handoverAssets, mergeSavedRows } from '../src/lib/inventoryUpdates.js';
import { normalizeCachedAsset } from '../src/lib/assetIntegrity.js';
import { previewRegisterFiles } from '../src/lib/registerFiles.js';
import { parseLoansText } from '../src/lib/txtImport.js';

test('equipment and loan previews resolve the same records in either file order', async () => {
  const equipment = { name: 'equipment.csv', text: async () => 'Host Name,Serial Number\nPC-1,A123' };
  const loans = { name: 'loans.csv', text: async () => 'Laptop,Knox ID,Start Date\nPC-1,lee,2026-03-01\nPC-2,kim,2026-03-02\npc-2,kim,2026-03-03' };
  const db = { assets: [], loans: [{ assetCode: 'PC-1', knoxId: 'lee', startDate: '2026-03-01' }] };
  for (const files of [[equipment, loans], [loans, equipment]]) {
    const preview = await previewRegisterFiles(files, db);
    assert.equal(preview.equipments.addedCount, 1);
    assert.equal(preview.loans.updatedCount, 1);
    assert.equal(preview.loans.addedCount, 2);
    assert.deepEqual(preview.loans.synthesizedAssets.map((asset) => asset.code), ['PC-2']);
  }
  assert.deepEqual(db.assets, []);
});

test('loan imports keep explicit zero quantities and apply defaults only to blank cells', () => {
  const { loans } = parseLoansText([['Laptop', 'Charging Adapter', 'Charging Cable'], ['PC-1', 0, '']]);
  assert.equal(loans[0].equipment.Adapter, '0');
  assert.equal(loans[0].equipment.Cable, '1');
});

test('a batch matches IDs first and updates identity keys after each save', () => {
  const party = { assignee: 'Kim', knoxId: 'kim', assetCode: 'PC-1' };
  const first = { ...party, id: 'one', startDate: '2026-03-01' };
  const second = { ...party, id: 'two', startDate: '2026-04-01' };
  const loans = [first, second];
  const matches = createLoanMatchIndex(loans);
  assert.equal(matches.find({ ...second, id: 'one' }), 0);
  assert.equal(matches.find(party), -1);
  matches.save(0, { ...first, assetCode: 'PC-2' });
  assert.equal(matches.find({ ...first, id: '' }), -1);
  assert.equal(matches.find(party), 1);
  matches.save(-1, { ...first, id: 'three' });
  assert.equal(matches.find({ asset_code: 'pc-1', knox_id: 'KIM', pickup_date: first.startDate }), 2);
  matches.save(0, first);
  assert.equal(matches.find({ ...first, id: '' }), 0);
  assert.equal(loans.length, 3);
});

test('custody uses the latest eligible event for each issued or replacement device', () => {
  const pickup = { id: 1, assetCode: 'PC', pickupDate: '2026-01-01', assignee: 'Lee' };
  const partial = {
    id: 2, asset_code: 'PC', pickup_date: '2026-01-01', return_date: '2026-02-01',
    equipment_json: JSON.stringify({ Monitor2: 'M2' }), assignee: 'Kim', return_status: 'Partial',
    returned_equipment_json: JSON.stringify({ Monitor2: 'Replacement' }), created_at: '2026-02-02',
  };
  const custody = indexAssetCustody([pickup, partial, { ...partial, id: 3, created_at: '2026-02-01' }]);
  assert.equal(custody.outstanding({ code: 'pc', owner: 'Kim' }).id, 2);
  assert.equal(custody.outstanding({ code: 'PC', owner: 'Lee' }).id, 1);
  assert.equal(custody.latest({ code: ' replacement ' }).id, 2);
  assert.equal(custody.hasReturn({ code: 'm2' }), true);
  assert.equal(custody.latest({ code: 'PC', status: 'Under repair' }), undefined);
});

test('register updates preserve IDs and ownership, with new rows first', () => {
  const original = { id: 'a', code: 'PC-1', owner: 'Kim', ownershipHistory: [{ id: 1 }] };
  const db = { assets: [original], loans: [], locations: [] };
  const changes = [{ code: 'pc-1', id: 'b', owner: 'Lee' }, { code: 'PC-2', owner: 'Lee', location: 'Line' }];
  const result = importRegisterAssets(db, changes, true);
  assert.equal(result.assets[0].code, 'PC-2');
  assert.equal(result.assets[1].id, 'a');
  assert.equal(result.assets[1].ownershipHistory[0].newOwner, 'Lee');
  assert.deepEqual(result.assets[1].ownershipHistory[1], { id: 1 });
  assert.equal(original.owner, 'Kim');
  assert.equal(importRegisterAssets(db, [changes[0]], false), db);
  const mixed = mergeInventory(db, changes, [
    { id: 'first', assignee: 'Lee', startDate: '2026-02-01' },
    { id: 'second', assignee: 'Lee', startDate: '2026-02-01', note: 'Updated' },
  ]);
  assert.deepEqual(mixed.employees.map((employee) => employee.name), ['Lee']);
  assert.deepEqual(mixed.locations, ['Line']);
  assert.equal(mixed.loans.length, 1);
  assert.equal(mixed.loans[0].id, 'first');
  assert.equal(mixed.loans[0].note, 'Updated');
  assert.deepEqual(db.loans, []);
});

test('pickup updates both monitors and the PC, leaving unrelated assets alone', () => {
  const assets = ['PC', 'M1', 'M2', 'Other'].map((code) => ({ code, owner: 'IT Department' }));
  const loan = { assignee: 'Lee', assigneeType: 'Secondee', location: 'Line', assetCode: 'PC',
    equipment: { Monitor: 'M1', Monitor2: 'm2' } };
  assert.equal(handoverAssets(assets, loan), assets);
  const result = handoverAssets(assets, { ...loan, pickupDate: '2026-01-01T09:15' });
  for (const asset of result.slice(0, 3)) {
    assert.equal(asset.location, 'Line');
    assert.equal(asset.owner, 'Lee');
    assert.equal(asset.status, 'On loan');
    assert.equal(asset.ownershipHistory.length, 1);
    assert.deepEqual(normalizeCachedAsset(asset).ownershipHistory, asset.ownershipHistory);
  }
  assert.equal(result[3], assets[3]);
  assert.equal(normalizeCachedAsset({ owner: 'IT' }).ownershipHistory[0].date, '');
});

test('server updates can merge partial rows or replace them and prepend a split', () => {
  const original = [{ id: 1, note: 'Keep' }, { id: 2 }];
  const updates = [{ id: 1, status: 'Returned' }, { id: 3 }];
  const result = mergeSavedRows(original, updates);
  assert.deepEqual(result, [{ id: 1, note: 'Keep', status: 'Returned' }, { id: 2 }, { id: 3 }]);
  assert.equal(result[1], original[1]);
  assert.deepEqual(mergeSavedRows(original, updates, { replace: true, prepend: true }),
    [{ id: 3 }, updates[0], original[1]]);
});

test('one query attaches ordered histories to the requested assets and preserves raw snapshots', (t) => {
  const db = new DatabaseSync(':memory:');
  t.after(() => db.close());
  db.exec(`CREATE TABLE ownership_history (asset_code TEXT, date TEXT, created_at TEXT, id TEXT, new_owner TEXT);
    INSERT INTO ownership_history VALUES ('A', '2026-03-01', '09:00', '1', 'Kim'),
      ('A', '2026-03-01', '10:00', '2', 'Lee'), ('C', '2026-03-02', '11:00', '3', 'Lee');`);
  let queries = 0;
  const database = { prepare(sql) { queries++; return db.prepare(sql); } };
  const assets = [{ code: 'B' }, { code: 'A' }];
  const rows = assetsWithHistory(database, assets);
  assert.equal(queries, 1);
  assert.deepEqual(rows[0].ownershipHistory, []);
  assert.deepEqual(rows[1].ownershipHistory.map((row) => row.newOwner), ['Lee', 'Kim']);
  const snapshot = assetsWithHistory(database, assets, { snapshot: true });
  assert.equal(snapshot[1].ownershipHistory[0].asset_code, 'A');
  assert.equal(queries, 2);
});
