import { isDateKey, historyRangeError } from './attendance.js';
import { toHundredths } from './sales.js';

export const tripExpenseTypes = [
  { key: 'fuel', label: 'Fuel', categoryId: 'expense-fuel' },
  { key: 'food', label: 'Driver food', categoryId: 'expense-food' },
  { key: 'tolls', label: 'Tolls', categoryId: 'expense-tolls' },
  { key: 'other', label: 'Other trip expenses', categoryId: 'expense-other' }
];

export const tripRoles = [
  { key: 'driverId', role: 'driver', label: 'Driver' },
  { key: 'coDriverId', role: 'co-driver', label: 'Co-driver' },
  { key: 'loaderId', role: 'loader', label: 'Loader' }
];
export const tripRoleLabels = { driver: 'Driver', 'co-driver': 'Co-driver', loader: 'Loader' };

export function tripCrew(trip, employees = []) {
  const person = id => (id ? employees.find(employee => employee.id === id) ?? null : null);
  return {
    driver: person(trip?.driverId),
    coDriver: person(trip?.coDriverId),
    loader: person(trip?.loaderId)
  };
}

export function tripCrewList(trip, employees = []) {
  const crew = tripCrew(trip, employees);
  return [
    { key: 'driverId', role: 'driver', label: 'Driver', person: crew.driver, id: trip?.driverId ?? '' },
    { key: 'coDriverId', role: 'co-driver', label: 'Co-driver', person: crew.coDriver, id: trip?.coDriverId ?? '' },
    { key: 'loaderId', role: 'loader', label: 'Loader', person: crew.loader, id: trip?.loaderId ?? '' }
  ].filter(entry => entry.id);
}

export function employeeTripRole(employeeId, trip) {
  if (!employeeId || !trip) return '';
  if (trip.driverId === employeeId) return 'driver';
  if (trip.coDriverId === employeeId) return 'co-driver';
  if (trip.loaderId === employeeId) return 'loader';
  return '';
}

export function employeeTrips(employeeId, { trips = [], expenses = [], vehicles = [], employees = [] }) {
  const people = new Map(employees.map(employee => [employee.id, employee]));
  return trips
    .map(trip => ({ trip, role: employeeTripRole(employeeId, trip) }))
    .filter(({ role }) => role)
    .map(({ trip, role }) => {
      const crew = tripRoles
        .map(entry => ({ role: entry.role, label: entry.label, person: trip[entry.key] ? people.get(trip[entry.key]) ?? null : null, id: trip[entry.key] ?? '' }))
        .filter(entry => entry.id);
      return {
        ...trip,
        role,
        roleLabel: tripRoleLabels[role],
        vehicle: vehicles.find(vehicle => vehicle.id === trip.vehicleId) ?? null,
        crew,
        others: crew.filter(entry => entry.id !== employeeId),
        expensePaise: tripCostPaise(trip.id, expenses)
      };
    })
    .sort((a, b) => b.date.localeCompare(a.date) || b.code.localeCompare(a.code));
}

export function driverPaySummary(driverId, trips, payments) {
  const work = trips.filter(trip => trip.driverId === driverId);
  const agreedPaise = work.reduce((sum, trip) => sum + (trip.salaryPaise ?? 0), 0);
  const paidPaise = payments.filter(payment => payment.driverId === driverId).reduce((sum, payment) => sum + payment.amountPaise, 0);
  return { tripCount: work.length, agreedPaise, paidPaise, duePaise: agreedPaise - paidPaise, unsetCount: work.filter(trip => trip.salaryPaise === null).length };
}

export function tripCostPaise(tripId, expenses) {
  return expenses.filter(expense => expense.tripId === tripId).reduce((sum, expense) => sum + expense.amountPaise, 0);
}

export function validateTrip(draft, { trips, vehicles, employees, salaryPayments }) {
  const errors = {};
  const previous = draft.id ? trips.find(trip => trip.id === draft.id) : null;
  if (draft.id && !previous) errors.record = 'This trip is no longer available.';
  if (!isDateKey(draft.date)) errors.date = 'Choose a valid trip date.';
  const vehicle = vehicles.find(item => item.id === draft.vehicleId);
  if (!vehicle || (!vehicle.active && previous?.vehicleId !== draft.vehicleId)) errors.vehicleId = 'Choose an active vehicle.';
  const driver = employees.find(item => item.id === draft.driverId);
  if (!driver || (!driver.active && previous?.driverId !== draft.driverId)) errors.driverId = 'Choose an active driver.';
  const coDriverId = draft.coDriverId ?? '';
  const loaderId = draft.loaderId ?? '';
  const coDriver = coDriverId ? employees.find(item => item.id === coDriverId) : null;
  if (coDriverId && (!coDriver || (!coDriver.active && previous?.coDriverId !== coDriverId))) errors.coDriverId = 'Choose an active co-driver.';
  const loader = loaderId ? employees.find(item => item.id === loaderId) : null;
  if (loaderId && (!loader || (!loader.active && previous?.loaderId !== loaderId))) errors.loaderId = 'Choose an active loader.';
  if (coDriverId && coDriverId === draft.driverId) errors.coDriverId = 'Choose a co-driver who is not the driver.';
  if (loaderId && (loaderId === draft.driverId || loaderId === coDriverId)) errors.loaderId = 'Choose a loader who is not already on this trip.';
  if (!draft.destination?.trim()) errors.destination = 'Enter the trip destination.';
  else if (draft.destination.trim().length > 120) errors.destination = 'Keep the destination within 120 characters.';
  for (const type of tripExpenseTypes) {
    if (toHundredths(draft[type.key] ?? 0) === null) errors[type.key] = 'Enter zero or a positive amount, with up to 2 decimal places.';
  }
  const salaryPaise = draft.salary === '' || draft.salary === undefined || draft.salary === null ? null : toHundredths(draft.salary);
  if (draft.salary !== '' && draft.salary !== undefined && draft.salary !== null && salaryPaise === null) errors.salary = 'Enter a non-negative agreed amount with up to 2 decimal places, or leave blank.';
  if ((draft.notes ?? '').length > 500) errors.notes = 'Keep trip notes within 500 characters.';
  if ((draft.otherNote ?? '').length > 120) errors.otherNote = 'Keep the other-expense note within 120 characters.';
  if (driver && !errors.salary) {
    const projected = [...trips.filter(trip => trip.id !== draft.id), { driverId: draft.driverId, salaryPaise }];
    if (driverPaySummary(draft.driverId, projected, salaryPayments).duePaise < 0) errors.salary = 'Agreed pay cannot fall below this driver’s recorded salary payments. Correct those payment records first.';
    if (previous && previous.driverId !== draft.driverId && driverPaySummary(previous.driverId, projected, salaryPayments).duePaise < 0) errors.driverId = 'Reassigning this trip would leave the previous driver’s recorded payments above their agreed pay.';
  }
  return errors;
}

export function validateSalaryPayment(draft, { employees, trips, payments, paymentModes }) {
  const errors = {};
  const existing = draft.id ? payments.find(payment => payment.id === draft.id) : null;
  if (draft.id && !existing) errors.record = 'This salary payment is no longer available.';
  const driverId = existing?.driverId ?? draft.driverId;
  if (!employees.some(employee => employee.id === driverId)) errors.record = 'This driver is no longer available.';
  if (!isDateKey(draft.date)) errors.date = 'Choose a valid payment date.';
  const amount = toHundredths(draft.amount);
  if (!amount) errors.amount = 'Enter an amount above zero, with up to 2 decimal places.';
  else if (driverId && amount > driverPaySummary(driverId, trips, payments.filter(payment => payment.id !== draft.id)).duePaise) errors.amount = 'This amount exceeds the known salary payable. Set any missing agreed trip pay first.';
  if (!paymentModes.some(mode => mode.id === draft.paymentModeId && (mode.active || existing?.paymentModeId === draft.paymentModeId))) errors.paymentModeId = 'Choose an active payment mode.';
  if ((draft.notes ?? '').length > 250) errors.notes = 'Keep payment notes within 250 characters.';
  return errors;
}

export function tripLocations(trips = []) {
  return [...new Set(trips.map(trip => String(trip.destination ?? '').trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b));
}

export function summarizeTripExpenses(rows = [], expenses = []) {
  const tripIds = new Set(rows.map(row => row.id));
  const summary = {
    tripCount: rows.length,
    fuelPaise: 0,
    foodPaise: 0,
    tollsPaise: 0,
    otherPaise: 0,
    totalExpensePaise: 0,
    agreedSalaryPaise: 0,
    unsetCount: 0
  };
  for (const trip of rows) {
    if (trip.salaryPaise === null || trip.salaryPaise === undefined) summary.unsetCount++;
    else summary.agreedSalaryPaise += trip.salaryPaise;
  }
  for (const expense of expenses) {
    if (!tripIds.has(expense.tripId)) continue;
    if (expense.kind === 'fuel') summary.fuelPaise += expense.amountPaise;
    else if (expense.kind === 'food') summary.foodPaise += expense.amountPaise;
    else if (expense.kind === 'tolls') summary.tollsPaise += expense.amountPaise;
    else summary.otherPaise += expense.amountPaise;
    summary.totalExpensePaise += expense.amountPaise;
  }
  return summary;
}

export function filterTrips({ trips, expenses, vehicles, employees, from = '', to = '', query = '', vehicleId = 'all', driverId = 'all', location = 'all' }) {
  if (historyRangeError(from, to)) return [];
  const search = query.toLowerCase().trim();
  const locKey = location === 'all' ? '' : location.toLowerCase().trim();
  return trips.map(trip => {
    const crew = tripCrew(trip, employees);
    return {
      ...trip,
      vehicle: vehicles.find(vehicle => vehicle.id === trip.vehicleId),
      driver: crew.driver,
      coDriver: crew.coDriver,
      loader: crew.loader,
      crew: tripCrewList(trip, employees),
      expensePaise: tripCostPaise(trip.id, expenses)
    };
  })
    .filter(trip => (!from || trip.date >= from) && (!to || trip.date <= to)
      && (vehicleId === 'all' || trip.vehicleId === vehicleId)
      && (driverId === 'all' || trip.driverId === driverId)
      && (!locKey || String(trip.destination ?? '').toLowerCase().trim() === locKey)
      && `${trip.code} ${trip.destination} ${trip.vehicle?.registration ?? ''} ${trip.vehicle?.name ?? ''} ${trip.driver?.name ?? ''} ${trip.coDriver?.name ?? ''} ${trip.loader?.name ?? ''} ${trip.notes}`.toLowerCase().includes(search))
    .sort((a, b) => b.date.localeCompare(a.date) || b.code.localeCompare(a.code));
}
