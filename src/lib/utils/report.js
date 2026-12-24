import { isDateKey } from './attendance.js';
import { toHundredths } from './sales.js';
import { purchaseTypeName } from './purchases.js';
import { contactLabel, personLabel } from './people.js';

export const reportSources = [{ value: 'sales', label: 'Sales receipts' }, { value: 'purchases', label: 'Bill payments' }, { value: 'fleet', label: 'Trip expenses' }, { value: 'salary', label: 'Driver salary' }, { value: 'advance-expenses', label: 'Spending from advances' }, { value: 'advances', label: 'Cash advances' }, { value: 'manual', label: 'Manual entries' }];
export const sourceName = source => reportSources.find(item => item.value === source)?.label ?? source;
export const advanceMatchSources = ['purchases', 'fleet', 'salary'];
export const normalizeParty = value => String(value ?? '').trim().replace(/\s+/g, ' ').toLowerCase();
const indexById = records => new Map(records.map(record => [record.id, record]));
const unique = rows => [...new Map(rows.map(row => [row.id, row])).values()];

export function sourceTransactions(state) {
  const sales = indexById(state.sales);
  const contacts = indexById(state.contacts ?? []);
  const purchases = indexById(state.purchases);
  const trips = indexById(state.trips);
  const employees = indexById(state.employees ?? []);
  const categories = indexById(state.masters.expenses);
  const income = state.salePayments.map(payment => {
    const sale = sales.get(payment.saleId);
    const contact = contacts.get(sale?.contactId);
    return { ...payment, id: `sales:${payment.id}`, originalId: payment.id, source: 'sales', kind: 'income', direction: 'in', categoryId: 'sales-receipts', categoryName: 'Sales receipts', reference: sale?.code ?? 'Sale receipt', title: 'Sale collection', party: contact ? contactLabel(contact) : 'F. contact', href: '/sales' };
  });
  const procurement = state.vendorPayments.map(payment => {
    const record = purchases.get(payment.purchaseId);
    const contact = contacts.get(record?.contactId);
    return { ...payment, id: `purchases:${payment.id}`, originalId: payment.id, source: 'purchases', kind: 'expense', direction: 'out', categoryId: record?.categoryId || `purchase-${record?.kind ?? 'other'}`, categoryName: record?.categoryId ? categories.get(record.categoryId)?.name ?? 'Operational expense' : purchaseTypeName(record?.kind), reference: record?.code ?? 'Bill payment', title: record?.item ?? 'Purchase / expense payment', party: contact ? contactLabel(contact) : 'F. contact', href: '/purchases' };
  });
  const fleet = state.tripExpenses.map(expense => {
    const trip = trips.get(expense.tripId);
    return { ...expense, id: `fleet:${expense.id}`, originalId: expense.id, source: 'fleet', kind: 'expense', direction: 'out', paymentModeId: '', categoryName: categories.get(expense.categoryId)?.name ?? 'Trip expense', reference: trip?.code ?? 'Trip expense', title: `${categories.get(expense.categoryId)?.name ?? 'Trip expense'} · ${trip?.destination ?? 'Trip'}`, party: employees.get(trip?.driverId)?.name ?? 'Driver', href: '/fleet' };
  });
  const salary = state.driverSalaryPayments.map(payment => ({ ...payment, id: `salary:${payment.id}`, originalId: payment.id, source: 'salary', kind: 'expense', direction: 'out', categoryId: 'driver-salary', categoryName: 'Trip salary', reference: 'Salary payment', title: payment.notes?.trim() || 'Trip salary payment', party: personLabel(employees.get(payment.driverId)) || 'Crew member', href: '/fleet' }));
  const advancesById = indexById(state.cashAdvances ?? []);
  const spending = (state.advanceExpenses ?? []).map(expense => {
    const advance = advancesById.get(expense.advanceId);
    const payeeContact = expense.paidToContactId ? contacts.get(expense.paidToContactId) : null;
    const payeeEmployee = expense.paidToId ? employees.get(expense.paidToId) : null;
    const party = payeeContact ? contactLabel(payeeContact) : payeeEmployee ? personLabel(payeeEmployee) : (expense.paidTo || advance?.partyName || 'Advance holder');
    return { ...expense, id: `advance-expenses:${expense.id}`, originalId: expense.id, source: 'advance-expenses', kind: 'expense', direction: 'out',
      categoryId: expense.categoryId || 'advance-spending', categoryName: categories.get(expense.categoryId)?.name ?? 'General expense',
      reference: advance?.code ?? 'Advance', title: expense.description, party, paymentModeId: '', href: '/expenses' };
  });
  const manual = (state.manualTransactions ?? []).map(row => {
    const party = row.contactId ? contactLabel(contacts.get(row.contactId)) : personLabel(employees.get(row.partyId));
    return {
      ...row, id: `manual:${row.id}`, originalId: row.id, source: 'manual', kind: row.direction === 'in' ? 'income' : 'expense', direction: row.direction,
      categoryId: row.categoryId || 'manual-entry',
      categoryName: row.categoryId ? categories.get(row.categoryId)?.name ?? 'General expense' : row.direction === 'in' ? 'Other income' : 'Other expense',
      reference: 'Manual entry', title: row.notes, party: party || 'Unknown party', href: '/expenses'
    };
  });
  return unique([...income, ...procurement, ...fleet, ...salary, ...spending, ...manual]);
}

// Matching annotates funding; it never creates or changes the source payment/expense.
export function assessAdvanceMatches(state, transactions = sourceTransactions(state), excludeId = '') {
  const advances = indexById(state.cashAdvances); const expenses = indexById(transactions.filter(row => row.kind === 'expense'));
  const usedAdvance = new Map(); const usedExpense = new Map(); const matches = [];
  for (const expense of state.advanceExpenses ?? []) {
    usedAdvance.set(expense.advanceId, (usedAdvance.get(expense.advanceId) ?? 0) + expense.amountPaise);
    usedExpense.set(`advance-expenses:${expense.id}`, expense.amountPaise);
  }
  for (const match of state.advanceMatches) {
    if (match.id === excludeId) continue;
    const advance = advances.get(match.advanceId); const expense = expenses.get(match.transactionId);
    let issue = '';
    if (!advance || advance.direction !== 'out') issue = 'The outgoing advance is no longer available.';
    else if (!expense) issue = 'The matched expense is no longer available.';
    else if (expense.date < advance.date) issue = 'The expense is now dated before the advance.';
    const availableAdvance = Math.max(0, (advance?.amountPaise ?? 0) - (usedAdvance.get(match.advanceId) ?? 0));
    const availableExpense = Math.max(0, (expense?.amountPaise ?? 0) - (usedExpense.get(match.transactionId) ?? 0));
    const appliedPaise = issue ? 0 : Math.max(0, Math.min(match.amountPaise, availableAdvance, availableExpense));
    if (!issue && appliedPaise < match.amountPaise) issue = 'Source amounts changed. Review this match; only the available amount is applied.';
    usedAdvance.set(match.advanceId, (usedAdvance.get(match.advanceId) ?? 0) + appliedPaise);
    usedExpense.set(match.transactionId, (usedExpense.get(match.transactionId) ?? 0) + appliedPaise);
    matches.push({ ...match, advance, expense, appliedPaise, issue });
  }
  return { matches, usedAdvance, usedExpense, issues: matches.filter(match => match.issue) };
}

export function buildLedger(state) {
  const sources = sourceTransactions(state);
  const assessment = assessAdvanceMatches(state, sources);
  const employeesById = indexById(state.employees ?? []);
  const contactsById = indexById(state.contacts ?? []);
  const advances = state.cashAdvances.map(advance => {
    const contact = advance.contactId ? contactsById.get(advance.contactId) : null;
    const partyPerson = advance.partyId ? employeesById.get(advance.partyId) : null;
    const party = contact ? contactLabel(contact) : partyPerson ? personLabel(partyPerson) : advance.partyName;
    return { ...advance, party, id: `advances:${advance.id}`, originalId: advance.id, source: 'advances', kind: 'advance', categoryId: advance.direction === 'out' ? 'advance-given' : 'advance-received', categoryName: advance.direction === 'out' ? 'Advance given' : 'Advance received', reference: advance.code, title: advance.purpose, href: '/expenses' };
  });
  const transactions = unique([...sources, ...advances]).map(row => {
    const fundedPaise = row.kind === 'expense' ? assessment.usedExpense.get(row.id) ?? 0 : 0;
    return { ...row, fundedPaise, cashInPaise: row.direction === 'in' ? row.amountPaise : 0, cashOutPaise: row.direction === 'out' ? row.amountPaise - fundedPaise : 0 };
  });
  return { transactions, assessment };
}

// Balances include every recorded cash movement, before any display filters.
export function balanceRegister(transactions, date) {
  if (!isDateKey(date)) return { rows: [], openingPaise: 0, closingPaise: 0 };
  const ordered = transactions.filter(row => isDateKey(row.date) && row.date <= date)
    .slice().sort((a, b) => a.date.localeCompare(b.date)
      || (a.createdAt ?? '').localeCompare(b.createdAt ?? '') || a.id.localeCompare(b.id));
  let balancePaise = 0; let openingPaise = 0; const rows = [];
  for (const row of ordered) {
    const movementPaise = row.cashInPaise - row.cashOutPaise;
    balancePaise += movementPaise;
    if (row.date < date) openingPaise = balancePaise;
    else rows.push({ ...row, movementPaise, balancePaise });
  }
  return { rows, openingPaise, closingPaise: balancePaise };
}

export function filterDailyTransactions(rows, { date, query = '', kind = 'all', source = 'all', categoryId = 'all', paymentModeId = 'all', person = 'all' }) {
  if (!isDateKey(date)) return [];
  const search = query.toLowerCase().trim();
  const personKey = normalizeParty(person);
  return rows.filter(row => row.date === date && (kind === 'all' || row.kind === kind) && (source === 'all' || row.source === source) && (categoryId === 'all' || row.categoryId === categoryId)
    && (paymentModeId === 'all' || (row.paymentModeId || 'unspecified') === paymentModeId)
    && (person === 'all' || normalizeParty(row.party) === personKey)
    && `${row.reference} ${row.title} ${row.party} ${row.categoryName} ${row.notes ?? ''}`.toLowerCase().includes(search))
    .sort((a, b) => a.source.localeCompare(b.source) || a.reference.localeCompare(b.reference) || a.id.localeCompare(b.id));
}

export function dailyTotals(rows) {
  const result = { inflowPaise: 0, outflowPaise: 0, netPaise: 0, incomePaise: 0, expensePaise: 0, directExpensePaise: 0, fundedExpensePaise: 0, advanceInPaise: 0, advanceOutPaise: 0, advanceCount: 0 };
  for (const row of rows) {
    result.inflowPaise += row.cashInPaise; result.outflowPaise += row.cashOutPaise;
    if (row.kind === 'income') result.incomePaise += row.amountPaise;
    if (row.kind === 'expense') { result.expensePaise += row.amountPaise; result.directExpensePaise += row.cashOutPaise; result.fundedExpensePaise += row.fundedPaise; }
    if (row.kind === 'advance') { result.advanceCount++; if (row.direction === 'in') result.advanceInPaise += row.amountPaise; else result.advanceOutPaise += row.amountPaise; }
  }
  result.netPaise = result.inflowPaise - result.outflowPaise;
  return result;
}

export function outstandingAsOf(state, date) {
  if (!isDateKey(date)) return { customerPaise: 0, vendorPaise: 0, salesCount: 0, purchaseCount: 0 };
  const received = new Map(); const paid = new Map();
  for (const payment of state.salePayments) if (payment.date <= date) received.set(payment.saleId, (received.get(payment.saleId) ?? 0) + payment.amountPaise);
  for (const payment of state.vendorPayments) if (payment.date <= date) paid.set(payment.purchaseId, (paid.get(payment.purchaseId) ?? 0) + payment.amountPaise);
  const sales = state.sales.filter(sale => sale.date <= date).map(sale => Math.max(0, sale.totalPaise - (received.get(sale.id) ?? 0)));
  const purchases = state.purchases.filter(record => record.date <= date).map(record => Math.max(0, record.amountPaise - (paid.get(record.id) ?? 0)));
  return { customerPaise: sales.reduce((sum, value) => sum + value, 0), vendorPaise: purchases.reduce((sum, value) => sum + value, 0), salesCount: sales.filter(value => value > 0).length, purchaseCount: purchases.filter(value => value > 0).length };
}

export function validateManualTransaction(draft, state) {
  const errors = {};
  const previous = draft.id ? (state.manualTransactions ?? []).find(row => row.id === draft.id) : null;
  if (draft.id && !previous) errors.record = 'This transaction is no longer available.';
  if (!isDateKey(draft.date)) errors.date = 'Choose a valid transaction date.';
  if (!['in', 'out'].includes(draft.direction)) errors.direction = 'Choose money in or money out.';
  const hasEmp = Boolean(draft.partyId);
  const hasContact = Boolean(draft.contactId);
  if (hasEmp === hasContact) errors.partyId = 'Choose either an employee or an F. contact.';
  else if (hasEmp && !(state.employees ?? []).some(employee => employee.id === draft.partyId && (employee.active || previous?.partyId === employee.id))) errors.partyId = 'Choose an active employee.';
  else if (hasContact && !(state.contacts ?? []).some(contact => contact.id === draft.contactId && (contact.active !== false || previous?.contactId === contact.id))) errors.partyId = 'Choose an active F. contact.';
  const amount = toHundredths(draft.amount);
  if (!amount) errors.amount = 'Enter an amount above zero, with up to 2 decimal places.';
  if (!state.masters.payments.some(mode => mode.id === draft.paymentModeId && (mode.active || previous?.paymentModeId === mode.id))) errors.paymentModeId = 'Choose an active payment mode.';
  if (draft.categoryId && !state.masters.expenses.some(category => category.id === draft.categoryId && (category.active || previous?.categoryId === category.id))) errors.categoryId = 'Choose an active category.';
  const text = typeof draft.notes === 'string' ? draft.notes.trim() : '';
  if (!text) errors.notes = 'Enter what this transaction was for.';
  else if (draft.notes.length > 250) errors.notes = 'Keep transaction text within 250 characters.';
  return errors;
}

export function validateCashAdvance(draft, state) {
  const errors = {}; const previous = draft.id ? state.cashAdvances.find(advance => advance.id === draft.id) : null;
  if (draft.id && !previous) errors.record = 'This advance is no longer available.';
  if (!isDateKey(draft.date)) errors.date = 'Choose a valid advance date.';
  if (!['in', 'out'].includes(draft.direction)) errors.direction = 'Choose advance given or advance received.';
  if (draft.partyId && draft.contactId) errors.partyName = 'Choose either an employee or an F. contact.';
  if (!draft.partyName?.trim()) errors.partyName = 'Enter who gave or received the advance.';
  else if (draft.partyName.trim().length > 80) errors.partyName = 'Keep the name within 80 characters.';
  if (!draft.purpose?.trim()) errors.purpose = 'Enter a short purpose.';
  else if (draft.purpose.trim().length > 120) errors.purpose = 'Keep the purpose within 120 characters.';
  const amount = toHundredths(draft.amount);
  if (!amount) errors.amount = 'Enter an amount above zero, with up to 2 decimal places.';
  if (!state.masters.payments.some(mode => mode.id === draft.paymentModeId && (mode.active || previous?.paymentModeId === mode.id))) errors.paymentModeId = 'Choose an active payment mode.';
  if ((draft.notes ?? '').length > 500) errors.notes = 'Keep notes within 500 characters.';
  const links = state.advanceMatches.filter(match => match.advanceId === draft.id);
  const spending = (state.advanceExpenses ?? []).filter(expense => expense.advanceId === draft.id);
  if (previous && spending.length) {
    if (draft.direction !== 'out') errors.direction = 'Remove recorded spending before changing this to money received.';
    if (amount !== null && amount < spending.reduce((sum, expense) => sum + expense.amountPaise, 0) + links.reduce((sum, match) => sum + match.amountPaise, 0)) errors.amount = 'Amount cannot fall below the recorded spending.';
    if (spending.some(expense => expense.date < draft.date)) errors.date = 'The advance date cannot be after its recorded spending.';
  }
  if (previous && links.length) {
    if (draft.direction !== previous.direction) errors.direction = 'Remove expense matches before changing the advance direction.';
    if (amount !== null && amount < links.reduce((sum, match) => sum + match.amountPaise, 0)) errors.amount = 'Amount cannot fall below its expense matches. Edit or remove those matches first.';
    const expenses = indexById(sourceTransactions(state));
    if (links.some(match => expenses.get(match.transactionId)?.date < draft.date)) errors.date = 'Advance date cannot be after a matched expense date.';
  }
  return errors;
}

export function validateAdvanceMatch(draft, state) {
  const errors = {};
  const existing = draft.id ? state.advanceMatches.find(match => match.id === draft.id) : null;
  if (draft.id && (!existing || existing.advanceId !== draft.advanceId)) errors.record = 'This expense match is no longer available.';
  const advance = state.cashAdvances.find(item => item.id === draft.advanceId);
  const transactions = sourceTransactions(state);
  const expense = transactions.find(row => row.id === draft.transactionId && row.kind === 'expense' && advanceMatchSources.includes(row.source));
  const assessment = assessAdvanceMatches(state, transactions, draft.id);
  if (!advance || advance.direction !== 'out') errors.record = 'Only an outgoing advance can fund an expense.';
  if (!expense) errors.transactionId = 'Choose an existing expense or payment.';
  else if (advance && expense.date < advance.date) errors.transactionId = 'The expense cannot be dated before this advance.';
  if (state.advanceMatches.some(match => match.id !== draft.id && match.advanceId === draft.advanceId && match.transactionId === draft.transactionId)) errors.transactionId = 'This expense is already matched to this advance. Edit that match instead.';
  const amount = toHundredths(draft.amount);
  if (!amount) errors.amount = 'Enter an amount above zero, with up to 2 decimal places.';
  else if (advance && amount > advance.amountPaise - (assessment.usedAdvance.get(advance.id) ?? 0)) errors.amount = 'This exceeds the advance amount available to match.';
  else if (expense && amount > expense.amountPaise - (assessment.usedExpense.get(expense.id) ?? 0)) errors.amount = 'This exceeds the unmatched part of the expense.';
  return errors;
}

export function availableAdvances(state) {
  const assessment = assessAdvanceMatches(state);
  return state.cashAdvances.filter(advance => advance.direction === 'out').map(advance => ({
    ...advance, usedPaise: assessment.usedAdvance.get(advance.id) ?? 0,
    availablePaise: Math.max(0, advance.amountPaise - (assessment.usedAdvance.get(advance.id) ?? 0))
  }));
}

export function validateAdvanceExpense(draft, state) {
  const errors = {}; const existing = (state.advanceExpenses ?? []).find(expense => expense.id === draft.id);
  const advance = availableAdvances(state).find(advance => advance.id === draft.advanceId);
  if (draft.id && (!existing || existing.advanceId !== draft.advanceId)) errors.record = 'This expense is no longer available.';
  if (!advance) errors.record = 'Choose an advance that was given out.';
  if (!isDateKey(draft.date) || (advance && draft.date < advance.date)) errors.date = 'Choose an expense date on or after the advance.';
  if (!draft.description?.trim() || draft.description.trim().length > 120) errors.description = 'Describe the expense within 120 characters.';
  const amount = toHundredths(draft.amount);
  if (!amount) errors.amount = 'Enter an amount above zero, with up to two decimal places.';
  else if (advance && amount > advance.availablePaise + (existing?.amountPaise ?? 0)) errors.amount = 'This exceeds the remaining advance balance.';
  if (draft.paidToId && draft.paidToContactId) errors.paidTo = 'Choose either an employee or an F. contact.';
  if ((draft.paidTo ?? '').length > 80) errors.paidTo = 'Keep the payee within 80 characters.';
  if ((draft.notes ?? '').length > 500) errors.notes = 'Keep notes within 500 characters.';
  if (draft.categoryId && !state.masters.expenses.some(category => category.id === draft.categoryId && (category.active || existing?.categoryId === category.id))) errors.categoryId = 'Choose an active category.';
  return errors;
}

export function advanceFunding(draft, state, paymentAmount) {
  if (!draft.advanceId) return { errors: {}, amountPaise: 0 };
  const errors = {}; const advance = availableAdvances(state).find(item => item.id === draft.advanceId);
  const payment = toHundredths(paymentAmount);
  const amount = draft.advanceAmount === undefined || draft.advanceAmount === '' || draft.advanceAmount === null
    ? Math.min(advance?.availablePaise ?? 0, payment ?? 0) : toHundredths(draft.advanceAmount);
  if (!advance) errors.advanceId = 'Choose an available advance.';
  else if (draft.date < advance.date) errors.advanceId = 'The payment must be dated on or after the advance.';
  if (!amount || amount > (advance?.availablePaise ?? 0) || amount > (payment ?? 0)) errors.advanceAmount = 'Use an amount within the payment and available advance balance.';
  return { errors, amountPaise: amount ?? 0 };
}
