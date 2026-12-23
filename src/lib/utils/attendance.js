import { personLabel } from './people.js';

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
  if (typeof record.notes !== 'string' || record.notes.length > 500) errors.notes = 'Keep accomplishment notes within 500 characters.';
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
  return records.map(record => {
    const employee = employees.find(item => item.id === record.employeeId);
    const task = tasks.find(item => item.id === record.taskId);
    return { ...record, employeeName: employee ? personLabel(employee) : 'Unknown employee', employeeCode: employee?.code ?? '', taskName: task?.name ?? 'Unknown task' };
  }).filter(record => (!from || record.date >= from) && (!to || record.date <= to) && (taskId === 'all' || record.taskId === taskId)
    && `${record.employeeName} ${record.employeeCode} ${record.taskName} ${record.notes}`.toLowerCase().includes(search))
    .sort((a, b) => b.date.localeCompare(a.date) || a.employeeName.localeCompare(b.employeeName));
}
