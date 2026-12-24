import { dayPaymentStatus, filterAttendanceHistory, historyRangeError, isDateKey, normalizeWorkItems, shiftDate } from './attendance.js';
import { monthDays } from './attendance-calendar.js';
import { employeeWageType, personLabel } from './people.js';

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

export function dateRangeKeys(from, to) {
  if (!isDateKey(from) || !isDateKey(to) || historyRangeError(from, to)) return [];
  const dates = [];
  let cursor = from;
  let guard = 0;
  while (cursor <= to && guard < 400) {
    dates.push(cursor);
    cursor = shiftDate(cursor, 1);
    guard++;
  }
  return dates;
}

export function employeeReportLedger({
  records = [],
  employees = [],
  tasks = [],
  trips = [],
  salaryPayments = [],
  manualTransactions = [],
  employeeId = '',
  from = '',
  to = '',
  includePetrolInWage = true
}) {
  const employee = employees.find(item => item.id === employeeId);
  if (!employee || !isDateKey(from) || !isDateKey(to) || historyRangeError(from, to)) {
    return { rows: [], summary: null };
  }
  const wageType = employeeWageType(employee);
  const taskMap = new Map(tasks.map(task => [task.id, task]));
  const byDate = new Map(
    records
      .filter(record => record.employeeId === employeeId && record.date >= from && record.date <= to)
      .map(record => [record.date, record])
  );
  const dates = dateRangeKeys(from, to);
  let runningWageDuePaise = 0;
  let runningPetrolDuePaise = 0;
  let totalWagePaise = 0;
  let totalWagePaidPaise = 0;
  let totalPetrolPaise = 0;
  let totalPetrolPaidPaise = 0;
  let daysPresent = 0;
  let daysLeave = 0;
  let daysWithNotes = 0;
  let schoolDutyDays = 0;
  const taskIds = new Set();

  const rows = dates.map(date => {
    const record = byDate.get(date);
    if (!record) {
      daysLeave++;
      const runningTotalDuePaise = runningWageDuePaise + (includePetrolInWage ? runningPetrolDuePaise : 0);
      return {
        id: `leave:${employeeId}:${date}`,
        recordId: '',
        date,
        present: false,
        status: 'leave',
        employeeId,
        employeeName: personLabel(employee),
        employeeCode: employee.code,
        taskId: '',
        taskName: 'Leave',
        workItems: [],
        notes: '',
        schoolDuty: false,
        wagePaise: 0,
        wagePaidPaise: 0,
        wageDuePaise: 0,
        wageStatus: 'none',
        petrolExpensePaise: 0,
        petrolPaidPaise: 0,
        petrolDuePaise: 0,
        petrolStatus: 'none',
        runningWageDuePaise,
        runningPetrolDuePaise,
        runningTotalDuePaise
      };
    }

    daysPresent++;
    const task = taskMap.get(record.taskId);
    const workItems = normalizeWorkItems(record.workItems, record.notes);
    if (workItems.length || record.notes?.trim()) daysWithNotes++;
    if (record.taskId) taskIds.add(record.taskId);

    const schoolDuty = Boolean(record.schoolDuty);
    if (schoolDuty) schoolDutyDays++;

    const wagePaise = Math.max(0, record.wagePaise ?? 0);
    const wagePaidPaise = Math.min(wagePaise, Math.max(0, record.wagePaidPaise ?? 0));
    const wageDuePaise = Math.max(0, wagePaise - wagePaidPaise);
    const wageStatus = dayPaymentStatus(wagePaise, wagePaidPaise);

    const petrolExpensePaise = schoolDuty ? Math.max(0, record.petrolExpensePaise ?? 0) : 0;
    const petrolPaidPaise = schoolDuty ? Math.min(petrolExpensePaise, Math.max(0, record.petrolPaidPaise ?? 0)) : 0;
    const petrolDuePaise = Math.max(0, petrolExpensePaise - petrolPaidPaise);
    const petrolStatus = dayPaymentStatus(petrolExpensePaise, petrolPaidPaise);

    totalWagePaise += wagePaise;
    totalWagePaidPaise += wagePaidPaise;
    totalPetrolPaise += petrolExpensePaise;
    totalPetrolPaidPaise += petrolPaidPaise;

    runningWageDuePaise += wageDuePaise;
    runningPetrolDuePaise += petrolDuePaise;
    const runningTotalDuePaise = runningWageDuePaise + (includePetrolInWage ? runningPetrolDuePaise : 0);

    return {
      id: record.id,
      recordId: record.id,
      date,
      present: true,
      status: schoolDuty ? 'school_duty' : 'present',
      employeeId,
      employeeName: personLabel(employee),
      employeeCode: employee.code,
      taskId: record.taskId,
      taskName: task?.name ?? 'Unknown task',
      workItems,
      notes: record.notes ?? '',
      schoolDuty,
      wagePaise,
      wagePaidPaise,
      wageDuePaise,
      wageStatus,
      petrolExpensePaise,
      petrolPaidPaise,
      petrolDuePaise,
      petrolStatus,
      runningWageDuePaise,
      runningPetrolDuePaise,
      runningTotalDuePaise
    };
  });

  const monthlyWagePaise = wageType === 'monthly' ? Math.max(0, employee.defaultWagePaise ?? 0) : 0;

  // Trip pay earned (Driver, Loader 1, Loader 2) & salary payments in the period
  const tripPayEvents = [];
  let tripPayEarnedPaise = 0;
  let salaryPaidPaise = 0;
  for (const trip of trips) {
    if (trip.date < from || trip.date > to) continue;
    let roleLabel;
    let payPaise;
    if (trip.driverId === employeeId) { roleLabel = 'Driver'; payPaise = trip.salaryPaise ?? null; }
    else if (trip.coDriverId === employeeId) { roleLabel = 'Loader 1'; payPaise = trip.coDriverPayPaise ?? null; }
    else if (trip.loaderId === employeeId) { roleLabel = 'Loader 2'; payPaise = trip.loaderPayPaise ?? null; }
    else continue;
    if (payPaise !== null && payPaise > 0) tripPayEarnedPaise += payPaise;
    tripPayEvents.push({
      id: `trip-pay:${trip.id}`,
      date: trip.date,
      kind: 'earned',
      label: `${roleLabel} · ${trip.destination}`,
      ref: trip.code,
      amountPaise: payPaise,
      notes: trip.notes || ''
    });
  }
  for (const payment of salaryPayments) {
    if (payment.driverId !== employeeId || payment.date < from || payment.date > to) continue;
    salaryPaidPaise += payment.amountPaise;
    tripPayEvents.push({
      id: `salary-pay:${payment.id}`,
      date: payment.date,
      kind: 'paid',
      label: 'Salary payment (trip pay)',
      ref: 'Paid',
      amountPaise: payment.amountPaise,
      notes: payment.notes || '',
      paymentModeId: payment.paymentModeId
    });
  }
  let manualSalaryPaidPaise = 0;
  for (const row of manualTransactions) {
    if (row.partyId !== employeeId || row.direction !== 'out' || row.date < from || row.date > to) continue;
    manualSalaryPaidPaise += row.amountPaise;
    tripPayEvents.push({
      id: `manual-pay:${row.id}`,
      date: row.date,
      kind: 'paid',
      label: row.notes || 'Salary / payment logged',
      ref: 'Settled',
      amountPaise: row.amountPaise,
      notes: '',
      paymentModeId: row.paymentModeId
    });
  }
  tripPayEvents.sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
  const tripPayDuePaise = tripPayEarnedPaise - salaryPaidPaise;

  const baseWageDuePaise = wageType === 'monthly' ? monthlyWagePaise + runningWageDuePaise : runningWageDuePaise;
  const totalPayablePaise = baseWageDuePaise + (includePetrolInWage ? runningPetrolDuePaise : 0) + tripPayDuePaise;

  return {
    rows,
    tripPayEvents,
    summary: {
      totalDays: dates.length,
      daysPresent,
      daysLeave,
      daysWithNotes,
      taskTypes: taskIds.size,
      schoolDutyDays,
      wageType,
      monthlyWagePaise,
      totalWagePaise,
      totalWagePaidPaise,
      totalWageDuePaise: runningWageDuePaise,
      totalPetrolPaise,
      totalPetrolPaidPaise,
      totalPetrolDuePaise: runningPetrolDuePaise,
      tripPayEarnedPaise,
      salaryPaidPaise,
      manualSalaryPaidPaise,
      tripPayDuePaise,
      totalPayablePaise,
      includePetrolInWage
    }
  };
}
