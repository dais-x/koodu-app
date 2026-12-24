import { shiftDate } from '../utils/attendance.js';

export function createMockFleet(date) {
  const trips = [
    { id: 'trip-01', code: 'TRP-0001', date, vehicleId: 'vehicle-01', driverId: 'driver-arun', coDriverId: 'employee-02', loaderId: 'employee-05', destinationId: 'dest-perumbavoor', destination: 'Perumbavoor market', salaryPaise: 80000, coDriverPayPaise: null, loaderPayPaise: null, notes: 'Morning delivery and return to the farm.' },
    { id: 'trip-02', code: 'TRP-0002', date, vehicleId: 'vehicle-02', driverId: 'driver-binu', coDriverId: 'employee-01', loaderId: 'employee-06', destinationId: 'dest-aluva', destination: 'Aluva feed supplier', salaryPaise: 70000, coDriverPayPaise: null, loaderPayPaise: null, notes: 'Collected feed supplies.' },
    { id: 'trip-03', code: 'TRP-0003', date: shiftDate(date, -1), vehicleId: 'vehicle-01', driverId: 'driver-arun', coDriverId: '', loaderId: 'employee-04', destinationId: 'dest-angamaly', destination: 'Angamaly collection point', salaryPaise: 85000, coDriverPayPaise: null, loaderPayPaise: null, notes: 'Afternoon collection trip.' },
    { id: 'trip-04', code: 'TRP-0004', date: shiftDate(date, -1), vehicleId: 'vehicle-03', driverId: 'driver-rajesh', coDriverId: 'employee-03', loaderId: '', destinationId: 'dest-kalamassery', destination: 'Kalamassery repair yard', salaryPaise: null, coDriverPayPaise: null, loaderPayPaise: null, notes: 'Agreed driver pay has not been entered yet.' },
    { id: 'trip-05', code: 'TRP-0005', date: shiftDate(date, -3), vehicleId: 'vehicle-02', driverId: 'driver-binu', coDriverId: '', loaderId: '', destinationId: 'dest-kochi', destination: 'Kochi wholesale market', salaryPaise: 90000, coDriverPayPaise: null, loaderPayPaise: null, notes: '' }
  ];
  const values = [
    ['trip-01', date, [110000, 15000, 8000, 0, 0]],
    ['trip-02', date, [90000, 12000, 0, 0, 5000]],
    ['trip-03', shiftDate(date, -1), [130000, 18000, 10000, 0, 0]],
    ['trip-04', shiftDate(date, -1), [60000, 10000, 0, 0, 20000]],
    ['trip-05', shiftDate(date, -3), [145000, 20000, 12000, 0, 0]]
  ];
  const kinds = [
    { kind: 'fuel', categoryId: 'expense-fuel' },
    { kind: 'food', categoryId: 'expense-food' },
    { kind: 'tolls', categoryId: 'expense-tolls' },
    { kind: 'maintenance', categoryId: 'expense-maintenance' },
    { kind: 'other', categoryId: 'expense-other' }
  ];
  const expenses = values.flatMap(([tripId, expenseDate, amounts]) => kinds.flatMap((kind, index) => amounts[index] > 0 ? [{ id: `${tripId}-${kind.kind}`, tripId, date: expenseDate, kind: kind.kind, categoryId: kind.categoryId, amountPaise: amounts[index], notes: kind.kind === 'other' ? 'Loading and handling.' : '' }] : []));
  const salaryPayments = [
    { id: 'salary-payment-01', driverId: 'driver-arun', date, amountPaise: 80000, paymentModeId: 'pay-cash', notes: 'Part payment against agreed trip work.' },
    { id: 'salary-payment-02', driverId: 'driver-binu', date: shiftDate(date, -2), amountPaise: 90000, paymentModeId: 'pay-gpay', notes: 'Payment against logged work.' }
  ];
  return { trips, expenses, salaryPayments };
}
