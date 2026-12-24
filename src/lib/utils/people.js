import { toHundredths } from './sales.js';

export const personTagPresets = [
  { value: 'E', label: 'E · Daily worker' },
  { value: 'EH', label: 'EH · Monthly / Hindi worker' }
];

export function personTagOptions(currentTag = '') {
  const normalized = String(currentTag ?? '').trim().toUpperCase();
  if (!normalized || normalized.startsWith('F') || personTagPresets.some(option => option.value === normalized)) {
    return personTagPresets;
  }
  return [...personTagPresets, { value: normalized, label: `${normalized} · Custom tag` }];
}

export function stripFPrefix(value) {
  return String(value ?? '').trim().replace(/^f\.\s*/i, '').replace(/\s+/g, ' ');
}

export function normalizePartyKey(value) {
  return stripFPrefix(value).toLowerCase();
}

export function personLabel(person) {
  if (!person) return '';
  const tags = typeof person.tags === 'string' ? person.tags.trim().toUpperCase() : '';
  return tags ? `${tags}.${person.name}` : person.name;
}

export function contactLabel(contact) {
  if (!contact) return '';
  const clean = stripFPrefix(contact.name);
  return clean ? `F.${clean}` : '';
}

export function isAttendanceEmployee(employee) {
  return Boolean(employee?.active && String(employee?.tags ?? 'E').toUpperCase().includes('E'));
}

export function isEHEmployee(employee) {
  return String(employee?.tags ?? '').toUpperCase().includes('EH');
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

export function contactOptions(contacts = [], selectedId = '') {
  return [
    ...contacts
      .filter(contact => contact.active !== false || contact.id === selectedId)
      .slice()
      .sort((a, b) => normalizePartyKey(a.name).localeCompare(normalizePartyKey(b.name)))
      .map(contact => ({
        value: contact.id,
        label: `${contactLabel(contact)}${contact.gpayLast4 ? ` · GPay ••••${contact.gpayLast4}` : ''}${contact.active === false ? ' (inactive)' : ''}`
      })),
    { value: 'new', label: '+ New F. contact' }
  ];
}

export function encodePartyRef(partyId = '', contactId = '') {
  if (contactId) return `contact:${contactId}`;
  if (partyId) return `employee:${partyId}`;
  return '';
}

export function decodePartyRef(value = '') {
  if (typeof value !== 'string') return { partyId: '', contactId: '' };
  if (value.startsWith('contact:')) return { partyId: '', contactId: value.slice(8) };
  if (value.startsWith('employee:')) return { partyId: value.slice(9), contactId: '' };
  return { partyId: value, contactId: '' };
}

export function partySelectOptions(contacts = [], employees = [], selectedValue = '') {
  const { partyId, contactId } = decodePartyRef(selectedValue);
  const financeRows = contacts
    .filter(contact => contact.active !== false || contact.id === contactId)
    .slice()
    .sort((a, b) => normalizePartyKey(a.name).localeCompare(normalizePartyKey(b.name)))
    .map(contact => ({
      value: `contact:${contact.id}`,
      label: `${contactLabel(contact)} · F. contact${contact.active === false ? ' (inactive)' : ''}`
    }));
  const workerRows = employees
    .filter(person => person.active || person.id === partyId)
    .slice()
    .sort((a, b) => a.name.localeCompare(b.name))
    .map(person => ({
      value: `employee:${person.id}`,
      label: `${personLabel(person)} · ${person.code}${person.active ? '' : ' (inactive)'}`
    }));
  return [...financeRows, ...workerRows];
}

export function validateGpayLast4(value) {
  const digits = String(value ?? '').replace(/\s/g, '');
  if (!digits) return '';
  if (!/^\d{4}$/.test(digits)) return 'Enter exactly 4 digits for the GPay account, or leave blank.';
  return '';
}

export function validateContact(draft, contacts = []) {
  const errors = {};
  const previous = draft.id ? contacts.find(contact => contact.id === draft.id) : null;
  if (draft.id && !previous) errors.record = 'This F. contact is no longer available.';
  const name = stripFPrefix(draft.name);
  if (!name) errors.name = 'Enter the contact name.';
  else if (name.length > 80) errors.name = 'Keep the name within 80 characters.';
  else if (contacts.some(contact => contact.id !== draft.id && normalizePartyKey(contact.name) === name.toLowerCase())) {
    errors.name = 'This F. contact already exists. Edit the existing record instead.';
  }
  const details = typeof draft.details === 'string' ? draft.details.trim() : previous?.details ?? '';
  if (details.length > 500) errors.details = 'Keep details within 500 characters.';
  const rawGpay = draft.gpayLast4 === undefined ? (previous?.gpayLast4 ?? '') : String(draft.gpayLast4 ?? '').replace(/\s/g, '');
  const gpayError = validateGpayLast4(rawGpay);
  if (gpayError) errors.gpayLast4 = gpayError;
  return {
    errors,
    values: {
      name,
      details,
      gpayLast4: rawGpay,
      active: typeof draft.active === 'boolean' ? draft.active : previous?.active !== false
    }
  };
}

export function validateEmployee(draft, employees = []) {
  const errors = {};
  const previous = draft.id ? employees.find(employee => employee.id === draft.id) : null;
  if (draft.id && !previous) errors.record = 'This employee is no longer available.';
  const name = typeof draft.name === 'string' ? draft.name.trim().replace(/\s+/g, ' ') : '';
  if (!name) errors.name = 'Enter the employee’s name.';
  else if (name.length > 80) errors.name = 'Keep the name within 80 characters.';
  const tags = (draft.tags === undefined ? previous?.tags ?? 'E' : String(draft.tags)).trim().toUpperCase() || 'E';
  if (tags.startsWith('F')) errors.tags = 'Use F. Contacts for vendors, customers and finance contacts.';
  else if (!/^[A-Z]{1,6}$/.test(tags)) errors.tags = 'Use 1–6 uppercase tag letters, such as E or EH.';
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

export function contactTransactions(contactId, state = {}) {
  const contacts = state.contacts ?? [];
  const contact = contacts.find(item => item.id === contactId);
  if (!contact) return [];
  const modes = new Map((state.masters?.payments ?? []).map(mode => [mode.id, mode.name]));
  const categories = new Map((state.masters?.expenses ?? []).map(cat => [cat.id, cat.name]));
  const sales = new Map((state.sales ?? []).map(sale => [sale.id, sale]));
  const purchases = new Map((state.purchases ?? []).map(purchase => [purchase.id, purchase]));
  const rows = [];

  for (const payment of state.salePayments ?? []) {
    const sale = sales.get(payment.saleId);
    if (!sale || sale.contactId !== contactId) continue;
    rows.push({
      id: `sale:${payment.id}`,
      date: payment.date,
      direction: 'in',
      source: 'sales',
      typeLabel: 'Sale receipt',
      title: payment.notes || `Collection for ${sale.code}`,
      subtitle: sale.code,
      modeName: modes.get(payment.paymentModeId) ?? '—',
      amountPaise: payment.amountPaise,
      status: 'Received'
    });
  }

  for (const payment of state.vendorPayments ?? []) {
    const purchase = purchases.get(payment.purchaseId);
    if (!purchase || purchase.contactId !== contactId) continue;
    rows.push({
      id: `purchase:${payment.id}`,
      date: payment.date,
      direction: 'out',
      source: 'purchases',
      typeLabel: 'Bill payment',
      title: payment.notes || purchase.item || `Payment for ${purchase.code}`,
      subtitle: purchase.code,
      modeName: modes.get(payment.paymentModeId) ?? '—',
      amountPaise: payment.amountPaise,
      status: 'Paid'
    });
  }

  for (const row of state.manualTransactions ?? []) {
    if (row.contactId !== contactId) continue;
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

  for (const advance of state.cashAdvances ?? []) {
    if (advance.contactId !== contactId) continue;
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
    if (expense.paidToContactId !== contactId) continue;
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

  return rows.sort((a, b) => b.date.localeCompare(a.date) || a.id.localeCompare(b.id));
}

export function employeeTransactions(employeeId, state = {}) {
  const employees = state.employees ?? [];
  const person = employees.find(item => item.id === employeeId);
  if (!person) return [];
  const modes = new Map((state.masters?.payments ?? []).map(mode => [mode.id, mode.name]));
  const tasks = new Map((state.masters?.tasks ?? []).map(task => [task.id, task.name]));
  const categories = new Map((state.masters?.expenses ?? []).map(cat => [cat.id, cat.name]));
  const rows = [];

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
    if (advance.partyId !== employeeId) continue;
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
    if (expense.paidToId !== employeeId) continue;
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
        subtitle: due > 0 ? 'Due remaining' : 'Settled',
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
        subtitle: due > 0 ? 'Due remaining' : 'Settled',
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
