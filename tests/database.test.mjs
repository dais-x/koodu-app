import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { applyMigrations } from './migration-source.mjs';
import { randomUUID } from 'node:crypto';
import { PGlite } from '@electric-sql/pglite';
import { mapSnapshot } from '../src/lib/data/snapshot.js';
import { buildLedger, dailyTotals, assessAdvanceMatches } from '../src/lib/utils/report.js';

test('Koodu migration and authenticated database operations', async t => {
  const db = new PGlite();
  try {
    // Local Postgres test harness only. Supabase supplies these roles/auth functions in production.
    await db.exec(`create role anon; create role authenticated;
      create schema auth; create table auth.users(id uuid primary key,email text);
      create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
      grant usage on schema public,auth to anon,authenticated;
      grant execute on function auth.uid() to anon,authenticated;`);
    await applyMigrations(db);

    const one = async (sql, values = []) => (await db.query(sql, values)).rows[0];
    const as = async (user, role = 'authenticated') => {
      await db.exec('reset role');
      await db.query("select set_config('request.jwt.claim.sub',$1,false)", [user ?? '']);
      await db.exec(`set role ${role === 'anon' ? 'anon' : 'authenticated'}`);
    };
    const farm = async () => {
      const user = randomUUID();
      await db.exec('reset role');
      await db.query('insert into auth.users(id,email) values($1,$2)', [user, `${user}@example.test`]);
      await as(user);
      const { id } = await one('select public.koodu_bootstrap() as id');
      return { user, id };
    };
    const snapshot = async f => (await one('select public.koodu_snapshot($1) as state', [f.id])).state;
    const mutate = async (f, action, payload, { revision, request = randomUUID() } = {}) => {
      const state = await snapshot(f);
      return (await one('select public.koodu_mutate($1,$2,$3,$4,$5::jsonb) as reply', [f.id, revision ?? state.farm.revision, request, action, JSON.stringify(payload)])).reply;
    };
    const rejects = (operation, code) => assert.rejects(operation, error => { assert.equal(error.code, code); return true; });
    const employee = async f => (await mutate(f, 'saveEmployee', { name: 'Test employee' })).result.record;
    const sale = async (f, extra = {}) => (await mutate(f, 'saveSale', { date: '2026-11-20', contactId: 'new', contactName: 'Test customer', pigCount: 2, pigWeightsKg: ['1.2', '1.3'], discountKg: '0', pricePerKg: '120', amountReceived: '0', ...extra })).result.record;
    const purchase = async (f, extra = {}) => (await mutate(f, 'savePurchase', { date: '2026-11-20', kind: 'feed', item: 'Feed', contactId: 'new', contactName: 'Test vendor', amount: '500', amountPaid: '0', ...extra })).result.record;

    await t.test('bootstrap is authenticated, repeatable and does not insert fictional business records', async () => {
      const f = await farm();
      assert.equal((await one('select public.koodu_bootstrap() as id')).id, f.id);
      const state = await snapshot(f);
      assert.equal(state.role, 'owner');
      assert.equal(state.payment_modes.length, 2);
      for (const key of ['employees','contacts','attendance','sales','trips','purchases','financial_transactions','cash_advances']) assert.deepEqual(state[key], []);
      assert.equal('vendors' in state, false);
      assert.equal('customers' in state, false);
      await as(null, 'anon');
      await rejects(() => one('select public.koodu_bootstrap()'), '42501');
      await rejects(() => one('select public.koodu_snapshot($1)', [f.id]), '42501');
    });

    await t.test('tenant RLS blocks other farms and authenticated direct writes', async () => {
      const a = await farm(); await employee(a);
      const b = await farm();
      assert.equal((await one('select count(*)::int as n from public.employees')).n, 0);
      assert.equal((await one('select count(*)::int as n from public.farms')).n, 1);
      await rejects(() => snapshot(a), '42501');
      await rejects(() => one("insert into public.employees(farm_id,code,name) values($1,'EMP-001','Attempt')", [b.id]), '42501');
    });

    await t.test('employee codes, attendance uniqueness and immutable employee/date are enforced', async () => {
      const f = await farm(); const e = await employee(f);
      assert.equal(e.code, 'EMP-001');
      const draft = { employeeId: e.id, taskId: 'task-farming', date: '2026-11-20', notes: 'Work completed' };
      const saved = (await mutate(f, 'saveAttendance', draft)).result.record;
      const revision = (await snapshot(f)).farm.revision;
      await rejects(() => mutate(f, 'saveAttendance', draft), '23505');
      assert.equal((await snapshot(f)).farm.revision, revision);
      await rejects(() => mutate(f, 'saveAttendance', { ...draft, id: saved.id, date: '2026-11-21' }), '23514');
      await mutate(f, 'toggleMaster', { collection: 'tasks', id: 'task-farming' });
      await mutate(f, 'saveAttendance', { ...draft, id: saved.id, notes: 'Corrected notes' });
      await rejects(() => mutate(f, 'saveAttendance', { ...draft, date: '2026-11-21' }), '23514');
      assert.equal((await snapshot(f)).attendance[0].notes, 'Corrected notes');
    });

    await t.test('sale/customer/initial-payment writes roll back together and currency is exact', async () => {
      const f = await farm();
      await rejects(() => sale(f, { amountReceived: '301', paymentModeId: 'pay-cash' }), '23514');
      assert.equal((await snapshot(f)).contacts.length, 0);
      assert.equal((await snapshot(f)).farm.revision, 0);
      await rejects(() => sale(f, { pricePerKg: '120.001' }), '22023');
      const s = await sale(f, { amountReceived: '100', paymentModeId: 'pay-cash' });
      assert.equal(s.code, 'SAL-0001'); assert.equal(s.total_paise, 30000);
      assert.equal(s.pig_count, 2); assert.deepEqual(s.pig_weights_hundredths, [120, 130]); assert.equal(s.discount_weight_hundredths, 0);
      const discounted = await sale(f, { contactName: 'Discount customer', pigCount: 3, pigWeightsKg: ['40', '42.5', '47.5'], discountKg: '10', pricePerKg: '200', amountReceived: '0' });
      assert.equal(discounted.weight_hundredths, 13000); assert.equal(discounted.discount_weight_hundredths, 1000); assert.equal(discounted.total_paise, 2400000);
      await rejects(() => sale(f, { contactName: 'Bad count', pigCount: 0, pigWeightsKg: [] }), '23514');
      await rejects(() => sale(f, { contactName: 'Mismatch', pigCount: 2, pigWeightsKg: ['10'] }), '23514');
      await rejects(() => sale(f, { contactName: 'Zero pig', pigCount: 2, pigWeightsKg: ['10', '0'] }), '23514');
      await rejects(() => sale(f, { contactName: 'Too much disc', pigCount: 2, pigWeightsKg: ['10', '10'], discountKg: '20' }), '23514');
      await mutate(f, 'recordSalePayment', { saleId: s.id, date: '2026-11-21', amount: '200', paymentModeId: 'pay-cash' });
      await rejects(() => mutate(f, 'recordSalePayment', { saleId: s.id, date: '2026-11-21', amount: '0.01', paymentModeId: 'pay-cash' }), '23514');
      await rejects(() => mutate(f, 'recordSalePayment', { saleId: s.id, date: '2026-11-19', amount: '1', paymentModeId: 'pay-cash' }), '23514');
      assert.equal((await snapshot(f)).financial_transactions.reduce((sum, p) => sum + p.amount_paise, 0), 30000);
    });

    await t.test('request replay is idempotent and stale or altered retries cannot create duplicates', async () => {
      const f = await farm(); const request = randomUUID(); const payload = { name: 'One employee' };
      const saved = await mutate(f, 'saveEmployee', payload, { revision: 0, request });
      const replay = await mutate(f, 'saveEmployee', payload, { revision: 0, request });
      assert.equal(replay.replayed, true); assert.equal(replay.result.record.id, saved.result.record.id);
      assert.equal((await snapshot(f)).employees.length, 1);
      await rejects(() => mutate(f, 'saveEmployee', { name: 'Changed retry' }, { revision: 0, request }), '22023');
      await rejects(() => mutate(f, 'saveEmployee', { name: 'Stale device' }, { revision: 0 }), '40001');
      assert.equal((await snapshot(f)).employees.length, 1);
    });

    await t.test('purchase/vendor payments, dates and edits are protected atomically', async () => {
      const f = await farm();
      await rejects(() => purchase(f, { amountPaid: '501', paymentModeId: 'pay-cash' }), '23514');
      assert.equal((await snapshot(f)).contacts.length, 0);
      const p = await purchase(f, { amountPaid: '100', paymentModeId: 'pay-cash' });
      await mutate(f, 'recordVendorPayment', { purchaseId: p.id, amount: '400', date: '2026-11-21', paymentModeId: 'pay-cash' });
      await rejects(() => mutate(f, 'recordVendorPayment', { purchaseId: p.id, amount: '1', date: '2026-11-21', paymentModeId: 'pay-cash' }), '23514');
      await rejects(() => mutate(f, 'savePurchase', { id: p.id, date: '2026-11-22', kind: 'feed', item: 'Feed', contactId: p.contact_id, amount: '500' }), '23514');
      assert.equal((await snapshot(f)).purchases[0].date, '2026-11-20');
    });

    await t.test('driver assignment, trip costs and salary payable share transaction boundaries', async () => {
      const f = await farm(); const driver = await employee(f);
      const vehicle = (await mutate(f, 'saveMaster', { collection: 'vehicles', registration: 'KL 01 AB 1234', name: 'Pickup', driverId: driver.id })).result.record;
      const draft = { date: '2026-11-20', vehicleId: vehicle.id, driverId: driver.id, coDriverId: driver.id, loaderId: '', destination: 'Delivery', salary: '500', fuel: '100', food: '0', tolls: '0', other: '0' };
      await rejects(() => mutate(f, 'saveTrip', draft), '23514');
      const helper = (await mutate(f, 'saveEmployee', { name: 'Trip loader' })).result.record;
      draft.coDriverId = ''; draft.loaderId = helper.id;
      const trip = (await mutate(f, 'saveTrip', draft)).result.record;
      const cost = (await snapshot(f)).financial_transactions.find(p => p.source === 'fleet');
      await mutate(f, 'saveTrip', { ...draft, id: trip.id, fuel: '120' });
      assert.equal((await snapshot(f)).financial_transactions.find(p => p.source === 'fleet').id, cost.id);
      await mutate(f, 'recordDriverSalary', { driverId: driver.id, date: '2026-11-20', amount: '400', paymentModeId: 'pay-cash' });
      await rejects(() => mutate(f, 'saveTrip', { ...draft, id: trip.id, salary: '300' }), '23514');
      await rejects(() => mutate(f, 'removeTrip', { id: trip.id }), '23514');
      assert.equal((await snapshot(f)).trips[0].salary_paise, 50000);
    });

    await t.test('trip roles require distinct active people and preserve inactive historical crew', async () => {
      const f = await farm();
      const driver = (await mutate(f, 'saveEmployee', { name: 'Driver One' })).result.record;
      const co = (await mutate(f, 'saveEmployee', { name: 'Co Driver' })).result.record;
      const loader = (await mutate(f, 'saveEmployee', { name: 'Loader One' })).result.record;
      const vehicle = (await mutate(f, 'saveMaster', { collection: 'vehicles', registration: 'KL 01 EF 5678', name: 'Truck', driverId: driver.id })).result.record;
      const base = { date: '2026-11-20', vehicleId: vehicle.id, driverId: driver.id, coDriverId: co.id, loaderId: loader.id, destination: 'Trip with crew', salary: '500', fuel: '0', food: '0', tolls: '0', other: '0' };
      const trip = (await mutate(f, 'saveTrip', base)).result.record;
      const state = await snapshot(f);
      assert.equal('drivers' in state, false);
      assert.equal(state.trips[0].driver_id, driver.id);
      assert.equal(state.trips[0].co_driver_id, co.id);
      assert.equal(state.trips[0].loader_id, loader.id);
      await rejects(() => mutate(f, 'saveTrip', { ...base, date: '2026-11-21', coDriverId: driver.id }), '23514');
      await rejects(() => mutate(f, 'saveTrip', { ...base, date: '2026-11-21', loaderId: co.id }), '23514');
      await rejects(() => mutate(f, 'saveTrip', { ...base, date: '2026-11-21', loaderId: driver.id }), '23514');
      await mutate(f, 'saveEmployee', { id: co.id, name: co.name, tags: co.tags, details: co.details, active: false });
      const edited = (await mutate(f, 'saveTrip', { ...base, id: trip.id, notes: 'Edited crew' })).result.record;
      assert.equal(edited.co_driver_id, co.id); assert.equal(edited.notes, 'Edited crew');
      await rejects(() => mutate(f, 'saveTrip', { ...base, date: '2026-11-21' }), '23514');
      const loader2 = (await mutate(f, 'saveEmployee', { name: 'Loader Two' })).result.record;
      const second = (await mutate(f, 'saveTrip', { ...base, date: '2026-11-21', coDriverId: '', loaderId: loader2.id })).result.record;
      assert.equal(second.co_driver_id, null); assert.equal(second.loader_id, loader2.id);
      await rejects(() => mutate(f, 'saveMaster', { collection: 'drivers', name: 'Dead master', description: '' }), '22023');
      const deactivated = (await mutate(f, 'saveEmployee', { id: driver.id, name: driver.name, tags: driver.tags, details: driver.details, active: false })).result.record;
      assert.equal(deactivated.active, false);
    });

    await t.test('employees store wage/Aadhar, attendance saves multi-work/wage/petrol, advances link party_id', async () => {
      const f = await farm();
      const eh = (await mutate(f, 'saveEmployee', { name: 'Ravi EH', tags: 'EH', details: 'Monthly', defaultWage: '18000', aadharNumber: '1234 5678 9012' })).result.record;
      assert.equal(eh.default_wage_paise, 1800000);
      assert.equal(eh.aadhar_number, '123456789012');
      await rejects(() => mutate(f, 'saveEmployee', { id: eh.id, name: 'Ravi EH', tags: 'EH', aadharNumber: '12345' }), '23514');
      const fin = (await mutate(f, 'saveContact', { name: 'Kiran Finance', details: 'Cashier' })).result.record;
      assert.match(fin.code, /^F-/);
      await rejects(() => mutate(f, 'saveEmployee', { name: 'Bad F', tags: 'F' }), '23514');
      const att = (await mutate(f, 'saveAttendance', {
        date: '2026-11-22', employeeId: eh.id, taskId: 'task-school-duty',
        workItems: ['Morning drop', 'Evening pickup'],
        wage: '500', wagePaid: '200',
        schoolDuty: true, petrolExpense: '250', petrolPaid: '100'
      })).result.record;
      assert.deepEqual(att.work_items, ['Morning drop', 'Evening pickup']);
      assert.equal(att.wage_paise, 50000);
      assert.equal(att.wage_paid_paise, 20000);
      assert.equal(att.school_duty, true);
      assert.equal(att.petrol_expense_paise, 25000);
      assert.equal(att.petrol_paid_paise, 10000);
      await rejects(() => mutate(f, 'saveAttendance', { id: att.id, taskId: 'task-school-duty', wage: '100', wagePaid: '200' }), '23514');
      const adv = (await mutate(f, 'saveCashAdvance', {
        date: '2026-11-22', direction: 'out', contactId: fin.id, partyName: 'F.Kiran Finance',
        purpose: 'Field cash', amount: '1000', paymentModeId: 'pay-cash'
      })).result.record;
      assert.equal(adv.contact_id, fin.id);
      assert.equal(adv.party_id, null);
      const exp = (await mutate(f, 'saveAdvanceExpense', {
        advanceId: adv.id, date: '2026-11-22', description: 'Fuel', amount: '200', paidToContactId: fin.id, paidTo: 'F.Kiran Finance'
      })).result.record;
      assert.equal(exp.paid_to_contact_id, fin.id);
      assert.equal(exp.paid_to_id, null);
    });

    await t.test('safe delete removes unused setup records and blocks records referenced in history', async () => {
      const f = await farm();
      const usedTask = 'task-farming';
      const emp = (await mutate(f, 'saveEmployee', { name: 'Worker One', tags: 'E' })).result.record;
      await mutate(f, 'saveAttendance', { date: '2026-11-22', employeeId: emp.id, taskId: usedTask, notes: 'Work' });
      await rejects(() => mutate(f, 'removeMaster', { collection: 'tasks', id: usedTask }), '23514');
      await rejects(() => mutate(f, 'removeEmployee', { id: emp.id }), '23514');

      const unusedTask = (await mutate(f, 'saveMaster', { collection: 'tasks', name: 'Unused Task', description: '' })).result.record;
      await mutate(f, 'removeMaster', { collection: 'tasks', id: unusedTask.id });
      const unusedEmp = (await mutate(f, 'saveEmployee', { name: 'Temp Worker', tags: 'E' })).result.record;
      await mutate(f, 'removeEmployee', { id: unusedEmp.id });
      const unusedContact = (await mutate(f, 'saveContact', { name: 'Temp Finance' })).result.record;
      await mutate(f, 'removeContact', { id: unusedContact.id });
      const s = await snapshot(f);
      assert.equal(s.tasks.some(x => x.id === unusedTask.id), false);
      assert.equal(s.employees.some(x => x.id === unusedEmp.id), false);
      assert.equal(s.contacts.some(x => x.id === unusedContact.id), false);
    });

    await t.test('advance matching cannot duplicate cash spending or over-allocate funds', async () => {
      const f = await farm(); const p = await purchase(f, { amountPaid: '500', paymentModeId: 'pay-cash' });
      const transaction = (await snapshot(f)).financial_transactions[0];
      const advance = (await mutate(f, 'saveCashAdvance', { date: '2026-11-19', direction: 'out', partyName: 'Test person', purpose: 'Feed funds', amount: '300', paymentModeId: 'pay-cash' })).result.record;
      const draft = { advanceId: advance.id, transactionId: `purchases:${transaction.id}`, amount: '200' };
      const match = (await mutate(f, 'saveAdvanceMatch', draft)).result.record;
      assert.equal((await snapshot(f)).financial_transactions.length, 1);
      await rejects(() => mutate(f, 'saveAdvanceMatch', { ...draft, id: match.id, amount: '301' }), '23514');
      await mutate(f, 'removeVendorPayment', { id: transaction.id });
      const state = await snapshot(f);
      assert.equal(state.advance_matches[0].transaction_id, null);
      assert.equal(state.advance_matches[0].transaction_ref, draft.transactionId);
      const allocation = await one('select * from koodu_private.allocations($1)', [f.id]).catch(error => ({ denied: error.code }));
      assert.equal(allocation.denied, '42501');
      await mutate(f, 'removeCashAdvance', { id: advance.id });
      assert.deepEqual((await snapshot(f)).advance_matches, []);
      assert.equal(p.code, 'PUR-0001');
    });

    await t.test('staff cannot edit master lists, viewers cannot write and foreign-farm IDs are rejected', async () => {
      const owner = await farm(); const other = await farm(); const foreignEmployee = await employee(other);
      await db.exec('reset role');
      await db.query("insert into public.farm_members(farm_id,user_id,role) values($1,$2,'staff')", [owner.id, other.user]);
      await as(other.user);
      await rejects(() => mutate(owner, 'saveEmployee', { name: 'Unauthorized' }), '42501');
      await rejects(() => mutate(owner, 'saveAttendance', { employeeId: foreignEmployee.id, date: '2026-11-20', taskId: 'task-farming', notes: '' }), '23514');
      await db.exec('reset role');
      await db.query("update public.farm_members set role='viewer' where farm_id=$1 and user_id=$2", [owner.id, other.user]);
      await as(other.user);
      await rejects(() => mutate(owner, 'saveCashAdvance', { date: '2026-11-20', direction: 'in', partyName: 'Unauthorized', purpose: 'Attempt', amount: '10', paymentModeId: 'pay-cash' }), '42501');
      assert.deepEqual((await snapshot(owner)).cash_advances, []);
    });

    await t.test('an advance can precede all expenses and direct spending never creates another cash payment', async () => {
      const f = await farm();
      const a = (await mutate(f, 'saveCashAdvance', { date: '2026-11-19', direction: 'out', partyName: 'Driver', purpose: 'Trip funds', amount: '500', paymentModeId: 'pay-cash' })).result.record;
      assert.equal((await snapshot(f)).financial_transactions.length, 0);
      const request = randomUUID(); const revision = (await snapshot(f)).farm.revision;
      const draft = { advanceId: a.id, date: '2026-11-20', description: 'Fuel', amount: '200' };
      const expense = (await mutate(f, 'saveAdvanceExpense', draft, { request, revision })).result.record;
      assert.equal((await mutate(f, 'saveAdvanceExpense', draft, { request, revision })).replayed, true);
      let state = mapSnapshot(await snapshot(f));
      assert.equal(state.advanceExpenses.length, 1);
      assert.equal(assessAdvanceMatches(state).usedAdvance.get(a.id), 20000);
      assert.equal(dailyTotals(buildLedger(state).transactions).outflowPaise, 50000);
      assert.equal(dailyTotals(buildLedger(state).transactions).expensePaise, 20000);
      await rejects(() => mutate(f, 'saveAdvanceExpense', { ...draft, amount: '301' }), '23514');
      await rejects(() => mutate(f, 'saveAdvanceExpense', { ...draft, date: '2026-11-18', amount: '1' }), '23514');
      await rejects(() => mutate(f, 'saveCashAdvance', { id: a.id, date: a.date, direction: 'out', partyName: a.party_name, purpose: a.purpose, amount: '100', paymentModeId: 'pay-cash' }), '23514');
      await rejects(() => mutate(f, 'saveCashAdvance', { id: a.id, date: '2026-11-21', direction: 'out', partyName: a.party_name, purpose: a.purpose, amount: '500', paymentModeId: 'pay-cash' }), '23514');
      await mutate(f, 'saveAdvanceExpense', { ...draft, id: expense.id, amount: '300', paidTo: 'Fuel station' });
      state = mapSnapshot(await snapshot(f)); assert.equal(assessAdvanceMatches(state).usedAdvance.get(a.id), 30000);
      await mutate(f, 'removeAdvanceExpense', { id: expense.id });
      assert.deepEqual((await snapshot(f)).advance_expenses, []);
      assert.equal(dailyTotals(buildLedger(mapSnapshot(await snapshot(f))).transactions).outflowPaise, 50000);
    });

    await t.test('supplier purchase and advance funding are one atomic, replay-safe operation', async () => {
      const f = await farm();
      const a = (await mutate(f, 'saveCashAdvance', { date: '2026-11-19', direction: 'out', partyName: 'Supplier', purpose: 'Next feed purchase', amount: '300', paymentModeId: 'pay-cash' })).result.record;
      const request = randomUUID(); const revision = (await snapshot(f)).farm.revision;
      const draft = { date: '2026-11-20', kind: 'feed', item: 'Feed', contactId: 'new', contactName: 'Supplier', amount: '500', amountPaid: '500', paymentModeId: 'pay-cash', advanceId: a.id };
      const saved = await mutate(f, 'savePurchase', draft, { request, revision });
      assert.equal((await mutate(f, 'savePurchase', draft, { request, revision })).replayed, true);
      let state = await snapshot(f);
      assert.equal(state.purchases.length, 1); assert.equal(state.financial_transactions.length, 1); assert.equal(state.advance_matches.length, 1);
      assert.equal(state.advance_matches[0].amount_paise, 30000);
      assert.equal(dailyTotals(buildLedger(mapSnapshot(state)).transactions).outflowPaise, 50000);
      const before = state.farm.revision;
      await rejects(() => mutate(f, 'savePurchase', { ...draft, contactName: 'Rollback supplier', advanceAmount: '400' }), '23514');
      state = await snapshot(f); assert.equal(state.farm.revision, before); assert.equal(state.contacts.length, 1); assert.equal(state.purchases.length, 1);
      await mutate(f, 'removeVendorPayment', { id: saved.state.financial_transactions[0].id });
      assert.equal((await snapshot(f)).advance_matches[0].transaction_id, null);
    });

    await t.test('direct spending and supplier payments share a single available advance balance', async () => {
      const f = await farm();
      const a = (await mutate(f, 'saveCashAdvance', { date: '2026-11-19', direction: 'out', partyName: 'Employee', purpose: 'Farm supplies', amount: '500', paymentModeId: 'pay-cash' })).result.record;
      await mutate(f, 'saveAdvanceExpense', { advanceId: a.id, date: '2026-11-20', description: 'Local transport', amount: '200' });
      const p = await purchase(f, { amountPaid: '0' });
      await mutate(f, 'recordVendorPayment', { purchaseId: p.id, date: '2026-11-21', amount: '400', paymentModeId: 'pay-cash', advanceId: a.id });
      const state = mapSnapshot(await snapshot(f));
      assert.equal(state.advanceMatches[0].amountPaise, 30000);
      assert.equal(assessAdvanceMatches(state).usedAdvance.get(a.id), 50000);
      assert.equal(dailyTotals(buildLedger(state).transactions).outflowPaise, 60000);
      await rejects(() => mutate(f, 'saveAdvanceExpense', { advanceId: a.id, date: '2026-11-21', description: 'Cannot overspend', amount: '1' }), '23514');
      await rejects(() => mutate(f, 'saveCashAdvance', { id: a.id, date: a.date, direction: 'out', partyName: a.party_name, purpose: a.purpose, amount: '499', paymentModeId: 'pay-cash' }), '23514');
    });

    await t.test('advance spending is isolated, role checked, and removed with only its own advance', async () => {
      const a = await farm();
      const advance = (await mutate(a, 'saveCashAdvance', { date: '2026-11-19', direction: 'out', partyName: 'QA', purpose: 'QA funds', amount: '100', paymentModeId: 'pay-cash' })).result.record;
      const b = await farm();
      await rejects(() => mutate(b, 'saveAdvanceExpense', { advanceId: advance.id, date: '2026-11-20', description: 'Foreign advance', amount: '1' }), '23514');
      await rejects(() => one("insert into public.advance_expenses(farm_id,advance_id,date,description,amount_paise) values($1,$2,'2026-11-20','Forbidden',1)", [a.id, advance.id]), '42501');
      await as(a.user);
      await mutate(a, 'saveAdvanceExpense', { advanceId: advance.id, date: '2026-11-20', description: 'Work supplies', amount: '20' });
      await mutate(a, 'removeCashAdvance', { id: advance.id });
      assert.deepEqual((await snapshot(a)).advance_expenses, []);
      assert.equal((await one("select has_function_privilege('authenticated','koodu_private.mutate_core(uuid,bigint,uuid,text,jsonb)','execute') as allowed")).allowed, false);
    });

    await t.test('people tags, manual transactions, person mapping and edits are enforced', async () => {
      const f = await farm();
      const staff = (await mutate(f, 'saveEmployee', { name: 'Hari', tags: 'e', details: 'Staff member' })).result.record;
      assert.equal(staff.tags, 'E'); assert.equal(staff.details, 'Staff member'); assert.equal(staff.active, true);
      const finance = (await mutate(f, 'saveContact', { name: 'Babu', details: 'Finance' })).result.record;
      assert.match(finance.code, /^F-/);
      await rejects(() => mutate(f, 'saveEmployee', { name: 'Bad F', tags: 'F', details: 'Finance' }), '23514');
      await rejects(() => mutate(f, 'saveAttendance', { employeeId: finance.id, date: '2026-11-20', taskId: 'task-farming', notes: '' }), '23514');
      assert.deepEqual((await snapshot(f)).attendance, []);
      await mutate(f, 'saveAttendance', { employeeId: staff.id, date: '2026-11-20', taskId: 'task-farming', notes: 'Work done' });
      assert.equal((await snapshot(f)).attendance.length, 1);
      const editedStaff = (await mutate(f, 'saveEmployee', { id: staff.id, name: 'Hari S', tags: 'eh', details: 'Employee, Hindi', active: true })).result.record;
      assert.equal(editedStaff.tags, 'EH'); assert.equal(editedStaff.details, 'Employee, Hindi');
      await rejects(() => mutate(f, 'saveEmployee', { name: 'Bad tags', tags: 'E!' }), '22023');

      const manual = (await mutate(f, 'saveManualTransaction', { date: '2026-11-20', direction: 'in', partyId: staff.id, amount: '5000', paymentModeId: 'pay-cash', notes: 'Feed money received' })).result.record;
      assert.equal(manual.source, 'manual'); assert.equal(manual.direction, 'in'); assert.equal(manual.party_id, staff.id); assert.equal(manual.amount_paise, 500000); assert.equal(manual.notes, 'Feed money received');
      let state = mapSnapshot(await snapshot(f));
      let ledger = buildLedger(state);
      const row = ledger.transactions.find(item => item.id === `manual:${manual.id}`);
      assert.equal(row.kind, 'income'); assert.equal(row.direction, 'in'); assert.equal(row.party, 'EH.Hari S'); assert.equal(row.cashInPaise, 500000); assert.equal(row.notes, 'Feed money received');
      assert.equal(dailyTotals(ledger.transactions).inflowPaise, 500000);
      const updated = (await mutate(f, 'saveManualTransaction', { id: manual.id, date: '2026-11-21', direction: 'out', partyId: staff.id, amount: '1200', paymentModeId: 'pay-gpay', categoryId: 'expense-fuel', notes: 'Feed purchase paid' })).result.record;
      assert.equal(updated.id, manual.id); assert.equal(updated.direction, 'out'); assert.equal(updated.amount_paise, 120000); assert.equal(updated.date, '2026-11-21');
      state = mapSnapshot(await snapshot(f)); ledger = buildLedger(state);
      assert.equal(dailyTotals(ledger.transactions).outflowPaise, 120000);
      const manualContact = (await mutate(f, 'saveManualTransaction', { date: '2026-11-21', direction: 'in', contactId: finance.id, amount: '500', paymentModeId: 'pay-cash', notes: 'Cash from F.Babu' })).result.record;
      assert.equal(manualContact.contact_id, finance.id); assert.equal(manualContact.party_id, null);
      await rejects(() => mutate(f, 'saveManualTransaction', { date: '2026-11-20', direction: 'in', partyId: staff.id, contactId: finance.id, amount: '100', paymentModeId: 'pay-cash', notes: 'Both' }), '23514');
      await rejects(() => mutate(f, 'saveManualTransaction', { date: '2026-11-20', direction: 'in', partyId: staff.id, amount: '100', paymentModeId: 'pay-cash', notes: '' }), '23514');
      await rejects(() => mutate(f, 'saveManualTransaction', { date: '2026-11-20', direction: 'sideways', partyId: staff.id, amount: '100', paymentModeId: 'pay-cash', notes: 'Bad direction' }), '22023');
      await mutate(f, 'saveContact', { id: finance.id, name: 'Babu', details: 'Finance', active: false });
      await rejects(() => mutate(f, 'saveManualTransaction', { date: '2026-11-20', direction: 'out', contactId: finance.id, amount: '100', paymentModeId: 'pay-cash', notes: 'Inactive contact' }), '23514');
      await mutate(f, 'removeManualTransaction', { id: manualContact.id });
      await mutate(f, 'removeManualTransaction', { id: manual.id });
      state = mapSnapshot(await snapshot(f));
      assert.equal(state.manualTransactions.length, 0);
      assert.equal(dailyTotals(buildLedger(state).transactions).outflowPaise, 0);
    });

    await t.test('existing collections, vendor payments and salary payments can be edited with guards', async () => {
      const f = await farm();
      const s = await sale(f, { amountReceived: '100', paymentModeId: 'pay-cash' });
      const collection = (await snapshot(f)).financial_transactions.find(item => item.source === 'sales');
      const editedCollection = (await mutate(f, 'recordSalePayment', { id: collection.id, saleId: s.id, date: '2026-11-21', amount: '200', paymentModeId: 'pay-gpay', notes: 'Corrected collection' })).result.record;
      assert.equal(editedCollection.id, collection.id); assert.equal(editedCollection.amount_paise, 20000); assert.equal(editedCollection.date, '2026-11-21'); assert.equal(editedCollection.notes, 'Corrected collection');
      await rejects(() => mutate(f, 'recordSalePayment', { id: collection.id, saleId: s.id, date: '2026-11-21', amount: '301', paymentModeId: 'pay-gpay', notes: '' }), '23514');
      await rejects(() => mutate(f, 'recordSalePayment', { id: collection.id, saleId: s.id, date: '2026-11-19', amount: '100', paymentModeId: 'pay-gpay', notes: '' }), '23514');

      const p = await purchase(f, { amountPaid: '0' });
      const advance = (await mutate(f, 'saveCashAdvance', { date: '2026-11-19', direction: 'out', partyName: 'Linked person', purpose: 'Supplies', amount: '300', paymentModeId: 'pay-cash' })).result.record;
      const payment = (await mutate(f, 'recordVendorPayment', { purchaseId: p.id, date: '2026-11-20', amount: '500', paymentModeId: 'pay-cash', advanceId: advance.id })).result.record;
      assert.equal((await snapshot(f)).advance_matches.length, 1);
      const editedPayment = (await mutate(f, 'recordVendorPayment', { id: payment.id, purchaseId: p.id, date: '2026-11-21', amount: '400', paymentModeId: 'pay-gpay', notes: 'Corrected vendor payment' })).result.record;
      assert.equal(editedPayment.id, payment.id); assert.equal(editedPayment.amount_paise, 40000); assert.equal(editedPayment.date, '2026-11-21'); assert.equal(editedPayment.notes, 'Corrected vendor payment');
      await rejects(() => mutate(f, 'recordVendorPayment', { id: payment.id, purchaseId: p.id, date: '2026-11-21', amount: '200', paymentModeId: 'pay-gpay', notes: '' }), '23514');
      await rejects(() => mutate(f, 'recordVendorPayment', { id: payment.id, purchaseId: p.id, date: '2026-11-18', amount: '400', paymentModeId: 'pay-gpay', notes: '' }), '23514');

      const driver = await employee(f);
      const vehicle = (await mutate(f, 'saveMaster', { collection: 'vehicles', registration: 'KL 01 CD 3456', name: 'Truck', driverId: driver.id })).result.record;
      await mutate(f, 'saveTrip', { date: '2026-11-20', vehicleId: vehicle.id, driverId: driver.id, destination: 'Delivery', salary: '500', fuel: '0', food: '0', tolls: '0', other: '0' });
      const salary = (await mutate(f, 'recordDriverSalary', { driverId: driver.id, date: '2026-11-20', amount: '400', paymentModeId: 'pay-cash' })).result.record;
      const editedSalary = (await mutate(f, 'recordDriverSalary', { id: salary.id, driverId: driver.id, date: '2026-11-21', amount: '300', paymentModeId: 'pay-gpay', notes: 'Corrected salary' })).result.record;
      assert.equal(editedSalary.id, salary.id); assert.equal(editedSalary.amount_paise, 30000); assert.equal(editedSalary.payment_mode_id, 'pay-gpay'); assert.equal(editedSalary.notes, 'Corrected salary');
      await rejects(() => mutate(f, 'recordDriverSalary', { id: salary.id, driverId: driver.id, date: '2026-11-21', amount: '501', paymentModeId: 'pay-gpay', notes: '' }), '23514');

      const customerId = (await snapshot(f)).sales[0].contact_id;
      const renamedCustomer = (await mutate(f, 'saveContact', { id: customerId, name: 'Renamed customer', details: 'New contact' })).result.record;
      assert.equal(renamedCustomer.name, 'Renamed customer'); assert.equal(renamedCustomer.details, 'New contact');
      const vendorId = (await snapshot(f)).purchases[0].contact_id;
      const renamedVendor = (await mutate(f, 'saveContact', { id: vendorId, name: 'Renamed vendor', details: 'Vendor contact' })).result.record;
      assert.equal(renamedVendor.name, 'Renamed vendor'); assert.equal(renamedVendor.details, 'Vendor contact');
      await rejects(() => mutate(f, 'saveCustomer', { id: customerId, name: 'Obsolete' }), '22023');
      await rejects(() => mutate(f, 'saveVendor', { id: vendorId, name: 'Obsolete' }), '22023');
    });

    await t.test('piglets/damaged sales, gpay last4, destinations, maintenance, loader pay and on-the-fly adds work atomically', async () => {
      const f = await farm();
      await rejects(() => mutate(f, 'saveContact', { name: 'Bad GPay', gpayLast4: '12' }), '23514');
      const contact = (await mutate(f, 'saveContact', { name: 'GPay Buyer', details: 'Shop', gpayLast4: '4821' })).result.record;
      assert.equal(contact.gpay_last4, '4821');

      const mixedSale = (await mutate(f, 'saveSale', {
        date: '2026-11-22', contactId: contact.id,
        pigCount: 1, pigWeightsKg: ['60'], discountKg: '0', pricePerKg: '240',
        pigletCount: 2, pigletWeightsKg: ['10', '12'], pigletDiscountKg: '2', pigletPricePerKg: '200',
        damagedCount: 1, damagedWeightsKg: ['40'], damagedDiscountKg: '0', damagedPricePerKg: '100',
        amountReceived: '0'
      })).result.record;
      assert.equal(mixedSale.total_paise, 2240000);

      const pigletOnly = (await mutate(f, 'saveSale', {
        date: '2026-11-22', contactId: contact.id,
        pigletCount: 2, pigletWeightsKg: ['8', '12'], pigletDiscountKg: '0', pigletPricePerKg: '250',
        amountReceived: '0'
      })).result.record;
      assert.equal(pigletOnly.pig_count, null);
      assert.equal(pigletOnly.total_paise, 500000);

      const driver = (await mutate(f, 'saveEmployee', { name: 'Trip Driver' })).result.record;
      const l1 = (await mutate(f, 'saveEmployee', { name: 'Loader One' })).result.record;
      const l2 = (await mutate(f, 'saveEmployee', { name: 'Loader Two' })).result.record;
      const trip = (await mutate(f, 'saveTrip', {
        date: '2026-11-22',
        vehicleId: 'new', vehicleRegistration: 'KL 07 ZZ 9999', vehicleName: 'New pickup',
        destinationId: 'new', destinationName: 'Thrissur Market',
        driverId: driver.id, coDriverId: l1.id, loaderId: l2.id,
        fuel: '500', food: '100', tolls: '50', maintenance: '350', other: '0',
        salary: '1200', coDriverPay: '200', loaderPay: '200'
      })).result.record;
      assert.equal(trip.salary_paise, 120000);
      assert.equal(trip.co_driver_pay_paise, 20000);
      assert.equal(trip.loader_pay_paise, 20000);

      const state = await snapshot(f);
      assert.equal(state.destinations.some(d => d.name === 'Thrissur Market'), true);
      assert.equal(state.financial_transactions.some(t => t.expense_kind === 'maintenance' && t.amount_paise === 35000), true);
      await rejects(() => mutate(f, 'removeMaster', { collection: 'destinations', id: trip.destination_id }), '23514');

      // Loader 1 salary payment allowed up to ₹200, rejected above ₹200
      await mutate(f, 'recordDriverSalary', { driverId: l1.id, date: '2026-11-22', amount: '200', paymentModeId: 'pay-cash', notes: 'Loader 1 settlement' });
      await rejects(() => mutate(f, 'recordDriverSalary', { driverId: l1.id, date: '2026-11-22', amount: '1', paymentModeId: 'pay-cash', notes: 'Overpay' }), '23514');
    });

    await t.test('all exposed business tables have RLS and only the intended RPCs are executable', async () => {
      await db.exec('reset role');
      const tables = (await db.query("select c.relname,c.relrowsecurity from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relkind='r'")).rows;
      assert.ok(tables.length >= 17);
      assert.ok(tables.every(table => table.relrowsecurity));
      assert.equal(tables.some(table => table.relname === 'vendors' || table.relname === 'customers'), false);
      assert.equal(tables.some(table => table.relname === 'contacts'), true);
      assert.equal((await one("select has_function_privilege('anon','public.koodu_bootstrap()','execute') as allowed")).allowed, false);
      assert.equal((await one("select has_function_privilege('authenticated','koodu_private.hundredths(text)','execute') as allowed")).allowed, false);
    });
  } finally { await db.close(); }
});

test('existing drivers migrate into employees without losing fleet or salary links', async () => {
  const db = new PGlite();
  try {
    await db.exec(`create role anon; create role authenticated;
      create schema auth; create table auth.users(id uuid primary key,email text);
      create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
      grant usage on schema public,auth to anon,authenticated;
      grant execute on function auth.uid() to anon,authenticated;`);
    const directory = new URL('../supabase/migrations/', import.meta.url);
    const files = (await readdir(directory)).filter(name => name.endsWith('.sql')).sort();
    const latest = '20261224000000_employee_trip_roles.sql';
    const split = files.indexOf(latest);
    assert.ok(split > 0);
    for (const name of files.slice(0, split)) await db.exec(await readFile(new URL(name, directory), 'utf8'));
    const one = async (sql, values = []) => (await db.query(sql, values)).rows[0];
    const as = async user => {
      await db.exec('reset role');
      await db.query("select set_config('request.jwt.claim.sub',$1,false)", [user]);
      await db.exec('set role authenticated');
    };
    const user = randomUUID();
    await db.query('insert into auth.users(id,email) values($1,$2)', [user, `${user}@example.test`]);
    await as(user);
    const farmId = (await one('select public.koodu_bootstrap() as id')).id;
    const run = async (action, payload) => {
      const state = (await one('select public.koodu_snapshot($1) as state', [farmId])).state;
      return (await one('select public.koodu_mutate($1,$2,$3,$4,$5::jsonb) as reply', [farmId, state.farm.revision, randomUUID(), action, JSON.stringify(payload)])).reply;
    };
    const driver = (await run('saveMaster', { collection: 'drivers', name: 'Legacy Driver', description: 'Old driver' })).result.record;
    const vehicle = (await run('saveMaster', { collection: 'vehicles', registration: 'KL 01 AB 9999', name: 'Legacy truck', driverId: driver.id })).result.record;
    const trip = (await run('saveTrip', { date: '2026-11-20', vehicleId: vehicle.id, driverId: driver.id, destination: 'Legacy route', salary: '500', fuel: '0', food: '0', tolls: '0', other: '0' })).result.record;
    await run('recordDriverSalary', { driverId: driver.id, date: '2026-11-20', amount: '400', paymentModeId: 'pay-cash', notes: 'Legacy pay' });

    await db.exec('reset role');
    for (const name of files.slice(split)) await db.exec(await readFile(new URL(name, directory), 'utf8'));
    await as(user);
    const state = (await one('select public.koodu_snapshot($1) as state', [farmId])).state;
    assert.equal('drivers' in state, false);
    const person = state.employees.find(employee => employee.name === 'Legacy Driver');
    assert.ok(person);
    assert.equal(person.id, driver.id);
    assert.equal(person.tags, 'E');
    assert.equal(person.details, 'Old driver');
    assert.match(person.code, /^EMP-/);
    assert.equal(state.vehicles[0].driver_id, person.id);
    assert.equal(state.trips[0].id, trip.id);
    assert.equal(state.trips[0].driver_id, person.id);
    assert.equal(state.trips[0].co_driver_id, null);
    assert.equal(state.trips[0].loader_id, null);
    assert.equal(state.financial_transactions.find(transaction => transaction.source === 'salary').driver_id, person.id);
    assert.equal((await one("select to_regclass('public.drivers') as table_name")).table_name, null);
  } finally {
    await db.exec('reset role');
  }
});
