import { isDateKey, historyRangeError } from './attendance.js';
import { toHundredths } from './sales.js';

export const tripExpenseTypes = [
  { key: 'fuel', label: 'Fuel', categoryId: 'expense-fuel' },
  { key: 'food', label: 'Driver food', categoryId: 'expense-food' },
  { key: 'tolls', label: 'Tolls', categoryId: 'expense-tolls' },
  { key: 'other', label: 'Other trip expenses', categoryId: 'expense-other' }
];

export function driverPaySummary(driverId, trips, payments) {
  const work = trips.filter(trip => trip.driverId === driverId);
  const agreedPaise = work.reduce((sum, trip) => sum + (trip.salaryPaise ?? 0), 0);
  const paidPaise = payments.filter(payment => payment.driverId === driverId).reduce((sum, payment) => sum + payment.amountPaise, 0);
  return { tripCount: work.length, agreedPaise, paidPaise, duePaise: agreedPaise - paidPaise, unsetCount: work.filter(trip => trip.salaryPaise === null).length };
}

export function tripCostPaise(tripId, expenses) {
  return expenses.filter(expense => expense.tripId === tripId).reduce((sum, expense) => sum + expense.amountPaise, 0);
}

export function validateTrip(draft, { trips, vehicles, drivers, salaryPayments }) {
  const errors = {};
  const previous = draft.id ? trips.find(trip => trip.id === draft.id) : null;
  if (draft.id && !previous) errors.record = 'This trip is no longer available.';
  if (!isDateKey(draft.date)) errors.date = 'Choose a valid trip date.';
  const vehicle = vehicles.find(item => item.id === draft.vehicleId);
  if (!vehicle || (!vehicle.active && previous?.vehicleId !== draft.vehicleId)) errors.vehicleId = 'Choose an active vehicle.';
  const driver = drivers.find(item => item.id === draft.driverId);
  if (!driver || (!driver.active && previous?.driverId !== draft.driverId)) errors.driverId = 'Choose an active driver.';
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

export function validateSalaryPayment(draft, { drivers, trips, payments, paymentModes }) {
  const errors = {};
  const existing = draft.id ? payments.find(payment => payment.id === draft.id) : null;
  if (draft.id && !existing) errors.record = 'This salary payment is no longer available.';
  const driverId = existing?.driverId ?? draft.driverId;
  if (!drivers.some(driver => driver.id === driverId)) errors.record = 'This driver is no longer available.';
  if (!isDateKey(draft.date)) errors.date = 'Choose a valid payment date.';
  const amount = toHundredths(draft.amount);
  if (!amount) errors.amount = 'Enter an amount above zero, with up to 2 decimal places.';
  else if (driverId && amount > driverPaySummary(driverId, trips, payments.filter(payment => payment.id !== draft.id)).duePaise) errors.amount = 'This amount exceeds the known salary payable. Set any missing agreed trip pay first.';
  if (!paymentModes.some(mode => mode.id === draft.paymentModeId && (mode.active || existing?.paymentModeId === draft.paymentModeId))) errors.paymentModeId = 'Choose an active payment mode.';
  if ((draft.notes ?? '').length > 250) errors.notes = 'Keep payment notes within 250 characters.';
  return errors;
}

export function filterTrips({ trips, expenses, vehicles, drivers, from = '', to = '', query = '', vehicleId = 'all', driverId = 'all' }) {
  if (historyRangeError(from, to)) return [];
  const search = query.toLowerCase().trim();
  return trips.map(trip => ({ ...trip, vehicle: vehicles.find(vehicle => vehicle.id === trip.vehicleId), driver: drivers.find(driver => driver.id === trip.driverId), expensePaise: tripCostPaise(trip.id, expenses) }))
    .filter(trip => (!from || trip.date >= from) && (!to || trip.date <= to) && (vehicleId === 'all' || trip.vehicleId === vehicleId) && (driverId === 'all' || trip.driverId === driverId)
      && `${trip.code} ${trip.destination} ${trip.vehicle?.registration ?? ''} ${trip.vehicle?.name ?? ''} ${trip.driver?.name ?? ''} ${trip.notes}`.toLowerCase().includes(search))
    .sort((a, b) => b.date.localeCompare(a.date) || b.code.localeCompare(a.code));
}
