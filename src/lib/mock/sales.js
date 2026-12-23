import { shiftDate } from '../utils/attendance.js';

export function createMockCustomers() {
  return [
    { id: 'customer-01', name: 'Green Valley Meats', contact: 'Fictional customer · Market Road' },
    { id: 'customer-02', name: 'Malabar Traders', contact: 'Fictional customer · Town Market' },
    { id: 'customer-03', name: 'Harbour Foods', contact: 'Fictional customer · Harbour Road' }
  ];
}

export function createMockSales(date) {
  const sales = [
    { id: 'sale-01', code: 'SAL-0001', date, customerId: 'customer-01', pigCount: 2, pigWeightsKg: [56, 56.5], weightKg: 112.5, discountKg: 0, ratePaise: 24000, totalPaise: 2700000, notes: 'Weight confirmed at collection.' },
    { id: 'sale-02', code: 'SAL-0002', date, customerId: 'customer-02', pigCount: 3, pigWeightsKg: [60, 62, 63], weightKg: 185, discountKg: 0, ratePaise: 23500, totalPaise: 4347500, notes: 'Partial payment received. Balance to be collected.' },
    { id: 'sale-03', code: 'SAL-0003', date: shiftDate(date, -1), customerId: 'customer-03', pigCount: 2, pigWeightsKg: [48.5, 49.5], weightKg: 98, discountKg: 0, ratePaise: 24500, totalPaise: 2401000, notes: 'Payment pending.' },
    { id: 'sale-04', code: 'SAL-0004', date: shiftDate(date, -3), customerId: 'customer-01', pigCount: 2, pigWeightsKg: [71, 74], weightKg: 145, discountKg: 0, ratePaise: 24000, totalPaise: 3480000, notes: 'Balance settled after the initial payment.' },
    { id: 'sale-05', code: 'SAL-0005', date: shiftDate(date, -7), customerId: 'customer-02', pigCount: 4, pigWeightsKg: [51, 52, 53, 54], weightKg: 210, discountKg: 0, ratePaise: 23000, totalPaise: 4830000, notes: '' }
  ];
  const payments = [
    { id: 'collection-01', saleId: 'sale-01', date, amountPaise: 2700000, paymentModeId: 'pay-cash', notes: 'Paid in full.' },
    { id: 'collection-02', saleId: 'sale-02', date, amountPaise: 2000000, paymentModeId: 'pay-gpay', notes: 'Initial collection.' },
    { id: 'collection-03', saleId: 'sale-04', date: shiftDate(date, -3), amountPaise: 2000000, paymentModeId: 'pay-cash', notes: 'Initial collection.' },
    { id: 'collection-04', saleId: 'sale-04', date: shiftDate(date, -1), amountPaise: 1480000, paymentModeId: 'pay-gpay', notes: 'Final settlement.' },
    { id: 'collection-05', saleId: 'sale-05', date: shiftDate(date, -7), amountPaise: 1500000, paymentModeId: 'pay-cash', notes: 'Partial collection.' }
  ];
  return { sales, payments };
}
