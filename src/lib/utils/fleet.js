import { isDateKey, historyRangeError } from './attendance.js';
import { toHundredths } from './sales.js';

export const tripExpenseTypes = [
  { key: 'fuel', label: 'Fuel', categoryId: 'expense-fuel' },
  { key: 'food', label: 'Food', categoryId: 'expense-food' },
  { key: 'tolls', label: 'Tolls', categoryId: 'expense-tolls' },
  { key: 'maintenance', label: 'Maintenance', categoryId: 'expense-maintenance' },
  { key: 'other', label: 'Other', categoryId: 'expense-other' }
];

export const tripRoles = [
  { key: 'driverId', payKey: 'salaryPaise', role: 'driver', label: 'Driver' },
  { key: 'coDriverId', payKey: 'coDriverPayPaise', role: 'co-driver', label: 'Loader 1' },
  { key: 'loaderId', payKey: 'loaderPayPaise', role: 'loader', label: 'Loader 2' }
];
export const tripRoleLabels = { driver: 'Driver', 'co-driver': 'Loader 1', loader: 'Loader 2' };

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
    { key: 'driverId', payKey: 'salaryPaise', role: 'driver', label: 'Driver', person: crew.driver, id: trip?.driverId ?? '', payPaise: trip?.salaryPaise ?? null },
    { key: 'coDriverId', payKey: 'coDriverPayPaise', role: 'co-driver', label: 'Loader 1', person: crew.coDriver, id: trip?.coDriverId ?? '', payPaise: trip?.coDriverPayPaise ?? null },
    { key: 'loaderId', payKey: 'loaderPayPaise', role: 'loader', label: 'Loader 2', person: crew.loader, id: trip?.loaderId ?? '', payPaise: trip?.loaderPayPaise ?? null }
  ].filter(entry => entry.id);
}

export function tripCrewPayPaise(trip) {
  if (!trip) return 0;
  return (trip.salaryPaise ?? 0) + (trip.coDriverPayPaise ?? 0) + (trip.loaderPayPaise ?? 0);
}

export function employeeTripRole(employeeId, trip) {
  if (!employeeId || !trip) return '';
  if (trip.driverId === employeeId) return 'driver';
  if (trip.coDriverId === employeeId) return 'co-driver';
  if (trip.loaderId === employeeId) return 'loader';
  return '';
}

export function employeeTripPayFor(employeeId, trip) {
  if (!employeeId || !trip) return null;
  if (trip.driverId === employeeId) return trip.salaryPaise ?? null;
  if (trip.coDriverId === employeeId) return trip.coDriverPayPaise ?? null;
  if (trip.loaderId === employeeId) return trip.loaderPayPaise ?? null;
  return null;
}

export function employeeTrips(employeeId, { trips = [], expenses = [], vehicles = [], employees = [] }) {
  const people = new Map(employees.map(employee => [employee.id, employee]));
  return trips
    .map(trip => ({ trip, role: employeeTripRole(employeeId, trip) }))
    .filter(({ role }) => role)
    .map(({ trip, role }) => {
      const crew = tripRoles
        .map(entry => ({
          role: entry.role,
          label: entry.label,
          person: trip[entry.key] ? people.get(trip[entry.key]) ?? null : null,
          id: trip[entry.key] ?? '',
          payPaise: trip[entry.payKey] ?? null
        }))
        .filter(entry => entry.id);
      return {
        ...trip,
        role,
        roleLabel: tripRoleLabels[role],
        myPayPaise: employeeTripPayFor(employeeId, trip),
        vehicle: vehicles.find(vehicle => vehicle.id === trip.vehicleId) ?? null,
        crew,
        others: crew.filter(entry => entry.id !== employeeId),
        expensePaise: tripCostPaise(trip.id, expenses),
        totalTripCostPaise: tripTotalCostPaise(trip, expenses)
      };
    })
    .sort((a, b) => b.date.localeCompare(a.date) || b.code.localeCompare(a.code));
}

/**
 * Total trip pay owed to an employee across ALL roles (Driver, Loader 1, Loader 2).
 */
export function driverPaySummary(employeeId, trips, payments) {
  const work = trips.filter(trip => employeeTripRole(employeeId, trip));
  let agreedPaise = 0;
  let unsetCount = 0;
  for (const trip of work) {
    const pay = employeeTripPayFor(employeeId, trip);
    if (pay === null || pay === undefined) unsetCount++;
    else agreedPaise += pay;
  }
  const paidPaise = payments.filter(payment => payment.driverId === employeeId).reduce((sum, payment) => sum + payment.amountPaise, 0);
  return {
    tripCount: work.length,
    driverTripCount: work.filter(trip => trip.driverId === employeeId).length,
    loaderTripCount: work.filter(trip => trip.coDriverId === employeeId || trip.loaderId === employeeId).length,
    agreedPaise,
    paidPaise,
    duePaise: agreedPaise - paidPaise,
    unsetCount
  };
}

export function tripCostPaise(tripId, expenses) {
  return expenses.filter(expense => expense.tripId === tripId).reduce((sum, expense) => sum + expense.amountPaise, 0);
}

/**
 * Total trip cost = fuel + food + tolls + maintenance + other + driver pay + loader 1 pay + loader 2 pay.
 */
export function tripTotalCostPaise(trip, expenses) {
  if (!trip) return 0;
  return tripCostPaise(trip.id, expenses) + tripCrewPayPaise(trip);
}

export function validateTrip(draft, { trips, vehicles, employees, destinations = [], salaryPayments }) {
  const errors = {};
  const previous = draft.id ? trips.find(trip => trip.id === draft.id) : null;
  if (draft.id && !previous) errors.record = 'This trip is no longer available.';
  if (!isDateKey(draft.date)) errors.date = 'Choose a valid trip date.';

  if (draft.vehicleId === 'new') {
    const reg = String(draft.vehicleRegistration ?? '').trim().replace(/\s+/g, ' ').toUpperCase();
    if (!/^[A-Z0-9 -]{5,20}$/.test(reg)) errors.vehicleRegistration = 'Use 5–20 letters, numbers, spaces or hyphens.';
    else {
      const canonical = v => v.replace(/[^A-Z0-9]/g, '');
      if (vehicles.some(item => canonical(item.registration) === canonical(reg))) {
        errors.vehicleRegistration = 'This vehicle already exists. Choose it from the list.';
      }
    }
  } else {
    const vehicle = vehicles.find(item => item.id === draft.vehicleId);
    if (!vehicle || (!vehicle.active && previous?.vehicleId !== draft.vehicleId)) errors.vehicleId = 'Choose an active vehicle.';
  }

  if (draft.destinationId === 'new') {
    const destName = String(draft.destinationName ?? '').trim().replace(/\s+/g, ' ');
    if (!destName) errors.destinationName = 'Enter the destination name.';
    else if (destName.length > 120) errors.destinationName = 'Keep the destination within 120 characters.';
  } else if (draft.destinationId) {
    const dest = destinations.find(item => item.id === draft.destinationId);
    if (!dest || (!dest.active && previous?.destinationId !== draft.destinationId)) errors.destinationId = 'Choose an active destination.';
  } else if (!draft.destination?.trim()) {
    errors.destination = 'Choose or add a destination.';
  } else if (draft.destination.trim().length > 120) {
    errors.destination = 'Keep the destination within 120 characters.';
  }

  const driver = employees.find(item => item.id === draft.driverId);
  if (!driver || (!driver.active && previous?.driverId !== draft.driverId)) errors.driverId = 'Choose an active driver.';
  const coDriverId = draft.coDriverId ?? '';
  const loaderId = draft.loaderId ?? '';
  const coDriver = coDriverId ? employees.find(item => item.id === coDriverId) : null;
  if (coDriverId && (!coDriver || (!coDriver.active && previous?.coDriverId !== coDriverId))) errors.coDriverId = 'Choose an active Loader 1.';
  const loader = loaderId ? employees.find(item => item.id === loaderId) : null;
  if (loaderId && (!loader || (!loader.active && previous?.loaderId !== loaderId))) errors.loaderId = 'Choose an active Loader 2.';
  if (coDriverId && coDriverId === draft.driverId) errors.coDriverId = 'Choose a Loader 1 who is not the driver.';
  if (loaderId && (loaderId === draft.driverId || loaderId === coDriverId)) errors.loaderId = 'Choose a Loader 2 who is not already on this trip.';

  for (const type of tripExpenseTypes) {
    if (toHundredths(draft[type.key] ?? 0) === null) errors[type.key] = 'Enter zero or a positive amount, with up to 2 decimal places.';
  }

  const parseOptPay = (val, key, label) => {
    if (val === '' || val === undefined || val === null) return null;
    const parsed = toHundredths(val);
    if (parsed === null) errors[key] = `Enter a non-negative ${label} amount, or leave blank.`;
    return parsed;
  };
  const salaryPaise = parseOptPay(draft.salary, 'salary', 'driver pay');
  const coDriverPayPaise = coDriverId ? parseOptPay(draft.coDriverPay, 'coDriverPay', 'Loader 1 pay') : null;
  const loaderPayPaise = loaderId ? parseOptPay(draft.loaderPay, 'loaderPay', 'Loader 2 pay') : null;

  if ((draft.notes ?? '').length > 500) errors.notes = 'Keep trip notes within 500 characters.';
  if ((draft.otherNote ?? '').length > 120) errors.otherNote = 'Keep the other-expense note within 120 characters.';

  if (!errors.salary && !errors.coDriverPay && !errors.loaderPay) {
    const projected = [
      ...trips.filter(trip => trip.id !== draft.id),
      { driverId: draft.driverId, coDriverId, loaderId, salaryPaise, coDriverPayPaise, loaderPayPaise }
    ];
    const affectedIds = new Set([draft.driverId, coDriverId, loaderId, previous?.driverId, previous?.coDriverId, previous?.loaderId].filter(Boolean));
    for (const empId of affectedIds) {
      if (driverPaySummary(empId, projected, salaryPayments).duePaise < 0) {
        if (empId === draft.driverId) errors.salary = 'Agreed pay cannot fall below this person’s recorded salary payments.';
        else if (empId === coDriverId) errors.coDriverPay = 'Loader 1 pay cannot fall below recorded salary payments.';
        else if (empId === loaderId) errors.loaderPay = 'Loader 2 pay cannot fall below recorded salary payments.';
        else if (empId === previous?.driverId) errors.driverId = 'Reassigning this trip would leave the previous driver’s payments above their agreed pay.';
        else if (empId === previous?.coDriverId) errors.coDriverId = 'Reassigning this trip would leave the previous Loader 1’s payments above their agreed pay.';
        else if (empId === previous?.loaderId) errors.loaderId = 'Reassigning this trip would leave the previous Loader 2’s payments above their agreed pay.';
      }
    }
  }
  return errors;
}

export function validateSalaryPayment(draft, { employees, trips, payments, paymentModes }) {
  const errors = {};
  const existing = draft.id ? payments.find(payment => payment.id === draft.id) : null;
  if (draft.id && !existing) errors.record = 'This salary payment is no longer available.';
  const driverId = existing?.driverId ?? draft.driverId;
  if (!employees.some(employee => employee.id === driverId)) errors.record = 'This employee is no longer available.';
  if (!isDateKey(draft.date)) errors.date = 'Choose a valid payment date.';
  const amount = toHundredths(draft.amount);
  if (!amount) errors.amount = 'Enter an amount above zero, with up to 2 decimal places.';
  else if (driverId && amount > driverPaySummary(driverId, trips, payments.filter(payment => payment.id !== draft.id)).duePaise) errors.amount = 'This amount exceeds the known salary payable. Set any missing agreed trip pay first.';
  if (!paymentModes.some(mode => mode.id === draft.paymentModeId && (mode.active || existing?.paymentModeId === draft.paymentModeId))) errors.paymentModeId = 'Choose an active payment mode.';
  if ((draft.notes ?? '').length > 250) errors.notes = 'Keep payment notes within 250 characters.';
  return errors;
}

export function tripLocations(trips = [], destinations = []) {
  return [...new Set([
    ...destinations.map(d => String(d.name ?? '').trim()),
    ...trips.map(trip => String(trip.destination ?? '').trim())
  ].filter(Boolean))].sort((a, b) => a.localeCompare(b));
}

export function summarizeTripExpenses(rows = [], expenses = []) {
  const tripIds = new Set(rows.map(row => row.id));
  const summary = {
    tripCount: rows.length,
    fuelPaise: 0,
    foodPaise: 0,
    tollsPaise: 0,
    maintenancePaise: 0,
    otherPaise: 0,
    directExpensePaise: 0,
    agreedSalaryPaise: 0,
    crewPayPaise: 0,
    totalExpensePaise: 0,
    unsetCount: 0
  };
  for (const trip of rows) {
    if (trip.salaryPaise === null || trip.salaryPaise === undefined) summary.unsetCount++;
    else summary.agreedSalaryPaise += trip.salaryPaise;
    summary.crewPayPaise += tripCrewPayPaise(trip);
  }
  for (const expense of expenses) {
    if (!tripIds.has(expense.tripId)) continue;
    if (expense.kind === 'fuel') summary.fuelPaise += expense.amountPaise;
    else if (expense.kind === 'food') summary.foodPaise += expense.amountPaise;
    else if (expense.kind === 'tolls') summary.tollsPaise += expense.amountPaise;
    else if (expense.kind === 'maintenance') summary.maintenancePaise += expense.amountPaise;
    else summary.otherPaise += expense.amountPaise;
    summary.directExpensePaise += expense.amountPaise;
  }
  summary.totalExpensePaise = summary.directExpensePaise + summary.crewPayPaise;
  return summary;
}

export function filterTrips({ trips, expenses, vehicles, employees, from = '', to = '', query = '', vehicleId = 'all', driverId = 'all', location = 'all' }) {
  if (historyRangeError(from, to)) return [];
  const search = query.toLowerCase().trim();
  const locKey = location === 'all' ? '' : location.toLowerCase().trim();
  return trips.map(trip => {
    const crew = tripCrew(trip, employees);
    const directExpensePaise = tripCostPaise(trip.id, expenses);
    const crewPayPaise = tripCrewPayPaise(trip);
    return {
      ...trip,
      vehicle: vehicles.find(vehicle => vehicle.id === trip.vehicleId),
      driver: crew.driver,
      coDriver: crew.coDriver,
      loader: crew.loader,
      crew: tripCrewList(trip, employees),
      directExpensePaise,
      crewPayPaise,
      expensePaise: directExpensePaise + crewPayPaise
    };
  })
    .filter(trip => (!from || trip.date >= from) && (!to || trip.date <= to)
      && (vehicleId === 'all' || trip.vehicleId === vehicleId)
      && (driverId === 'all' || trip.driverId === driverId || trip.coDriverId === driverId || trip.loaderId === driverId)
      && (!locKey || String(trip.destination ?? '').toLowerCase().trim() === locKey)
      && `${trip.code} ${trip.destination} ${trip.vehicle?.registration ?? ''} ${trip.vehicle?.name ?? ''} ${trip.driver?.name ?? ''} ${trip.coDriver?.name ?? ''} ${trip.loader?.name ?? ''} ${trip.notes}`.toLowerCase().includes(search))
    .sort((a, b) => b.date.localeCompare(a.date) || b.code.localeCompare(a.code));
}
