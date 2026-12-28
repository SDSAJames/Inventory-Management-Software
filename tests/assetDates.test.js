import { withActivityActor } from '../server/lib/assetActivity.js';
import { ensureDepartmentDirectory } from '../server/lib/departmentDirectory.js';
import { ensureInventorySchema } from '../server/db/schema.js';
import { reconcileAssetWithLoans } from '../src/lib/assetIntegrity.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { registerHooks } from 'node:module';
import { ensureAssetDateColumns } from '../server/lib/assetDates.js';
import { getAssetDateError, normalizeAssetDate, formatAssetDate } from '../shared/assetDates.js';
import { parseAssetRows, assetsToRows } from '../src/lib/assetExcel.js';
import { parseEquipmentsText } from '../src/lib/txtImport.js';

function assertOutstandingAccessory(loans, completedId, accessory) {
  const completed = loans.find((loan) => loan.id === completedId);
  assert.equal(completed.status, 'Returned');
  assert.equal(completed.returnStatus, 'Complete');
  const remaining = loans.find((loan) => loan.id === completed.returnRemainingId);
  assert.ok(remaining, 'Expected a linked outstanding record');
  assert.equal(remaining.returnParentId, completed.id);
  assert.ok(remaining.returnGroupId);
  assert.equal(remaining.returnGroupId, completed.returnGroupId);
  assert.equal(remaining.equipment[accessory], '1');
  assert.ok(!remaining.assetCode && !remaining.equipment.Laptop);
  assert.ok(!remaining.returnDate && !remaining.returnedDate);
  return completed;
}

test('asset date schema upgrade preserves existing purchase dates and is repeatable', () => {
  const db = new DatabaseSync(':memory:');
  try {
    db.exec("CREATE TABLE assets (id TEXT, purchase_date TEXT); INSERT INTO assets VALUES ('pc', '2026-01-02')");
    ensureAssetDateColumns(db); ensureAssetDateColumns(db);
    assert.equal(db.prepare('SELECT * FROM assets').get().purchase_date, '2026-01-02');
    assert.equal(db.prepare('SELECT * FROM assets').get().warranty_expiration_date, null);
  } finally { db.close(); }
});

test('optional asset dates validate date values and warranty ordering', () => {
  assert.equal(getAssetDateError({}), '');
  assert.equal(getAssetDateError({ purchaseDate: '2026-01-02', warrantyExpirationDate: '2027-01-02' }), '');
  assert.match(getAssetDateError({ purchaseDate: '2026-02-30' }), /valid date/);
  assert.match(getAssetDateError({ purchaseDate: '2026-01-02', warrantyExpirationDate: '2026-01-01' }), /earlier/);
});

test('equipment spreadsheet and TXT paths retain warranty dates and legacy headers', () => {
  const rows = [['Asset Number', 'Purchase Date', 'Warranty Expiry Date'], ['PC-1', '2026-01-02', '2027-01-02']];
  const asset = parseAssetRows(rows, []).added[0];
  assert.equal(asset.purchaseDate, '2026-01-02');
  assert.equal(asset.warrantyExpirationDate, '2027-01-02');
  assert.equal(parseEquipmentsText(rows, []).assets[0].warrantyExpirationDate, '2027-01-02');
  const exported = assetsToRows([asset]);
  assert.ok(exported[0].includes('Warranty Expiration Date'));
  assert.equal(parseAssetRows(exported, []).added[0].warrantyExpirationDate, asset.warrantyExpirationDate);
  assert.equal(parseAssetRows([['Asset Number'], ['PC-1']], [asset]).duplicates[0].warrantyExpirationDate, asset.warrantyExpirationDate);
});

test('MM-DD-YYYY dates convert without timezone shifts and compare by calendar date', () => {
  assert.equal(normalizeAssetDate('10-07-2023'), '2023-10-07');
  assert.equal(formatAssetDate('2023-10-07'), '10-07-2023');
  assert.equal(normalizeAssetDate(''), '');
  assert.equal(getAssetDateError({ purchaseDate: '12-31-2023', warrantyExpirationDate: '01-01-2024' }), '');
  assert.match(getAssetDateError({ purchaseDate: '10-07-2023', warrantyExpirationDate: '10-06-2023' }), /earlier/);
  assert.match(getAssetDateError({ purchaseDate: '02-29-2023' }), /valid date/);
  assert.equal(getAssetDateError({ purchaseDate: '02-29-2024' }), '');
  const rows = [['Asset Number', 'Asset Type', 'Purchase Date', 'Warranty Expiration Date'], ['MON-DATE', 'Monitor', '10-07-2023', '10-07-2026']];
  for (const asset of [parseAssetRows(rows, []).added[0], parseEquipmentsText(rows, []).assets[0]]) {
    assert.equal(asset.purchaseDate.slice(0, 10), '2023-10-07');
    assert.equal(asset.warrantyExpirationDate, '2026-10-07');
  }
});

test('day-first asset forms round-trip dates and reject invalid dates and warranty ordering', () => {
  const format = 'DD-MM-YYYY';
  for (const [input, iso] of [['07-10-2023', '2023-10-07'], ['31-12-2023', '2023-12-31'], ['29-02-2024', '2024-02-29'], ['', '']]) {
    assert.equal(normalizeAssetDate(input, format), iso);
    assert.equal(formatAssetDate(iso, format), input);
    assert.equal(formatAssetDate(input, format), input);
  }
  assert.equal(getAssetDateError({ purchaseDate: '31-12-2023', warrantyExpirationDate: '01-01-2024' }, format), '');
  assert.match(getAssetDateError({ purchaseDate: '29-02-2023' }, format), /valid date in DD-MM-YYYY/);
  assert.match(getAssetDateError({ purchaseDate: '31-04-2023' }, format), /valid date/);
  assert.match(getAssetDateError({ purchaseDate: '07-10-2023', warrantyExpirationDate: '06-10-2023' }, format), /earlier/);
  assert.equal(normalizeAssetDate('2023-10-07', format), '2023-10-07');
});

test('asset routes persist lifecycle dates through editing and exchange', async (t) => {
  const db = new DatabaseSync(':memory:');
  globalThis.__assetDateTestDb = db;
  const dbUrl = new URL('../server/db/database.js', import.meta.url).href;
  const hook = registerHooks({ load(url, context, next) {
    if (url === dbUrl) return { format: 'module', shortCircuit: true, source: 'export const db = globalThis.__assetDateTestDb; export const dailyBackups = { list: async () => ({ backups: [] }) }; export const logAudit = () => {}; export const reconcileAllAssetsInDb = () => ({}); export const createSnapshot = () => "snapshot";' };
    if (url === new URL('../server/middleware/auth.js', import.meta.url).href) return { format: 'module', shortCircuit: true, source: 'export const authenticate = (req, res, next) => next(); export const requireAdminAccount = authenticate;' };
    return next(url, context);
  } });
  try {
    ensureInventorySchema(db);
    ensureDepartmentDirectory(db);
    const { assetsRouter } = await import('../server/routes/assets.js');
    const { exchangeRouter } = await import('../server/routes/exchange.js');
    const invoke = (router, method, path, body, params = {}, expectedStatus) => {
      const layer = router.stack.find((entry) => entry.route?.path === path && entry.route.methods[method]);
      const response = { statusCode: 200, status(code) { this.statusCode = code; return this; }, json(value) { this.body = value; return this; } };
      const request = { body, params, query: {}, user: { username: 'date-test', full_name: 'Date Tester', knox_id: 'tester.knox' } };
      withActivityActor(request, response, () => layer.route.stack.at(-1).handle(request, response));
      if (expectedStatus) assert.equal(response.statusCode, expectedStatus, JSON.stringify(response.body));
      else assert.ok(response.statusCode < 400, JSON.stringify(response.body));
      return response.body;
    };
    const input = { id: 'pc', code: 'PC-DATE', category: 'Laptop', purchaseDate: '2026-01-02', warrantyExpirationDate: '2027-01-02' };
    const created = invoke(assetsRouter, 'post', '/', input);
    assert.equal(created.asset.warrantyExpirationDate, input.warrantyExpirationDate);
    const updated = invoke(assetsRouter, 'put', '/:id', { warrantyExpirationDate: '2028-01-02' }, { id: 'pc' });
    assert.equal(updated.asset.purchaseDate, input.purchaseDate);
    assert.equal(updated.asset.warrantyExpirationDate, '2028-01-02');
    const exported = invoke(exchangeRouter, 'get', '/export', {});
    assert.equal(exported.db.assets[0].warrantyExpirationDate, '2028-01-02');
    invoke(exchangeRouter, 'post', '/import', { assets: [{ ...input, warrantyExpirationDate: '2029-01-02' }], loans: [], overwrite: true });
    assert.equal(db.prepare("SELECT warranty_expiration_date FROM assets WHERE id = 'pc'").get().warranty_expiration_date, '2029-01-02');
    await t.test('secondee can return either monitor independently before the due date', async () => {
      const { loansRouter } = await import('../server/routes/loans.js');
      const { groupLoans } = await import('../src/lib/loanSelectors.js');
      const id = 'two-monitors';
      for (const code of ['SEC-A', 'SEC-B']) invoke(assetsRouter, 'post', '/', { id: code, code, category: 'Monitor' });
      const draft = { id, knoxId: 'second.user', assigneeType: 'Secondee', location: 'Stack',
        pickupDate: '2026-12-23T13:47', endDate: '2999-01-01', equipment: { Monitor: 'SEC-A', Monitor2: 'SEC-B' } };
      invoke(loansRouter, 'post', '/', { ...draft, assigneeType: 'Contractor' }, {}, 400);
      invoke(loansRouter, 'post', '/', { ...draft, equipment: { Monitor: 'SEC-A', Monitor2: 'SEC-A' } }, {}, 400);
      const created = invoke(loansRouter, 'post', '/', draft);
      assert.equal(created.loan.pickupDate, draft.pickupDate);
      const asset = db.prepare('SELECT * FROM assets WHERE code = ?');
      assert.equal(asset.get('SEC-B').location, 'Stack');
      assert.equal(asset.get('SEC-B').status, 'On loan');
      const { remainingLoan } = invoke(loansRouter, 'post', '/:id/return', {
        returnDate: '2026-12-23T14:00', returnedEquipment: { Monitor: 'SEC-A' },
      }, { id });
      assert.equal(remainingLoan.equipment.Monitor2, 'SEC-B');
      assert.equal(asset.get('SEC-A').status, 'Available');
      assert.equal(asset.get('SEC-B').status, 'On loan');
      assert.equal(groupLoans([remainingLoan]).loaned.length, 1);
      assert.equal(groupLoans([remainingLoan]).unreturned.length, 0);
      assert.equal(groupLoans([{ ...remainingLoan, endDate: '2001-01-01' }]).unreturned.length, 1);
      invoke(loansRouter, 'post', '/:id/return', { returnedEquipment: { Monitor2: 'SEC-B' } }, { id: remainingLoan.id });
      assert.equal(asset.get('SEC-B').status, 'Available');
    });

    await t.test('mixed-case pickup and reversal refer to the same registered PC', async () => {
      const { loansRouter } = await import('../server/routes/loans.js');
      const code = 'Mixed-Case-PC';
      const id = 'mixed-case-checkout';
      invoke(assetsRouter, 'post', '/', { id: code, code, category: 'Laptop' });
      const { loan } = invoke(loansRouter, 'post', '/', {
        id, assetCode: code.toLowerCase(), pickupDate: '2026-12-20T09:00', assignee: 'Holder', knoxId: 'holder',
      });
      assert.equal(loan.assetCode, code);
      assert.equal(loan.equipment.Laptop, code);
      invoke(loansRouter, 'post', '/:id/revert-pickup', {}, { id });
      const { asset } = invoke(assetsRouter, 'get', '/:id', {}, { id: code });
      assert.equal(asset.status, 'Available');
      assert.equal(asset.owner, 'IT Department');
      assert.ok(asset.ownershipHistory.some((entry) => entry.reason === 'Pickup Reverted'));
    });

    await t.test('reverting a pickup releases each held device but preserves a later handover', async () => {
      const { loansRouter } = await import('../server/routes/loans.js');
      const id = 'revert-secondee';
      for (const code of ['REV-MON-1', 'REV-MON-2']) {
        invoke(assetsRouter, 'post', '/', { id: code, code, category: 'Monitor' });
      }
      invoke(loansRouter, 'post', '/', {
        id, assetCode: 'REV-PC', pickupDate: '2026-12-19T09:00', assigneeType: 'Secondee',
        assignee: 'First', knoxId: 'first', equipment: { Monitor: 'REV-MON-1', Monitor2: 'REV-MON-2' },
      });
      invoke(loansRouter, 'post', '/', {
        id: 'later-handover', pickupDate: '2026-12-20T09:00', assignee: 'Second', knoxId: 'second',
        equipment: { Monitor: 'REV-MON-1' },
      });
      const { assets, loan } = invoke(loansRouter, 'post', '/:id/revert-pickup', {}, { id });
      assert.equal(loan.status, 'Scheduled');
      assert.deepEqual(assets.map((asset) => asset.code).sort(), ['REV-MON-2', 'REV-PC']);
      for (const asset of assets) {
        assert.equal(asset.status, 'Available');
        assert.ok(asset.ownershipHistory.some((entry) => entry.reason === 'Pickup Reverted'));
      }
      assert.equal(db.prepare("SELECT owner FROM assets WHERE code = 'REV-MON-1'").get().owner, 'Second');
    });

    await t.test('checking in only a monitor leaves the laptop and its custody history intact', async () => {
      const { loansRouter } = await import('../server/routes/loans.js');
      for (const category of ['Laptop', 'Monitor']) {
        const code = 'Held-' + category;
        invoke(assetsRouter, 'post', '/', { id: code, code, category });
      }
      const id = 'partial-monitor-only';
      invoke(loansRouter, 'post', '/', {
        id, assetCode: 'Held-Laptop', knoxId: 'custody.user', pickupDate: '2026-12-20T09:00',
        equipment: { Monitor: 'Held-Monitor' }, assignee: 'Holder', location: 'Assembly',
      });
      const laptop = () => invoke(assetsRouter, 'get', '/:id', {}, { id: 'Held-Laptop' }).asset;
      const before = laptop();
      const { remainingLoan } = invoke(loansRouter, 'post', '/:id/return', {
        returnDate: '2026-12-22T10:00', returnedEquipment: { Laptop: '', Monitor: 'Held-Monitor' },
      }, { id });
      assert.equal(remainingLoan.assetCode, 'Held-Laptop');
      assert.deepEqual(laptop(), before);
      assert.equal(db.prepare("SELECT status FROM assets WHERE code = 'Held-Monitor'").get().status, 'Available');
    });

    await t.test('reverting pickup in full edit releases both issued devices', async () => {
      const { loansRouter } = await import('../server/routes/loans.js');
      invoke(assetsRouter, 'post', '/', { id: 'edit-undo-pc', code: 'EDIT-UNDO-PC', category: 'Laptop' });
      invoke(assetsRouter, 'post', '/', { id: 'edit-undo-monitor', code: 'EDIT-UNDO-MON', category: 'Monitor' });
      const id = 'edit-undo-loan';
      invoke(loansRouter, 'post', '/', { id, knoxId: 'edit.undo', assetCode: 'EDIT-UNDO-PC', equipment: { Monitor: 'EDIT-UNDO-MON' } });
      const marked = invoke(loansRouter, 'post', '/:id/ready', { ready: true }, { id });
      assert.equal(marked.cabinetAsset.location, 'IT Cabinet');
      assert.equal(marked.loan.readyForPickup, true);
      const location = db.prepare('SELECT location FROM assets WHERE id = ?');
      assert.equal(location.get('edit-undo-pc').location, 'IT Cabinet');
      assert.notEqual(location.get('edit-undo-monitor').location, 'IT Cabinet');
      invoke(loansRouter, 'post', '/:id/ready', { ready: false }, { id });
      assert.equal(location.get('edit-undo-pc').location, 'IT Cabinet');
      const pickedUp = invoke(loansRouter, 'put', '/:id', { pickupDate: '2026-11-05T09:45' }, { id });
      assert.equal(pickedUp.loan.pickupDate, '2026-11-05T09:45');
      assert.equal(pickedUp.assets.find((asset) => asset.code === 'EDIT-UNDO-MON').owner, 'edit.undo');
      const reverted = invoke(loansRouter, 'put', '/:id', { pickupDate: '' }, { id });
      assert.equal(reverted.loan.status, 'Scheduled');
      assert.equal(reverted.loan.equipment.Monitor, 'EDIT-UNDO-MON');
      assert.deepEqual(reverted.assets.map((asset) => asset.code).sort(), ['EDIT-UNDO-MON', 'EDIT-UNDO-PC']);
      for (const asset of reverted.assets) {
        assert.equal(asset.owner, 'IT Department');
        assert.equal(asset.status, 'Available');
      }
      assert.equal(db.prepare("SELECT count(*) AS count FROM ownership_history WHERE reason = 'Pickup Reverted' AND asset_code IN ('EDIT-UNDO-PC','EDIT-UNDO-MON')").get().count, 2);
    });
    await t.test('group scheduling saves separate employees and rolls back every record on failure', async () => {
      const { loansRouter } = await import('../server/routes/loans.js');
      invoke(assetsRouter, 'post', '/', { id: 'group-pc', code: 'GROUP-PC', category: 'Laptop' });
      const shared = { assigneeType: 'Employee', location: 'Group Staging', startDate: '2026-12-08' };
      const first = { ...shared, id: 'group-first', assignee: 'Group First', knoxId: 'group.first', department: 'Operations', assetCode: 'GROUP-PC', pickupDate: '2026-12-08' };
      const second = { ...shared, id: 'group-second', assignee: 'Group Second', knoxId: 'group.second', department: 'Support', equipment: { RequestedPC: true, RequestedMonitor: true } };
      const submit = (loans, expected) => invoke(loansRouter, 'post', '/batch-create', { loans }, {}, expected);
      submit([first, { ...second, assetCode: 'group-pc', pickupDate: first.pickupDate }], 409);
      db.exec("CREATE TRIGGER reject_second_schedule BEFORE INSERT ON loans WHEN NEW.id = 'group-second' BEGIN SELECT RAISE(ABORT, 'schedule write failed'); END");
      submit([first, second], 500);
      assert.equal(db.prepare("SELECT * FROM loans WHERE id = 'group-first'").get(), undefined);
      assert.equal(db.prepare("SELECT * FROM employees WHERE name = 'Group First'").get(), undefined);
      assert.equal(db.prepare("SELECT owner FROM assets WHERE id = 'group-pc'").get().owner, 'IT Department');
      db.exec('DROP TRIGGER reject_second_schedule');

      const saved = submit([first, second], 201);
      assert.deepEqual(saved.loans.map((loan) => [loan.id, loan.status, loan.department, loan.location]), [
        [first.id, 'Active', 'Operations', 'Group Staging'], [second.id, 'Scheduled', 'Support', 'Group Staging'],
      ]);
      assert.equal(saved.assets[0].status, 'Assigned');
      assert.equal(saved.assets[0].location, 'Operations');
      assert.equal(saved.assets[0].owner, 'Group First');
      assert.deepEqual(saved.employees.map((employee) => employee.knox_id), [first.knoxId, second.knoxId]);
      assert.deepEqual(submit([first, second], 200), saved);
      assert.equal(db.prepare("SELECT COUNT(*) AS count FROM ownership_history WHERE asset_code = 'GROUP-PC' AND new_owner = 'Group First'").get().count, 1);
    });
    db.prepare('INSERT INTO import_backups VALUES (?, ?, ?, ?)').run('restore', JSON.stringify(exported.db), 'Date test backup', '2026-11-04');
    invoke(exchangeRouter, 'post', '/revert', { snapshotId: 'restore' });
    const restored = db.prepare("SELECT * FROM assets WHERE id = 'pc'").get();
    assert.equal(restored.purchase_date, '2026-01-02');
    assert.equal(restored.warranty_expiration_date, '2028-01-02');
    for (const category of ['Monitor', 'Printer', 'Network', 'Custom asset type']) {
      const id = `date-${category}`;
      const result = invoke(assetsRouter, 'post', '/', { id, code: id, category, purchaseDate: '10-07-2023', warrantyExpirationDate: '10-07-2026' });
      assert.equal(result.asset.purchaseDate, '2023-10-07');
      assert.equal(result.asset.warrantyExpirationDate, '2026-10-07');
      assert.equal(db.prepare('SELECT warranty_expiration_date FROM assets WHERE id = ?').get(id).warranty_expiration_date, '2026-10-07');
    }
    await t.test('asset number edits persist and keep linked custody and history', () => {
      invoke(assetsRouter, 'post', '/', { id: 'rename', code: 'MES-6519', category: 'MES PC' });
      db.prepare('INSERT INTO loans (id, asset_code, assignee, equipment_json, returned_equipment_json, created_at) VALUES (?, ?, ?, ?, ?, ?)').run('linked', 'MES-6519', 'Jane', '{"Laptop":"MES-6519","Monitor":"MON-1","Keyboard":1}', '{"Laptop":"MES-6519","Mouse":1}', '2026-11-04');
      db.prepare('INSERT INTO ownership_history (id, asset_code, date, created_at) VALUES (?, ?, ?, ?)').run('rename-history', 'MES-6519', '2026-11-04', '2026-11-04');
      const result = invoke(assetsRouter, 'put', '/:id', { code: ' MESM-6519 ' }, { id: 'rename' });
      assert.equal(result.asset.code, 'MESM-6519');
      assert.equal(db.prepare("SELECT code FROM assets WHERE id = 'rename'").get().code, 'MESM-6519');
      const linked = db.prepare("SELECT * FROM loans WHERE id = 'linked'").get();
      assert.equal(linked.asset_code, 'MESM-6519');
      assert.deepEqual(JSON.parse(linked.equipment_json), { Laptop: 'MESM-6519', Monitor: 'MON-1', Keyboard: 1 });
      assert.equal(JSON.parse(linked.returned_equipment_json).Laptop, 'MESM-6519');
      assert.equal(db.prepare("SELECT asset_code FROM ownership_history WHERE id = 'rename-history'").get().asset_code, 'MESM-6519');
      const reloaded = invoke(assetsRouter, 'get', '/:id', {}, { id: 'rename' }).asset;
      assert.equal(reloaded.code, 'MESM-6519');
      assert.ok(reloaded.ownershipHistory.some((entry) => entry.id === 'rename-history'));
      invoke(assetsRouter, 'put', '/:id', { code: 'pc-date' }, { id: 'rename' }, 409);
      invoke(assetsRouter, 'put', '/:id', { code: '  ' }, { id: 'rename' }, 400);
      assert.equal(db.prepare("SELECT code FROM assets WHERE id = 'rename'").get().code, 'MESM-6519');
      db.exec("CREATE TRIGGER reject_rename BEFORE UPDATE ON loans BEGIN SELECT RAISE(ABORT, 'reference failure'); END");
      invoke(assetsRouter, 'put', '/:id', { code: 'MESM-NEW' }, { id: 'rename' }, 500);
      assert.equal(db.prepare("SELECT code FROM assets WHERE id = 'rename'").get().code, 'MESM-6519');
      assert.equal(db.prepare("SELECT asset_code FROM loans WHERE id = 'linked'").get().asset_code, 'MESM-6519');
      db.exec('DROP TRIGGER reject_rename');
    });
    await t.test('clearing a holder records an IT return, checks in the device, and keeps missing accessories outstanding', () => {
      invoke(assetsRouter, 'post', '/', { id: 'holder-return', code: 'RETURN-PC', owner: 'Holder Return Test', department: 'Operations', location: 'Stack', status: 'Assigned' });
      db.prepare('INSERT INTO loans (id, asset_code, assignee, assignee_type, pickup_date, status, equipment_json, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').run('return-linked', 'RETURN-PC', 'Holder Return Test', 'Employee', '2026-11-01', 'Active', '{"Laptop":"RETURN-PC","Keyboard":1}', '2026-11-01');
      invoke(assetsRouter, 'put', '/:id', { notes: 'No holder edit' }, { id: 'holder-return' });
      assert.equal(db.prepare("SELECT owner FROM assets WHERE id = 'holder-return'").get().owner, 'Holder Return Test');
      const result = invoke(assetsRouter, 'put', '/:id', { owner: '  ' }, { id: 'holder-return' });
      assert.equal(result.asset.owner, 'IT Department');
      assert.equal(result.asset.status, 'Available');
      assert.equal(result.asset.location, 'IT Office');
      assert.equal(result.asset.department, '');
      const history = result.asset.ownershipHistory.find((entry) => entry.reason === 'Returned to IT Department');
      assert.equal(history.previousOwner, 'Holder Return Test');
      assert.equal(history.newOwner, 'IT Department');
      assert.ok(history.date);
      const completed = assertOutstandingAccessory(result.loans, 'return-linked', 'Keyboard');
      assert.equal(completed.returnedEquipment.Laptop, 'RETURN-PC');
      assert.equal(completed.returnedEquipment.Keyboard, undefined);
      invoke(assetsRouter, 'put', '/:id', { owner: '' }, { id: 'holder-return' });
      assert.equal(db.prepare("SELECT COUNT(*) AS count FROM ownership_history WHERE asset_code = 'RETURN-PC' AND reason = 'Returned to IT Department'").get().count, 1);
    });
    await t.test('failed return history rolls back the holder and linked pickup', () => {
      invoke(assetsRouter, 'post', '/', { id: 'failed-return', code: 'ROLLBACK-PC', owner: 'Holder Return Test', status: 'Assigned', location: 'Stack' });
      db.prepare('INSERT INTO loans (id, asset_code, assignee, pickup_date, status, equipment_json, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)').run('rollback-linked', 'ROLLBACK-PC', 'Holder Return Test', '2026-11-01', 'Active', '{"Laptop":"ROLLBACK-PC"}', '2026-11-01');
      db.exec("CREATE TRIGGER reject_return_history BEFORE INSERT ON ownership_history WHEN NEW.reason = 'Returned to IT Department' BEGIN SELECT RAISE(ABORT, 'history failed'); END");
      invoke(assetsRouter, 'put', '/:id', { owner: '' }, { id: 'failed-return' }, 500);
      assert.equal(db.prepare("SELECT owner FROM assets WHERE id = 'failed-return'").get().owner, 'Holder Return Test');
      assert.equal(db.prepare("SELECT status FROM loans WHERE id = 'rollback-linked'").get().status, 'Active');
      assert.equal(db.prepare("SELECT returned_equipment_json FROM loans WHERE id = 'rollback-linked'").get().returned_equipment_json, null);
      db.exec('DROP TRIGGER reject_return_history');
    });
    await t.test('Available status means an IT return for single and bulk asset updates', () => {
      for (const id of ['single-available', 'bulk-available']) {
        invoke(assetsRouter, 'post', '/', { id, code: id, owner: 'Holder Return Test', status: 'Assigned', location: 'Stack' });
      }
      invoke(assetsRouter, 'put', '/:id', { status: 'Available' }, { id: 'single-available' });
      invoke(assetsRouter, 'post', '/batch-update', { ids: ['bulk-available'], changes: { status: 'Available' } });
      for (const id of ['single-available', 'bulk-available']) {
        const asset = db.prepare('SELECT * FROM assets WHERE id = ?').get(id);
        assert.equal(asset.owner, 'IT Department');
        assert.equal(asset.status, 'Available');
        assert.equal(asset.location, 'IT Office');
        assert.equal(db.prepare("SELECT COUNT(*) AS count FROM ownership_history WHERE asset_code = ? AND reason = 'Returned to IT Department'").get(id).count, 1);
      }
    });
    await t.test('repair status returns single and bulk assets to IT and closes only their device custody', async () => {
      const { loansRouter } = await import('../server/routes/loans.js');
      for (const id of ['repair-single', 'repair-bulk']) {
        invoke(assetsRouter, 'post', '/', { id, code: id, category: 'Laptop' });
        invoke(loansRouter, 'post', '/', { id: id + '-loan', assetCode: id, knoxId: id, assignee: 'Repair Holder', pickupDate: '2026-11-01', equipment: { Laptop: id, Mouse: '1' } });
      }
      invoke(assetsRouter, 'put', '/:id', { status: 'Under repair', owner: 'Repair Holder', location: 'Stack' }, { id: 'repair-single' });
      invoke(assetsRouter, 'post', '/batch-update', { ids: ['repair-bulk'], changes: { status: 'Under repair' } });
      const exported = invoke(exchangeRouter, 'get', '/export', {}).db;
      for (const id of ['repair-single', 'repair-bulk']) {
        const asset = exported.assets.find((row) => row.id === id);
        const loan = assertOutstandingAccessory(exported.loans, id + '-loan', 'Mouse');
        assert.equal(asset.owner, 'IT Department');
        assert.equal(asset.status, 'Under repair');
        assert.equal(asset.location, 'service center');
        assert.equal(asset.department, '');
        assert.equal(loan.returnedEquipment.Laptop, id);
        assert.equal(loan.returnedEquipment.Mouse, undefined);
        assert.equal(asset.ownershipHistory[0].newOwner, 'IT Department');
        assert.equal(reconcileAssetWithLoans(asset, exported.loans).owner, 'IT Department');
      }
    });
    await t.test('scheduled records cannot be returned through full edit, return, or mixed bulk return', async () => {
      const { loansRouter } = await import('../server/routes/loans.js');
      invoke(assetsRouter, 'post', '/', { id: 'phase-pc', code: 'PHASE-PC', status: 'Assigned', owner: 'Holder Return Test' });
      invoke(loansRouter, 'post', '/', { id: 'phase-schedule', assetCode: 'PHASE-PC', knoxId: 'phase.schedule', assigneeType: 'Employee', assignee: 'Holder Return Test' });
      invoke(loansRouter, 'post', '/', { id: 'phase-active', assetCode: 'PHASE-PC', knoxId: 'phase.active', assigneeType: 'Employee', assignee: 'Holder Return Test', pickupDate: '2026-11-05' });
      invoke(loansRouter, 'put', '/:id', { pickupDate: '2026-11-05', returnDate: '2026-11-05' }, { id: 'phase-schedule' }, 400);
      invoke(loansRouter, 'put', '/:id', { pickupDate: '', returnDate: '2026-11-05' }, { id: 'phase-active' }, 400);
      invoke(loansRouter, 'post', '/:id/return', { returnDate: '2026-11-05' }, { id: 'phase-schedule' }, 400);
      invoke(loansRouter, 'post', '/batch-return', { ids: ['phase-active', 'phase-schedule'], returnDate: '2026-11-05' }, {}, 400);
      assert.equal(db.prepare("SELECT status FROM loans WHERE id = 'phase-active'").get().status, 'Active');
      assert.equal(db.prepare("SELECT return_date FROM loans WHERE id = 'phase-schedule'").get().return_date || '', '');
      invoke(loansRouter, 'put', '/:id', { note: 'Still scheduled' }, { id: 'phase-schedule' });
      invoke(loansRouter, 'post', '/:id/return', { returnDate: '2026-11-05' }, { id: 'phase-active' });
      assert.equal(db.prepare("SELECT status FROM loans WHERE id = 'phase-active'").get().status, 'Returned');
    });
    await t.test('pickup retains custom department and exact device and accessory values', async () => {
      const { loansRouter } = await import('../server/routes/loans.js');
      invoke(assetsRouter, 'post', '/', { id: 'fields-pc', code: 'FIELDS-PC', category: 'Laptop' });
      invoke(assetsRouter, 'post', '/', { id: 'fields-monitor', code: 'FIELDS-MON', category: 'Monitor' });
      invoke(loansRouter, 'post', '/', { id: 'fields-schedule', knoxId: 'fields.user', assignee: 'Fields User', assigneeType: 'Employee' });
      const result = invoke(loansRouter, 'post', '/:id/pickup', {
        assetCode: 'FIELDS-PC', pickupDate: '2026-11-05', department: 'Custom team', location: 'Stack',
        equipment: { Laptop: 'FIELDS-PC', Monitor: 'FIELDS-MON', Adapter: '0', Cable: '2', Keyboard: '3' }, others: 'Headset',
      }, { id: 'fields-schedule' });
      assert.equal(result.loan.department, 'Custom team');
      assert.equal(db.prepare("SELECT COUNT(*) AS count FROM departments WHERE name = 'Custom team'").get().count, 1);
      assert.ok(invoke(exchangeRouter, 'get', '/export', {}).db.departments.includes('Custom team'));
      assert.equal(result.loan.location, 'Stack');
      assert.equal(result.loan.equipment.Monitor, 'FIELDS-MON');
      assert.equal(result.loan.equipment.Adapter, '0');
      assert.equal(result.loan.equipment.Cable, '2');
      assert.equal(result.loan.others, 'Headset');
      for (const code of ['FIELDS-PC', 'FIELDS-MON']) {
        assert.equal(db.prepare('SELECT department FROM assets WHERE code = ?').get(code).department, 'Custom team');
      }
    });
    await t.test('create, edit, pickup and return store canonical counts even without the UI', async () => {
      const { loansRouter } = await import('../server/routes/loans.js');
      invoke(loansRouter, 'post', '/', { id: 'canonical-counts', knoxId: 'counts.user', equipment: { Cable: '001', Dongle: '00' } });
      const read = () => db.prepare("SELECT * FROM loans WHERE id = 'canonical-counts'").get();
      assert.equal(JSON.parse(read().equipment_json).Cable, '1');
      assert.equal(JSON.parse(read().equipment_json).Dongle, '0');
      invoke(loansRouter, 'put', '/:id', { equipment: { Cable: '002' } }, { id: 'canonical-counts' });
      assert.equal(JSON.parse(read().equipment_json).Cable, '2');
      invoke(loansRouter, 'post', '/:id/pickup', { pickupDate: '2026-11-12', equipment: { Cable: '003' } }, { id: 'canonical-counts' });
      assert.equal(JSON.parse(read().equipment_json).Cable, '3');
      invoke(loansRouter, 'post', '/:id/return', { returnDate: '2026-11-12', returnedEquipment: { Cable: '003', Others: '01 bags' } }, { id: 'canonical-counts' });
      assert.equal(JSON.parse(read().returned_equipment_json).Cable, '3');
      assert.equal(JSON.parse(read().returned_equipment_json).Others, '01 bags');
    });
    await t.test('blank schedule locations survive creation, editing, API reads and import', async () => {
      const { loansRouter } = await import('../server/routes/loans.js');
      invoke(loansRouter, 'post', '/', { id: 'blank-location', knoxId: 'blank.location' });
      const read = () => db.prepare("SELECT location FROM loans WHERE id = 'blank-location'").get().location;
      assert.equal(read(), '');
      invoke(loansRouter, 'put', '/:id', { note: 'Still scheduled' }, { id: 'blank-location' });
      assert.equal(read(), '');
      const listed = invoke(loansRouter, 'get', '/').loans.find((loan) => loan.id === 'blank-location');
      assert.equal(listed.location, '');
      invoke(exchangeRouter, 'post', '/import', { loans: [{ id: 'import-blank-location', knoxId: 'import.blank', location: '', status: 'Scheduled' }] });
      assert.equal(db.prepare("SELECT location FROM loans WHERE id = 'import-blank-location'").get().location, '');
    });
    await t.test('editing transferred sender preserves completion and recipient custody; explicit PC clearing sticks', async () => {
      const { loansRouter } = await import('../server/routes/loans.js');
      for (const variant of ['full', 'correction']) {
        const code = 'TRANSFER-EDIT-' + variant;
        const id = 'transfer-edit-' + variant;
        invoke(assetsRouter, 'post', '/', { id: code, code, category: 'Laptop' });
        invoke(loansRouter, 'post', '/', { id, assetCode: code, knoxId: id, assignee: 'Sender ' + variant, pickupDate: '2020-01-01', endDate: '2020-01-02', equipment: { Laptop: code, Dongle: '1' } });
        const selection = variant === 'full' ? { Laptop: code, Dongle: '1' } : { Dongle: '1' };
        const target = invoke(loansRouter, 'post', '/:id/transfer', { knoxId: id + '.receiver', assignee: 'Receiver ' + variant, assigneeType: 'Employee', selection }, { id });
        const changes = variant === 'full' ? { note: 'Corrected sender details' } : { assetCode: '', equipment: { Laptop: '', Dongle: '0' } };
        const result = invoke(loansRouter, 'put', '/:id', changes, { id });
        assert.equal(result.loan.status, 'Transferred');
        assert.equal(result.loan.isArchived, true);
        const persisted = invoke(exchangeRouter, 'get', '/export', {}).db;
        const sender = persisted.loans.find((loan) => loan.id === id);
        assert.equal(sender.status, 'Transferred');
        assert.equal(sender.isArchived, true);
        assert.equal(persisted.loans.find((loan) => loan.id === target.targetId).knoxId, id + '.receiver');
        const asset = persisted.assets.find((asset) => asset.code === code);
        assert.equal(asset.owner, variant === 'full' ? 'Receiver full' : 'IT Department');
        if (variant === 'correction') {
          assert.equal(sender.assetCode, '');
          assert.equal(sender.equipment.Laptop, '');
          const editedAgain = invoke(loansRouter, 'put', '/:id', { note: 'Another edit' }, { id });
          assert.equal(editedAgain.loan.status, 'Transferred');
          assert.equal(editedAgain.loan.assetCode, '');
        }
      }
    });
    await t.test('MES issued name and date persist through import and reload, and clear on reassignment', () => {
      const rows = readFileSync(new URL('../data/SPE_MES_Equipments_example.txt', import.meta.url), 'utf8').trimEnd().split(/\r?\n/).map((row) => row.split('\t'));
      const parsed = parseEquipmentsText(rows, []).assets;
      invoke(exchangeRouter, 'post', '/import', { assets: parsed });
      const exported = invoke(exchangeRouter, 'get', '/export', {}).db;
      const pc = exported.assets.find((asset) => asset.code === 'MESPC-0001');
      assert.equal(pc.owner, 'sja.wikja');
      assert.equal(pc.issuedName, 'sja wikaja');
      assert.equal(pc.issuedDate, '2026-11-11');
      assert.equal(pc.purchaseDate, '2026-01-02');
      const monitor = exported.assets.find((asset) => asset.code === 'MESM-0219');
      assert.equal(monitor.issuedName, 'okay');
      assert.equal(monitor.category, 'MES Monitor');
      invoke(assetsRouter, 'put', '/:id', { ...pc, owner: 'Other Holder' }, { id: pc.id });
      const changed = invoke(exchangeRouter, 'get', '/export', {}).db.assets.find((asset) => asset.id === pc.id);
      assert.equal(changed.issuedName, '');
      assert.equal(changed.issuedDate, '');
    });
    await t.test('borrower type edits record the editor even when asset custody is unchanged and survive restore', async () => {
      const { loansRouter } = await import('../server/routes/loans.js');
      invoke(assetsRouter, 'post', '/', { id: 'type-pc', code: 'PC-TYPE', category: 'Laptop' });
      invoke(loansRouter, 'post', '/', { id: 'type-loan', knoxId: 'type.user', assignee: 'Type User', assetCode: 'PC-TYPE', assigneeType: 'Business traveler', pickupDate: '2026-11-01', startDate: '2026-11-01', endDate: '2050-12-01' });
      const assetBefore = db.prepare("SELECT * FROM assets WHERE code = 'PC-TYPE'").get();
      const saved = invoke(loansRouter, 'put', '/:id', { assigneeType: 'Contractor', changedBy: 'spoofed-user' }, { id: 'type-loan' }).loan;
      assert.equal(saved.assigneeType, 'Contractor');
      assert.ok(JSON.parse(saved.latestChange).changes.some((change) => change.field === 'assignee_type' && change.previous === 'Business traveler' && change.next === 'Contractor'));
      assert.equal(JSON.parse(saved.changedBy).username, 'date-test');
      assert.equal(db.prepare("SELECT status FROM assets WHERE code = 'PC-TYPE'").get().status, assetBefore.status);
      const snapshot = invoke(exchangeRouter, 'get', '/export', {}).db;
      db.prepare('INSERT INTO import_backups VALUES (?, ?, ?, ?)').run('activity-restore', JSON.stringify(snapshot), 'Activity restore', '2026-11-13');
      invoke(loansRouter, 'put', '/:id', { assigneeType: 'Employee' }, { id: 'type-loan' });
      invoke(exchangeRouter, 'post', '/revert', { snapshotId: 'activity-restore' });
      const restored = invoke(loansRouter, 'get', '/:id', {}, { id: 'type-loan' }).loan;
      assert.equal(restored.changedBy, saved.changedBy); assert.equal(restored.changedAt, saved.changedAt); assert.equal(restored.latestChange, saved.latestChange);
    });
    await t.test('employee full-detail edits and return reverts preserve Assigned custody', async () => {
      const { loansRouter } = await import('../server/routes/loans.js');
      invoke(assetsRouter, 'post', '/', { id: 'employee-pc', code: 'PC-EMP', category: 'Laptop' });
      invoke(loansRouter, 'post', '/', { id: 'employee-record', assetCode: 'PC-EMP', knoxId: 'employee.user', assignee: 'Employee User', assigneeType: 'Employee', pickupDate: '2026-11-01', startDate: '2026-11-01' });
      invoke(loansRouter, 'put', '/:id', { note: 'Changed details' }, { id: 'employee-record' });
      let asset = invoke(exchangeRouter, 'get', '/export', {}).db.assets.find((asset) => asset.code === 'PC-EMP');
      assert.equal(asset.status, 'Assigned'); assert.doesNotMatch(asset.latestChange, /\"next\":\"On loan\"/);
      invoke(loansRouter, 'post', '/:id/return', { returnDate: '2026-11-02' }, { id: 'employee-record' });
      invoke(loansRouter, 'post', '/:id/unarchive', {}, { id: 'employee-record' });
      asset = invoke(exchangeRouter, 'get', '/export', {}).db.assets.find((asset) => asset.code === 'PC-EMP');
      assert.equal(asset.status, 'Assigned');
    });
    await t.test('contractor schedules retain due dates through editing, pickup, transfer and export', async () => {
      const { loansRouter } = await import('../server/routes/loans.js');
      invoke(assetsRouter, 'post', '/', { id: 'contractor-pc', code: 'PC-CONTRACT', category: 'Laptop' });
      const schedule = invoke(loansRouter, 'post', '/', { id: 'contractor-schedule', knoxId: 'contract.person', assigneeType: 'Contractor', assetCode: 'PC-CONTRACT', startDate: '2000-01-01', endDate: '2000-02-01' });
      assert.equal(schedule.loan.assigneeType, 'Contractor'); assert.equal(schedule.loan.endDate, '2000-02-01');
      invoke(loansRouter, 'put', '/:id', { endDate: '2000-03-01' }, { id: 'contractor-schedule' });
      const pickup = invoke(loansRouter, 'post', '/:id/pickup', { pickupDate: '2000-01-02' }, { id: 'contractor-schedule' });
      assert.equal(pickup.loan.status, 'Overdue');
      assert.equal(db.prepare("SELECT status FROM assets WHERE code = 'PC-CONTRACT'").get().status, 'On loan');
      invoke(loansRouter, 'post', '/:id/transfer', { knoxId: 'contract.next', assigneeType: 'Contractor', selection: { Laptop: 'PC-CONTRACT' }, startDate: '2000-03-02', transferDate: '2000-03-02T12:00:00Z' }, { id: 'contractor-schedule' }, 400);
      const result = invoke(loansRouter, 'post', '/:id/transfer', { knoxId: 'contract.next', assigneeType: 'Contractor', selection: { Laptop: 'PC-CONTRACT' }, startDate: '2000-03-02', endDate: '2000-04-01', transferDate: '2000-03-02T12:00:00Z' }, { id: 'contractor-schedule' });
      const exported = invoke(exchangeRouter, 'get', '/export', {}).db;
      const recipient = exported.loans.find((loan) => loan.id === result.targetId);
      assert.equal(recipient.assigneeType, 'Contractor'); assert.equal(recipient.endDate, '2000-04-01');
      assert.match(exported.assets.find((asset) => asset.code === 'PC-CONTRACT').latestChange, /owner/);
    });
    await t.test('requested monitor may remain unfulfilled at pickup without assigning a monitor', async () => {
      const { loansRouter } = await import('../server/routes/loans.js');
      invoke(loansRouter, 'post', '/', { id: 'unfulfilled-monitor', knoxId: 'monitor.request', assigneeType: 'Business traveler', equipment: { RequestedMonitor: true } });
      const result = invoke(loansRouter, 'post', '/:id/pickup', { pickupDate: '2026-11-10', equipment: { RequestedMonitor: true, Monitor: '' } }, { id: 'unfulfilled-monitor' });
      assert.equal(result.loan.pickupDate, '2026-11-10');
      assert.equal(result.loan.equipment.RequestedMonitor, true);
      assert.equal(result.loan.equipment.Monitor, '');
      assert.equal(result.loan.status, 'Active');
      assert.equal(db.prepare("SELECT COUNT(*) AS count FROM assets WHERE owner = 'monitor.request'").get().count, 0);
    });
    await t.test('blank transfer owner returns to IT using the selected fixed date and retains missing accessories', async () => {
      const { loansRouter } = await import('../server/routes/loans.js');
      invoke(assetsRouter, 'post', '/', { id: 'blank-transfer', code: 'BLANK-TRANSFER', category: 'Laptop' });
      invoke(loansRouter, 'post', '/', { id: 'blank-transfer-loan', assetCode: 'BLANK-TRANSFER', knoxId: 'return.user', assignee: 'Return User', pickupDate: '2026-11-01', equipment: { Laptop: 'BLANK-TRANSFER', Keyboard: '1' } });
      const timestamp = '2026-11-03 14:15:00';
      const result = invoke(assetsRouter, 'post', '/:id/transfer', { newOwner: '  ', date: timestamp, location: 'Offsite' }, { id: 'blank-transfer' });
      assert.equal(result.asset.owner, 'IT Department');
      assert.equal(result.asset.status, 'Available');
      assert.equal(result.asset.location, 'IT Office');
      const returned = result.asset.ownershipHistory.find((entry) => entry.date === timestamp);
      assert.equal(returned.newOwner, 'IT Department');
      const completed = assertOutstandingAccessory(result.loans, 'blank-transfer-loan', 'Keyboard');
      assert.equal(completed.returnedEquipment.Laptop, 'BLANK-TRANSFER');
      invoke(assetsRouter, 'post', '/:id/transfer', { newOwner: 'Other', date: 'now()' }, { id: 'blank-transfer' }, 400);
      assert.equal(db.prepare('SELECT owner FROM assets WHERE id = ?').get('blank-transfer').owner, 'IT Department');
    });
    await t.test('standalone ownership transfer survives reload and reconciliation without an asset edit', async () => {
      const { loansRouter } = await import('../server/routes/loans.js');
      invoke(assetsRouter, 'post', '/', { id: 'standalone-transfer', code: 'STANDALONE', category: 'Laptop' });
      invoke(loansRouter, 'post', '/', { id: 'standalone-loan', assetCode: 'STANDALONE', knoxId: 'old.holder', assignee: 'Old Holder', pickupDate: '2026-11-01', equipment: { Laptop: 'STANDALONE', Mouse: '1' } });
      const result = invoke(assetsRouter, 'post', '/:id/transfer', { newOwner: 'New Holder', department: 'IT', location: 'Stack', reason: 'Reassignment', date: '2026-11-10 10:15:00' }, { id: 'standalone-transfer' });
      assert.equal(result.asset.owner, 'New Holder');
      const completed = assertOutstandingAccessory(result.loans, 'standalone-loan', 'Mouse');
      assert.equal(completed.returnedEquipment.Laptop, 'STANDALONE');
      assert.equal(completed.returnedEquipment.Mouse, undefined);
      // Read the database again, as a browser reload does. No PUT /assets call.
      const exported = invoke(exchangeRouter, 'get', '/export', {}).db;
      const saved = exported.assets.find((asset) => asset.id === 'standalone-transfer');
      assert.equal(saved.owner, 'New Holder');
      assert.equal(saved.location, 'Stack');
      assert.equal(reconcileAssetWithLoans(saved, exported.loans).owner, 'New Holder');
      assert.equal(saved.ownershipHistory.find((entry) => entry.date === '2026-11-10 10:15:00').newOwner, 'New Holder');
    });
    await t.test('asset location edits persist for IT custody and assigned equipment', async () => {
      const { loansRouter } = await import('../server/routes/loans.js');
      invoke(assetsRouter, 'post', '/', { id: 'location-edit', code: 'LOCATION-EDIT', status: 'Available', owner: 'IT Department' });
      let result = invoke(assetsRouter, 'put', '/:id', { owner: 'IT Department', status: 'Available', location: 'Stack' }, { id: 'location-edit' });
      assert.equal(result.asset.location, 'Stack');
      invoke(loansRouter, 'post', '/', { id: 'location-edit-loan', assetCode: 'LOCATION-EDIT', assignee: 'Jane', knoxId: 'jane.id', assigneeType: 'Employee', pickupDate: '2026-11-01', location: 'Original location' });
      result = invoke(assetsRouter, 'put', '/:id', { owner: 'Jane', status: 'Assigned', location: 'New location' }, { id: 'location-edit' });
      assert.equal(result.asset.location, 'New location');
      assert.equal(db.prepare('SELECT location FROM assets WHERE id = ?').get('location-edit').location, 'New location');
    });
    await t.test('IT-owned damaged equipment retains manual location through full save and reconciliation', async () => {
      const { loansRouter } = await import('../server/routes/loans.js');
      invoke(assetsRouter, 'post', '/', { id: 'storage-pc', code: 'PC-STORAGE', category: 'Laptop' });
      invoke(loansRouter, 'post', '/', { id: 'storage-return', knoxId: 'storage.person', assetCode: 'PC-STORAGE', pickupDate: '2026-11-01' });
      invoke(loansRouter, 'post', '/:id/return', { returnDate: '2026-11-02' }, { id: 'storage-return' });
      const historyCount = db.prepare("SELECT COUNT(*) AS n FROM ownership_history WHERE asset_code = 'PC-STORAGE'").get().n;
      invoke(assetsRouter, 'put', '/:id', { owner: 'IT Department', status: 'Damaged', location: 'IT Storage room' }, { id: 'storage-pc' });
      const saved = invoke(exchangeRouter, 'get', '/export', {}).db.assets.find((asset) => asset.code === 'PC-STORAGE');
      assert.equal(saved.location, 'IT Storage room'); assert.equal(saved.owner, 'IT Department');
      assert.equal(db.prepare("SELECT COUNT(*) AS n FROM ownership_history WHERE asset_code = 'PC-STORAGE'").get().n, historyCount);
      assert.equal(reconcileAssetWithLoans(saved, [{ assetCode: 'PC-STORAGE', returnDate: '2026-11-02' }]).location, 'IT Storage room');
      invoke(assetsRouter, 'put', '/:id', { ...saved, notes: 'Still in storage' }, { id: 'storage-pc' });
      assert.equal(db.prepare("SELECT location FROM assets WHERE id = 'storage-pc'").get().location, 'IT Storage room');
      invoke(assetsRouter, 'put', '/:id', { status: 'Available', location: 'IT Storage room' }, { id: 'storage-pc' });
      invoke(assetsRouter, 'post', '/batch-update', { ids: ['storage-pc'], changes: { status: 'Available', location: 'IT Storage room' } });
      assert.equal(db.prepare("SELECT location FROM assets WHERE id = 'storage-pc'").get().location, 'IT Storage room');
    });
    await t.test('quantity-only PC imports and API records never register asset number 1', async () => {
      const { loansRouter } = await import('../server/routes/loans.js');
      const result = invoke(loansRouter, 'post', '/', { id: 'quantity-only', assetCode: '1', equipment: { Laptop: '1', Mouse: '2' }, knoxId: 'quantity.user', pickupDate: '2026-11-01' });
      assert.equal(result.loan.assetCode, '');
      assert.equal(result.loan.equipment.RequestedPC, true);
      assert.equal(db.prepare("SELECT COUNT(*) AS count FROM assets WHERE code = '1'").get().count, 0);
      invoke(assetsRouter, 'post', '/', { code: '1' }, {}, 400);
      invoke(exchangeRouter, 'post', '/import', { assets: [{ code: '1' }], loans: [{ id: 'quantity-import', assetCode: '1', knoxId: 'import.user', equipment: { Laptop: '1' } }] });
      assert.equal(db.prepare("SELECT COUNT(*) AS count FROM assets WHERE code = '1'").get().count, 0);
      const exported = invoke(exchangeRouter, 'get', '/export', {});
      assert.equal(exported.db.loans.find((loan) => loan.id === 'quantity-import').assetCode, '');
    });
  } finally { hook.deregister(); db.close(); delete globalThis.__assetDateTestDb; }
});
