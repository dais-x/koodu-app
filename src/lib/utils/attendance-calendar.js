import { isDateKey } from './attendance.js';

export function monthDays(month) {
  if (typeof month !== 'string' || !/^\d{4}-(0[1-9]|1[0-2])$/.test(month) || !isDateKey(`${month}-01`) || month < '0001-01') return [];
  const date = new Date(`${month}-01T12:00:00Z`);
  date.setUTCMonth(date.getUTCMonth() + 1);
  date.setUTCDate(0);
  return Array.from({ length: date.getUTCDate() }, (_, index) => `${month}-${String(index + 1).padStart(2, '0')}`);
}

export function monthWeeks(month) {
  const days = monthDays(month);
  if (!days.length) return [];
  const offset = (new Date(`${days[0]}T12:00:00Z`).getUTCDay() + 6) % 7;
  const cells = [...Array(offset).fill(''), ...days];
  while (cells.length % 7) cells.push('');
  return Array.from({ length: cells.length / 7 }, (_, index) => cells.slice(index * 7, index * 7 + 7));
}

export function shiftMonth(month, offset) {
  if (!monthDays(month).length) return '';
  const date = new Date(`${month}-01T12:00:00Z`);
  date.setUTCMonth(date.getUTCMonth() + offset);
  if (date.getUTCFullYear() < 1 || date.getUTCFullYear() > 9999) return '';
  return date.toISOString().slice(0, 7);
}

export function dateInMonth(month, preferredDate) {
  const days = monthDays(month);
  if (!days.length) return '';
  const preferredDay = isDateKey(preferredDate) ? Number(preferredDate.slice(-2)) : 1;
  return days[Math.min(preferredDay, days.length) - 1];
}

export function attendanceCounts(records) {
  const days = new Map();
  for (const record of records) {
    if (!days.has(record.date)) days.set(record.date, new Set());
    days.get(record.date).add(record.employeeId);
  }
  return new Map([...days].map(([date, employees]) => [date, employees.size]));
}
