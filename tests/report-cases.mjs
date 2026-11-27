// Called by demo-state.test.mjs with the actual compiled Svelte state class.
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildLedger, sourceTransactions, filterDailyTransactions, dailyTotals, outstandingAsOf, availableAdvances } from '../src/lib/utils/report.js';

export function reportCases(FarmDemo) {
  const date = '2026-11-27';
  const seeded = () => { const state = new FarmDemo(); state.initializeReport(date); return state; };
  const day = (state, selectedDate = date) => dailyTotals(filterDailyTransactions(buildLedger(state).transactions, { date: selectedDate }));
  const draft = record => ({ ...record, amount: record.amountPaise / 100 });
  const newAdvance = { date, direction: 'out', partyName: 'Demo recipient', purpose: 'Trip funding', amount: 500, paymentModeId: 'pay-cash', notes: '' };

  test('record an advance first and add spending later without another cash movement', () => {
    const state = new FarmDemo();
    const advance = state.saveCashAdvance(newAdvance).record;
    assert.equal(availableAdvances(state)[0].availablePaise, 50000);
    const spending = state.saveAdvanceExpense({ advanceId: advance.id, date, description: 'Fuel', amount: 200 });
    assert.equal(spending.ok, true);
    assert.equal(availableAdvances(state)[0].availablePaise, 30000);
    assert.equal(day(state).outflowPaise, 50000); assert.equal(day(state).expensePaise, 20000);
    assert.equal(state.saveAdvanceExpense({ advanceId: advance.id, date, description: 'Too much', amount: 301 }).ok, false);
    assert.equal(state.saveCashAdvance({ ...newAdvance, id: advance.id, amount: 199 }).ok, false);
    assert.equal(state.removeAdvanceExpense(spending.record.id), true);
    assert.equal(availableAdvances(state)[0].availablePaise, 50000);
  });

  test('a new supplier purchase uses advance credit and new money atomically', () => {
    const state = new FarmDemo();
    const advance = state.saveCashAdvance({ ...newAdvance, amount: 300 }).record;
    const purchase = state.savePurchase({ date, kind: 'feed', item: 'Feed', vendorId: 'new', vendorName: 'UX supplier', amount: 500, amountPaid: 500, paymentModeId: 'pay-cash', advanceId: advance.id });
    assert.equal(purchase.ok, true); assert.equal(state.advanceMatches.length, 1);
    assert.equal(state.advanceMatches[0].amountPaise, 30000);
    assert.equal(availableAdvances(state)[0].availablePaise, 0);
    assert.equal(day(state).outflowPaise, 50000);
    const before = state.purchases.length;
    assert.equal(state.savePurchase({ date, kind: 'feed', item: 'Feed', vendorId: 'new', vendorName: 'Must roll back', amount: 500, amountPaid: 500, paymentModeId: 'pay-cash', advanceId: advance.id }).ok, false);
    assert.equal(state.purchases.length, before); assert.equal(state.vendors.some(v => v.name === 'Must roll back'), false);
  });

  test('daily ledger reconciles actual payments and counts advance-funded expenses once', () => {
    const state = seeded(); const ledger = buildLedger(state);
    assert.equal(sourceTransactions(state).length, 26);
    assert.equal(ledger.transactions.length, 27);
    assert.equal(ledger.assessment.issues.length, 0);
    assert.deepEqual(day(state), { inflowPaise: 4700000, outflowPaise: 2120000, netPaise: 2580000, incomePaise: 4700000, expensePaise: 2120000, directExpensePaise: 2020000, fundedExpensePaise: 100000, advanceInPaise: 0, advanceOutPaise: 100000, advanceCount: 1 });
    const all = dailyTotals(ledger.transactions);
    assert.equal(all.inflowPaise, 9680000);
    assert.equal(all.outflowPaise, 5035000);
    assert.equal(all.netPaise, 4645000);
    assert.equal(ledger.transactions.find(row => row.id === 'fleet:trip-01-fuel').cashOutPaise, 10000);
    assert.equal(ledger.transactions.find(row => row.id === 'fleet:trip-01-fuel').paymentModeId, '');
  });

  test('report initialization preserves prior edits, seeds once and owns independent session state', () => {
    const state = new FarmDemo(); state.initializeSales(date); state.initializeFleet(date); state.initializePurchases(date);
    state.sales[0].notes = 'Previously reviewed sale'; state.tripExpenses[0].amountPaise = 50000;
    state.vendorPayments[0].notes = 'Previously reviewed payment';
    const ids = state.salePayments.map(payment => payment.id);
    state.initializeReport(date); state.initializeReport('2026-11-28');
    assert.equal(state.sales[0].notes, 'Previously reviewed sale');
    assert.equal(state.vendorPayments[0].notes, 'Previously reviewed payment');
    assert.deepEqual(state.salePayments.map(payment => payment.id), ids);
    assert.equal(state.cashAdvances.length, 1);
    assert.equal(state.cashAdvances[0].amountPaise, 50000);
    assert.equal(new FarmDemo().cashAdvances.length, 0);
    const empty = new FarmDemo(); empty.initializeReport('2026-02-30');
    assert.equal(empty.reportInitialized, false); assert.equal(empty.salesInitialized, false);
  });

  test('cash movement follows receipt/payment dates while outstanding balances use an as-of cutoff', () => {
    const state = seeded();
    assert.deepEqual(outstandingAsOf(state, date), { customerPaise: 8078500, vendorPaise: 2300000, salesCount: 3, purchaseCount: 4 });
    const before = day(state);
    const paid = state.recordVendorPayment({ purchaseId: 'purchase-03', date: '2026-11-28', amount: 1000, paymentModeId: 'pay-cash', notes: '' });
    assert.equal(paid.ok, true);
    assert.deepEqual(day(state), before);
    assert.equal(day(state, '2026-11-28').outflowPaise, 100000);
    assert.equal(outstandingAsOf(state, date).vendorPaise, 2300000);
    assert.equal(outstandingAsOf(state, '2026-11-28').vendorPaise, 2200000);
    assert.equal(outstandingAsOf(state, '2026-11-19').customerPaise, 0);
    assert.equal(outstandingAsOf(state, '2026-11-19').vendorPaise, 0);
    const collected = state.recordSalePayment({ saleId: 'sale-03', date: '2026-11-28', amount: 1000, paymentModeId: 'pay-cash', notes: '' });
    assert.equal(collected.ok, true);
    assert.equal(day(state, '2026-11-28').inflowPaise, 100000);
    assert.equal(outstandingAsOf(state, date).customerPaise, 8078500);
    assert.equal(outstandingAsOf(state, '2026-11-28').customerPaise, 7978500);
  });

  test('advances received remain separate from sales income and new unmatched advances count as outflow', () => {
    const state = seeded(); const before = day(state);
    assert.equal(state.saveCashAdvance(newAdvance).ok, true);
    assert.equal(state.saveCashAdvance({ ...newAdvance, direction: 'in', amount: 1200 }).ok, true);
    const after = day(state);
    assert.equal(after.outflowPaise, before.outflowPaise + 50000);
    assert.equal(after.inflowPaise, before.inflowPaise + 120000);
    assert.equal(after.incomePaise, before.incomePaise);
    assert.equal(after.advanceCount, 3);
    assert.equal(after.advanceInPaise, 120000);
    assert.equal(after.netPaise, before.netPaise + 70000);
  });

  test('advance validation is atomic and protects matched amount, direction, dates and inactive modes', () => {
    const state = seeded(); const count = state.cashAdvances.length;
    for (const change of [{ amount: undefined }, { amount: 0 }, { amount: -1 }, { amount: 1.111 }, { date: '2026-02-30' }, { partyName: '' }, { purpose: '' }, { direction: 'bad' }, { notes: 'x'.repeat(501) }]) assert.equal(state.saveCashAdvance({ ...newAdvance, ...change }).ok, false);
    assert.equal(state.cashAdvances.length, count);
    const original = draft(state.cashAdvances[0]);
    assert.ok(state.saveCashAdvance({ ...original, amount: 999 }).errors.amount);
    assert.ok(state.saveCashAdvance({ ...original, direction: 'in' }).errors.direction);
    assert.ok(state.saveCashAdvance({ ...original, date: '2026-11-28' }).errors.date);
    state.toggleMaster('payments', 'pay-cash');
    assert.ok(state.saveCashAdvance(newAdvance).errors.paymentModeId);
    assert.equal(state.saveCashAdvance({ ...original, notes: 'Historical mode retained' }).ok, true);
    assert.equal(state.cashAdvances[0].id, original.id);
  });

  test('expense matches enforce balances and chronology without creating or changing source transactions', () => {
    const state = seeded();
    const sourceBefore = JSON.stringify(sourceTransactions(state));
    const extra = state.saveCashAdvance(newAdvance).record;
    const base = { advanceId: extra.id, transactionId: 'fleet:trip-02-fuel', amount: 500 };
    const before = day(state);
    assert.ok(state.saveAdvanceMatch({ ...base, amount: 500.01 }).errors.amount);
    assert.ok(state.saveAdvanceMatch({ ...base, transactionId: 'sales:collection-01' }).errors.transactionId);
    assert.ok(state.saveAdvanceMatch({ ...base, transactionId: 'fleet:trip-03-fuel' }).errors.transactionId);
    const incoming = state.saveCashAdvance({ ...newAdvance, direction: 'in' }).record;
    assert.ok(state.saveAdvanceMatch({ ...base, advanceId: incoming.id }).errors.record);
    const saved = state.saveAdvanceMatch(base); assert.equal(saved.ok, true);
    assert.equal(day(state).outflowPaise, before.outflowPaise - 50000);
    assert.equal(JSON.stringify(sourceTransactions(state)), sourceBefore);
    assert.ok(state.saveAdvanceMatch({ ...base, amount: 1 }).errors.transactionId);
    assert.equal(state.saveAdvanceMatch({ ...base, id: saved.record.id, amount: 400 }).ok, true);
    assert.equal(state.advanceMatches.find(match => match.id === saved.record.id).amountPaise, 40000);
    const another = state.saveCashAdvance({ ...newAdvance, amount: 1000 }).record;
    assert.ok(state.saveAdvanceMatch({ advanceId: another.id, transactionId: base.transactionId, amount: 501 }).errors.amount);
    assert.equal(state.saveAdvanceMatch({ advanceId: another.id, transactionId: base.transactionId, amount: 500 }).ok, true);
  });

  test('advances and matched expenses on different days reconcile without moving expense dates', () => {
    const state = seeded();
    const advance = state.saveCashAdvance({ ...newAdvance, date: '2026-11-26', amount: 500 }).record;
    const beforeDay = day(state); const beforePriorDay = day(state, '2026-11-26');
    assert.equal(state.saveAdvanceMatch({ advanceId: advance.id, transactionId: 'fleet:trip-02-fuel', amount: 500 }).ok, true);
    assert.equal(day(state).outflowPaise, beforeDay.outflowPaise - 50000);
    assert.equal(day(state, '2026-11-26').outflowPaise, beforePriorDay.outflowPaise);
    assert.equal(day(state).expensePaise, beforeDay.expensePaise);
    assert.equal(state.tripExpenses.find(expense => expense.id === 'trip-02-fuel').date, date);
  });

  test('changed or missing source expenses cap funding, flag review and never produce negative outflow', () => {
    const state = seeded();
    const expense = state.tripExpenses.find(item => item.id === 'trip-01-fuel');
    expense.amountPaise = 60000;
    let ledger = buildLedger(state);
    assert.equal(ledger.assessment.issues.length, 1);
    assert.equal(ledger.assessment.matches[0].appliedPaise, 60000);
    assert.equal(ledger.transactions.find(row => row.id === 'fleet:trip-01-fuel').cashOutPaise, 0);
    expense.date = '2026-11-26';
    assert.equal(buildLedger(state).assessment.matches[0].appliedPaise, 0);
    state.tripExpenses = state.tripExpenses.filter(item => item.id !== expense.id);
    ledger = buildLedger(state);
    assert.match(ledger.assessment.issues[0].issue, /no longer available/);
    assert.equal(ledger.assessment.usedAdvance.get('advance-01'), 0);
    assert.ok(ledger.transactions.every(row => row.cashOutPaise >= 0));
    assert.equal(state.removeAdvanceMatch('advance-match-01'), true);
    assert.equal(state.removeAdvanceMatch('advance-match-01'), false);
    assert.equal(buildLedger(state).assessment.issues.length, 0);
  });

  test('removing an advance cascades matches, retains source records and restores direct expense funding', () => {
    const state = seeded(); const before = day(state); const sources = JSON.stringify(sourceTransactions(state));
    assert.equal(state.removeCashAdvance('advance-01'), true);
    assert.equal(state.removeCashAdvance('advance-01'), false);
    assert.equal(state.advanceMatches.length, 0);
    assert.equal(JSON.stringify(sourceTransactions(state)), sources);
    const after = day(state);
    assert.equal(after.outflowPaise, before.outflowPaise);
    assert.equal(after.directExpensePaise, after.expensePaise);
    assert.equal(after.advanceOutPaise, 0);
  });

  test('report filters combine date, kind, category, source, mode and case-insensitive search', () => {
    const state = seeded(); const rows = buildLedger(state).transactions;
    assert.equal(filterDailyTransactions(rows, { date }).length, 11);
    assert.equal(filterDailyTransactions(rows, { date, kind: 'income' }).length, 2);
    assert.equal(filterDailyTransactions(rows, { date, source: 'fleet', categoryId: 'expense-fuel', paymentModeId: 'unspecified', query: 'ARUN' }).length, 1);
    const cash = filterDailyTransactions(rows, { date, paymentModeId: 'pay-cash' });
    assert.equal(cash.length, 4);
    assert.equal(dailyTotals(cash).outflowPaise, 1980000);
    assert.equal(filterDailyTransactions(rows, { date: '2026-02-30' }).length, 0);
    assert.equal(filterDailyTransactions(rows, { date, kind: 'income', source: 'fleet' }).length, 0);
    state.salePayments.push({ ...state.salePayments[0] });
    assert.equal(buildLedger(state).transactions.length, rows.length);
    state.driverSalaryPayments.push({ id: state.salePayments[0].id, driverId: 'driver-arun', date, amountPaise: 100, paymentModeId: 'pay-cash' });
    assert.equal(buildLedger(state).transactions.length, rows.length + 1);
  });
}
