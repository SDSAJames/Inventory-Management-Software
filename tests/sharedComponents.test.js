import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { transformSync } from 'esbuild';
import { createLoanForm } from '../src/lib/loanForms.js';
import { fitLoanColumns } from '../src/lib/loanColumnWidths.js';

// Exercise controlled values and callbacks without starting a browser or touching the database.
function harness(database = {}, { effects = false, createBatch = (loans) => loans, search = '' } = {}) {
  const require = createRequire(import.meta.url), cache = new Map(), states = [];
  const db = { assets: [], loans: [], locations: [], departments: [], ...database };
  let cursor = 0;
  let pendingEffects = [];
  const calls = [];
  const e = (type, props, ...children) => typeof type === 'function' ? type({ ...props, children }) : { type, props: { ...props, children } };
  const hooks = {
    Fragment: 'fragment', lazy: () => null, useState(initial) {
      const index = cursor++;
      if (!(index in states)) states[index] = typeof initial === 'function' ? initial() : initial;
      return [states[index], (value) => { states[index] = typeof value === 'function' ? value(states[index]) : value; }];
    }, useMemo: (fn) => fn(), useCallback: (fn) => fn, useRef(initial) {
      const index = cursor++;
      if (!(index in states)) states[index] = { current: initial };
      return states[index];
    }, useEffect(callback, dependencies) {
      const index = cursor++;
      if (effects && (!states[index] || dependencies.some((value, i) => !Object.is(value, states[index][i])))) pendingEffects.push(callback);
      states[index] = dependencies;
    },
  };
  const context = { db, updateAsset: (...args) => calls.push(['asset-edit', ...args]), verifyAndSyncAssets() {}, addLoan: (...args) => calls.push(['create', ...args]), updateLoan: (...args) => calls.push(['edit', ...args]), returnLoan: (...args) => calls.push(['return', ...args]),
    addAsset: (asset) => calls.push(['asset-add', asset]),
    addLoans: async (loans) => { calls.push(['create-batch', loans]); return createBatch(loans); } };
  function load(relative) {
    const file = path.resolve(relative);
    if (cache.has(file)) return cache.get(file);
    const module = { exports: {} };
    const resolve = (specifier) => {
      if (specifier === 'react') return hooks;
      if (specifier.endsWith('/ResizableTable')) return { default: ({ children, ...props }) => e('table', props, ...children), __esModule: true };
      if (specifier === 'react-router-dom') return {
        Link: 'a', useLocation: () => ({ pathname: '/assets' }),
        useSearchParams: () => [new URLSearchParams(search)], useNavigate: () => () => {},
      };
      if (specifier === '../lib/db') return { loadAssetExportHeaders: () => null, saveAssetExportHeaders() {} };
      if (specifier.includes('/hooks/useDb')) return { useDb: () => context };
      if (specifier.includes('/hooks/useAuth')) return { useAuth: () => ({ user: { role: 'ADMIN' } }) };
      if (specifier.includes('/hooks/useToast')) return { useToast: () => () => {} };
      if (specifier.endsWith('/AssetAutocomplete')) return { default: (props) => e('asset-search', props), __esModule: true };
      if (specifier.endsWith('/Modal')) return { default: ({ open, children }) => open ? children : null, __esModule: true };
      if (specifier.endsWith('/TravelerCalendar')) return { default: () => null, __esModule: true };
      const resolved = path.resolve(path.dirname(file), specifier);
      if (resolved.endsWith('.jsx')) return load(resolved);
      if (fs.existsSync(resolved + '.jsx')) return load(resolved + '.jsx');
      return require(resolved);
    };
    const code = transformSync(fs.readFileSync(file, 'utf8'), { loader: 'jsx', format: 'cjs', jsxFactory: 'e', jsxFragment: 'fragment' }).code;
    new Function('require', 'module', 'exports', 'e', 'fragment', code)(resolve, module, module.exports, e, 'fragment');
    cache.set(file, module.exports);
    return module.exports;
  }
  return { calls, db, render(component, props) { cursor = 0; pendingEffects = []; const tree = load('src/' + (component.startsWith('pages/') ? component : 'components/' + component) + '.jsx').default(props); for (const effect of pendingEffects) effect(); return tree; } };
}

function nodes(root) {
  if (Array.isArray(root)) return root.flatMap(nodes);
  return root && typeof root === 'object' ? [root, ...nodes(root.props?.children)] : [];
}

test('asset import previews new rows and reveals incoming values only when overwrite is selected', async () => {
  const app = harness({ assets: [{ id: 'existing', code: 'PC-1', category: 'Laptop', serial: 'old' }] });
  const render = () => nodes(app.render('pages/AssetsPage', {}));
  const file = { name: 'register.csv', text: async () => 'Host Name,Serial Number\nPC-1,replacement\nPC-2,new' };
  await render().find((node) => node.props.type === 'file').props.onChange({ target: { files: [file] } });
  const preview = () => render().filter((node) => node.props.className === 'table-wrap import-preview-table');
  assert.equal(preview().length, 1);
  assert.ok(nodes(preview()).some((node) => node.type === 'td' && node.props.children[0] === 'new'));
  render().find((node) => node.props.name === 'conflictAction' && !node.props.checked).props.onChange();
  assert.equal(preview().length, 2);
  assert.ok(nodes(preview()[1]).some((node) => node.type === 'td' && node.props.children[0] === 'replacement'));
  assert.equal(app.db.assets[0].serial, 'old');
});

test('create and edit windows render the same controlled recipient and equipment fields', () => {
  for (const editing of [false, true]) {
    const loan = { id: 'one', knoxId: 'person', assigneeType: 'Business traveler', equipment: { Adapter: '0', Cable: '2' } };
    const app = harness({ loans: [loan] });
    const component = editing ? 'EditLoanForm' : 'LoanForm';
    const props = editing ? { loanId: 'one', onClose() {} } : { onClose() {} };
    let tree = nodes(app.render(component, props));
    assert.equal(tree.find((node) => node.props.id === 'knoxId').props.required, true);
    assert.equal(tree.find((node) => node.props.id === 'assignee').props.required, undefined);
    const prefix = editing ? 'edit-' : '';
    assert.equal(tree.find((node) => node.props.id === prefix + 'adapter').props.type, 'number');
    assert.equal(tree.find((node) => node.props.id === prefix + 'adapter').props.value, '0');
    assert.equal(tree.find((node) => node.props.id === 'others').props.type, 'text');
    tree.find((node) => node.props.id === 'knoxId').props.onChange({ target: { value: 'typed.person' } });
    tree = nodes(app.render(component, props));
    tree.find((node) => node.type === 'form').props.onSubmit({ preventDefault() {} });
    const saved = app.calls.find((call) => call[0] === (editing ? 'edit' : 'create'));
    assert.ok(saved);
    const payload = saved[editing ? 2 : 1];
    assert.equal(payload.knoxId, 'typed.person');
    assert.equal(payload.equipment.Adapter, '0');
    if (editing) assert.equal(payload.equipment.Cable, '2');
  }
});

test('group scheduling copies shared fields for employees and travelers and preserves drafts on failure', async () => {
  for (const assigneeType of ['Employee', 'Business traveler']) {
    let attempts = 0;
    let closed = false;
    const app = harness({}, { createBatch: (loans) => {
      if (++attempts === 1) throw new Error('Could not save the schedules');
      return loans;
    } });
    const render = () => nodes(app.render('LoanForm', { defaultAssigneeType: assigneeType, onClose: () => { closed = true; } }));
    const change = (tree, id, value) => tree.find((node) => node.props.id === id).props.onChange({ target: { value } });
    let tree = render();
    change(tree, 'knoxId', 'primary.one');
    change(tree, 'location', 'Staging');
    change(tree, 'keyboard', '2');
    change(tree, 'others', 'Headset');
    tree.find((node) => node.type === 'asset-search' && node.props.id === 'assetCode').props.onChange('PC-123');
    const requests = tree.find((node) => node.props.className === 'loan-equipment-requests');
    const [, monitorRequest] = nodes(requests).filter((node) => node.props.type === 'checkbox');
    monitorRequest.props.onChange({ target: { checked: true } });
    render().find((node) => node.props.className?.includes('add-schedule-user')).props.onClick();
    tree = render();
    const addUser = tree.find((node) => node.props.className?.includes('add-schedule-user'));
    const card = tree.find((node) => node.props.className === 'additional-schedule-form');
    assert.ok(tree.indexOf(card) < tree.indexOf(addUser));
    const fields = nodes(card);
    const field = (key) => fields.find((node) => node.props.id?.endsWith(`-${key}`));
    assert.equal(field('assigneeType').props.value, assigneeType);
    assert.equal(field('startDate').props.value, tree.find((node) => node.props.id === 'startDate').props.value);
    assert.equal(field('location').props.value, 'Staging');
    assert.equal(field('assetCode').props.value, '');
    assert.equal(field('keyboard').props.value, '2');
    assert.equal(field('others').props.value, 'Headset');
    assert.equal(field('pickedUp').props.checked, false);
    assert.equal(Boolean(field('department')), assigneeType === 'Employee');

    await tree.find((node) => node.type === 'form').props.onSubmit({ preventDefault() {} });
    assert.equal(attempts, 0);
    change(fields, field('knoxId').props.id, 'secondary.two');
    change(fields, field('assignee').props.id, 'Second Recipient');
    if (assigneeType === 'Employee') change(fields, field('department').props.id, 'Operations');
    await render().find((node) => node.type === 'form').props.onSubmit({ preventDefault() {} });
    assert.equal(closed, false);
    tree = render();
    assert.ok(tree.some((node) => node.props.role === 'alert'));
    await tree.find((node) => node.type === 'form').props.onSubmit({ preventDefault() {} });
    assert.equal(closed, true);
    const [first, retry] = app.calls.filter(([type]) => type === 'create-batch').map(([, loans]) => loans);
    assert.deepEqual(first, retry);
    const [primary, additional] = retry;
    assert.equal(additional.knoxId, 'secondary.two');
    assert.equal(additional.assignee, 'Second Recipient');
    assert.equal(additional.location, primary.location);
    assert.equal(additional.startDate, primary.startDate);
    assert.equal(additional.equipment.RequestedPC, true);
    assert.equal(additional.equipment.RequestedMonitor, true);
    assert.equal(additional.equipment.Keyboard, '2');
    assert.equal(additional.equipment.Adapter, '1');
    assert.equal(additional.others, 'Headset');
    assert.equal(additional.assetCode, '');
    assert.equal(additional.department, assigneeType === 'Employee' ? 'Operations' : '');
  }
});

test('pickup and return checklists share quantity constraints while preserving asset and text fields', () => {
  for (const returning of [false, true]) {
    const app = harness(), changes = [];
    const form = { ...createLoanForm(), monitor: 'MON-1', others: 'Headset' };
    const pcField = returning ? 'returnedLaptopCode' : 'assetCode';
    const tree = nodes(app.render('EquipmentAccessoryList', { form, returning, pcField, monitorSearch: !returning, idPrefix: 'check-', onChange: (...args) => changes.push(args) }));
    const quantities = tree.filter((node) => node.type === 'input' && node.props.type === 'number');
    assert.equal(quantities.length, 6);
    for (const input of quantities) { assert.equal(input.props.min, '0'); assert.equal(input.props.step, '1'); }
    const dongle = tree.find((node) => node.props.id === 'check-dongle');
    dongle.props.onChange({ target: { value: '3' } });
    dongle.props.onChange({ target: { value: '-1' } });
    assert.deepEqual(changes, [['dongle', '3']]);
    assert.ok(!tree.some((node) => node.props.className?.includes('highlight-row')));
    assert.ok(!tree.some((node) => node.props.className?.includes('qty-btn')));
    const devices = tree.find((node) => node.props.className === 'handover-devices');
    assert.ok(nodes(devices).some((node) => node.props.id === 'check-pc'));
    assert.ok(nodes(devices).some((node) => node.props.id === 'check-monitor'));
    tree.find((node) => node.props.id === 'check-pc').props.onChange('PC-123');
    assert.deepEqual(changes.at(-1), [pcField, 'PC-123']);
    assert.equal(tree.find((node) => node.props.id === 'check-monitor').props.value, 'MON-1');
    assert.equal(tree.find((node) => node.props.id === 'check-others').props.type, 'text');
  }
});

test('secondee entry has two monitor searches and an editable pickup time', () => {
  const app = harness();
  const render = () => nodes(app.render('LoanForm', { defaultAssigneeType: 'Secondee', onClose() {} }));
  const tree = render();
  assert.ok(tree.some((node) => node.props.id === 'monitor2AssetCode'));
  assert.ok(!tree.some((node) => node.props.id === 'department'));
  tree.find((node) => node.props.id === 'pickedUp').props.onChange({ target: { checked: true } });
  const timestamp = () => render().find((node) => node.props.type === 'datetime-local' && node.props['aria-label'] === 'Pickup timestamp');
  assert.match(timestamp().props.value, /T[0-9]{2}:[0-9]{2}$/);
  timestamp().props.onChange({ target: { value: '2026-12-23T14:32' } });
  assert.equal(timestamp().props.value, '2026-12-23T14:32');
});

test('return selection restores both monitors, peripherals and quantities', () => {
  const loan = { id: 'two', assigneeType: 'Secondee', pickupDate: '2026-12-01', others: 'Bag',
    equipment: { Monitor: 'A', Monitor2: 'B', Keyboard: '2' } };
  const app = harness();
  const render = () => nodes(app.render('LoanReturnModal', { loan, onClose() {} }));
  const click = (label) => render().find((node) => node.type === 'button' && node.props.children.includes(label)).props.onClick();
  const selected = () => render().filter((node) => node.props.type === 'checkbox' && node.props.checked).length;
  click('Unselect all');
  assert.equal(selected(), 0);
  assert.ok(render().find((node) => node.props.className === 'button btn-return').props.disabled);
  click('Select all');
  assert.equal(selected(), 4);
  assert.equal(render().find((node) => node.props.id === 'return-accessory-keyboard').props.value, '2');
});

test('full edit confirms and reverts pickup with a checkbox', async () => {
  for (const pickupDate of ['', '2026-11-22T09:45']) {
    const loan = { id: 'pickup-edit', knoxId: 'borrower', pickupDate };
    const app = harness({ loans: [loan] });
    const props = { loanId: loan.id, onClose() {} };
    let tree = nodes(app.render('EditLoanForm', props));
    const checkbox = tree.find((node) => node.props.id === 'edit-pickedUp');
    assert.equal(checkbox.props.checked, Boolean(pickupDate));
    assert.equal(tree.some((node) => node.props.id === 'pickupDate'), Boolean(pickupDate));

    checkbox.props.onChange({ target: { checked: !pickupDate } });
    tree = nodes(app.render('EditLoanForm', props));
    const timestamp = tree.find((node) => node.props.type === 'datetime-local' && node.props['aria-label'] === 'Pickup timestamp');
    if (pickupDate) assert.equal(timestamp, undefined);
    else assert.match(timestamp.props.value, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/);
    await tree.find((node) => node.type === 'form').props.onSubmit({ preventDefault() {} });
    assert.equal(app.calls[0][2].pickupDate, timestamp?.props.value || '');
  }

  const returnedLoan = { id: 'returned', knoxId: 'borrower', pickupDate: '2026-11-20', returnDate: '2026-11-22' };
  const tree = nodes(harness({ loans: [returnedLoan] }).render('EditLoanForm', { loanId: returnedLoan.id }));
  assert.equal(tree.find((node) => node.props.id === 'edit-pickedUp').props.disabled, true);
});

test('shared return dialog submits accessory shortages with the selected fixed timestamp', () => {
  const loan = { id: 'one', assetCode: 'PC-1', pickupDate: '2026-11-01', equipment: { Laptop: 'PC-1', Dongle: '1' } };
  const app = harness();
  const props = { loan, onClose() {} };
  let tree = nodes(app.render('LoanReturnModal', props));
  tree.find((node) => node.props.id === 'return-accessory-dongle').props.onChange({ target: { value: '0' } });
  tree.find((node) => node.props.className === 'date-input-native-picker' && node.props['aria-label'] === 'Actual return timestamp').props.onChange({ target: { value: '2026-11-06T09:45' } });
  tree = nodes(app.render('LoanReturnModal', props));
  tree.find((node) => node.type === 'button' && node.props.className === 'button btn-return').props.onClick();
  const [, id, timestamp, details] = app.calls.find((call) => call[0] === 'return');
  assert.equal(id, 'one'); assert.equal(timestamp, '2026-11-06T09:45');
  assert.equal(details.returnStatus, 'Partial'); assert.equal(details.returnedEquipment.Dongle, '0');
});

test('all table modes align headers, row cells, readiness and expanded detail spans', () => {
  const loan = { id: 'one', knoxId: 'person', location: 'Stack', equipment: {}, readyForPickup: false };
  for (const options of [{ scheduled: true, showLocation: true }, { showPickupReadiness: true, showLocation: true }, { hideReturnDate: true, showLocation: true }, { showLocation: true }]) {
    const app = harness();
    let tree = nodes(app.render('LoanTable', { loans: [loan], assets: [], ...options }));
    const headers = tree.filter((node) => node.type === 'th');
    assert.equal(headers.length, tree.filter((node) => node.type === 'td').length);
    assert.equal(headers.length, tree.filter((node) => node.type === 'col').length);
    assert.ok(headers.some((node) => node.props.key === 'location'));
    assert.ok(tree.some((node) => node.type === 'td' && node.props.children.includes('Stack')));
    if (options.scheduled || options.showPickupReadiness) {
      const readiness = tree.find((node) => node.props.className === 'col-readiness');
      const control = nodes(readiness).find((node) => node.props.role === 'switch');
      assert.equal(control.props['aria-checked'], false);
      assert.equal(control.props['aria-label'], 'Ready for pickup');
      assert.ok(!control.props.children.some((child) => typeof child === 'string'));
    }
    if (options.scheduled) assert.ok(!headers.some((node) => ['pickupDate', 'returnDate', 'status'].includes(node.props.key)));
    const disclosure = tree.find((node) => node.props['aria-expanded'] === false);
    disclosure.props.onClick();
    tree = nodes(app.render('LoanTable', { loans: [loan], assets: [], ...options }));
    assert.ok(tree.some((node) => node.props['aria-expanded'] === true));
    assert.equal(tree.find((node) => node.props.colSpan)?.props.colSpan, headers.length);
  }
});

test('a narrower sheet moves borrower cells with their headers and preserves the expanded record', (t) => {
  const original = globalThis.matchMedia;
  t.after(() => {
    if (original) globalThis.matchMedia = original;
    else delete globalThis.matchMedia;
  });
  let resize;
  const media = { matches: false, addEventListener(event, update) { if (event === 'change') resize = update; } };
  globalThis.matchMedia = () => media;
  const app = harness({}, { effects: true });
  const loan = { id: 'one', knoxId: 'tester', assignee: 'Test User', assetCode: 'PC-1', assigneeType: 'Employee' };
  const render = () => nodes(app.render('LoanTable', { loans: [loan], scheduled: true, showPickupReadiness: true }));
  const tree = render();
  tree.find((node) => node.props['aria-expanded'] === false).props.onClick();
  for (const narrow of [true, false]) {
    media.matches = narrow;
    resize();
    const view = render();
    const headers = view.filter((node) => node.type === 'th').map((node) => node.props.key);
    const cells = view.filter((node) => node.type === 'td');
    assert.equal(headers[2], narrow ? 'knoxId' : 'assigneeType');
    assert.equal(cells[headers.indexOf('knoxId')].props.className, 'col-knox');
    assert.equal(cells[headers.indexOf('assignee')].props.children[0], loan.assignee);
    assert.equal(cells[headers.indexOf('assetCode')].props.className, 'col-no');
    assert.equal(cells.at(-1).props.colSpan, headers.length);
  }
});

test('Knox ID fits the longest matching record across pages and respects manual resizing', () => {
  const app = harness();
  const width = (ids, columnWidths = {}) => {
    const loans = ids.map((knoxId, id) => ({ id: String(id), knoxId, equipment: {} }));
    const tree = nodes(app.render('LoanTable', { loans, pageSize: 1, columnWidths, onColumnResize() {} }));
    return tree.find((node) => node.props['aria-label'] === 'Resize Knox ID column').props['aria-valuenow'];
  };
  assert.equal(width(['short']), 152);
  assert.ok(width(['short', 'alexander.richardson']) >= 196);
  assert.equal(width(['x'.repeat(90)]), 288);
  assert.equal(width(['alexander.richardson'], { knoxId: 180 }), 180);
});

test('assignment columns fit content before sharing surplus and retain readable minimums', () => {
  const columns = [
    { key: 'ready', minimum: 54, preferred: 54, fixed: true },
    { key: 'name', minimum: 100, preferred: 200 },
    { key: 'location', minimum: 100, preferred: 150 },
  ];
  assert.deepEqual(fitLoanColumns(columns, 504, {}), { ready: 54, name: 250, location: 200 });
  assert.deepEqual(fitLoanColumns(columns, 329, {}), { ready: 54, name: 150, location: 125 });
  assert.deepEqual(fitLoanColumns(columns, 200, {}), { ready: 54, name: 100, location: 100 });
  assert.deepEqual(fitLoanColumns(columns, 504, { name: 190 }), { ready: 54, name: 190, location: 260 });
});

test('a narrow saved pickup column leaves room for both active loan actions', () => {
  const app = harness();
  const tree = nodes(app.render('LoanTable', {
    loans: [{ id: 'active', pickupDate: '2026-01-01', equipment: {} }],
    columnWidths: { action: 68 }, onColumnResize() {},
  }));
  const handle = tree.find(node => node.props['aria-label'] === 'Resize Action column');
  assert.ok(handle.props['aria-valuenow'] >= 104);
  assert.ok(handle.props['aria-valuemin'] >= 104);
});

test('dragging a loan column resizes its cells without changing the sort', () => {
  const app = harness();
  const loan = { id: 'scheduled', equipment: { RequestedPC: true, RequestedMonitor: true } };
  let widths = {};
  const render = () => nodes(app.render('LoanTable', {
    loans: [loan], assets: [], scheduled: true, initialSort: { key: 'startDate', dir: 'asc' },
    columnWidths: widths, onColumnResize: (key, width) => { widths = { ...widths, [key]: width }; },
  }));
  const handle = (tree) => tree.find((node) => node.props['aria-label'] === 'Resize PC asset # column');
  const table = (tree) => tree.find((node) => node.type === 'table');
  let tree = render();
  const initialTableWidth = table(tree).props.style.width;
  const initialColumnWidth = handle(tree).props['aria-valuenow'];
  const pointer = { pointerId: 1, button: 0, clientX: 100, preventDefault() {}, currentTarget: { focus() {}, setPointerCapture(id) { assert.equal(id, 1); } } };
  handle(tree).props.onPointerDown(pointer);
  handle(tree).props.onPointerMove({ ...pointer, clientX: 160 });
  tree = render();
  assert.equal(table(tree).props.style.width, initialTableWidth + 60);
  assert.equal(tree.find((node) => node.type === 'col' && node.props.key === 'assetCode').props.style.width, initialColumnWidth + 60);
  assert.equal(tree.find((node) => node.props['aria-sort'] === 'ascending').props.key, 'startDate');
  handle(tree).props.onPointerMove({ ...pointer, clientX: 0 });
  assert.equal(widths.assetCode, handle(tree).props['aria-valuemin']);
  handle(tree).props.onLostPointerCapture(pointer);
  handle(tree).props.onPointerMove({ ...pointer, clientX: 200 });
  assert.equal(widths.assetCode, handle(tree).props['aria-valuemin']);
  tree = render();
  handle(tree).props.onKeyDown({ key: 'ArrowRight', preventDefault() {} });
  assert.equal(widths.assetCode, handle(tree).props['aria-valuemin'] + 12);
});

test('shared calendar navigation calls the same month, year and day actions', () => {
  const app = harness(), called = [];
  const tree = nodes(app.render('CalendarNavigation', { currentMonth: 10, currentYear: 2026, idPrefix: 'cal-', handlePrevMonth: () => called.push('prev'), handleNextMonth: () => called.push('next'), handleGoToday: () => called.push('today'), setCurrentMonth: (month) => called.push(month), setCurrentYear: (year) => called.push(year) }));
  for (const id of ['prev', 'next', 'today']) tree.find((node) => node.props.id === 'cal-' + id).props.onClick();
  tree.find((node) => node.props['aria-label'] === 'Select month').props.onChange({ target: { value: '2' } });
  tree.find((node) => node.props['aria-label'] === 'Select year').props.onChange({ target: { value: '2027' } });
  assert.deepEqual(called, ['prev', 'next', 'today', 2, 2027]);
});

test('quantity input canonicalizes leading zeros before notifying each form', () => {
  const app = harness(), values = [];
  const input = app.render('EquipmentQuantityInput', { value: '0', onChange: (event) => values.push(event.target.value) });
  for (const value of ['01', '000', '002', '', '3.5', '-1']) input.props.onChange({ target: { value } });
  assert.deepEqual(values, ['1', '0', '2', '']);
});

test('shared date fields reject longer years, retain valid values and clearing, and preserve due-date limits', () => {
  for (const type of ['date', 'datetime-local']) {
    const app = harness(), values = [];
    const suffix = type === 'date' ? '' : 'T12:30';
    const original = '2026-11-12' + suffix;
    const fields = nodes(app.render('DateInput', { type, value: original, min: '2026-11-01', onChange: (event) => values.push(event.target.value) }));
    const input = fields.find((node) => node.props.className === 'date-input-native-picker');
    const year = fields.find((node) => node.props['aria-label'] === 'Date year');
    assert.ok(input.props.max.startsWith('9999-12-31'));
    assert.equal(input.props.min, '2026-11-01');
    assert.equal(year.props.maxLength, 4);
    year.props.onChange({ target: { value: '12026' } });
    input.props.onChange({ target: { value: '12026-11-12' + suffix } });
    input.props.onChange({ target: { value: '2026-10-31' + suffix } });
    input.props.onChange({ target: { value: '2027-01-02' + suffix } });
    input.props.onChange({ target: { value: '' } });
    assert.deepEqual(values, ['2027-01-02' + suffix, '']);
  }
});

test('scheduled due date prefills only the year and emits no date until month and day are complete and valid', () => {
  const app = harness(), values = [];
  const props = { id: 'due', value: '', onChange: (event) => values.push(event.target.value) };
  let tree = nodes(app.render('ScheduleDueDateInput', props));
  const input = (label) => tree.find((node) => node.props['aria-label'] === `Due date ${label}`);
  assert.equal(input('year').props.value, String(new Date().getFullYear()));
  assert.equal(input('month').props.value, '');
  assert.equal(input('day').props.value, '');
  assert.deepEqual(values, []);
  input('month').props.onChange({ target: { value: '02' } });
  assert.equal(values.at(-1), '');
  tree = nodes(app.render('ScheduleDueDateInput', props));
  input('day').props.onChange({ target: { value: '31' } });
  assert.equal(values.at(-1), '');
  tree = nodes(app.render('ScheduleDueDateInput', props));
  input('day').props.onChange({ target: { value: '12' } });
  assert.match(values.at(-1), /^\d{4}-02-12$/);
});

test('transfer schedule search matches names and Knox IDs while retaining the selected schedule', () => {
  const loan = { id: 'source', knoxId: 'source.user', equipment: { Mouse: '1' } };
  const app = harness({ loans: [loan,
    { id: 'jane', knoxId: 'jane.smith', assignee: 'Jane Smith' },
    { id: 'alex', knoxId: 'ax123', assignee: 'Alex Rivera' },
    { id: 'picked', knoxId: 'picked.user', assignee: 'Jane Smith', pickupDate: '2026-11-12' },
  ] });
  const props = { loan, onClose() {} };
  let tree = nodes(app.render('LoanTransferForm', props));
  tree.find((node) => node.props.id === 'transfer-schedule-search').props.onChange({ target: { value: '  RIVERA  ' } });
  tree = nodes(app.render('LoanTransferForm', props));
  assert.deepEqual(tree.filter((node) => node.type === 'option' && ['alex', 'jane', 'picked'].includes(node.props.value)).map((node) => node.props.value), ['alex']);
  tree.find((node) => node.props.id === 'transfer-schedule').props.onChange({ target: { value: 'alex' } });
  tree = nodes(app.render('LoanTransferForm', props));
  tree.find((node) => node.props.id === 'transfer-schedule-search').props.onChange({ target: { value: 'JANE.S' } });
  tree = nodes(app.render('LoanTransferForm', props));
  assert.equal(tree.find((node) => node.props.id === 'transfer-schedule').props.value, 'alex');
  assert.deepEqual(tree.filter((node) => node.type === 'option' && ['alex', 'jane', 'picked'].includes(node.props.value)).map((node) => node.props.value), ['alex', 'jane']);
});

test('asset typing survives periodic refresh while ownership transfers update custody and record switches reset the draft', () => {
  const saved = { id: 'pc', code: 'PC-1', category: 'Laptop', owner: 'Original', status: 'Assigned', location: 'Stack', notes: 'Saved note', serial: 'Saved serial', ownershipHistory: [] };
  const app = harness({ assets: [saved] }, { effects: true });
  let tree = nodes(app.render('AssetForm', { assetId: 'pc' }));
  tree.find((node) => node.props.id === 'notes').props.onChange({ target: { value: 'Unsaved note' } });
  tree.find((node) => node.props.id === 'serial').props.onChange({ target: { value: 'Typing serial' } });
  app.db.assets = [{ ...saved, ownershipHistory: [] }];
  app.render('AssetForm', { assetId: 'pc' });
  tree = nodes(app.render('AssetForm', { assetId: 'pc' }));
  assert.equal(tree.find((node) => node.props.id === 'notes').props.value, 'Unsaved note');
  assert.equal(tree.find((node) => node.props.id === 'serial').props.value, 'Typing serial');
  app.db.assets = [{ ...saved, owner: 'IT Department', status: 'Available', location: 'IT Office' }];
  app.render('AssetForm', { assetId: 'pc' });
  tree = nodes(app.render('AssetForm', { assetId: 'pc' }));
  assert.equal(tree.find((node) => node.props.id === 'owner').props.value, 'IT Department');
  assert.equal(tree.find((node) => node.props.id === 'location').props.value, 'IT Office');
  assert.equal(tree.find((node) => node.props.id === 'notes').props.value, 'Unsaved note');
  app.db.assets.push({ ...saved, id: 'other', code: 'PC-2', notes: 'Other note' });
  app.render('AssetForm', { assetId: 'other' });
  tree = nodes(app.render('AssetForm', { assetId: 'other' }));
  assert.equal(tree.find((node) => node.props.id === 'notes').props.value, 'Other note');
});


test('asset tables sort naturally in both directions and select the displayed order', () => {
  const app = harness(), selected = [];
  const props = { assets: [{ id: '10', code: 'PC-10', location: 'B' }, { id: '2', code: 'PC-2', location: 'A' }], selectedIds: new Set(), onToggleSelect() {}, onToggleSelectAll: (assets) => selected.push(assets.map((asset) => asset.id)) };
  let tree = nodes(app.render('AssetTable', props));
  const codes = () => tree.filter((node) => node.props.className === 'asset-code').map((node) => node.props.children[0]);
  assert.deepEqual(codes(), ['PC-2', 'PC-10']);
  tree.find((node) => node.type === 'button' && node.props.title === 'Sort by Asset number descending').props.onClick();
  tree = nodes(app.render('AssetTable', props));
  assert.deepEqual(codes(), ['PC-10', 'PC-2']);
  tree.find((node) => node.type === 'input' && node.props.title === 'Select all rows on this page').props.onChange();
  assert.deepEqual(selected, [['10', '2']]);
  tree.find((node) => node.type === 'button' && node.props.title === 'Sort by Location ascending').props.onClick();
  tree = nodes(app.render('AssetTable', props));
  assert.deepEqual(codes(), ['PC-2', 'PC-10']);
});

test('assignment form shows the date and department fields applicable to each borrower type', () => {
  for (const assigneeType of ['Employee', 'Business traveler', 'Contractor', 'VIP']) {
    const employee = assigneeType === 'Employee';
    const loan = { id: 'one', assigneeType };
    for (const [component, props, departmentId] of [
      ['LoanForm', { defaultAssigneeType: assigneeType }, 'department'],
      ['EditLoanForm', { loanId: loan.id }, 'edit-department'],
    ]) {
      const app = harness({ loans: [loan] });
      const tree = nodes(app.render(component, props));
      assert.ok(tree.some((node) => node.props.id === 'startDate'));
      assert.equal(tree.some((node) => node.props.id === 'endDate'), !employee);
      const pairedDates = nodes(tree.find((node) => node.props.className === 'loan-schedule-dates'));
      assert.equal(pairedDates.some((node) => node.props.id === 'startDate'), !employee);
      assert.equal(pairedDates.some((node) => node.props.id === 'endDate'), !employee);
      const department = tree.find((node) => node.props.id === departmentId);
      assert.equal(Boolean(department), employee);
      if (employee) assert.equal(department.props.disabled, false);
    }
  }
});

test('traveler roster sorts all pages and keeps the overdue order independent', () => {
  const loans = Array.from({ length: 12 }, (_, index) => ({
    id: `trip-${12 - index}`, assignee: `Traveler ${12 - index}`, assigneeType: 'Business traveler',
    pickupDate: '2020-03-01', endDate: `2020-04-${String(index + 1).padStart(2, '0')}`,
  }));
  const app = harness({ loans });
  const render = () => nodes(app.render('pages/BusinessTravelersPage', {}));
  render().find((node) => node.props.title === 'View roster list table').props.onClick();
  const rows = (tree, tableClass) => nodes(tree.find((node) => node.props.className === tableClass)).find((node) => node.type === 'tbody');
  const ids = (tree, tableClass) => nodes(rows(tree, tableClass)).filter((node) => node.type === 'tr').map((node) => node.props.key);
  const rosterClass = 'loan-table simple-loan-table';
  const overdueClass = `${rosterClass} overdue-table`;
  let tree = render();
  const rosterPages = nodes(tree.find((node) => node.props['aria-label'] === 'Traveler roster pages'));
  rosterPages.find((node) => node.props['aria-label'] === 'Last page').props.onClick();
  tree = render();
  assert.deepEqual(ids(tree, rosterClass), ['trip-2', 'trip-1']);
  const sortByTraveler = (tree, direction) => nodes(tree.find((node) => node.props.className === rosterClass))
    .find((node) => node.props.title === `Sort by Traveler ${direction}`).props.onClick();
  sortByTraveler(tree, 'ascending');
  tree = render();
  assert.equal(ids(tree, rosterClass)[0], 'trip-1');
  assert.equal(ids(tree, rosterClass).length, 10);
  assert.equal(ids(tree, overdueClass)[0], 'overdue-trip-12');
  sortByTraveler(tree, 'descending');
  assert.equal(ids(render(), rosterClass)[0], 'trip-12');
});

test('edit loan department dropdown reopens all directory choices after filtering', () => {
  const departments = ['Operations', 'Finance', 'IT', 'Formation', 'People & Culture', 'Engineering', 'Quality', 'Production', 'Safety'];
  const app = harness({ departments, loans: [{ id: 'one', assigneeType: 'Employee', knoxId: 'person', department: 'Operations', equipment: {} }] });
  const props = { loanId: 'one', onClose() {} };
  let tree = nodes(app.render('EditLoanForm', props));
  tree.find((node) => node.props.id === 'edit-department').props.onChange({ target: { value: 'Eng' } });
  tree = nodes(app.render('EditLoanForm', props));
  const departmentOptions = () => nodes(tree.find((node) => node.props.id === 'edit-department-options')).filter((node) => node.props.role === 'option');
  assert.equal(departmentOptions().length, 1);
  tree.find((node) => node.props.id === 'edit-department').props.onFocus();
  tree = nodes(app.render('EditLoanForm', props));
  assert.equal(departmentOptions().length, departments.length);
  assert.equal(tree.find((node) => node.props.id === 'edit-department').props.value, 'Eng');
});


test('MES and standard registers partition shared inventory without copying records', () => {
  const assets = [{ id: 'standard', code: 'AST-1', category: 'Laptop' }, { id: 'mes-pc', code: 'MESPC-1', category: 'MES PC' }, { id: 'mes-monitor', code: 'MESM-1', category: 'Monitor' }];
  for (const mes of [false, true]) {
    const app = harness({ assets });
    const tree = nodes(app.render('pages/AssetsPage', { mes }));
    const codes = tree.filter((node) => node.props.className === 'asset-code').map((node) => node.props.children[0]);
    assert.deepEqual(new Set(codes), new Set(mes ? ['MESPC-1', 'MESM-1'] : ['AST-1']));
    assert.equal(app.db.assets.length, 3);
  }
});


test('location view counts every asset by type and opens editable assets for only that location', () => {
  const app = harness(), opened = [];
  const props = { assets: [
    { id: 'pc1', code: 'MESPC-1', category: 'MES PC', location: 'Stack' },
    { id: 'pc2', code: 'MESPC-2', category: 'MES PC', location: ' Stack ' },
    { id: 'mon', code: 'MESM-1', category: 'MES Monitor', location: 'Stack' },
    { id: 'repair', code: 'MESPC-3', category: 'MES PC', status: 'Under repair', location: 'Stack' },
  ], onEditAsset: (id) => opened.push(id) };
  let tree = nodes(app.render('AssetLocationList', props));
  const headings = tree.filter((node) => node.props.className === 'asset-location-heading');
  assert.equal(headings.length, 2);
  const stack = headings.find((node) => nodes(node).some((child) => child.type === 'strong' && child.props.children[0] === 'Stack'));
  const text = (root) => nodes(root).flatMap((node) => node.props.children).filter((value) => typeof value === 'string' || typeof value === 'number');
  assert.ok(text(stack).includes(3));
  assert.ok(text(stack).includes(2));
  assert.ok(text(stack).includes('MES Monitor'));
  stack.props.onClick();
  tree = nodes(app.render('AssetLocationList', props));
  const codes = tree.filter((node) => node.props.className === 'asset-code').map((node) => node.props.children[0]);
  assert.deepEqual(codes, ['MESM-1', 'MESPC-1', 'MESPC-2']);
  tree.find((node) => node.type === 'tr' && node.props['data-ridx'] === 0).props.onClick({ target: { tagName: 'TD' } });
  assert.deepEqual(opened, ['mon']);
});

test('MES location tab retains register scope and the category filter', () => {
  const app = harness({ assets: [
    { id: 'one', code: 'MESPC-1', category: 'MES PC', location: 'Stack' },
    { id: 'two', code: 'MESM-1', category: 'MES Monitor', location: 'Storage' },
    { id: 'other', code: 'AST-1', category: 'Laptop', location: 'Other' },
  ] });
  const props = { mes: true };
  const render = () => nodes(app.render('pages/AssetsPage', props));
  const category = (tree) => tree.find((node) => node.props['aria-label'] === 'Filter by Category');
  const locations = (tree) => tree.filter((node) => node.props.className === 'asset-location-heading')
    .map((heading) => nodes(heading).find((node) => node.type === 'strong').props.children[0]);
  let tree = render();
  category(tree).props.onChange({ target: { value: 'category:mes pc' } });
  tree.find((node) => node.type === 'button' && node.props.children[0] === 'Location').props.onClick();
  tree = render();
  assert.deepEqual(locations(tree), ['Stack']);
  assert.equal(category(tree).props.value, 'category:mes pc');
  category(tree).props.onChange({ target: { value: '' } });
  assert.deepEqual(locations(render()), ['Stack', 'Storage']);
});


test('new asset numbers follow the selected category and preserve manually entered numbers', async () => {
  const app = harness({ assets: [
    { id: 'monitor', category: 'Monitor', code: 'SPE-6549' },
    { id: 'older-monitor', category: 'monitor ', code: 'SPE-1111' },
    { id: 'laptop', category: 'Laptop', code: 'SPE-0042A' },
    { id: 'other', category: 'Printer', code: 'spe-0043a' },
  ] });
  const render = () => nodes(app.render('AssetForm', { onClose() {} }));
  const field = (id) => render().find((node) => node.props.id === id);
  const change = (id, value) => field(id).props.onChange({ target: { value } });

  assert.equal(field('code').props.value, 'SPE-0044A');
  change('category', 'Monitor');
  assert.equal(field('code').props.value, 'SPE-6550');
  await render().find((node) => node.type === 'form').props.onSubmit({ preventDefault() {} });
  assert.equal(app.calls.find(([action]) => action === 'asset-add')[1].code, 'SPE-6550');
  change('category', 'Unnumbered');
  assert.match(field('code').props.value, /^AST-\d{4}-005$/);
  change('code', 'CUSTOM-1');
  change('category', 'Laptop');
  assert.equal(field('code').props.value, 'CUSTOM-1');
});

test('asset department supports typing, keyboard selection, clearing and saving directory choices', async () => {
  const app = harness({ departments: ['Operations', 'Engineering', 'Finance'], assets: [{ id: 'one', code: 'AST-1', category: 'Laptop', owner: 'person', status: 'Assigned', department: 'Legacy team' }] });
  const props = { assetId: 'one', onClose() {} };
  let tree = nodes(app.render('AssetForm', props));
  let input = tree.find((node) => node.props.id === 'department');
  assert.equal(input.props.role, 'combobox');
  assert.equal(input.props.value, 'Legacy team');
  input.props.onFocus();
  tree = nodes(app.render('AssetForm', props));
  const options = () => nodes(tree.find((node) => node.props.id === 'department-options')).filter((node) => node.props.role === 'option');
  assert.equal(options().length, 4);
  tree.find((node) => node.props.id === 'department').props.onChange({ target: { value: 'eng' } });
  tree = nodes(app.render('AssetForm', props));
  assert.equal(options().length, 1);
  assert.equal(options()[0].props.children[0], 'Engineering');
  tree.find((node) => node.props.id === 'department').props.onKeyDown({ key: 'ArrowDown', preventDefault() {} });
  tree = nodes(app.render('AssetForm', props));
  tree.find((node) => node.props.id === 'department').props.onKeyDown({ key: 'Enter', preventDefault() {} });
  tree = nodes(app.render('AssetForm', props));
  assert.equal(tree.find((node) => node.props.id === 'department').props.value, 'Engineering');
  await tree.find((node) => node.type === 'form').props.onSubmit({ preventDefault() {} });
  assert.equal(app.calls.find((call) => call[0] === 'asset-edit')[2].department, 'Engineering');
  tree.find((node) => node.props.id === 'department').props.onChange({ target: { value: '' } });
  tree = nodes(app.render('AssetForm', props));
  assert.equal(tree.find((node) => node.props.id === 'department').props.value, '');
});


test('pagination sorts the entire result before slicing, resets on size/filter changes and clamps on deletion', () => {
  const app = harness();
  const assets = Array.from({ length: 36 }, (_, index) => ({ id: String(index + 1), code: 'PC-' + (index + 1) })).reverse();
  let props = { assets, pageSize: 15, resetKey: 'all' };
  let tree = nodes(app.render('AssetTable', props));
  const codes = () => tree.filter((node) => node.props.className === 'asset-code').map((node) => node.props.children[0]);
  const next = () => tree.find((node) => node.type === 'button' && node.props.children[0] === 'Next');
  assert.equal(codes().length, 15); assert.equal(codes()[0], 'PC-1');
  next().props.onClick(); tree = nodes(app.render('AssetTable', props));
  assert.equal(codes()[0], 'PC-16');
  next().props.onClick(); tree = nodes(app.render('AssetTable', props));
  assert.equal(codes().length, 6); assert.equal(next().props.disabled, true);
  props = { ...props, assets: assets.slice(-5) }; tree = nodes(app.render('AssetTable', props));
  assert.equal(codes().length, 5); assert.equal(codes()[0], 'PC-1');
  props = { assets, pageSize: 20, resetKey: 'all' }; tree = nodes(app.render('AssetTable', props));
  assert.equal(codes().length, 20); assert.equal(codes()[0], 'PC-1');
  next().props.onClick(); tree = nodes(app.render('AssetTable', props));
  props = { ...props, resetKey: 'filtered' }; tree = nodes(app.render('AssetTable', props));
  assert.equal(codes()[0], 'PC-1');
  tree.find((node) => node.type === 'button' && node.props.title === 'Sort by Asset number descending').props.onClick();
  tree = nodes(app.render('AssetTable', props)); assert.equal(codes()[0], 'PC-36');
});

test('range selection by drag or Shift-click suppresses editing and uses the visible page', () => {
  const app = harness(), ranges = [], edits = [];
  const props = { assets: Array.from({ length: 20 }, (_, i) => ({ id: String(i), code: 'PC-' + i })), pageSize: 15,
    selectedIds: new Set(), onToggleSelect() {}, onRangeSelect: (...args) => ranges.push(args), onEditAsset: (id) => edits.push(id) };
  let tree = nodes(app.render('AssetTable', props));
  const body = () => tree.find((node) => node.type === 'tbody');
  const event = (index, shiftKey = false) => ({ button: 0, shiftKey, preventDefault() {}, target: { tagName: 'TD', closest: (selector) => selector === 'tr[data-ridx]' ? ({ dataset: { ridx: index } }) : null } });
  body().props.onMouseDown(event(1)); body().props.onMouseMove(event(4));
  tree = nodes(app.render('AssetTable', props)); body().props.onMouseUp(event(4));
  tree.find((node) => node.type === 'tr' && node.props['data-ridx'] === 4).props.onClick({ target: { tagName: 'TD' } });
  assert.deepEqual(ranges[0], [['1', '2', '3', '4'], true]); assert.equal(edits.length, 0);
  body().props.onMouseDown(event(6, true));
  assert.deepEqual(ranges[1], [['1', '2', '3', '4', '5', '6'], true]);
});

test('asset header filters share register state and can clear an empty result', () => {
  const app = harness({ assets: [
    { id: 'pc', code: 'PC-1', category: 'Laptop', status: 'Available' },
    { id: 'mon', code: 'MON-1', category: 'Monitor', status: 'Assigned' },
    { id: 'legacy', code: 'LEG-1', category: '', status: 'Available' },
  ] });
  const render = () => nodes(app.render('pages/AssetsPage', {}));
  const findControl = (tree, label) => tree.find((node) => node.type === 'select' && node.props['aria-label'] === label);
  const codes = (tree) => tree.filter((node) => node.props.className === 'asset-code').map((node) => node.props.children[0]);
  findControl(render(), 'Filter by Category').props.onChange({ target: { value: 'category:laptop' } });
  let tree = render();
  assert.deepEqual(codes(tree), ['PC-1']);
  assert.equal(findControl(tree, 'Filter by Category').props.value, 'category:laptop');
  const categoryHeader = tree.find((node) => node.type === 'th' && findControl(nodes(node), 'Filter by Category'));
  assert.equal(nodes(categoryHeader).find((node) => node.props.className === 'column-filter-caption').props.children[0], 'Laptop (1)');
  const sortButton = nodes(categoryHeader).find((node) => node.type === 'button');
  assert.equal(sortButton.props['aria-label'], 'Sort by Category ascending');
  assert.ok(!sortButton.props.children.includes('Category'));
  sortButton.props.onClick();
  assert.equal(findControl(render(), 'Filter by Category').props.value, 'category:laptop');
  assert.ok(!tree.some((node) => node.props.className === 'asset-category-menu'));
  findControl(tree, 'Filter by Status').props.onChange({ target: { value: 'Assigned' } });
  tree = render();
  assert.deepEqual(codes(tree), []);
  assert.equal(findControl(tree, 'Filter by Status').props.value, 'Assigned');
  const categoryChoice = tree.find((node) => node.type === 'label' && node.props.children.includes('Category'));
  nodes(categoryChoice).find((node) => node.props.type === 'checkbox').props.onChange({ target: { checked: false } });
  tree = render();
  const toolbar = tree.find((node) => node.props.className === 'asset-table-tools');
  findControl(nodes(toolbar), 'Filter by Category').props.onChange({ target: { value: 'category:' } });
  findControl(render(), 'Filter by Status').props.onChange({ target: { value: 'All statuses' } });
  assert.deepEqual(codes(render()), ['LEG-1']);
  findControl(render(), 'Filter by Category').props.onChange({ target: { value: '' } });
  assert.deepEqual(codes(render()), ['LEG-1', 'MON-1', 'PC-1']);
});

test('asset register column choices remove matching headers and cells', () => {
  const app = harness();
  const props = { assets: [{ id: 'asset', code: 'PC-1', serial: 'SN-123', location: 'Office' }] };
  const render = () => nodes(app.render('AssetRegisterTable', props));
  const serialChoice = (tree) => nodes(tree.find((node) => node.type === 'label' && node.props.children.includes('Serial number')))
    .find((node) => node.props.type === 'checkbox');
  let tree = render();
  assert.ok(tree.some((node) => node.type === 'td' && node.props.children.includes('SN-123')));
  tree.find((node) => node.props.title === 'Sort by Serial number ascending').props.onClick();
  serialChoice(render()).props.onChange({ target: { checked: false } });
  tree = render();
  assert.ok(!tree.some((node) => node.type === 'td' && node.props.children.includes('SN-123')));
  assert.ok(!tree.some((node) => node.type === 'button' && node.props.children.includes('Serial number')));
  const sorted = tree.find((node) => node.props['aria-sort'] === 'ascending');
  assert.ok(nodes(sorted).some((node) => node.type === 'button' && node.props.children.includes('Asset number')));
  assert.equal(tree.filter((node) => node.type === 'td').length, tree.filter((node) => node.type === 'th').length);
  serialChoice(tree).props.onChange({ target: { checked: true } });
  assert.ok(render().some((node) => node.type === 'td' && node.props.children.includes('SN-123')));
});

test('all three page headers default to 15 rows and report selections across pages', () => {
  for (const [component, mes] of [['pages/AssetsPage', false], ['pages/AssetsPage', true], ['pages/OverviewPage', false]]) {
    const assets = Array.from({ length: 34 }, (_, i) => ({ id: String(i), code: (mes ? 'MESPC-' : 'AST-') + i, category: mes ? 'MES PC' : 'Laptop', status: 'Available', updated: '2026-11-13' }));
    const app = harness({ assets }); const props = { mes };
    let tree = nodes(app.render(component, props));
    assert.equal(tree.find((node) => node.props['aria-label'] === 'Rows per page').props.value, 15);
    if (component === 'pages/AssetsPage') {
      const headers = tree.filter((node) => node.type === 'th').map((node) =>
        nodes(node).find((child) => child.props.className === 'column-filter-caption' || child.type === 'button')?.props.children[0]
      ).filter(Boolean);
      assert.deepEqual(headers, ['Asset number', 'Serial number', 'Category', 'Status', 'Current holder', 'Department', 'Location']);
    }
    assert.equal(tree.filter((node) => node.props.className === 'asset-code').length, 15);
    tree.find((node) => node.props.title === 'Select all rows on this page').props.onChange();
    tree = nodes(app.render(component, props));
    assert.ok(nodes(tree.find((node) => node.props.className === 'selection-count')).some((node) => node.type === 'strong' && node.props.children[0] === 15));
    tree.find((node) => node.type === 'button' && node.props.children[0] === 'Next').props.onClick();
    tree = nodes(app.render(component, props));
    tree.find((node) => node.props.title === 'Select all rows on this page').props.onChange();
    tree = nodes(app.render(component, props));
    assert.ok(nodes(tree.find((node) => node.props.className === 'selection-count')).some((node) => node.type === 'strong' && node.props.children[0] === 30));
    tree.find((node) => node.props['aria-label'] === 'Rows per page').props.onChange({ target: { value: '30' } });
    tree = nodes(app.render(component, props));
    assert.equal(tree.filter((node) => node.props.className === 'asset-code').length, 30);
  }
});


test('checkbox-to-checkbox drag selects or clears the visible range without a trailing toggle', () => {
  for (const clearing of [false, true]) {
    const app = harness(), ranges = [], toggles = [], edits = [];
    const props = { assets: Array.from({ length: 25 }, (_, i) => ({ id: String(i), code: 'PC-' + i })), pageSize: 15,
      selectedIds: new Set(clearing ? ['16', '17', '18', '19'] : []), onToggleSelect: (id) => toggles.push(id),
      onRangeSelect: (...args) => ranges.push(args), onEditAsset: (id) => edits.push(id) };
    let tree = nodes(app.render('AssetTable', props));
    tree.find((node) => node.type === 'button' && node.props.children[0] === 'Next').props.onClick();
    tree = nodes(app.render('AssetTable', props));
    const body = () => tree.find((node) => node.type === 'tbody');
    const checkbox = (index) => tree.filter((node) => node.props['data-row-selection'])[index];
    const event = (index) => ({ button: 0, preventDefault() {}, stopPropagation() {}, target: { tagName: 'INPUT',
      closest: (selector) => selector === 'tr[data-ridx]' ? { dataset: { ridx: index } } : selector.includes('input') ? {} : null } });
    body().props.onMouseDown(event(1));
    body().props.onMouseMove(event(4));
    tree = nodes(app.render('AssetTable', props)); body().props.onMouseUp(event(4));
    checkbox(4).props.onClick(event(4)); checkbox(4).props.onChange({ nativeEvent: {} });
    assert.deepEqual(ranges, [[['16', '17', '18', '19'], !clearing]]);
    assert.deepEqual(toggles, []); assert.deepEqual(edits, []);
    // A subsequent ordinary click starts a fresh gesture and still toggles exactly once.
    body().props.onMouseDown(event(0)); body().props.onMouseUp(event(0));
    checkbox(0).props.onClick(event(0)); checkbox(0).props.onChange({ nativeEvent: {} });
    assert.deepEqual(toggles, ['15']);
    // Space activation also remains usable after a drag.
    checkbox(0).props.onKeyDown({ key: ' ' }); checkbox(0).props.onChange({ nativeEvent: {} });
    assert.deepEqual(toggles, ['15', '15']);
  }
});


test('Directory departments include assignment-only history and mark it in use', () => {
  const app = harness({ departments: ['Finance'], loans: [{ id: 'old', department: ' Historical Team ', returnDate: '2026-11-01' }] });
  const tree = nodes(app.render('pages/DirectoryPage', {}));
  const row = tree.find((node) => node.type === 'li' && nodes(node).some((child) => child.type === 'span' && child.props.children[0] === 'Historical Team'));
  assert.ok(row);
  assert.ok(nodes(row).some((node) => node.props.className === 'directory-edit-state locked'));
  assert.ok(nodes(row).some((node) => node.type === 'small' && node.props.children[0] === 1));
});


test('contractor forms enable due dates and the table retains the distinct borrower type', () => {
  const loan = { id: 'contract', knoxId: 'contractor', assigneeType: 'Contractor', startDate: '2026-11-01', endDate: '2026-12-01', equipment: {} };
  const app = harness({ loans: [loan] });
  let tree = nodes(app.render('EditLoanForm', { loanId: 'contract', onClose() {} }));
  assert.ok(tree.some((node) => node.type === 'option' && node.props.value === 'Contractor'));
  assert.equal(tree.find((node) => node.props.id === 'endDate').props.disabled, false);
  const table = harness();
  tree = nodes(table.render('LoanTable', { loans: [loan], assets: [], scheduled: true }));
  assert.ok(tree.some((node) => node.type === 'td' && node.props.children[0] === 'Contractor'));
});


test('Overview immediately displays linked borrower type change, editor and saved time', () => {
  const actor = JSON.stringify({ name: 'Ian Stolz', username: 'ian.stolz', knoxId: 'ian.stolz' });
  const app = harness({ assets: [{ id: 'pc', code: 'PC-1', status: 'On loan', owner: 'recipient', category: 'Laptop', changedAt: '2026-11-01T10:00:00Z' }],
    loans: [{ id: 'loan', assetCode: 'PC-1', knoxId: 'recipient', assigneeType: 'Contractor', changedAt: '2026-11-13T15:24:36Z', changedBy: actor,
      latestChange: JSON.stringify({ kind: 'updated', changes: [{ field: 'assignee_type', previous: 'Business traveler', next: 'Contractor' }] }) }] });
  const tree = nodes(app.render('pages/OverviewPage', {}));
  assert.ok(tree.some((node) => node.type === 'td' && node.props.children.some((text) => typeof text === 'string' && text.includes('Borrower type: Business traveler → Contractor'))));
  assert.ok(tree.some((node) => node.type === 'td' && node.props.children[0] === 'Ian Stolz (ian.stolz)'));
  assert.ok(tree.some((node) => node.props.className === 'asset-change-time' && node.props.children[0].endsWith(':36')));
});


test('Overview places date-only records last without displaying an invented date and renders location counts', () => {
  const app = harness({ assets: [
    { id: 'old', code: 'PC-OLD', category: 'Laptop', status: 'Assigned', owner: 'employee', updated: '2026-11-16', location: 'Stack' },
    { id: 'dated', code: 'PC-DATED', category: 'Laptop', changedAt: '2026-01-01T10:00:00Z', location: 'IT Office', status: 'Available' },
  ] });
  const tree = nodes(app.render('pages/OverviewPage', {}));
  assert.deepEqual(tree.filter((node) => node.props.className === 'asset-code').map((node) => node.props.children[0]), ['PC-DATED', 'PC-OLD']);
  const times = tree.filter((node) => node.props.className === 'asset-change-time').map((node) => node.props.children[0]);
  assert.equal(times[1], 'Time not recorded'); assert.ok(!times.some((time) => time.includes('2026-11-16')));
  const diagram = tree.find((node) => node.type === 'svg' && node.props.className === 'location-distribution-chart' && node.props['aria-label'].startsWith('Asset locations:'));
  assert.ok(diagram); assert.match(diagram.props['aria-label'], /Stack, 1/); assert.match(diagram.props['aria-label'], /IT Office, 1/);
});

test('Overview Asset mix opens laptop variants and resets the inventory page', () => {
  const app = harness({ assets: [
    { id: 'laptop', code: 'PC-1', category: 'Laptop', location: 'Office' },
    { id: 'variant', code: 'PC-2', category: 'Laptop (Vendor A)', location: 'Office' },
    ...Array.from({ length: 15 }, (_, index) => ({ id: `monitor-${index}`, code: `MON-${index}`, category: 'Monitor', location: 'Storage' })),
  ] });
  const render = () => nodes(app.render('pages/OverviewPage', {}));
  let tree = render();
  tree.find((node) => node.props['aria-label'] === 'Last page').props.onClick();
  tree = render();
  assert.equal(tree.filter((node) => node.props.className === 'asset-code').length, 2);
  tree.find((node) => node.type === 'button' && node.props['aria-label']?.startsWith('Laptop:')).props.onClick();
  tree = render();
  assert.deepEqual(tree.filter((node) => node.props.className === 'asset-code').map((node) => node.props.children[0]), ['PC-1', 'PC-2']);
  assert.ok(tree.some((node) => node.type === 'h3' && node.props.children.includes('Laptop assets')));
  tree.find((node) => node.type === 'button' && node.props['aria-label']?.startsWith('Storage:')).props.onClick();
  tree = render();
  assert.equal(tree.filter((node) => node.props.className === 'asset-code' && node.props.children[0].startsWith('MON-')).length, 15);
});

test('compact navigation closes on Escape, a page choice, and opening patch notes', () => {
  const app = harness();
  let opened = false;
  const render = () => nodes(app.render('Sidebar', { onOpenPatchHistory: () => { opened = true; } }));
  const toggle = () => render().find((node) => node.props.className === 'workspace-menu-toggle');
  const current = render().find((node) => node.props['aria-current'] === 'page');
  assert.equal(current.props.to, '/assets');
  assert.equal(toggle().props['aria-controls'], render().find((node) => node.type === 'nav').props.id);
  assert.equal(toggle().props['aria-expanded'], false);
  for (const close of [
    () => render().find((node) => node.type === 'aside').props.onKeyDown({ key: 'Escape' }),
    () => render().find((node) => node.props.to === '/loans').props.onClick(),
    () => render().find((node) => node.props.className === 'sidebar-footer').props.onClick(),
  ]) {
    toggle().props.onClick();
    assert.equal(toggle().props['aria-expanded'], true);
    close();
    assert.equal(toggle().props['aria-expanded'], false);
  }
  assert.ok(opened);
});

test('Ready follows Scheduled and lists only pending ready pickups regardless of location', () => {
  const app = harness({ assets: [
    { id: 'a', category: 'Laptop', location: 'IT Cabinet', code: 'L-1' },
    { id: 'b', category: 'Laptop', location: 'IT Office', code: 'L-2' },
  ], loans: [
    { id: 'one', knoxId: 'alex', readyForPickup: true, assetCode: 'L-2' },
    { id: 'two', knoxId: 'pat', readyForPickup: true },
    { id: 'three', knoxId: 'waiting', readyForPickup: false, assetCode: 'L-1' },
    { id: 'four', knoxId: 'taken', readyForPickup: true, pickupDate: '2026-12-01' },
    { id: 'five', knoxId: 'done', readyForPickup: true, returnDate: '2026-12-02' },
  ] }, { search: 'tab=ready' });
  const render = () => nodes(app.render('pages/LoansPage', {}));
  const tree = render();
  const picker = tree.find((node) => node.type === 'select' && node.props['aria-label'] === 'Assignment records');
  assert.equal(nodes(picker).filter((node) => node.type === 'option')[1].props.children.join(''), 'Ready (2)');
  const tabs = nodes(tree.find((node) => node.type === 'nav')).filter((node) => node.type === 'button');
  assert.ok(tabs[0].props.children.includes('Scheduled'));
  assert.ok(tabs[1].props.children.includes('Ready'));
  assert.deepEqual(tree.filter((node) => node.props.className === 'knox-id-text').map((node) => node.props.children[0]).sort(), ['alex', 'pat']);
  assert.equal(tree.filter((node) => node.props.title === 'Record pickup').length, 2);
  assert.ok(tree.some((node) => node.props.role === 'switch' && node.props['aria-checked']));
  assert.ok(tree.some((node) => node.type === 'strong' && node.props.children.includes('L-2')));
  assert.ok(!tree.some((node) => node.type === 'strong' && node.props.children.includes('L-1')));
});

test('assignment view picker and tabs share filters, counts and the active view', () => {
  const app = harness({ loans: [{ id: 'one', knoxId: 'alex' }, { id: 'two', knoxId: 'pat' }] });
  const render = () => nodes(app.render('pages/LoansPage', {}));
  const picker = () => render().find((node) => node.type === 'select' && node.props['aria-label'] === 'Assignment records');
  const tabs = () => nodes(render().find((node) => node.props['aria-label'] === 'Assignment records' && node.type === 'nav'))
    .filter((node) => node.type === 'button');
  const options = () => nodes(picker()).filter((node) => node.type === 'option');
  assert.equal(picker().props.value, 'scheduled');
  assert.equal(options().length, tabs().length);
  picker().props.onChange({ target: { value: 'all' } });
  assert.ok(tabs().find((node) => node.props.children.includes('All records')).props['aria-pressed']);
  render().find((node) => node.props.id === 'loan-search-input').props.onChange({ target: { value: 'alex' } });
  assert.equal(options().find((node) => node.props.value === 'all').props.children.join(''), 'All records (1)');
  tabs().find((node) => node.props.children.includes('Scheduled')).props.onClick();
  assert.equal(picker().props.value, 'scheduled');
});

test('Assignments & Pickups lets operators change the number of rows from any page', () => {
  const loans = Array.from({ length: 38 }, (_, index) => ({ id: `loan-${index}`, knoxId: `person-${index}` }));
  const app = harness({ loans });
  const render = () => nodes(app.render('pages/LoansPage', {}));
  const rowNames = (tree) => tree.filter((node) => node.props.className === 'knox-id-text')
    .map((node) => node.props.children[0]);
  let tree = render();
  assert.equal(rowNames(tree).length, 15);
  tree.find((node) => node.type === 'button' && node.props.children[0] === 'Next').props.onClick();
  tree = render();
  assert.equal(rowNames(tree)[0], 'person-15');

  const size = tree.find((node) => node.props['aria-label'] === 'Rows per page');
  assert.deepEqual(nodes(size).filter((node) => node.type === 'option').map((node) => node.props.value), [10, 15, 20, 30]);
  size.props.onChange({ target: { value: '20' } });
  assert.equal(rowNames(render()).length, 20);
  assert.equal(rowNames(render())[0], 'person-0');
});

test('assignment table sorts the full result before paging and resets the page when the sort changes', () => {
  const loans = [{ id: 'late', knoxId: 'late', startDate: '2026-12-01' }, { id: 'unknown', knoxId: 'unknown' }, { id: 'early', knoxId: 'early', startDate: '2026-01-01' }];
  const app = harness(); const props = { loans, assets: [], scheduled: true, pageSize: 2, initialSort: { key: 'startDate', dir: 'asc' } };
  let tree = nodes(app.render('LoanTable', props));
  const names = () => tree.filter((node) => node.props.className === 'knox-id-text' && ['early', 'late', 'unknown'].includes(node.props.children[0])).map((node) => node.props.children[0]);
  assert.deepEqual(names(), ['early', 'late']);
  assert.ok(tree.some((node) => node.type === 'th' && node.props['aria-sort'] === 'ascending' && nodes(node).some((child) => child.props.children?.includes('Start date'))));
  assert.equal(tree.filter((node) => node.props.className === 'sort-indicator').length, 1);
  tree.find((node) => node.type === 'button' && node.props.children[0] === 'Next').props.onClick();
  tree = nodes(app.render('LoanTable', props));
  assert.deepEqual(names(), ['unknown']);
  tree.find((node) => node.type === 'button' && node.props.title === 'Sort by Start date (descending)').props.onClick();
  tree = nodes(app.render('LoanTable', props));
  assert.deepEqual(names(), ['late', 'early']);
  tree.find((node) => node.type === 'button' && node.props.title === 'Reset sorting').props.onClick();
  tree = nodes(app.render('LoanTable', props));
  assert.deepEqual(names(), ['early', 'late']);
});


test('shared distribution diagrams react to segment hover and legend focus with counts and percentages', () => {
  for (const component of ['DistributionChart', 'LocationDistribution']) {
    const app = harness(); const props = { items: [{ label: 'Laptop', count: 3 }, { label: 'Monitor', count: 1 }] };
    let tree = nodes(app.render(component, props));
    let segment = tree.find((node) => node.type === 'path' && node.props['aria-label'].startsWith('Laptop:'));
    segment.props.onMouseEnter(); tree = nodes(app.render(component, props));
    const active = tree.find((node) => node.type === 'path' && node.props['aria-label'].startsWith('Laptop:'));
    const other = tree.find((node) => node.type === 'path' && node.props['aria-label'].startsWith('Monitor:'));
    assert.equal(active.props.strokeWidth, 17); assert.equal(other.props.opacity, 0.35);
    assert.ok(nodes(tree.find((node) => node.props.role === 'status')).some((node) => node.type === 'span' && node.props.children.includes('75.0')));
    active.props.onMouseLeave(); tree = nodes(app.render(component, props));
    const legend = tree.find((node) => node.type === 'button' && node.props['aria-label'].startsWith('Monitor:'));
    legend.props.onFocus(); tree = nodes(app.render(component, props));
    assert.equal(tree.find((node) => node.type === 'path' && node.props['aria-label'].startsWith('Monitor:')).props.strokeWidth, 17);
    tree.find((node) => node.type === 'button' && node.props['aria-label'].startsWith('Monitor:')).props.onBlur();
    tree = nodes(app.render(component, props));
    assert.ok(tree.filter((node) => node.type === 'path').every((node) => node.props.opacity === 1));
  }
});

test('IT custody asset form preserves a changed storage location in the saved payload', async () => {
  for (const status of ['Available', 'Damaged', 'Retired']) {
    const app = harness({ assets: [{ id: 'pc', code: 'PC-1', owner: 'IT Department', status, location: 'IT Office', category: 'Laptop' }], locations: ['IT Office', 'IT Storage room'] });
    const props = { assetId: 'pc', onClose() {} };
    let tree = nodes(app.render('AssetForm', props));
    tree.find((node) => node.props.id === 'location').props.onChange({ target: { value: 'IT Storage room' } });
    tree = nodes(app.render('AssetForm', props));
    await tree.find((node) => node.type === 'form').props.onSubmit({ preventDefault() {} });
    const saved = app.calls.find((call) => call[0] === 'asset-edit')[2];
    assert.equal(saved.location, 'IT Storage room'); assert.equal(saved.owner, 'IT Department'); assert.equal(saved.status, status);
  }
});
