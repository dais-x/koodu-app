import { toHundredths } from './sales.js';

export const personTagPresets = [
  { value: 'E', label: 'E · Daily worker' },
  { value: 'EH', label: 'EH · Monthly / Hindi worker' },
  { value: 'F', label: 'F · Shop / Finance' }
];

export function personTagOptions(currentTag = '') {
  const normalized = String(currentTag ?? '').trim().toUpperCase();
  if (!normalized || personTagPresets.some(option => option.value === normalized)) {
    return personTagPresets;
  }
  return [...personTagPresets, { value: normalized, label: `${normalized} · Custom tag` }];
}

export function personLabel(person) {
  if (!person) return '';
  const tags = typeof person.tags === 'string' ? person.tags.trim().toUpperCase() : '';
  return tags ? `${tags}.${person.name}` : person.name;
}

export function isAttendanceEmployee(employee) {
  return Boolean(employee?.active && String(employee?.tags ?? 'E').toUpperCase().includes('E'));
}

export function isEHEmployee(employee) {
  return String(employee?.tags ?? '').toUpperCase().includes('EH');
}

export function hasFinanceTag(employee) {
  return String(employee?.tags ?? '').toUpperCase().startsWith('F');
}

export function isFinancePerson(employee) {
  return Boolean(employee?.active && hasFinanceTag(employee));
}

export function employeeWageType(employee) {
  const tags = String(employee?.tags ?? 'E').toUpperCase();
  if (tags.includes('EH')) return 'monthly';
  if (tags.includes('E')) return 'daily';
  return '';
}

export function employeeCategoryLabel(employee) {
  const tags = String(employee?.tags ?? 'E').toUpperCase();
  if (tags.includes('EH')) return 'EH · Monthly wage';
  if (tags.startsWith('F')) return 'F · Finance';
  if (tags.includes('E')) return 'E · Daily wage';
  return tags;
}

export function normalizeAadhar(value) {
  return String(value ?? '').replace(/[\s-]/g, '');
}

export function formatAadhar(value) {
  const digits = normalizeAadhar(value);
  if (!digits) return '';
  return digits.replace(/(\d{4})(?=\d)/g, '$1 ').trim();
}

export function maskAadhar(value) {
  const digits = normalizeAadhar(value);
  if (!digits) return '';
  if (digits.length < 4) return '•'.repeat(digits.length);
  return `•••• •••• ${digits.slice(-4)}`;
}

export function validateAadhar(value) {
  const digits = normalizeAadhar(value);
  if (!digits) return '';
  if (!/^\d{12}$/.test(digits)) return 'Enter a valid 12-digit Aadhar number, or leave blank.';
  return '';
}

export function financePersonOptions(employees = [], selectedId = '') {
  const eligible = employees.filter(person => person.active || person.id === selectedId);
  const finance = eligible.filter(hasFinanceTag).sort((a, b) => a.name.localeCompare(b.name));
  const others = eligible.filter(person => !hasFinanceTag(person)).sort((a, b) => a.name.localeCompare(b.name));
  return [
    ...finance.map(person => ({
      value: person.id,
      label: `${personLabel(person)} · Finance${person.active ? '' : ' (inactive)'}`
    })),
    ...others.map(person => ({
      value: person.id,
      label: `${personLabel(person)} · ${person.code}${person.active ? '' : ' (inactive)'}`
    }))
  ];
}

export function validateEmployee(draft, employees = []) {
  const errors = {};
  const previous = draft.id ? employees.find(employee => employee.id === draft.id) : null;
  if (draft.id && !previous) errors.record = 'This employee is no longer available.';
  const name = typeof draft.name === 'string' ? draft.name.trim().replace(/\s+/g, ' ') : '';
  if (!name) errors.name = 'Enter the employee’s name.';
  else if (name.length > 80) errors.name = 'Keep the name within 80 characters.';
  const tags = (draft.tags === undefined ? previous?.tags ?? 'E' : String(draft.tags)).trim().toUpperCase() || 'E';
  if (!/^[A-Z]{1,6}$/.test(tags)) errors.tags = 'Use 1–6 uppercase tag letters, such as E, EH or F.';
  const details = typeof draft.details === 'string' ? draft.details.trim() : previous?.details ?? '';
  if (details.length > 500) errors.details = 'Keep details within 500 characters.';

  let defaultWagePaise = previous?.defaultWagePaise ?? 0;
  if (draft.defaultWage !== undefined) {
    if (draft.defaultWage === '' || draft.defaultWage === null) defaultWagePaise = 0;
    else {
      const parsed = toHundredths(draft.defaultWage);
      if (parsed === null) errors.defaultWage = 'Enter zero or a positive wage amount with up to 2 decimal places.';
      else defaultWagePaise = parsed;
    }
  } else if (draft.defaultWagePaise !== undefined) {
    if (Number.isSafeInteger(draft.defaultWagePaise) && draft.defaultWagePaise >= 0) defaultWagePaise = draft.defaultWagePaise;
    else errors.defaultWage = 'Enter zero or a positive wage amount.';
  }

  let aadharNumber = previous?.aadharNumber ?? '';
  if (draft.aadharNumber !== undefined) {
    const aadharError = validateAadhar(draft.aadharNumber);
    if (aadharError) errors.aadharNumber = aadharError;
    else aadharNumber = normalizeAadhar(draft.aadharNumber);
  }

  return {
    errors,
    values: {
      name,
      tags,
      details,
      defaultWagePaise,
      aadharNumber,
      active: typeof draft.active === 'boolean' ? draft.active : previous?.active ?? true
    }
  };
}

export function normalizePartyKey(value) {
  return String(value ?? '').trim().replace(/^f\.\s*/i, '').replace(/\s+/g, ' ').toLowerCase();
}

/**
 * Unified dropdown options for everyone the farm deals with:
 * F. contacts, vendors, and customers — deduplicated by name (ignoring "F." prefix).
 * Value is the existing customer/vendor ID when present, or `party:<name>` so forms
 * automatically create the linked row on save with zero duplicate mental models.
 */
export function dealPartyOptions(state = {}, target = 'vendor') {
  const existing = target === 'customer' ? (state.customers ?? []) : (state.vendors ?? []);
  const others = target === 'customer' ? (state.vendors ?? []) : (state.customers ?? []);
  const byKey = new Map();
  const seen = new Map();

  for (const row of existing) {
    const key = normalizePartyKey(row.name);
    if (!key) continue;
    byKey.set(key, row);
    seen.set(key, { value: row.id, label: row.name, sortKey: key });
  }
  for (const person of (state.employees ?? []).filter(hasFinanceTag)) {
    const label = personLabel(person);
    const key = normalizePartyKey(person.name);
    if (!key) continue;
    if (byKey.has(key)) {
      const match = byKey.get(key);
      seen.set(key, { value: match.id, label: `${label}${person.active ? '' : ' (inactive)'}`, sortKey: key });
    } else if (person.active) {
      seen.set(key, { value: `party:${label}`, label, sortKey: key });
    }
  }
  for (const row of others) {
    const key = normalizePartyKey(row.name);
    if (!key || seen.has(key)) continue;
    seen.set(key, { value: `party:${row.name}`, label: row.name, sortKey: key });
  }

  return [
    ...[...seen.values()].sort((a, b) => a.sortKey.localeCompare(b.sortKey)).map(({ value, label }) => ({ value, label })),
    { value: 'new', label: '+ New F. contact' }
  ];
}

const normName = normalizePartyKey;

export function employeeTransactions(employeeId, state = {}) {
  const employees = state.employees ?? [];
  const person = employees.find(item => item.id === employeeId);
  if (!person) return [];
  const modes = new Map((state.masters?.payments ?? []).map(mode => [mode.id, mode.name]));
  const tasks = new Map((state.masters?.tasks ?? []).map(task => [task.id, task.name]));
  const categories = new Map((state.masters?.expenses ?? []).map(cat => [cat.id, cat.name]));
  const sales = new Map((state.sales ?? []).map(sale => [sale.id, sale]));
  const customers = new Map((state.customers ?? []).map(customer => [customer.id, customer]));
  const purchases = new Map((state.purchases ?? []).map(purchase => [purchase.id, purchase]));
  const vendors = new Map((state.vendors ?? []).map(vendor => [vendor.id, vendor]));
  const labelKey = normName(personLabel(person));
  const nameKey = normName(person.name);
  const matchesPerson = (id, name) => (id ? id === employeeId : (Boolean(name) && (normName(name) === labelKey || normName(name) === nameKey)));
  const rows = [];

  for (const payment of state.salePayments ?? []) {
    const sale = sales.get(payment.saleId);
    const customer = sale ? customers.get(sale.customerId) : null;
    if (!customer || !matchesPerson('', customer.name)) continue;
    rows.push({
      id: `sale:${payment.id}`,
      date: payment.date,
      direction: 'in',
      source: 'sales',
      typeLabel: 'Sale receipt',
      title: payment.notes || `Collection for ${sale?.code ?? 'sale'}`,
      subtitle: sale?.code ?? 'Sales',
      modeName: modes.get(payment.paymentModeId) ?? '—',
      amountPaise: payment.amountPaise,
      status: 'Received'
    });
  }

  for (const payment of state.vendorPayments ?? []) {
    const purchase = purchases.get(payment.purchaseId);
    const vendor = purchase ? vendors.get(purchase.vendorId) : null;
    if (!vendor || !matchesPerson('', vendor.name)) continue;
    rows.push({
      id: `purchase:${payment.id}`,
      date: payment.date,
      direction: 'out',
      source: 'purchases',
      typeLabel: 'Vendor payment',
      title: payment.notes || purchase?.item || `Payment for ${purchase?.code ?? 'purchase'}`,
      subtitle: purchase?.code ?? 'Purchases',
      modeName: modes.get(payment.paymentModeId) ?? '—',
      amountPaise: payment.amountPaise,
      status: 'Paid'
    });
  }

  for (const row of state.manualTransactions ?? []) {
    if (row.partyId !== employeeId) continue;
    rows.push({
      id: `manual:${row.id}`,
      date: row.date,
      direction: row.direction,
      source: 'manual',
      typeLabel: 'Manual entry',
      title: row.notes || 'Manual transaction',
      subtitle: row.categoryId ? (categories.get(row.categoryId) ?? 'General') : (row.direction === 'in' ? 'Money received' : 'Money paid'),
      modeName: modes.get(row.paymentModeId) ?? '—',
      amountPaise: row.amountPaise,
      status: row.direction === 'in' ? 'Received' : 'Paid'
    });
  }

  for (const payment of state.driverSalaryPayments ?? []) {
    if (payment.driverId !== employeeId) continue;
    rows.push({
      id: `salary:${payment.id}`,
      date: payment.date,
      direction: 'out',
      source: 'salary',
      typeLabel: 'Driver salary',
      title: payment.notes || 'Driver trip salary payment',
      subtitle: 'Fleet salary',
      modeName: modes.get(payment.paymentModeId) ?? '—',
      amountPaise: payment.amountPaise,
      status: 'Paid'
    });
  }

  for (const advance of state.cashAdvances ?? []) {
    if (!matchesPerson(advance.partyId, advance.partyName)) continue;
    rows.push({
      id: `advance:${advance.id}`,
      date: advance.date,
      direction: advance.direction,
      source: 'advances',
      typeLabel: advance.direction === 'out' ? 'Advance given' : 'Advance received',
      title: advance.purpose || advance.code,
      subtitle: advance.code,
      modeName: modes.get(advance.paymentModeId) ?? '—',
      amountPaise: advance.amountPaise,
      status: advance.direction === 'out' ? 'Paid' : 'Received'
    });
  }

  for (const expense of state.advanceExpenses ?? []) {
    if (!matchesPerson(expense.paidToId, expense.paidTo)) continue;
    rows.push({
      id: `advance-expense:${expense.id}`,
      date: expense.date,
      direction: 'out',
      source: 'advance-expenses',
      typeLabel: 'Advance spending',
      title: expense.description || 'Expense from advance',
      subtitle: categories.get(expense.categoryId) ?? 'General expense',
      modeName: 'Advance balance',
      amountPaise: expense.amountPaise,
      status: 'Paid'
    });
  }

  for (const record of state.attendance ?? []) {
    if (record.employeeId !== employeeId) continue;
    const taskName = tasks.get(record.taskId) ?? 'Work';
    if ((record.wagePaidPaise ?? 0) > 0) {
      const due = Math.max(0, (record.wagePaise ?? 0) - (record.wagePaidPaise ?? 0));
      rows.push({
        id: `wage:${record.id}`,
        date: record.date,
        direction: 'out',
        source: 'wage',
        typeLabel: 'Daily wage',
        title: `${taskName} wage payment`,
        subtitle: due > 0 ? `Due remaining` : 'Settled',
        modeName: 'Attendance wage',
        amountPaise: record.wagePaidPaise,
        status: due > 0 ? 'Partial' : 'Paid'
      });
    }
    if (record.schoolDuty && (record.petrolPaidPaise ?? 0) > 0) {
      const due = Math.max(0, (record.petrolExpensePaise ?? 0) - (record.petrolPaidPaise ?? 0));
      rows.push({
        id: `petrol:${record.id}`,
        date: record.date,
        direction: 'out',
        source: 'petrol',
        typeLabel: 'School duty petrol',
        title: 'Petrol expense reimbursement',
        subtitle: due > 0 ? `Due remaining` : 'Settled',
        modeName: 'Attendance petrol',
        amountPaise: record.petrolPaidPaise,
        status: due > 0 ? 'Partial' : 'Paid'
      });
    }
  }

  return rows.sort((a, b) => b.date.localeCompare(a.date) || a.id.localeCompare(b.id));
}

export function transactionSummary(rows = []) {
  let receivedPaise = 0;
  let paidPaise = 0;
  for (const row of rows) {
    if (row.direction === 'in') receivedPaise += row.amountPaise;
    else paidPaise += row.amountPaise;
  }
  return { count: rows.length, receivedPaise, paidPaise, netPaise: paidPaise - receivedPaise };
}
