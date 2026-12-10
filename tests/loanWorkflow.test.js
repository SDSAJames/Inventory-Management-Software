import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { splitLoanEquipment } from '../shared/loanTransfer.js';
import { transferLoan } from '../server/lib/loanTransfer.js';
import { ensureInventorySchema } from '../server/db/schema.js';
import { exportLoanRow } from '../server/lib/loanRows.js';
import { groupLoans } from '../src/lib/loanSelectors.js';

test('employee pickups remain scheduled without a handover even after planned dates', () => {
  const loan = { assigneeType: 'Employee', endDate: '2001-01-01', equipment: { RequestedPC: true } };
  assert.deepEqual(groupLoans([loan]).scheduled, [loan]);
});

test('partial transfers conserve quantities and validate selected devices', () => {
  const equipment = { Laptop: 'PC-1', Dongle: '3', Mouse: '1', RequestedPC: true };
  const split = splitLoanEquipment(equipment, { Dongle: '2' });
  assert.equal(split.remaining.Dongle, '1');
  assert.equal(split.transferred.Dongle, '2');
  assert.equal(split.remaining.Laptop, 'PC-1');
  assert.equal(split.complete, false);
  assert.throws(() => splitLoanEquipment(equipment, { Dongle: '4' }), /quantity/);
  assert.throws(() => splitLoanEquipment(equipment, { Laptop: 'PC-2' }), /recorded/);
  assert.throws(() => splitLoanEquipment(equipment, {}), /at least one/);
  assert.deepEqual(equipment, { Laptop: 'PC-1', Dongle: '3', Mouse: '1', RequestedPC: true });
});

function fixture() {
  const db = new DatabaseSync(':memory:');
  ensureInventorySchema(db);
  db.exec(`INSERT INTO loans (id, asset_code, knox_id, assignee, pickup_date, start_date, end_date, equipment_json, note, created_at)
    VALUES ('source', 'PC-1', 'old.owner', 'Old Owner', '2026-11-01', '2026-11-01', '2026-11-30', '{"Laptop":"PC-1","Dongle":"2"}', 'original', '2026-11-01');
    INSERT INTO assets (id, code, name, owner, status, updated, created_at)
    VALUES ('pc', 'PC-1', 'PC-1', 'Old Owner', 'On loan', '2026-11-01', '2026-11-01');`);
  return db;
}

test('partial transfers preserve the sender’s assigned or loaned remainder and its custody', () => {
  for (const [borrower, tab, assetStatus] of [
    ['Employee', 'assigned', 'Assigned'],
    ['Business traveler', 'loaned', 'On loan'],
  ]) {
    const db = fixture();
    try {
      // Older records can carry equipment references only in equipment_json.
      db.prepare("UPDATE loans SET asset_code = '', assignee_type = ?, end_date = '9999-01-01', equipment_json = ? WHERE id = 'source'")
        .run(borrower, JSON.stringify({ Laptop: 'PC-1', Monitor: 'MON-1', Others: 'Headset' }));
      db.prepare("UPDATE assets SET status = ? WHERE id = 'pc'").run(assetStatus);
      db.prepare("INSERT INTO assets (id, code, name, owner, status, created_at) VALUES ('monitor', 'MON-1', 'Monitor', 'Old Owner', ?, '2026-11-01')").run(assetStatus);

      const targetId = transferLoan(db, 'source', { knoxId: 'new.owner', selection: { Monitor: 'MON-1' } });
      const loans = db.prepare('SELECT * FROM loans').all().map(exportLoanRow);
      const sender = loans.find((loan) => loan.id === 'source');
      const event = loans.find((loan) => loan.status === 'Transferred');
      const recipient = loans.find((loan) => loan.id === targetId);
      const groups = groupLoans(loans);
      assert.ok(groups[tab].includes(sender));
      assert.ok(!groups.unreturned.includes(sender));
      assert.equal(sender.assetCode, 'PC-1');
      assert.equal(sender.equipment.Others, 'Headset');
      assert.ok(!sender.equipment.Monitor);
      assert.deepEqual(event.equipment, { Monitor: 'MON-1' });
      assert.equal(event.transferParentId, sender.id);
      assert.equal(event.transferRecipientId, recipient.id);
      assert.equal(recipient.transferParentId, event.id);
      const laptop = db.prepare("SELECT owner, status FROM assets WHERE id = 'pc'").get();
      assert.equal(laptop.owner, 'Old Owner');
      assert.equal(laptop.status, assetStatus);
      assert.equal(db.prepare("SELECT owner FROM assets WHERE id = 'monitor'").get().owner, 'new.owner');
    } finally { db.close(); }
  }
});

test('equipment transfers use the selected date for pickup and ownership history', () => {
  const db = fixture();
  try {
    const transferDate = '2026-11-03T18:25:00.000Z';
    assert.throws(() => transferLoan(db, 'source', { knoxId: 'new.owner', selection: { Laptop: 'PC-1' }, transferDate: 'now()' }), /valid transfer date/);
    const id = transferLoan(db, 'source', { knoxId: 'new.owner', selection: { Laptop: 'PC-1' }, transferDate, timeZone: 'America/Indiana/Indianapolis' });
    assert.equal(db.prepare('SELECT pickup_date FROM loans WHERE id = ?').get(id).pickup_date, transferDate);
    assert.equal(db.prepare('SELECT date FROM ownership_history').get().date, transferDate);
    assert.match(db.prepare('SELECT note FROM loans WHERE id = ?').get(id).note, /2026-11-03 13:25 EST/);
  } finally { db.close(); }
});

test('loan transfer records new custody, preserves history, and supports rollback', () => {
  const db = fixture();
  try {
    const id = transferLoan(db, 'source', { knoxId: 'new.owner', assignee: 'New Owner', selection: { Laptop: 'PC-1' }, timeZone: 'America/Indiana/Indianapolis' });
    const target = db.prepare('SELECT * FROM loans WHERE id = ?').get(id);
    const source = db.prepare("SELECT * FROM loans WHERE id = 'source'").get();
    assert.equal(target.asset_code, 'PC-1');
    assert.equal(target.assignee_type, 'Employee');
    assert.equal(target.end_date, '');
    assert.equal(source.asset_code, '');
    assert.equal(JSON.parse(source.equipment_json).Dongle, '2');
    assert.equal(source.is_archived, 0);
    assert.match(source.note, /Laptop: PC-1 to New Owner \(new\.owner, Employee\)/);
    assert.doesNotMatch(source.note, /\{"Laptop"/);
    assert.match(source.note, /on \d{4}-\d{2}-\d{2} \d{2}:\d{2} (?:EST|EDT)/);
    assert.doesNotMatch(target.note, /from loan |\d{2}:\d{2}:\d{2}\.\d+Z/);
    assert.match(target.pickup_date, /^\d{4}-\d{2}-\d{2}T.*Z$/);
    assert.equal(db.prepare('SELECT owner FROM assets').get().owner, 'New Owner');
    assert.equal(db.prepare('SELECT status FROM assets').get().status, 'Assigned');
    assert.equal(db.prepare('SELECT COUNT(*) AS count FROM ownership_history').get().count, 1);
    const final = transferLoan(db, 'source', { knoxId: 'third.owner', selection: { Dongle: '2' } });
    assert.ok(final);
    assert.equal(db.prepare("SELECT status FROM loans WHERE id = 'source'").get().status, 'Transferred');
    assert.throws(() => transferLoan(db, 'source', { knoxId: 'fourth.owner', selection: { Dongle: '2' } }), /outstanding/);
  } finally { db.close(); }
  const failing = fixture();
  try {
    failing.exec("CREATE TRIGGER reject_history BEFORE INSERT ON ownership_history BEGIN SELECT RAISE(ABORT, 'history failure'); END");
    assert.throws(() => transferLoan(failing, 'source', { knoxId: 'new.owner', selection: { Laptop: 'PC-1' } }), /history failure/);
    assert.equal(failing.prepare('SELECT COUNT(*) AS count FROM loans').get().count, 1);
    assert.equal(failing.prepare('SELECT owner FROM assets').get().owner, 'Old Owner');
    assert.equal(failing.prepare('SELECT asset_code FROM loans').get().asset_code, 'PC-1');
  } finally { failing.close(); }

  const complete = fixture();
  try {
    transferLoan(complete, 'source', {
      knoxId: 'traveler.1',
      assignee: 'Traveler One',
      assigneeType: 'Business traveler',
      startDate: '2026-11-04',
      endDate: '2026-11-30',
      selection: { Laptop: 'PC-1', Dongle: '2' },
    });
    const source = complete.prepare("SELECT * FROM loans WHERE id = 'source'").get();
    const target = complete.prepare("SELECT * FROM loans WHERE id != 'source'").get();
    assert.equal(source.status, 'Transferred');
    assert.equal(source.asset_code, 'PC-1');
    assert.equal(JSON.parse(source.equipment_json).Laptop, 'PC-1');
    assert.equal(target.assignee_type, 'Business traveler');
    assert.equal(target.end_date, '2026-11-30');
    assert.equal(complete.prepare('SELECT status FROM assets').get().status, 'On loan');
  } finally { complete.close(); }
});

function addSchedule(db) {
  const original = db.prepare("SELECT * FROM loans WHERE id = 'source'").get();
  const schedule = { ...original, id: 'schedule', knox_id: 'scheduled.traveler', assignee: 'Scheduled Traveler', status: 'Scheduled', pickup_date: '', asset_code: '', equipment_json: '{"RequestedPC":true,"Dongle":"9"}', start_date: '2026-11-04', end_date: '2026-11-30', note: 'Original schedule notes', ready_for_pickup: 1 };
  const keys = Object.keys(schedule);
  db.prepare(`INSERT INTO loans (${keys.join(',')}) VALUES (${keys.map(() => '?').join(',')})`).run(...keys.map((key) => schedule[key]));
}

test('traveler transfers require reviewed start and end dates before changing custody', () => {
  const db = fixture();
  try {
    const payload = { knoxId: 'traveler', assigneeType: 'Business traveler', selection: { Laptop: 'PC-1' } };
    assert.throws(() => transferLoan(db, 'source', payload), /start and end dates/);
    assert.throws(() => transferLoan(db, 'source', { ...payload, startDate: '2026-11-10', endDate: '2026-11-09' }), /earlier/);
    assert.throws(() => transferLoan(db, 'source', { ...payload, startDate: '2026-02-30', endDate: '2026-11-30' }), /valid/);
    assert.equal(db.prepare('SELECT COUNT(*) AS count FROM loans').get().count, 1);
    assert.equal(db.prepare('SELECT owner FROM assets').get().owner, 'Old Owner');
  } finally { db.close(); }
});

test('transfer fulfills the selected schedule once with actual equipment and pickup provenance', () => {
  const db = fixture();
  try {
    addSchedule(db);
    db.prepare("UPDATE loans SET asset_code = ?, equipment_json = ? WHERE id = 'schedule'").run('PLANNED-PC', JSON.stringify({ Laptop: 'PLANNED-PC', Monitor: 'PLANNED-MON', RequestedPC: true, Adapter: '5' }));
    const id = transferLoan(db, 'source', { scheduleId: 'schedule', selection: { Laptop: 'PC-1', Dongle: '1' }, startDate: '2026-11-05', endDate: '2026-11-25' });
    assert.equal(id, 'schedule');
    const event = db.prepare("SELECT * FROM loans WHERE status = 'Transferred'").get();
    assert.equal(event.transfer_parent_id, 'source');
    assert.equal(event.transfer_recipient_id, 'schedule');
    assert.equal(db.prepare('SELECT COUNT(*) AS count FROM loans').get().count, 3);
    const schedule = db.prepare("SELECT * FROM loans WHERE id = 'schedule'").get();
    assert.ok(schedule.pickup_date);
    assert.notEqual(schedule.status, 'Scheduled');
    assert.equal(schedule.ready_for_pickup, 0);
    assert.equal(schedule.knox_id, 'scheduled.traveler');
    assert.equal(schedule.assignee_type, 'Business traveler');
    assert.equal(schedule.start_date, '2026-11-05');
    assert.equal(schedule.end_date, '2026-11-25');
    assert.match(schedule.note, /Original schedule notes/);
    const equipment = JSON.parse(schedule.equipment_json);
    assert.equal(equipment.PickupMethod, 'Transfer');
    assert.equal(equipment.RequestedPC, true);
    assert.equal(equipment.Dongle, '1');
    assert.equal(equipment.Laptop, 'PC-1');
    assert.equal(equipment.Monitor, undefined);
    assert.equal(equipment.Adapter, undefined);
    assert.equal(schedule.asset_code, 'PC-1');
    assert.equal(db.prepare('SELECT owner FROM assets').get().owner, 'Scheduled Traveler');
    assert.throws(() => transferLoan(db, 'source', { scheduleId: 'schedule', selection: { Dongle: '1' } }), /awaiting pickup/);
  } finally { db.close(); }
});

test('failed scheduled transfer rolls back both the schedule and source custody', () => {
  const db = fixture();
  try {
    addSchedule(db);
    db.exec("CREATE TRIGGER fail_schedule_history BEFORE INSERT ON ownership_history BEGIN SELECT RAISE(ABORT, 'transfer failure'); END");
    assert.throws(() => transferLoan(db, 'source', { scheduleId: 'schedule', selection: { Laptop: 'PC-1' } }), /transfer failure/);
    assert.equal(db.prepare("SELECT pickup_date FROM loans WHERE id = 'schedule'").get().pickup_date, '');
    assert.equal(db.prepare("SELECT asset_code FROM loans WHERE id = 'source'").get().asset_code, 'PC-1');
    assert.equal(db.prepare('SELECT owner FROM assets').get().owner, 'Old Owner');
  } finally { db.close(); }
});
