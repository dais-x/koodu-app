import { shiftDate } from '../utils/attendance.js';

export function createMockVendors() {
  return [
    { id: 'vendor-feed', name: 'Sahyadri Feed Supply', contact: 'Fictional vendor · Feed supplier' },
    { id: 'vendor-supplies', name: 'Riverbend Supplies', contact: 'Fictional vendor · Operational supplies' },
    { id: 'vendor-property', name: 'Farmstead Property', contact: 'Fictional payee · Farm shed rental' }
  ];
}

export function createMockPurchases(date) {
  const purchases = [
    { id: 'purchase-01', code: 'PUR-0001', date, kind: 'feed', item: 'Pig feed · Grower mix', vendorId: 'vendor-feed', amountPaise: 1800000, categoryId: '', recurring: false, reference: '', notes: 'Feed purchase for farm operations.' },
    { id: 'purchase-02', code: 'PUR-0002', date: shiftDate(date, -1), kind: 'feed', item: 'Pig feed · Finisher mix', vendorId: 'vendor-feed', amountPaise: 2450000, categoryId: '', recurring: false, reference: '', notes: 'Partial vendor payment recorded.' },
    { id: 'purchase-03', code: 'PUR-0003', date, kind: 'supplies', item: 'Cleaning supplies', vendorId: 'vendor-supplies', amountPaise: 320000, categoryId: '', recurring: false, reference: '', notes: '' },
    { id: 'purchase-04', code: 'PUR-0004', date: shiftDate(date, -3), kind: 'operating', item: 'Farm shed rent', vendorId: 'vendor-property', amountPaise: 1200000, categoryId: 'expense-rent', recurring: true, reference: 'Monthly rent', notes: 'This entry records one rent occurrence.' },
    { id: 'purchase-05', code: 'PUR-0005', date: shiftDate(date, -5), kind: 'supplies', item: 'Plumbing fittings', vendorId: 'vendor-supplies', amountPaise: 450000, categoryId: '', recurring: false, reference: '', notes: '' },
    { id: 'purchase-06', code: 'PUR-0006', date: shiftDate(date, -7), kind: 'operating', item: 'Equipment service', vendorId: 'vendor-supplies', amountPaise: 280000, categoryId: 'expense-other', recurring: false, reference: '', notes: '' }
  ];
  const payments = [
    { id: 'vendor-payment-01', purchaseId: 'purchase-01', date, amountPaise: 1800000, paymentModeId: 'pay-cash', notes: 'Paid in full.' },
    { id: 'vendor-payment-02', purchaseId: 'purchase-02', date: shiftDate(date, -1), amountPaise: 1000000, paymentModeId: 'pay-gpay', notes: 'Partial vendor payment.' },
    { id: 'vendor-payment-03', purchaseId: 'purchase-04', date: shiftDate(date, -3), amountPaise: 1200000, paymentModeId: 'pay-gpay', notes: 'Rent payment.' },
    { id: 'vendor-payment-04', purchaseId: 'purchase-05', date: shiftDate(date, -5), amountPaise: 200000, paymentModeId: 'pay-cash', notes: 'Partial payment.' }
  ];
  return { purchases, payments };
}
