import { filterAttendanceHistory, historyRangeError, isDateKey, shiftDate } from './attendance.js';
import { monthDays } from './attendance-calendar.js';

export const employeeReportPeriods = [
  { value: 'week', label: 'Past week' },
  { value: 'month', label: 'Current month' },
  { value: 'range', label: 'Custom date range' }
];

export function employeeReportRange(period, today, from = '', to = '') {
  if (period === 'range') {
    const error = !from || !to ? 'Choose both a start and an end date.' : historyRangeError(from, to);
    return { from, to, error };
  }
  if (!isDateKey(today)) return { from: '', to: '', error: 'Choose a valid reporting period.' };
  if (period === 'week') return { from: shiftDate(today, -6), to: today, error: '' };
  if (period === 'month') {
    const dates = monthDays(today.slice(0, 7));
    return { from: dates[0], to: dates.at(-1), error: '' };
  }
  return { from: '', to: '', error: 'Choose a valid reporting period.' };
}

export function employeeAttendanceRows({ records, employees, tasks, employeeId, from, to }) {
  if (!employeeId || !employees.some(employee => employee.id === employeeId) || !isDateKey(from) || !isDateKey(to) || historyRangeError(from, to)) return [];
  return filterAttendanceHistory({ records: records.filter(record => record.employeeId === employeeId), employees, tasks, from, to });
}

export function employeeWorkSummary(rows) {
  return { daysPresent: new Set(rows.map(row => row.date)).size, daysWithNotes: new Set(rows.filter(row => row.notes?.trim()).map(row => row.date)).size, taskTypes: new Set(rows.map(row => row.taskId)).size };
}
