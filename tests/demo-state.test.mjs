import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile, unlink } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { compileModule } from 'svelte/compiler';
import { formatDate, formatMoney, formatWeight } from '../src/lib/utils/format.js';
import { filterAttendanceHistory, historyRangeError, isDateKey, shiftDate } from '../src/lib/utils/attendance.js';
import { monthDays, monthWeeks, shiftMonth, dateInMonth, attendanceCounts } from '../src/lib/utils/attendance-calendar.js';
import { employeeReportRange, employeeAttendanceRows, employeeWorkSummary, employeeReportLedger } from '../src/lib/utils/attendance-report.js';
import { employeeTransactions, transactionSummary, partySelectOptions, validateAadhar, maskAadhar, formatAadhar } from '../src/lib/utils/people.js';
import { saleBalance, saleTotalPaise, toHundredths, filterSales, summarizeSales } from '../src/lib/utils/sales.js';
import { driverPaySummary, tripCostPaise, filterTrips, employeeTrips, tripCrew, tripLocations, summarizeTripExpenses } from '../src/lib/utils/fleet.js';
import { purchaseBalance, filterPurchases, summarizePurchases, contactPayables } from '../src/lib/utils/purchases.js';
import { reportCases } from './report-cases.mjs';
import './balance-register-cases.mjs';
import { appearanceCases } from './appearance-cases.mjs';

// Exercise the actual compiled Svelte client state, without requiring a DOM.
const generatedDirectory = resolve('.svelte-kit/ui-tests');
const generatedFile = resolve(generatedDirectory, 'farm-demo.mjs');
const source = (await readFile('src/lib/stores/farm-demo.svelte.js', 'utf8'))
  .replace(/\$lib\/([^'"]+)/g, (_, relative) => pathToFileURL(resolve('src/lib', relative)).href);
const compiled = compileModule(source, { filename: 'farm-demo.svelte.js', generate: 'client' });
await mkdir(generatedDirectory, { recursive: true });
await writeFile(generatedFile, compiled.js.code);
const { FarmDemo } = await import(pathToFileURL(generatedFile).href);
after(() => unlink(generatedFile));
reportCases(FarmDemo);
await appearanceCases();

test('employee work periods use inclusive last-seven-day and full current-month date ranges', () => {
  assert.deepEqual(employeeReportRange('week', '2027-01-03'), { from: '2026-12-28', to: '2027-01-03', error: '' });
  assert.deepEqual(employeeReportRange('month', '2024-02-12'), { from: '2024-02-01', to: '2024-02-29', error: '' });
  assert.deepEqual(employeeReportRange('month', '2026-11-27'), { from: '2026-11-01', to: '2026-11-30', error: '' });
  assert.deepEqual(employeeReportRange('range', '', '2026-11-27', '2026-11-27'), { from: '2026-11-27', to: '2026-11-27', error: '' });
  assert.ok(employeeReportRange('range', '', '', '2026-11-27').error);
  assert.ok(employeeReportRange('range', '', '2026-11-28', '2026-11-27').error);
  assert.ok(employeeReportRange('range', '', '2026-02-30', '2026-03-01').error);
  assert.ok(employeeReportRange('week', '').error);
});

test('employee report uses stable employee IDs, includes range endpoints and retains complete work notes', () => {
  const demo = new FarmDemo(); demo.initializeAttendance('2026-11-27');
  const duplicateName = demo.saveEmployee({ name: demo.employees[0].name }).record;
  demo.saveAttendance({ date: '2026-11-26', employeeId: duplicateName.id, taskId: 'task-farming', notes: 'Another employee’s work.' });
  const fullNotes = 'Prepared feed and cleaned the pens.\n' + 'Detailed work note. '.repeat(20);
  const original = demo.attendance.find(record => record.id === 'attendance-01');
  assert.equal(demo.saveAttendance({ ...original, notes: fullNotes }).ok, true);
  const options = { records: demo.attendance, employees: demo.employees, tasks: demo.masters.tasks, employeeId: 'employee-01', from: '2026-11-26', to: '2026-11-27' };
  const rows = employeeAttendanceRows(options);
  assert.equal(rows.length, 2);
  assert.deepEqual(rows.map(row => row.date), ['2026-11-27', '2026-11-26']);
  assert.ok(rows.every(row => row.employeeId === 'employee-01'));
  assert.equal(rows[0].notes, fullNotes.trim());
  assert.deepEqual(employeeWorkSummary(rows), { daysPresent: 2, daysWithNotes: 2, taskTypes: 1 });
  assert.equal(employeeAttendanceRows({ ...options, employeeId: duplicateName.id }).length, 1);
  assert.equal(employeeAttendanceRows({ ...options, employeeId: '' }).length, 0);
  assert.equal(employeeAttendanceRows({ ...options, from: '' }).length, 0);
  assert.equal(employeeAttendanceRows({ ...options, from: '2026-11-28' }).length, 0);
});

test('employee report summaries distinguish missing notes and recompute after edits and removals', () => {
  const demo = new FarmDemo(); demo.initializeAttendance('2026-11-27');
  const options = { records: demo.attendance, employees: demo.employees, tasks: demo.masters.tasks, employeeId: 'employee-03', from: '2026-11-01', to: '2026-11-30' };
  const report = () => employeeAttendanceRows(options);
  assert.deepEqual(employeeWorkSummary(report()), { daysPresent: 1, daysWithNotes: 0, taskTypes: 1 });
  const original = demo.attendance.find(record => record.id === 'attendance-03');
  demo.saveAttendance({ ...original, notes: 'Repaired the gate.' });
  demo.saveEmployee({ id: 'employee-03', name: 'Updated employee name' });
  demo.saveMaster('tasks', { id: 'task-welding', name: 'Gate repairs' });
  assert.equal(report()[0].employeeName, 'EH.Updated employee name');
  assert.equal(report()[0].taskName, 'Gate repairs');
  assert.equal(employeeWorkSummary(report()).daysWithNotes, 1);
  demo.removeAttendance(original.id);
  assert.deepEqual(employeeWorkSummary(report()), { daysPresent: 0, daysWithNotes: 0, taskTypes: 0 });
});

test('attendance calendar shows every day exactly once in Monday-first whole-month weeks', () => {
  const november = monthWeeks('2026-11');
  assert.equal(november.length, 6);
  assert.deepEqual(november[0], ['', '', '', '', '', '', '2026-11-01']);
  assert.deepEqual(november[5], ['2026-11-30', '', '', '', '', '', '']);
  assert.deepEqual(november.flat().filter(Boolean), monthDays('2026-11'));
  assert.equal(new Set(november.flat().filter(Boolean)).size, 30);
  assert.equal(monthWeeks('2021-02').length, 4);
  assert.equal(monthDays('2024-02').at(-1), '2024-02-29');
  assert.equal(monthDays('2026-02').at(-1), '2026-02-28');
  for (const invalid of ['', 'bad', '2026-00', '2026-13', '2026-2', '0000-01']) assert.deepEqual(monthWeeks(invalid), []);
});

test('calendar month navigation preserves the selected day and clamps month/year boundaries safely', () => {
  assert.equal(shiftMonth('2026-12', 1), '2027-01');
  assert.equal(shiftMonth('2026-01', -1), '2025-12');
  assert.equal(dateInMonth('2026-02', '2026-01-31'), '2026-02-28');
  assert.equal(dateInMonth('2024-02', '2024-03-31'), '2024-02-29');
  assert.equal(dateInMonth('2026-04', '2026-03-18'), '2026-04-18');
  assert.equal(dateInMonth('2026-04', ''), '2026-04-01');
  assert.equal(dateInMonth('', '2026-03-18'), '');
  assert.equal(shiftMonth('0001-01', -1), '');
  assert.equal(shiftMonth('9999-12', 1), '');
});

test('calendar counts and selected-date history reuse attendance records and update after check-in/removal', () => {
  const demo = new FarmDemo(); const selectedDate = '2026-11-27';
  demo.initializeAttendance(selectedDate);
  const selected = () => filterAttendanceHistory({ records: demo.attendance, employees: demo.employees, tasks: demo.masters.tasks, from: selectedDate, to: selectedDate });
  assert.equal(attendanceCounts(demo.attendance).get(selectedDate), 3);
  assert.equal(attendanceCounts(demo.attendance).get('2026-11-25'), 2);
  assert.equal(attendanceCounts(demo.attendance).get('2026-11-24') ?? 0, 0);
  assert.equal(selected().length, 3);
  assert.ok(selected().every(record => record.date === selectedDate && record.employeeName && record.taskName));
  const saved = demo.saveAttendance({ date: selectedDate, employeeId: 'employee-04', taskId: 'task-farming', notes: 'Prepared feed.' });
  assert.equal(saved.ok, true);
  assert.equal(attendanceCounts(demo.attendance).get(selectedDate), 4);
  assert.equal(selected().length, 4);
  assert.equal(attendanceCounts([...demo.attendance, saved.record]).get(selectedDate), 4);
  assert.equal(demo.removeAttendance(saved.record.id).ok, true);
  assert.equal(attendanceCounts(demo.attendance).get(selectedDate), 3);
  assert.equal(selected().length, 3);
});

test('each preview owns independent master records and demo login state', () => {
  const first = new FarmDemo();
  const second = new FarmDemo();
  first.demoSignedIn = true;
  first.saveMaster('tasks', { id: 'task-farming', name: 'Farm maintenance' });
  assert.equal(second.demoSignedIn, false);
  assert.equal(second.masters.tasks[0].name, 'Farming');
  assert.equal(first.masters.tasks[0].name, 'Farm maintenance');
});

test('Admin employee creation supplies unique codes and immediately supports attendance check-in and history', () => {
  const demo = new FarmDemo(); const other = new FarmDemo();
  demo.initializeAttendance('2026-11-27');
  const saved = demo.saveEmployee({ name: '  New   team member  ' });
  assert.equal(saved.ok, true);
  assert.equal(saved.record.name, 'New team member');
  assert.equal(saved.record.code, 'EMP-010');
  assert.equal(saved.record.active, true);
  assert.equal(other.employees.length, 9);
  const second = demo.saveEmployee({ name: 'New team member' });
  assert.equal(second.ok, true);
  assert.equal(second.record.code, 'EMP-011');
  assert.notEqual(second.record.id, saved.record.id);
  const checked = demo.saveAttendance({ date: '2026-11-27', employeeId: saved.record.id, taskId: 'task-farming', notes: 'Prepared feed.' });
  assert.equal(checked.ok, true);
  assert.equal(attendanceCounts(demo.attendance).get('2026-11-27'), 4);
  const edited = demo.saveEmployee({ id: saved.record.id, name: 'Updated team member' });
  assert.equal(edited.ok, true);
  assert.equal(edited.record.code, 'EMP-010');
  assert.equal(edited.record.id, saved.record.id);
  const history = filterAttendanceHistory({ records: demo.attendance, employees: demo.employees, tasks: demo.masters.tasks, query: 'Updated team member' });
  assert.equal(history.length, 1);
  assert.equal(history[0].id, checked.record.id);
  assert.equal(history[0].employeeCode, 'EMP-010');
});

test('invalid employee additions and edits leave the shared roster unchanged', () => {
  const demo = new FarmDemo(); const before = JSON.stringify(demo.employees);
  for (const name of ['', '  ', null, 'x'.repeat(81)]) assert.ok(demo.saveEmployee({ name }).errors.name);
  assert.ok(demo.saveEmployee({ id: 'missing-employee', name: 'Missing staff member' }).errors.record);
  assert.equal(JSON.stringify(demo.employees), before);
});

test('adding, editing and deactivating a reference preserves its ID and active totals', () => {
  const demo = new FarmDemo();
  const countActive = () => demo.masters.tasks.filter(task => task.active).length;
  const before = countActive();
  demo.saveMaster('tasks', { name: 'Electrical maintenance', description: 'Repair work' });
  const added = demo.masters.tasks.find(task => task.name === 'Electrical maintenance');
  assert.ok(added.id);
  assert.equal(countActive(), before + 1);
  demo.toggleMaster('tasks', added.id);
  assert.equal(countActive(), before);
  demo.saveMaster('tasks', { id: added.id, name: 'Electrical work', description: 'Updated' });
  assert.equal(demo.masters.tasks.filter(task => task.id === added.id).length, 1);
  assert.equal(added.name, 'Electrical work');
  assert.equal(added.active, false);
  demo.toggleMaster('tasks', added.id);
  assert.equal(countActive(), before + 1);
});

test('driver assignments follow stable person IDs across reassignment and vehicle status changes', () => {
  const demo = new FarmDemo();
  const driver = demo.saveEmployee({ name: 'Fictional test driver', details: 'Demo' }).record;
  const vehicle = demo.masters.vehicles.find(record => !record.driverId);
  demo.saveMaster('vehicles', { ...vehicle, driverId: driver.id });
  assert.equal(demo.assignedVehicles(driver.id).length, 1);
  demo.saveEmployee({ id: driver.id, name: 'Renamed demo driver' });
  assert.equal(vehicle.driverId, driver.id);
  demo.saveMaster('vehicles', { ...vehicle, driverId: 'driver-arun' });
  assert.equal(demo.assignedVehicles(driver.id).length, 0);
  assert.equal(demo.assignedVehicles('driver-arun').length, 2);
  demo.toggleMaster('vehicles', vehicle.id);
  assert.equal(demo.assignedVehicles('driver-arun').length, 1);
  assert.equal(vehicle.driverId, 'driver-arun');
});

test('display defaults use INR, kilograms and DD/MM/YYYY, with configurable formats', () => {
  assert.match(formatMoney(1250), /₹.*1,250/);
  assert.equal(formatMoney(1250, { locale: 'en-US', currency: 'USD' }), '$1,250.00');
  assert.equal(formatWeight(125), '125 kg');
  assert.equal(formatDate('2026-11-26'), '26/11/2026');
  assert.equal(formatDate('invalid'), '—');
});

test('attendance seeds once per preview, independently, using the requested local date', () => {
  const demo = new FarmDemo();
  const other = new FarmDemo();
  demo.initializeAttendance('2026-11-26');
  assert.equal(demo.attendance.filter(record => record.date === '2026-11-26').length, 3);
  assert.equal(other.attendance.length, 0);
  const count = demo.attendance.length;
  demo.initializeAttendance('2026-11-27');
  assert.equal(demo.attendance.length, count);
  assert.equal(demo.attendance.filter(record => record.date === '2026-11-27').length, 0);
});

test('check-in requires a real employee, a calendar date and an active primary task', () => {
  const demo = new FarmDemo();
  const attempt = { date: '2026-02-30', employeeId: '', taskId: '', notes: '' };
  const invalid = demo.saveAttendance(attempt);
  assert.equal(invalid.ok, false);
  assert.ok(invalid.errors.date && invalid.errors.employeeId && invalid.errors.taskId);
  assert.equal(demo.attendance.length, 0);
  demo.toggleMaster('tasks', 'task-farming');
  const inactiveTask = demo.saveAttendance({ ...attempt, date: '2026-11-26', employeeId: 'employee-01', taskId: 'task-farming' });
  assert.ok(inactiveTask.errors.taskId);
  demo.saveMaster('tasks', { name: 'Feed preparation', description: 'Demo task' });
  const task = demo.masters.tasks.find(item => item.name === 'Feed preparation');
  const saved = demo.saveAttendance({ date: '2026-11-26', employeeId: 'employee-01', taskId: task.id, notes: ' Prepared feed. ' });
  assert.equal(saved.ok, true);
  assert.equal(saved.record.notes, 'Prepared feed.');
  assert.equal(saved.record.taskId, task.id);
});

test('duplicate check-ins cannot overwrite work notes; editing preserves identity and totals', () => {
  const demo = new FarmDemo();
  demo.initializeAttendance('2026-11-26');
  const original = demo.attendance[0];
  const count = demo.attendance.length;
  const duplicate = demo.saveAttendance({ date: original.date, employeeId: original.employeeId, taskId: 'task-plumbing', notes: 'Should not overwrite' });
  assert.equal(duplicate.ok, false);
  assert.ok(duplicate.errors.employeeId);
  assert.notEqual(original.notes, 'Should not overwrite');
  const changed = demo.saveAttendance({ ...original, taskId: 'task-plumbing', notes: 'Repaired a water fitting.' });
  assert.equal(changed.ok, true);
  assert.equal(original.notes, 'Repaired a water fitting.');
  assert.equal(original.taskId, 'task-plumbing');
  assert.equal(demo.attendance.length, count);
  const move = demo.saveAttendance({ ...original, date: '2026-11-20' });
  assert.equal(move.ok, false);
  assert.ok(move.errors.record);
  assert.equal(original.date, '2026-11-26');
});

test('historical notes remain editable after task deactivation, and removals permit a fresh check-in', () => {
  const demo = new FarmDemo();
  demo.initializeAttendance('2026-11-26');
  const original = demo.attendance[0];
  demo.toggleMaster('tasks', original.taskId);
  assert.equal(demo.saveAttendance({ ...original, notes: 'Additional work completed.' }).ok, true);
  assert.equal(demo.saveAttendance({ ...original, notes: 'x'.repeat(501) }).ok, false);
  const employeeId = original.employeeId;
  const date = original.date;
  assert.equal(demo.removeAttendance(original.id).ok, true);
  assert.equal(demo.removeAttendance(original.id).ok, false);
  assert.equal(demo.saveAttendance({ date, employeeId, taskId: 'task-welding', notes: '' }).ok, true);
  assert.equal(demo.attendance.filter(record => record.date === date && record.employeeId === employeeId).length, 1);
});

test('history filters combine inclusive dates, task IDs and employee or activity search', () => {
  const demo = new FarmDemo();
  demo.initializeAttendance('2026-11-26');
  const options = { records: demo.attendance, employees: demo.employees, tasks: demo.masters.tasks };
  const day = filterAttendanceHistory({ ...options, from: '2026-11-26', to: '2026-11-26' });
  assert.equal(day.length, 3);
  assert.equal(filterAttendanceHistory({ ...options, from: '2026-11-26', to: '2026-11-26', taskId: 'task-welding' }).length, 1);
  assert.equal(filterAttendanceHistory({ ...options, query: 'meera' }).length, 2);
  assert.equal(filterAttendanceHistory({ ...options, query: 'leaking pipe' }).length, 1);
  assert.equal(filterAttendanceHistory({ ...options, from: '2026-11-26', to: '2026-11-25' }).length, 0);
  assert.ok(historyRangeError('2026-11-26', '2026-11-25'));
  demo.saveMaster('tasks', { id: 'task-welding', name: 'Metal repairs' });
  assert.equal(filterAttendanceHistory({ ...options, taskId: 'task-welding' })[0].taskName, 'Metal repairs');
  assert.equal(isDateKey('2026-02-30'), false);
  assert.equal(isDateKey('2024-02-29'), true);
  assert.equal(shiftDate('2026-03-01', -1), '2026-02-28');
});

test('sales fixtures reconcile totals, receipts and dues without treating dues as income', () => {
  const demo = new FarmDemo();
  demo.initializeSales('2026-11-26');
  const rows = filterSales({ sales: demo.sales, payments: demo.salePayments, contacts: demo.contacts });
  const summary = summarizeSales(rows);
  assert.deepEqual(summary, { totalPaise: 17758500, receivedPaise: 9680000, duePaise: 8078500, unsettled: 3 });
  assert.equal(summary.totalPaise, summary.receivedPaise + summary.duePaise);
  assert.equal(rows.filter(sale => sale.status === 'paid').length, 2);
  assert.equal(rows.filter(sale => sale.status === 'partial').length, 2);
  assert.equal(rows.filter(sale => sale.status === 'pending').length, 1);
  for (const sale of demo.sales) assert.equal(sale.totalPaise, saleTotalPaise(sale.weightKg, sale.ratePaise / 100, sale.discountKg));
  demo.initializeSales('2026-11-27');
  assert.equal(demo.sales.length, 5);
  assert.equal(new FarmDemo().sales.length, 0);
});

test('new sales support pending, partial and full collection with exact paise arithmetic', () => {
  const demo = new FarmDemo();
  demo.initializeSales('2026-11-26');
  const base = { date: '2026-11-26', contactId: 'contact-green-valley', pigCount: 2, pigWeightsKg: [56, 56.5], discountKg: 0, pricePerKg: 240, notes: '' };
  const pending = demo.saveSale({ ...base, amountReceived: 0, paymentModeId: '' });
  assert.equal(pending.ok, true);
  assert.equal(pending.record.weightKg, 112.5);
  assert.deepEqual(saleBalance(pending.record, demo.salePayments), { receivedPaise: 0, duePaise: 2700000, status: 'pending' });
  const discounted = demo.saveSale({ ...base, pigCount: 3, pigWeightsKg: [40, 42.5, 47.5], discountKg: 10, pricePerKg: 200, amountReceived: 4000, paymentModeId: 'pay-cash' });
  assert.equal(discounted.ok, true);
  assert.equal(discounted.record.weightKg, 130);
  assert.equal(discounted.record.discountKg, 10);
  assert.equal(discounted.record.totalPaise, 2400000);
  assert.deepEqual(saleBalance(discounted.record, demo.salePayments), { receivedPaise: 400000, duePaise: 2000000, status: 'partial' });
  const partial = demo.saveSale({ ...base, amountReceived: 10000, paymentModeId: 'pay-cash' });
  assert.equal(partial.ok, true);
  assert.equal(saleBalance(partial.record, demo.salePayments).status, 'partial');
  assert.equal(saleBalance(partial.record, demo.salePayments).duePaise, 1700000);
  const collected = demo.recordSalePayment({ saleId: partial.record.id, date: '2026-11-27', amount: 17000, paymentModeId: 'pay-gpay', notes: 'Balance received.' });
  assert.equal(collected.ok, true);
  assert.equal(collected.record.date, '2026-11-27');
  assert.deepEqual(saleBalance(partial.record, demo.salePayments), { receivedPaise: 2700000, duePaise: 0, status: 'paid' });
  const full = demo.saveSale({ ...base, amountReceived: 27000, paymentModeId: 'pay-cash' });
  assert.equal(saleBalance(full.record, demo.salePayments).status, 'paid');
  assert.equal(saleTotalPaise(1.23, 10.23), 1258);
  assert.equal(saleTotalPaise(100, 200, 5), 1900000);
  assert.equal(saleTotalPaise(100, 200, 100), null);
  assert.equal(toHundredths(10.123), null);
  assert.equal(toHundredths(Infinity), null);
  assert.equal(saleTotalPaise(0, 240), null);
  assert.equal(saleTotalPaise(100, -240), null);
});

test('invalid sale entry is atomic, including new customer creation and initial overpayment', () => {
  const demo = new FarmDemo();
  demo.initializeSales('2026-11-26');
  const before = { contacts: demo.contacts.length, sales: demo.sales.length, payments: demo.salePayments.length };
  const draft = { date: '2026-11-26', contactId: 'new', contactName: 'New demo customer', contactDetails: 'Fictional reference', pigCount: 2, pigWeightsKg: [48, 52], discountKg: 0, pricePerKg: 200, amountReceived: 25000, paymentModeId: 'pay-cash', notes: '' };
  const invalid = demo.saveSale(draft);
  assert.equal(invalid.ok, false);
  assert.ok(invalid.errors.amountReceived);
  assert.deepEqual({ contacts: demo.contacts.length, sales: demo.sales.length, payments: demo.salePayments.length }, before);
  const saved = demo.saveSale({ ...draft, amountReceived: 5000 });
  assert.equal(saved.ok, true);
  assert.equal(demo.contacts.find(contact => contact.id === saved.record.contactId).name, 'New demo customer');
  const duplicate = demo.saveSale({ ...draft, amountReceived: 0, contactName: '  New demo   customer  ' });
  assert.equal(duplicate.ok, false);
  assert.ok(duplicate.errors.contactName);
  assert.equal(demo.saveSale({ ...draft, amountReceived: 0, date: '2026-02-30' }).ok, false);
  assert.equal(demo.saveSale({ ...draft, amountReceived: 0, pigWeightsKg: [48, 1.234] }).ok, false);
  assert.ok(demo.saveSale({ ...draft, amountReceived: 0, pigCount: 0, pigWeightsKg: [] }).errors.pigCount);
  assert.ok(demo.saveSale({ ...draft, amountReceived: 0, pigCount: 2, pigWeightsKg: [48] }).errors.weightKg);
  assert.ok(demo.saveSale({ ...draft, amountReceived: 0, discountKg: 100 }).errors.discountKg);
  assert.ok(demo.saveSale({ ...draft, amountReceived: 0, discountKg: -1 }).errors.discountKg);
});

test('collections reject overpayments, zero, invalid modes and dates before the sale', () => {
  const demo = new FarmDemo();
  demo.initializeSales('2026-11-26');
  const sale = demo.sales.find(record => record.id === 'sale-03');
  const base = { saleId: sale.id, date: '2026-11-26', amount: 1000, paymentModeId: 'pay-cash', notes: '' };
  const count = demo.salePayments.length;
  assert.ok(demo.recordSalePayment({ ...base, amount: 24010.01 }).errors.amount);
  assert.ok(demo.recordSalePayment({ ...base, amount: 0 }).errors.amount);
  assert.ok(demo.recordSalePayment({ ...base, date: '2026-11-24' }).errors.date);
  assert.ok(demo.recordSalePayment({ ...base, amount: 10.123 }).errors.amount);
  assert.ok(demo.recordSalePayment({ ...base, paymentModeId: '' }).errors.paymentModeId);
  assert.equal(demo.salePayments.length, count);
  demo.toggleMaster('payments', 'pay-cash');
  assert.ok(demo.recordSalePayment(base).errors.paymentModeId);
  assert.equal(demo.recordSalePayment({ ...base, paymentModeId: 'pay-gpay' }).ok, true);
  const fullyPaid = demo.sales.find(record => record.id === 'sale-01');
  assert.ok(demo.recordSalePayment({ ...base, saleId: fullyPaid.id, paymentModeId: 'pay-gpay' }).errors.amount);
});

test('sale edits preserve collection history and cannot reduce total below receipts or move after them', () => {
  const demo = new FarmDemo();
  demo.initializeSales('2026-11-26');
  const sale = demo.sales.find(record => record.id === 'sale-02');
  const oldIds = demo.salePayments.map(payment => payment.id);
  const edit = { id: sale.id, date: sale.date, contactId: sale.contactId, pigCount: sale.pigCount, pigWeightsKg: sale.pigWeightsKg.slice(), discountKg: sale.discountKg, pricePerKg: sale.ratePaise / 100, notes: sale.notes };
  assert.ok(demo.saveSale({ ...edit, pigCount: 1, pigWeightsKg: [1] }).errors.total);
  assert.equal(sale.totalPaise, 4347500);
  assert.ok(demo.saveSale({ ...edit, date: '2026-11-27' }).errors.date);
  assert.equal(demo.saveSale({ ...edit, pigCount: 3, pigWeightsKg: [65, 65, 70], notes: 'Corrected weight.' }).ok, true);
  assert.equal(sale.totalPaise, 4700000);
  assert.equal(saleBalance(sale, demo.salePayments).receivedPaise, 2000000);
  assert.equal(saleBalance(sale, demo.salePayments).duePaise, 2700000);
  assert.deepEqual(demo.salePayments.map(payment => payment.id), oldIds);
});

test('removing a demo collection recomputes status, and sales filters reconcile their own summaries', () => {
  const demo = new FarmDemo();
  demo.initializeSales('2026-11-26');
  const options = { sales: demo.sales, payments: demo.salePayments, contacts: demo.contacts };
  assert.equal(filterSales({ ...options, status: 'outstanding' }).length, 3);
  assert.equal(filterSales({ ...options, status: 'pending' }).length, 1);
  assert.equal(filterSales({ ...options, query: 'Harbour' }).length, 1);
  const today = filterSales({ ...options, from: '2026-11-26', to: '2026-11-26' });
  assert.equal(today.length, 2);
  assert.deepEqual(summarizeSales(today), { totalPaise: 7047500, receivedPaise: 4700000, duePaise: 2347500, unsettled: 1 });
  assert.equal(filterSales({ ...options, from: '2026-11-26', to: '2026-11-25' }).length, 0);
  const sale = demo.sales.find(record => record.id === 'sale-04');
  assert.equal(demo.removeSalePayment('collection-04').ok, true);
  assert.equal(saleBalance(sale, demo.salePayments).status, 'partial');
  assert.equal(demo.removeSalePayment('collection-03').ok, true);
  assert.equal(saleBalance(sale, demo.salePayments).status, 'pending');
  assert.equal(demo.removeSalePayment('missing').ok, false);
  const summary = summarizeSales(filterSales(options));
  assert.equal(summary.totalPaise, summary.receivedPaise + summary.duePaise);
});

function tripDraft(demo, trip) {
  const expense = kind => (demo.tripExpenses.find(item => item.tripId === trip.id && item.kind === kind)?.amountPaise ?? 0) / 100;
  return { id: trip.id, date: trip.date, vehicleId: trip.vehicleId, driverId: trip.driverId, coDriverId: trip.coDriverId ?? '', loaderId: trip.loaderId ?? '', destination: trip.destination, salary: trip.salaryPaise === null ? undefined : trip.salaryPaise / 100, fuel: expense('fuel'), food: expense('food'), tolls: expense('tolls'), other: expense('other'), notes: trip.notes, otherNote: '' };
}

test('fleet fixtures reconcile separate trip expenses, agreed pay and salary payments without a salary formula', () => {
  const demo = new FarmDemo();
  demo.initializeFleet('2026-11-27');
  assert.equal(demo.trips.length, 5);
  assert.equal(demo.tripExpenses.reduce((sum, expense) => sum + expense.amountPaise, 0), 665000);
  assert.deepEqual(driverPaySummary('driver-arun', demo.trips, demo.driverSalaryPayments), { tripCount: 2, driverTripCount: 2, loaderTripCount: 0, agreedPaise: 165000, paidPaise: 80000, duePaise: 85000, unsetCount: 0 });
  assert.deepEqual(driverPaySummary('driver-rajesh', demo.trips, demo.driverSalaryPayments), { tripCount: 1, driverTripCount: 1, loaderTripCount: 0, agreedPaise: 0, paidPaise: 0, duePaise: 0, unsetCount: 1 });
  const before = demo.tripExpenses.length;
  demo.initializeFleet('2026-11-28');
  assert.equal(demo.trips.length, 5);
  assert.equal(demo.tripExpenses.length, before);
  assert.equal(new FarmDemo().trips.length, 0);
});

test('trip entry validates required fields and amounts atomically; unset pay stays distinct from zero', () => {
  const demo = new FarmDemo();
  demo.initializeFleet('2026-11-27');
  const before = demo.trips.length;
  const invalid = demo.saveTrip({ date: '2026-02-30', vehicleId: '', driverId: '', destination: '', fuel: -1, salary: -10 });
  assert.equal(invalid.ok, false);
  for (const field of ['date', 'vehicleId', 'driverId', 'destination', 'fuel', 'salary']) assert.ok(invalid.errors[field]);
  assert.equal(demo.trips.length, before);
  const base = { date: '2026-11-27', vehicleId: 'vehicle-03', driverId: 'driver-rajesh', destination: 'Fictional local collection point', notes: '' };
  const unknown = demo.saveTrip(base);
  assert.equal(unknown.ok, true);
  assert.equal(unknown.record.salaryPaise, null);
  assert.equal(tripCostPaise(unknown.record.id, demo.tripExpenses), 0);
  const zero = demo.saveTrip({ ...base, salary: 0 });
  assert.equal(zero.record.salaryPaise, 0);
  assert.equal(driverPaySummary('driver-rajesh', demo.trips, demo.driverSalaryPayments).unsetCount, 2);
  assert.equal(demo.saveTrip({ ...base, fuel: 1.234 }).ok, false);
});

test('trip expense edits preserve transaction IDs, update dates, remove zero amounts and keep assigned driver history', () => {
  const demo = new FarmDemo();
  demo.initializeFleet('2026-11-27');
  const saved = demo.saveTrip({ date: '2026-11-27', vehicleId: 'vehicle-01', driverId: 'driver-arun', destination: 'Fictional delivery point', fuel: 1000.5, food: 150, tolls: 75, other: 25.25, otherNote: 'Handling', salary: 800, notes: '' });
  assert.equal(saved.ok, true);
  const trip = saved.record;
  assert.equal(tripCostPaise(trip.id, demo.tripExpenses), 125075);
  const fuelId = demo.tripExpenses.find(expense => expense.tripId === trip.id && expense.kind === 'fuel').id;
  demo.saveMaster('vehicles', { ...demo.masters.vehicles[0], driverId: 'driver-rajesh' });
  assert.equal(trip.driverId, 'driver-arun');
  const updated = demo.saveTrip({ ...tripDraft(demo, trip), date: '2026-11-28', food: 0, otherNote: 'Updated handling note' });
  assert.equal(updated.ok, true);
  assert.equal(demo.tripExpenses.find(expense => expense.id === fuelId).date, '2026-11-28');
  assert.equal(demo.tripExpenses.find(expense => expense.tripId === trip.id && expense.kind === 'food'), undefined);
  assert.equal(tripCostPaise(trip.id, demo.tripExpenses), 110075);
  assert.equal(demo.tripExpenses.find(expense => expense.tripId === trip.id && expense.kind === 'other').notes, 'Updated handling note');
  assert.equal(demo.tripExpenses.find(expense => expense.id === fuelId).categoryId, 'expense-fuel');
});

test('salary payments use known agreed pay, reject excess or invalid modes, and remain separate from trip costs', () => {
  const demo = new FarmDemo();
  demo.initializeFleet('2026-11-27');
  const expenseTotal = demo.tripExpenses.reduce((sum, expense) => sum + expense.amountPaise, 0);
  const base = { driverId: 'driver-rajesh', date: '2026-11-27', amount: 100, paymentModeId: 'pay-cash', notes: '' };
  assert.ok(demo.recordDriverSalary(base).errors.amount);
  const trip = demo.trips.find(item => item.driverId === 'driver-rajesh');
  assert.equal(demo.saveTrip({ ...tripDraft(demo, trip), salary: 900 }).ok, true);
  assert.ok(demo.recordDriverSalary({ ...base, amount: 900.01 }).errors.amount);
  assert.ok(demo.recordDriverSalary({ ...base, amount: 0 }).errors.amount);
  assert.ok(demo.recordDriverSalary({ ...base, date: 'bad-date' }).errors.date);
  demo.toggleMaster('payments', 'pay-cash');
  assert.ok(demo.recordDriverSalary(base).errors.paymentModeId);
  const paid = demo.recordDriverSalary({ ...base, amount: 400, paymentModeId: 'pay-gpay' });
  assert.equal(paid.ok, true);
  assert.equal(driverPaySummary('driver-rajesh', demo.trips, demo.driverSalaryPayments).duePaise, 50000);
  assert.equal(demo.tripExpenses.reduce((sum, expense) => sum + expense.amountPaise, 0), expenseTotal);
  assert.equal(demo.removeDriverSalary(paid.record.id).ok, true);
  assert.equal(demo.removeDriverSalary(paid.record.id).ok, false);
  assert.equal(driverPaySummary('driver-rajesh', demo.trips, demo.driverSalaryPayments).duePaise, 90000);
});

test('trip edits and removal cannot put salary payments above agreed pay; valid removal cascades expenses only', () => {
  const demo = new FarmDemo();
  demo.initializeFleet('2026-11-27');
  const trip = demo.trips.find(item => item.id === 'trip-01');
  const payment = demo.recordDriverSalary({ driverId: 'driver-arun', date: '2026-11-27', amount: 850, paymentModeId: 'pay-cash', notes: '' });
  assert.equal(payment.ok, true);
  const expenseIds = demo.tripExpenses.filter(expense => expense.tripId === trip.id).map(expense => expense.id);
  assert.ok(demo.saveTrip({ ...tripDraft(demo, trip), salary: 700 }).errors.salary);
  assert.ok(demo.saveTrip({ ...tripDraft(demo, trip), driverId: 'driver-rajesh' }).errors.driverId);
  assert.equal(demo.removeTrip(trip.id).ok, false);
  assert.deepEqual(demo.tripExpenses.filter(expense => expense.tripId === trip.id).map(expense => expense.id), expenseIds);
  demo.removeDriverSalary(payment.record.id);
  assert.equal(demo.removeTrip(trip.id).ok, true);
  assert.equal(demo.tripExpenses.some(expense => expense.tripId === trip.id), false);
  assert.equal(demo.driverSalaryPayments.some(item => item.id === 'salary-payment-01'), true);
  assert.equal(driverPaySummary('driver-arun', demo.trips, demo.driverSalaryPayments).duePaise, 5000);
});

test('fleet history joins shared masters, preserves historical inactive assignments and combines filters', () => {
  const demo = new FarmDemo();
  demo.initializeFleet('2026-11-27');
  const options = { trips: demo.trips, expenses: demo.tripExpenses, vehicles: demo.masters.vehicles, employees: demo.employees };
  assert.equal(filterTrips({ ...options, from: '2026-11-27', to: '2026-11-27' }).length, 2);
  assert.equal(filterTrips({ ...options, vehicleId: 'vehicle-01' }).length, 2);
  assert.equal(filterTrips({ ...options, driverId: 'driver-binu', query: 'ALUVA' }).length, 1);
  assert.equal(filterTrips({ ...options, from: '2026-11-27', to: '2026-11-26' }).length, 0);
  demo.toggleMaster('vehicles', 'vehicle-01');
  demo.saveEmployee({ ...demo.employees.find(person => person.id === 'driver-arun'), active: false });
  const historical = demo.trips.find(trip => trip.id === 'trip-01');
  assert.equal(demo.saveTrip({ ...tripDraft(demo, historical), notes: 'Additional work note.' }).ok, true);
  const rejected = demo.saveTrip({ ...tripDraft(demo, historical), id: undefined });
  assert.ok(rejected.errors.vehicleId && rejected.errors.driverId);
  demo.saveEmployee({ ...demo.employees.find(person => person.id === 'driver-binu'), name: 'Updated demo driver' });
  assert.equal(filterTrips({ ...options, driverId: 'driver-binu' })[0].driver.name, 'Updated demo driver');
});

function purchaseDraft(record) {
  return { id: record.id, date: record.date, kind: record.kind, item: record.item, contactId: record.contactId, amount: record.amountPaise / 100, categoryId: record.categoryId, recurring: record.recurring, reference: record.reference, notes: record.notes };
}

test('purchase fixtures and vendor payables reconcile paid amounts, dues and operating costs', () => {
  const demo = new FarmDemo();
  demo.initializePurchases('2026-11-27');
  const rows = filterPurchases({ purchases: demo.purchases, payments: demo.vendorPayments, contacts: demo.contacts });
  assert.deepEqual(summarizePurchases(rows), { totalPaise: 6500000, paidPaise: 4200000, duePaise: 2300000, operatingPaise: 1480000 });
  const contacts = contactPayables({ purchases: demo.purchases, payments: demo.vendorPayments, contacts: demo.contacts });
  assert.equal(contacts.find(contact => contact.id === 'contact-feed').duePaise, 1450000);
  assert.equal(contacts.find(contact => contact.id === 'contact-supplies').duePaise, 850000);
  assert.equal(contacts.find(contact => contact.id === 'contact-supplies').unsettled, 3);
  assert.equal(contacts.reduce((sum, contact) => sum + contact.duePaise, 0), 2300000);
  demo.initializePurchases('2026-11-28');
  assert.equal(demo.purchases.length, 6);
  assert.equal(new FarmDemo().purchases.length, 0);
});

test('new feed and recurring rent entries support partial or pending payment without generating future charges', () => {
  const demo = new FarmDemo();
  demo.initializePurchases('2026-11-27');
  const base = { date: '2026-11-27', kind: 'feed', item: 'Demo feed purchase', contactId: 'contact-feed', amount: 5000, amountPaid: 0, paymentModeId: '', notes: '', recurring: true, categoryId: 'expense-rent' };
  const feed = demo.savePurchase(base);
  assert.equal(feed.ok, true);
  assert.equal(feed.record.recurring, false);
  assert.equal(feed.record.categoryId, '');
  assert.deepEqual(purchaseBalance(feed.record, demo.vendorPayments), { paidPaise: 0, duePaise: 500000, status: 'pending' });
  const rent = demo.savePurchase({ ...base, kind: 'operating', item: 'Monthly rent', contactId: 'contact-property', amount: 12000, amountPaid: 5000, paymentModeId: 'pay-cash', reference: 'November' });
  assert.equal(rent.ok, true);
  assert.equal(rent.record.recurring, true);
  assert.equal(purchaseBalance(rent.record, demo.vendorPayments).status, 'partial');
  const before = demo.purchases.length;
  const paymentCount = demo.vendorPayments.length;
  const occurrence = demo.savePurchase({ ...purchaseDraft(rent.record), id: undefined, date: '2026-12-27', reference: 'December', amountPaid: 0, paymentModeId: '' });
  assert.equal(occurrence.ok, true);
  assert.notEqual(occurrence.record.id, rent.record.id);
  assert.equal(demo.purchases.length, before + 1);
  assert.equal(demo.vendorPayments.length, paymentCount);
  assert.equal(purchaseBalance(occurrence.record, demo.vendorPayments).paidPaise, 0);
});

test('invalid purchase entry is atomic and validates vendor names, required fields and categories', () => {
  const demo = new FarmDemo();
  demo.initializePurchases('2026-11-27');
  const before = { contacts: demo.contacts.length, purchases: demo.purchases.length, payments: demo.vendorPayments.length };
  const base = { date: '2026-11-27', kind: 'supplies', item: 'Demo supplies', contactId: 'new', contactName: 'New demo vendor', contactDetails: 'Fictional reference', amount: 1000, amountPaid: 1000.01, paymentModeId: 'pay-cash', notes: '' };
  assert.ok(demo.savePurchase(base).errors.amountPaid);
  assert.deepEqual({ contacts: demo.contacts.length, purchases: demo.purchases.length, payments: demo.vendorPayments.length }, before);
  const saved = demo.savePurchase({ ...base, amountPaid: 0 });
  assert.equal(saved.ok, true);
  assert.equal(demo.contacts.find(contact => contact.id === saved.record.contactId).name, 'New demo vendor');
  assert.ok(demo.savePurchase({ ...base, amountPaid: 0, contactName: '  New demo   vendor  ' }).errors.contactName);
  assert.ok(demo.savePurchase({ ...base, amountPaid: 0, date: '2026-02-30' }).errors.date);
  assert.ok(demo.savePurchase({ ...base, amountPaid: 0, amount: 10.123 }).errors.amount);
  assert.ok(demo.savePurchase({ ...base, amountPaid: 0, item: '' }).errors.item);
  assert.ok(demo.savePurchase({ ...base, amountPaid: 0, kind: 'operating', categoryId: '' }).errors.categoryId);
});

test('vendor payments reject overpayments, invalid dates and inactive modes, then settle the correct entry', () => {
  const demo = new FarmDemo();
  demo.initializePurchases('2026-11-27');
  const base = { purchaseId: 'purchase-03', date: '2026-11-27', amount: 1000, paymentModeId: 'pay-cash', notes: '' };
  const record = demo.purchases.find(item => item.id === base.purchaseId);
  const count = demo.vendorPayments.length;
  assert.ok(demo.recordVendorPayment({ ...base, amount: 3200.01 }).errors.amount);
  assert.ok(demo.recordVendorPayment({ ...base, amount: 0 }).errors.amount);
  assert.ok(demo.recordVendorPayment({ ...base, date: '2026-11-26' }).errors.date);
  assert.equal(demo.vendorPayments.length, count);
  demo.toggleMaster('payments', 'pay-cash');
  assert.ok(demo.recordVendorPayment(base).errors.paymentModeId);
  assert.equal(demo.recordVendorPayment({ ...base, paymentModeId: 'pay-gpay' }).ok, true);
  assert.equal(purchaseBalance(record, demo.vendorPayments).duePaise, 220000);
  assert.equal(demo.recordVendorPayment({ ...base, amount: 2200, paymentModeId: 'pay-gpay', date: '2026-11-28' }).ok, true);
  assert.equal(purchaseBalance(record, demo.vendorPayments).status, 'paid');
  assert.ok(demo.recordVendorPayment({ ...base, amount: 1, paymentModeId: 'pay-gpay' }).errors.amount);
});

test('purchase edits preserve payment history, protect paid amounts and retain historical inactive categories', () => {
  const demo = new FarmDemo();
  demo.initializePurchases('2026-11-27');
  const record = demo.purchases.find(item => item.id === 'purchase-04');
  const ids = demo.vendorPayments.map(payment => payment.id);
  assert.ok(demo.savePurchase({ ...purchaseDraft(record), amount: 11000 }).errors.amount);
  assert.ok(demo.savePurchase({ ...purchaseDraft(record), date: '2026-11-27' }).errors.date);
  demo.toggleMaster('expenses', 'expense-rent');
  assert.equal(demo.savePurchase({ ...purchaseDraft(record), notes: 'Updated rent reference.' }).ok, true);
  assert.ok(demo.savePurchase({ ...purchaseDraft(record), id: undefined, amountPaid: 0 }).errors.categoryId);
  assert.deepEqual(demo.vendorPayments.map(payment => payment.id), ids);
  assert.equal(record.amountPaise, 1200000);
});

test('purchase history filters and payment removal update vendor balances without counting unpaid bills as spending', () => {
  const demo = new FarmDemo();
  demo.initializePurchases('2026-11-27');
  const options = { purchases: demo.purchases, payments: demo.vendorPayments, contacts: demo.contacts };
  assert.equal(filterPurchases({ ...options, status: 'outstanding' }).length, 4);
  assert.equal(filterPurchases({ ...options, kind: 'operating' }).length, 2);
  assert.equal(filterPurchases({ ...options, query: 'recurring' }).length, 1);
  assert.equal(filterPurchases({ ...options, contactId: 'contact-feed' }).length, 2);
  assert.equal(filterPurchases({ ...options, from: '2026-11-27', to: '2026-11-26' }).length, 0);
  const today = filterPurchases({ ...options, from: '2026-11-27', to: '2026-11-27' });
  assert.deepEqual(summarizePurchases(today), { totalPaise: 2120000, paidPaise: 1800000, duePaise: 320000, operatingPaise: 0 });
  assert.equal(demo.removeVendorPayment('vendor-payment-01').ok, true);
  assert.equal(demo.removeVendorPayment('vendor-payment-01').ok, false);
  const summary = summarizePurchases(filterPurchases(options));
  assert.equal(summary.paidPaise, 2400000);
  assert.equal(summary.duePaise, 4100000);
  assert.equal(summary.totalPaise, summary.paidPaise + summary.duePaise);
  assert.equal(contactPayables(options).reduce((sum, contact) => sum + contact.duePaise, 0), summary.duePaise);
});

test('demo reference validation, driver deactivation and removal results match cloud guards', () => {
  const demo = new FarmDemo();
  demo.initializePurchases('2026-11-27');
  assert.equal(demo.saveMaster('unknown', { name: 'Anything' }).ok, false);
  assert.equal(demo.saveMaster('tasks', { name: '  ' }).ok, false);
  assert.equal(demo.saveMaster('tasks', { name: 'Farming' }).ok, false);
  const vehicle = demo.masters.vehicles[0];
  assert.equal(demo.saveMaster('vehicles', { ...vehicle, registration: 'bad' }).ok, false);
  assert.equal(demo.saveMaster('vehicles', { ...vehicle, registration: demo.masters.vehicles[1].registration }).ok, false);
  assert.equal(demo.saveMaster('vehicles', { ...vehicle, driverId: 'driver-missing' }).ok, false);
  const arun = demo.employees.find(person => person.id === 'driver-arun');
  assert.equal(demo.saveEmployee({ ...arun, active: false }).ok, true);
  assert.equal(demo.toggleMaster('vehicles', vehicle.id).ok, true);
  const record = demo.purchases.find(item => item.id === 'purchase-01');
  const rejected = demo.savePurchase({ ...purchaseDraft(record), advanceId: 'advance-01' });
  assert.equal(rejected.ok, false);
  assert.ok(rejected.errors.advanceId);
  assert.deepEqual(demo.removeSalePayment('missing'), { ok: false, error: 'This collection is no longer available.' });
  assert.deepEqual(demo.removeVendorPayment('missing'), { ok: false, error: 'This payment is no longer available.' });
  assert.deepEqual(demo.removeAttendance('missing'), { ok: false, error: 'This check-in is no longer available.' });
});

test('trip roles validate distinct active people and employee profiles include every crew role', () => {
  const demo = new FarmDemo();
  demo.initializeFleet('2026-11-27');
  const options = { trips: demo.trips, expenses: demo.tripExpenses, vehicles: demo.masters.vehicles, employees: demo.employees };
  const meera = employeeTrips('employee-02', options);
  assert.equal(meera.length, 1);
  assert.equal(meera[0].id, 'trip-01');
  assert.equal(meera[0].role, 'co-driver');
  assert.equal(meera[0].roleLabel, 'Loader 1');
  assert.deepEqual(meera[0].others.map(entry => [entry.label, entry.person.name]), [['Driver', 'Arun Kumar'], ['Loader 2', 'Nithin Raj']]);
  assert.equal(tripCrew(demo.trips.find(trip => trip.id === 'trip-01'), demo.employees).loader.name, 'Nithin Raj');
  const latha = employeeTrips('employee-04', options);
  assert.equal(latha[0].role, 'loader');
  assert.equal(employeeTrips('missing-person', options).length, 0);
  const base = { ...tripDraft(demo, demo.trips.find(trip => trip.id === 'trip-01')), id: undefined, date: '2026-11-28' };
  assert.ok(demo.saveTrip({ ...base, coDriverId: base.driverId }).errors.coDriverId);
  assert.ok(demo.saveTrip({ ...base, loaderId: base.coDriverId }).errors.loaderId);
  assert.ok(demo.saveTrip({ ...base, loaderId: base.driverId }).errors.loaderId);
  const saved = demo.saveTrip(base);
  assert.equal(saved.ok, true);
  assert.equal(saved.record.coDriverId, 'employee-02');
  assert.equal(saved.record.loaderId, 'employee-05');
  demo.saveEmployee({ ...demo.employees.find(person => person.id === 'employee-02'), active: false });
  assert.ok(demo.saveTrip({ ...base, coDriverId: 'employee-02' }).errors.coDriverId);
  assert.equal(demo.saveTrip({ ...base, id: meera[0].id, notes: 'Crew kept' }).ok, true);
  const active = demo.saveTrip({ ...base, coDriverId: '', loaderId: 'employee-06' });
  assert.equal(active.ok, true);
  assert.equal(active.record.coDriverId, '');
  assert.equal(active.record.loaderId, 'employee-06');
});

test('employee report ledger includes Leave days, multi-work items, school duty petrol and cascading dues', () => {
  const demo = new FarmDemo();
  demo.initializeAttendance('2026-11-27');
  // employee-01 has attendance on 2026-11-27 (wage 700 paid 700) and 2026-11-26 (wage 700 paid 0, school duty petrol 250 paid 100)
  const withPetrol = employeeReportLedger({
    records: demo.attendance,
    employees: demo.employees,
    tasks: demo.masters.tasks,
    employeeId: 'employee-01',
    from: '2026-11-25',
    to: '2026-11-27',
    includePetrolInWage: true
  });
  assert.equal(withPetrol.rows.length, 3);
  assert.equal(withPetrol.rows[0].status, 'leave');
  assert.equal(withPetrol.rows[0].taskName, 'Leave');
  assert.equal(withPetrol.rows[1].schoolDuty, true);
  assert.equal(withPetrol.rows[1].runningWageDuePaise, 70000);
  assert.equal(withPetrol.rows[1].runningPetrolDuePaise, 15000);
  assert.equal(withPetrol.rows[1].runningTotalDuePaise, 85000);
  assert.equal(withPetrol.rows[2].runningTotalDuePaise, 85000);
  assert.equal(withPetrol.summary.daysPresent, 2);
  assert.equal(withPetrol.summary.daysLeave, 1);
  assert.equal(withPetrol.summary.totalPayablePaise, 85000);

  const withoutPetrol = employeeReportLedger({
    records: demo.attendance,
    employees: demo.employees,
    tasks: demo.masters.tasks,
    employeeId: 'employee-01',
    from: '2026-11-25',
    to: '2026-11-27',
    includePetrolInWage: false
  });
  assert.equal(withoutPetrol.summary.totalPayablePaise, 70000);

  // EH employee uses monthly wage
  const ehLedger = employeeReportLedger({
    records: demo.attendance,
    employees: demo.employees,
    tasks: demo.masters.tasks,
    employeeId: 'employee-03',
    from: '2026-11-26',
    to: '2026-11-27',
    includePetrolInWage: true
  });
  assert.equal(ehLedger.summary.wageType, 'monthly');
  assert.equal(ehLedger.summary.monthlyWagePaise, 1800000);
  assert.equal(ehLedger.summary.totalPayablePaise, 1800000);
});

test('finance contacts, Aadhar validation, employee transactions and trip location filter work cleanly', () => {
  const demo = new FarmDemo();
  demo.initializeAttendance('2026-11-27');
  demo.initializeFleet('2026-11-27');
  demo.initializeReport('2026-11-27');

  const options = partySelectOptions(demo.contacts, demo.employees);
  assert.ok(options[0].label.startsWith('F.'));
  assert.ok(options[0].label.includes('F. contact'));

  assert.equal(validateAadhar('1234 5678 9012'), '');
  assert.ok(validateAadhar('12345'));
  assert.equal(formatAadhar('123456789012'), '1234 5678 9012');
  assert.equal(maskAadhar('123456789012'), '•••• •••• 9012');
  const savedEH = demo.saveEmployee({ id: 'employee-03', name: 'Suresh Babu', tags: 'EH', aadharNumber: '1234 5678 9012' });
  assert.equal(savedEH.ok, true);
  assert.equal(savedEH.record.aadharNumber, '123456789012');

  const txRows = employeeTransactions('employee-01', demo);
  assert.ok(txRows.some(r => r.source === 'wage'));
  assert.ok(txRows.some(r => r.source === 'petrol'));
  assert.ok(transactionSummary(txRows).paidPaise > 0);

  const locs = tripLocations(demo.trips);
  assert.ok(locs.includes('Perumbavoor market'));
  const filtered = filterTrips({ trips: demo.trips, expenses: demo.tripExpenses, vehicles: demo.masters.vehicles, employees: demo.employees, location: 'Perumbavoor market' });
  assert.equal(filtered.length, 1);
  const expSummary = summarizeTripExpenses(filtered, demo.tripExpenses);
  assert.equal(expSummary.fuelPaise, 110000);
  assert.equal(expSummary.foodPaise, 15000);
  assert.equal(expSummary.tollsPaise, 8000);
  assert.equal(expSummary.directExpensePaise, 133000);
  assert.equal(expSummary.crewPayPaise, 80000);
  assert.equal(expSummary.totalExpensePaise, 213000);
});

test('safe delete removes unused Farm setup records and blocks records linked to history', () => {
  const demo = new FarmDemo();
  demo.initializeAttendance('2026-11-27');
  demo.initializeFleet('2026-11-27');
  demo.initializeReport('2026-11-27');

  // Used records are blocked.
  assert.equal(demo.removeMaster('tasks', 'task-farming').ok, false);
  assert.equal(demo.removeMaster('vehicles', 'vehicle-01').ok, false);
  assert.equal(demo.removeMaster('payments', 'pay-cash').ok, false);
  assert.equal(demo.removeEmployee('employee-01').ok, false);

  // Unused records delete cleanly.
  const unusedTask = demo.saveMaster('tasks', { name: 'Temp task', description: '' }).record;
  assert.equal(demo.removeMaster('tasks', unusedTask.id).ok, true);
  assert.equal(demo.masters.tasks.some(t => t.id === unusedTask.id), false);

  const unusedVehicle = demo.saveMaster('vehicles', { registration: 'KL 99 ZZ 0001', name: 'Spare' }).record;
  assert.equal(demo.removeMaster('vehicles', unusedVehicle.id).ok, true);

  const unusedPerson = demo.saveEmployee({ name: 'Temp Person', tags: 'E' }).record;
  assert.equal(demo.removeEmployee(unusedPerson.id).ok, true);
  assert.equal(demo.employees.some(e => e.id === unusedPerson.id), false);
  const unusedContact = demo.saveContact({ name: 'Temp Finance' }).record;
  assert.equal(demo.removeContact(unusedContact.id).ok, true);
  assert.equal(demo.contacts.some(c => c.id === unusedContact.id), false);
  assert.equal(demo.removeContact('contact-feed').ok, false);
});

test('piglets/damaged sales, GPay last 4, on-the-fly vehicle/destination, maintenance and loader pay work end-to-end', () => {
  const demo = new FarmDemo();
  demo.initializeSales('2026-11-27');
  demo.initializeFleet('2026-11-27');

  // GPay last 4 validation
  assert.equal(demo.saveContact({ name: 'Bad GPay', gpayLast4: '12' }).ok, false);
  const gpayContact = demo.saveContact({ name: 'Biju Buyer', gpayLast4: '4821' });
  assert.equal(gpayContact.ok, true);
  assert.equal(gpayContact.record.gpayLast4, '4821');

  // Sale with regular pigs + piglets + damaged pigs in one bill
  const multiSale = demo.saveSale({
    date: '2026-11-27',
    contactId: gpayContact.record.id,
    pigCount: 1, pigWeightsKg: [60], discountKg: 0, pricePerKg: 240,
    pigletCount: 2, pigletWeightsKg: [10, 12], pigletDiscountKg: 2, pigletPricePerKg: 200,
    damagedCount: 1, damagedWeightsKg: [40], damagedDiscountKg: 0, damagedPricePerKg: 100,
    amountReceived: 0, notes: ''
  });
  assert.equal(multiSale.ok, true);
  // 60*240 + (22-2)*200 + 40*100 = 14400 + 4000 + 4000 = 22400 INR = 2240000 paise
  assert.equal(multiSale.record.totalPaise, 2240000);

  // Piglets-only sale
  const pigletOnly = demo.saveSale({
    date: '2026-11-27',
    contactId: gpayContact.record.id,
    pigCount: 0, pigWeightsKg: [], discountKg: 0, pricePerKg: 0,
    pigletCount: 2, pigletWeightsKg: [8, 12], pigletDiscountKg: 0, pigletPricePerKg: 250,
    amountReceived: 0, notes: ''
  });
  assert.equal(pigletOnly.ok, true);
  assert.equal(pigletOnly.record.totalPaise, 500000);

  // Trip with on-the-fly vehicle, on-the-fly destination, maintenance expense, Driver + Loader 1 + Loader 2 pay
  const trip = demo.saveTrip({
    date: '2026-11-27',
    vehicleId: 'new', vehicleRegistration: 'KL 07 ZZ 9999', vehicleName: 'New van',
    destinationId: 'new', destinationName: 'Thrissur Farm Market',
    driverId: 'driver-rajesh', coDriverId: 'employee-05', loaderId: 'employee-06',
    fuel: 500, food: 100, tolls: 50, maintenance: 350, other: 0,
    salary: 1200, coDriverPay: 200, loaderPay: 200
  });
  assert.equal(trip.ok, true);
  assert.ok(demo.masters.vehicles.some(v => v.registration === 'KL 07 ZZ 9999'));
  assert.ok(demo.masters.destinations.some(d => d.name === 'Thrissur Farm Market'));

  const filtered = filterTrips({ trips: demo.trips, expenses: demo.tripExpenses, vehicles: demo.masters.vehicles, employees: demo.employees, vehicleId: trip.record.vehicleId });
  const summary = summarizeTripExpenses(filtered, demo.tripExpenses);
  assert.equal(summary.maintenancePaise, 35000);
  assert.equal(summary.directExpensePaise, 100000);
  assert.equal(summary.crewPayPaise, 160000);
  assert.equal(summary.totalExpensePaise, 260000);

  // Loader 1 owed 200, pays 200 later, reflects on employee report
  const l1Pay = demo.recordDriverSalary({ driverId: 'employee-05', date: '2026-11-27', amount: 200, paymentModeId: 'pay-cash', notes: 'Month end loader pay' });
  assert.equal(l1Pay.ok, true);
  const report = employeeReportLedger({
    records: demo.attendance, employees: demo.employees, tasks: demo.masters.tasks,
    trips: demo.trips, salaryPayments: demo.driverSalaryPayments,
    employeeId: 'employee-05', from: '2026-11-25', to: '2026-11-27'
  });
  assert.equal(report.summary.tripPayEarnedPaise, 20000);
  assert.equal(report.summary.salaryPaidPaise, 20000);
  assert.equal(report.summary.tripPayDuePaise, 0);
  // trip-01 (unset loader 2), new trip (+200), salary payment (-200)
  assert.equal(report.tripPayEvents.length, 3);
});
