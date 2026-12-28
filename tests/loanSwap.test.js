import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { ensureInventorySchema } from '../server/db/schema.js';
import { swapLoanEquipment } from '../server/lib/loanTransfer.js';

test('a two-way laptop swap moves only selected devices and preserves both histories', (t) => {
  const db = new DatabaseSync(':memory:');
  t.after(() => db.close());
  ensureInventorySchema(db);
  const timestamp = '2026-12-01T10:20:00.000Z';
  for (const [name, type, location] of [['A', 'Employee', 'Stack'], ['B', 'Secondee', 'Formation']]) {
    const equipment = { Laptop: 'PC-' + name, Monitor: 'MON-' + name, Mouse: '1' };
    db.prepare(`INSERT INTO loans (id, asset_code, assignee, assignee_type, location, equipment_json, pickup_date, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)`).run(name, equipment.Laptop, name, type, location, JSON.stringify(equipment), timestamp, timestamp);
    for (const code of [equipment.Laptop, equipment.Monitor]) {
      db.prepare('INSERT INTO assets (id, code, name, owner, location, created_at) VALUES (?, ?, ?, ?, ?, ?)')
        .run(code, code, code, name, location, timestamp);
    }
  }
  swapLoanEquipment(db, 'A', {
    secondId: 'B', firstSelection: { Laptop: 'PC-A' }, secondSelection: { Laptop: 'PC-B' }, swapDate: timestamp,
  });
  const asset = db.prepare('SELECT * FROM assets WHERE code = ?');
  for (const [name, other, location, status] of [['A', 'B', 'Stack', 'Assigned'], ['B', 'A', 'Formation', 'On loan']]) {
    const equipment = JSON.parse(db.prepare('SELECT equipment_json FROM loans WHERE id = ?').get(name).equipment_json);
    assert.equal(equipment.Laptop, 'PC-' + other);
    assert.equal(equipment.Monitor, 'MON-' + name);
    assert.equal(equipment.Mouse, '1');
    assert.equal(asset.get(equipment.Monitor).owner, name);
    const laptop = asset.get(equipment.Laptop);
    assert.equal(laptop.owner, name);
    assert.equal(laptop.status, status);
    assert.equal(laptop.location, location);
    const entry = db.prepare('SELECT * FROM ownership_history WHERE asset_code = ?').get(laptop.code);
    assert.equal(entry.previous_owner, other);
    assert.equal(entry.new_owner, name);
    assert.equal(entry.reason, 'Equipment swap');
  }
  assert.equal(db.prepare('SELECT count(*) AS count FROM ownership_history').get().count, 2);
});
