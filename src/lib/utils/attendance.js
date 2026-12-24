import { personLabel } from './people.js';
import { toHundredths } from './sales.js';

export function localDateKey(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

export function isDateKey(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T12:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function shiftDate(value, days) {
  const date = new Date(`${value}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export function normalizeWorkItems(workItems, fallbackNotes = '') {
  if (Array.isArray(workItems)) {
    return workItems.map(item => String(item ?? '').trim()).filter(Boolean);
  }
  if (typeof fallbackNotes === 'string' && fallbackNotes.trim()) {
    return fallbackNotes.split(/\r?\n/).map(item => item.trim()).filter(Boolean);
  }
  return [];
}

export function dayPaymentStatus(totalPaise = 0, paidPaise = 0) {
  if (totalPaise <= 0) return 'none';
  if (paidPaise >= totalPaise) return 'paid';
  if (paidPaise > 0) return 'partial';
  return 'unpaid';
}

function parseOptionalPaise(amountValue, paiseValue, previousPaise = 0) {
  if (amountValue !== undefined) {
    if (amountValue === '' || amountValue === null) return 0;
    return toHundredths(amountValue);
  }
  if (paiseValue !== undefined) {
    if (paiseValue === '' || paiseValue === null) return 0;
    return Number.isSafeInteger(paiseValue) && paiseValue >= 0 ? paiseValue : null;
  }
  return previousPaise ?? 0;
}

export function validateAttendance(record, { employees, tasks, records }) {
  const errors = {};
  const previous = record.id ? records.find(item => item.id === record.id) : null;
  if (record.id && !previous) errors.record = 'This check-in is no longer available.';
  if (previous && (previous.employeeId !== record.employeeId || previous.date !== record.date)) {
    errors.record = 'The employee and date cannot be changed. Remove this check-in and add the correct one.';
  }
  if (!isDateKey(record.date)) errors.date = 'Choose a valid attendance date.';
  const employee = employees.find(item => item.id === record.employeeId);
  if (!employee || !employee.active || !(employee.tags ?? 'E').toUpperCase().includes('E')) errors.employeeId = 'Choose an employee.';
  const task = tasks.find(item => item.id === record.taskId);
  if (!task || (!task.active && previous?.taskId !== record.taskId)) errors.taskId = 'Choose an active primary task type.';
  if (records.some(item => item.id !== record.id && item.date === record.date && item.employeeId === record.employeeId)) {
    errors.employeeId = 'This employee is already checked in for this date. Edit the existing record instead.';
  }
  const sameWorkItems = previous && Array.isArray(record.workItems) && Array.isArray(previous.workItems)
    && record.workItems.length === previous.workItems.length
    && record.workItems.every((item, idx) => item === previous.workItems[idx]);
  const notesChanged = previous && typeof record.notes === 'string' && record.notes !== previous.notes;
  if (Array.isArray(record.workItems) && !(notesChanged && sameWorkItems)) {
    const cleaned = record.workItems.map(item => String(item ?? '').trim()).filter(Boolean);
    if (cleaned.some(item => item.length > 200)) errors.notes = 'Keep each work item within 200 characters.';
    else if (cleaned.join('\n').length > 500) errors.notes = 'Keep total accomplishment notes within 500 characters.';
  } else if (typeof record.notes !== 'string' || record.notes.length > 500) {
    errors.notes = 'Keep accomplishment notes within 500 characters.';
  }

  const wagePaise = parseOptionalPaise(record.wage, record.wagePaise, previous?.wagePaise ?? 0);
  if (wagePaise === null) errors.wage = 'Enter zero or a positive wage amount with up to 2 decimal places.';
  const wagePaidPaise = parseOptionalPaise(record.wagePaid, record.wagePaidPaise, previous?.wagePaidPaise ?? 0);
  if (wagePaidPaise === null) errors.wagePaid = 'Enter zero or a positive paid wage amount with up to 2 decimal places.';
  else if (wagePaise !== null && wagePaidPaise > wagePaise) errors.wagePaid = 'Paid wage cannot exceed the day’s wage.';

  const schoolDuty = record.schoolDuty !== undefined ? Boolean(record.schoolDuty) : Boolean(previous?.schoolDuty);
  const petrolExpensePaise = schoolDuty
    ? parseOptionalPaise(record.petrolExpense, record.petrolExpensePaise, previous?.petrolExpensePaise ?? 0)
    : 0;
  if (petrolExpensePaise === null) errors.petrolExpense = 'Enter zero or a positive petrol expense with up to 2 decimal places.';
  const petrolPaidPaise = schoolDuty
    ? parseOptionalPaise(record.petrolPaid, record.petrolPaidPaise, previous?.petrolPaidPaise ?? 0)
    : 0;
  if (petrolPaidPaise === null) errors.petrolPaid = 'Enter zero or a positive paid petrol amount with up to 2 decimal places.';
  else if (petrolExpensePaise !== null && petrolPaidPaise > petrolExpensePaise) errors.petrolPaid = 'Paid petrol cannot exceed the petrol expense.';

  return errors;
}

export function historyRangeError(from, to) {
  if ((from && !isDateKey(from)) || (to && !isDateKey(to))) return 'Choose valid dates for the history range.';
  if (from && to && from > to) return 'The start date must be on or before the end date.';
  return '';
}

export function filterAttendanceHistory({ records, employees, tasks, from = '', to = '', query = '', taskId = 'all' }) {
  if (historyRangeError(from, to)) return [];
  const search = query.toLowerCase().trim();
  const employeeById = new Map(employees.map(item => [item.id, item]));
  const taskById = new Map(tasks.map(item => [item.id, item]));
  return records
    .filter(record => (!from || record.date >= from) && (!to || record.date <= to) && (taskId === 'all' || record.taskId === taskId))
    .map(record => {
      const employee = employeeById.get(record.employeeId);
      const task = taskById.get(record.taskId);
      const workItems = normalizeWorkItems(record.workItems, record.notes);
      return {
        ...record,
        workItems,
        employeeName: employee ? personLabel(employee) : 'Unknown employee',
        employeeCode: employee?.code ?? '',
        taskName: task?.name ?? 'Unknown task'
      };
    })
    .filter(record => !search || `${record.employeeName} ${record.employeeCode} ${record.taskName} ${record.notes} ${record.workItems.join(' ')} ${record.schoolDuty ? 'school duty petrol' : ''}`.toLowerCase().includes(search))
    .sort((a, b) => b.date.localeCompare(a.date) || a.employeeName.localeCompare(b.employeeName));
}
