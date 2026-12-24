import { createMockMasters } from '$lib/mock/admin.js';
import { createMockEmployees, createMockAttendance } from '$lib/mock/attendance.js';
import { isDateKey, normalizeWorkItems, validateAttendance } from '$lib/utils/attendance.js';
import { createMockContacts } from '$lib/mock/contacts.js';
import { createMockSales } from '$lib/mock/sales.js';
import { toHundredths, saleTotalPaise, validateSale, validateCollection } from '$lib/utils/sales.js';
import { createMockFleet } from '$lib/mock/fleet.js';
import { tripExpenseTypes, driverPaySummary, validateTrip, validateSalaryPayment } from '$lib/utils/fleet.js';
import { createMockPurchases } from '$lib/mock/purchases.js';
import { validatePurchase, validateVendorPayment } from '$lib/utils/purchases.js';
import { createMockReportAdvance } from '$lib/mock/report.js';
import { validateCashAdvance, validateAdvanceMatch, validateAdvanceExpense, advanceFunding, validateManualTransaction } from '$lib/utils/report.js';
import { validateContact, validateEmployee } from '$lib/utils/people.js';

export class FarmDemo {
  saving = false;
  canWrite = true;
  canManage = true;
  masters = $state(createMockMasters());
  demoSignedIn = $state(false);
  employees = $state(createMockEmployees());
  contacts = $state(createMockContacts());
  attendance = $state([]);
  attendanceInitialized = $state(false);
  sales = $state([]);
  salePayments = $state([]);
  salesInitialized = $state(false);
  nextSaleNumber = 6;
  trips = $state([]);
  tripExpenses = $state([]);
  driverSalaryPayments = $state([]);
  fleetInitialized = $state(false);
  nextTripNumber = 6;
  purchases = $state([]);
  vendorPayments = $state([]);
  manualTransactions = $state([]);
  purchasesInitialized = $state(false);
  nextPurchaseNumber = 7;
  cashAdvances = $state([]);
  advanceMatches = $state([]);
  advanceExpenses = $state([]);
  reportInitialized = $state(false);
  nextAdvanceNumber = 2;

  saveEmployee(draft) {
    const { errors, values } = validateEmployee(draft, this.employees);
    if (Object.keys(errors).length) return { ok: false, errors };
    const previous = draft.id ? this.employees.find(employee => employee.id === draft.id) : null;
    if (previous) {
      Object.assign(previous, values);
      return { ok: true, record: previous };
    }
    const codes = new Set(this.employees.map(employee => employee.code));
    let number = 1;
    while (codes.has(`EMP-${String(number).padStart(3, '0')}`)) number++;
    const record = { ...values, id: crypto.randomUUID(), code: `EMP-${String(number).padStart(3, '0')}` };
    this.employees.push(record);
    return { ok: true, record };
  }

  removeEmployee(id) {
    const index = this.employees.findIndex(employee => employee.id === id);
    if (index < 0) return { ok: false, error: 'This person is no longer available.' };
    const used =
      this.attendance.some(row => row.employeeId === id)
      || this.trips.some(trip => trip.driverId === id || trip.coDriverId === id || trip.loaderId === id)
      || this.driverSalaryPayments.some(payment => payment.driverId === id)
      || this.manualTransactions.some(row => row.partyId === id)
      || this.cashAdvances.some(adv => adv.partyId === id)
      || this.advanceExpenses.some(exp => exp.paidToId === id);
    if (used) return { ok: false, error: 'This record is used in existing history. Deactivate it instead so past reports stay intact.' };
    for (const vehicle of this.masters.vehicles) {
      if (vehicle.driverId === id) vehicle.driverId = '';
    }
    const [removed] = this.employees.splice(index, 1);
    return { ok: true, record: removed };
  }

  saveContact(draft) {
    const { errors, values } = validateContact(draft, this.contacts);
    if (Object.keys(errors).length) return { ok: false, errors };
    const previous = draft.id ? this.contacts.find(contact => contact.id === draft.id) : null;
    if (previous) {
      Object.assign(previous, values);
      return { ok: true, record: previous };
    }
    const codes = new Set(this.contacts.map(contact => contact.code));
    let number = 1;
    while (codes.has(`F-${String(number).padStart(3, '0')}`)) number++;
    const record = { ...values, id: crypto.randomUUID(), code: `F-${String(number).padStart(3, '0')}` };
    this.contacts.push(record);
    return { ok: true, record };
  }

  removeContact(id) {
    const index = this.contacts.findIndex(contact => contact.id === id);
    if (index < 0) return { ok: false, error: 'This F. contact is no longer available.' };
    const used =
      this.sales.some(sale => sale.contactId === id)
      || this.purchases.some(purchase => purchase.contactId === id)
      || this.manualTransactions.some(row => row.contactId === id)
      || this.cashAdvances.some(adv => adv.contactId === id)
      || this.advanceExpenses.some(exp => exp.paidToContactId === id);
    if (used) return { ok: false, error: 'This contact is used in existing history. Deactivate it instead so past reports stay intact.' };
    const [removed] = this.contacts.splice(index, 1);
    return { ok: true, record: removed };
  }

  saveManualTransaction(draft) {
    const errors = validateManualTransaction(draft, this);
    if (Object.keys(errors).length) return { ok: false, errors };
    const values = { date: draft.date, direction: draft.direction, partyId: draft.partyId ?? '', contactId: draft.contactId ?? '', categoryId: draft.categoryId || '', paymentModeId: draft.paymentModeId, amountPaise: toHundredths(draft.amount), notes: draft.notes.trim() };
    const previous = draft.id ? this.manualTransactions.find(row => row.id === draft.id) : null;
    if (previous) { Object.assign(previous, values); return { ok: true, record: previous }; }
    const record = { ...values, id: crypto.randomUUID(), source: 'manual' };
    this.manualTransactions.push(record);
    return { ok: true, record };
  }

  removeManualTransaction(id) {
    const index = this.manualTransactions.findIndex(row => row.id === id);
    if (index < 0) return { ok: false, error: 'This transaction is no longer available.' };
    this.manualTransactions.splice(index, 1);
    return { ok: true };
  }

  initializeReport(date) {
    if (!isDateKey(date)) return;
    this.initializeSales(date); this.initializeFleet(date); this.initializePurchases(date);
    if (this.reportInitialized) return;
    const sample = createMockReportAdvance(this, date);
    this.cashAdvances = sample.advances; this.advanceMatches = sample.matches;
    this.reportInitialized = true;
  }

  saveCashAdvance(draft) {
    const errors = validateCashAdvance(draft, this);
    if (Object.keys(errors).length) return { ok: false, errors };
    const values = { date: draft.date, direction: draft.direction, partyId: draft.partyId ?? '', contactId: draft.contactId ?? '', partyName: draft.partyName.trim(), purpose: draft.purpose.trim(), amountPaise: toHundredths(draft.amount), paymentModeId: draft.paymentModeId, notes: (draft.notes ?? '').trim() };
    const previous = this.cashAdvances.find(advance => advance.id === draft.id);
    if (previous) { Object.assign(previous, values); return { ok: true, record: previous }; }
    const record = { ...values, id: crypto.randomUUID(), code: `ADV-${String(this.nextAdvanceNumber++).padStart(4, '0')}` };
    this.cashAdvances.push(record); return { ok: true, record };
  }

  removeCashAdvance(id) {
    const index = this.cashAdvances.findIndex(advance => advance.id === id);
    if (index < 0) return { ok: false, error: 'This advance is no longer available.' };
    this.cashAdvances.splice(index, 1);
    this.advanceMatches = this.advanceMatches.filter(match => match.advanceId !== id);
    this.advanceExpenses = this.advanceExpenses.filter(expense => expense.advanceId !== id);
    return { ok: true };
  }

  saveAdvanceMatch(draft) {
    const errors = validateAdvanceMatch(draft, this);
    if (Object.keys(errors).length) return { ok: false, errors };
    const values = { advanceId: draft.advanceId, transactionId: draft.transactionId, amountPaise: toHundredths(draft.amount) };
    const previous = this.advanceMatches.find(match => match.id === draft.id);
    if (previous) { Object.assign(previous, values); return { ok: true, record: previous }; }
    const record = { ...values, id: crypto.randomUUID() }; this.advanceMatches.push(record);
    return { ok: true, record };
  }

  removeAdvanceMatch(id) {
    const index = this.advanceMatches.findIndex(match => match.id === id);
    if (index < 0) return { ok: false, error: 'This expense match is no longer available.' };
    this.advanceMatches.splice(index, 1); return { ok: true };
  }

  saveAdvanceExpense(draft) {
    const errors = validateAdvanceExpense(draft, this);
    if (Object.keys(errors).length) return { ok: false, errors };
    const values = { advanceId: draft.advanceId, date: draft.date, description: draft.description.trim(), paidToId: draft.paidToId ?? '', paidToContactId: draft.paidToContactId ?? '', paidTo: (draft.paidTo ?? '').trim(), categoryId: draft.categoryId || '', amountPaise: toHundredths(draft.amount), notes: (draft.notes ?? '').trim() };
    const previous = this.advanceExpenses.find(expense => expense.id === draft.id);
    if (previous) { Object.assign(previous, values); return { ok: true, record: previous }; }
    const record = { ...values, id: crypto.randomUUID() }; this.advanceExpenses.push(record);
    return { ok: true, record };
  }

  removeAdvanceExpense(id) {
    const index = this.advanceExpenses.findIndex(expense => expense.id === id);
    if (index < 0) return { ok: false, error: 'This expense is no longer available.' };
    this.advanceExpenses.splice(index, 1); return { ok: true };
  }

  applyAdvanceFunding(draft, payment, amountPaise) {
    if (draft.advanceId && amountPaise > 0) this.advanceMatches.push({ id: crypto.randomUUID(), advanceId: draft.advanceId, transactionId: `purchases:${payment.id}`, amountPaise });
  }

  initializePurchases(date) {
    if (this.purchasesInitialized || !isDateKey(date)) return;
    const sample = createMockPurchases(date);
    this.purchases = sample.purchases; this.vendorPayments = sample.payments;
    this.purchasesInitialized = true;
  }

  savePurchase(draft) {
    if (draft.id && draft.advanceId) {
      const error = 'Choose advance funding when recording a new supplier payment.';
      return { ok: false, errors: { record: error, advanceId: error } };
    }
    const funding = advanceFunding(draft, this, draft.amountPaid);
    const errors = { ...validatePurchase(draft, { purchases: this.purchases, payments: this.vendorPayments, contacts: this.contacts, categories: this.masters.expenses, paymentModes: this.masters.payments }), ...funding.errors };
    if (Object.keys(errors).length) return { ok: false, errors };
    let contactId = draft.contactId;
    if (contactId === 'new') {
      const created = this.saveContact({ name: draft.contactName, details: draft.contactDetails ?? '', gpayLast4: draft.contactGpayLast4 ?? '' });
      if (!created.ok) return created;
      contactId = created.record.id;
    }
    const values = { date: draft.date, kind: draft.kind, item: draft.item.trim(), contactId, amountPaise: toHundredths(draft.amount), categoryId: draft.kind === 'operating' ? draft.categoryId : '', recurring: draft.kind === 'operating' && Boolean(draft.recurring), reference: (draft.reference ?? '').trim(), notes: (draft.notes ?? '').trim() };
    const previous = this.purchases.find(record => record.id === draft.id);
    if (previous) { Object.assign(previous, values); return { ok: true, record: previous }; }
    const record = { ...values, id: crypto.randomUUID(), code: `PUR-${String(this.nextPurchaseNumber++).padStart(4, '0')}` };
    this.purchases.push(record);
    const amountPaise = toHundredths(draft.amountPaid ?? 0);
    if (amountPaise > 0) {
      const payment = { id: crypto.randomUUID(), purchaseId: record.id, date: record.date, amountPaise, paymentModeId: draft.paymentModeId, notes: 'Initial payment recorded with entry.' };
      this.vendorPayments.push(payment); this.applyAdvanceFunding(draft, payment, funding.amountPaise);
    }
    return { ok: true, record };
  }

  recordVendorPayment(draft) {
    const funding = advanceFunding(draft, this, draft.amount);
    const errors = { ...validateVendorPayment(draft, { purchases: this.purchases, payments: this.vendorPayments, paymentModes: this.masters.payments, advanceMatches: this.advanceMatches, cashAdvances: this.cashAdvances }), ...(draft.id ? {} : funding.errors) };
    if (Object.keys(errors).length) return { ok: false, errors };
    const previous = draft.id ? this.vendorPayments.find(payment => payment.id === draft.id) : null;
    if (previous) {
      Object.assign(previous, { date: draft.date, amountPaise: toHundredths(draft.amount), paymentModeId: draft.paymentModeId, notes: (draft.notes ?? '').trim() });
      return { ok: true, record: previous };
    }
    const record = { id: crypto.randomUUID(), purchaseId: draft.purchaseId, date: draft.date, amountPaise: toHundredths(draft.amount), paymentModeId: draft.paymentModeId, notes: (draft.notes ?? '').trim() };
    this.vendorPayments.push(record);
    this.applyAdvanceFunding(draft, record, funding.amountPaise);
    return { ok: true, record };
  }

  removeVendorPayment(id) {
    const index = this.vendorPayments.findIndex(payment => payment.id === id);
    if (index < 0) return { ok: false, error: 'This payment is no longer available.' };
    this.vendorPayments.splice(index, 1); return { ok: true };
  }

  initializeFleet(date) {
    if (this.fleetInitialized || !isDateKey(date)) return;
    const sample = createMockFleet(date);
    this.trips = sample.trips;
    this.tripExpenses = sample.expenses;
    this.driverSalaryPayments = sample.salaryPayments;
    this.fleetInitialized = true;
  }

  saveTrip(draft) {
    const errors = validateTrip(draft, { trips: this.trips, vehicles: this.masters.vehicles, employees: this.employees, destinations: this.masters.destinations, salaryPayments: this.driverSalaryPayments });
    if (Object.keys(errors).length) return { ok: false, errors };
    let vehicleId = draft.vehicleId;
    if (vehicleId === 'new') {
      const created = this.saveMaster('vehicles', { registration: draft.vehicleRegistration, name: draft.vehicleName ?? '' });
      if (!created.ok) return { ok: false, errors: { vehicleRegistration: created.error } };
      vehicleId = created.record.id;
    }
    let destinationId = draft.destinationId ?? '';
    let destination = '';
    if (destinationId === 'new') {
      const destName = String(draft.destinationName ?? '').trim().replace(/\s+/g, ' ');
      const existingDest = this.masters.destinations.find(d => d.name.trim().toLowerCase() === destName.toLowerCase());
      if (existingDest) {
        destinationId = existingDest.id;
        destination = existingDest.name;
      } else {
        const created = this.saveMaster('destinations', { name: destName, description: '' });
        if (!created.ok) return { ok: false, errors: { destinationName: created.error } };
        destinationId = created.record.id;
        destination = created.record.name;
      }
    } else if (destinationId) {
      const dest = this.masters.destinations.find(d => d.id === destinationId);
      destination = dest?.name ?? String(draft.destination ?? '').trim();
    } else {
      destination = String(draft.destination ?? '').trim();
      const existingDest = this.masters.destinations.find(d => d.name.trim().toLowerCase() === destination.toLowerCase());
      if (existingDest) {
        destinationId = existingDest.id;
        destination = existingDest.name;
      } else if (destination) {
        const created = this.saveMaster('destinations', { name: destination, description: '' });
        if (created.ok) { destinationId = created.record.id; destination = created.record.name; }
      }
    }
    const coDriverId = draft.coDriverId ?? '';
    const loaderId = draft.loaderId ?? '';
    const parsePay = val => (val === '' || val === undefined || val === null ? null : toHundredths(val));
    const values = {
      date: draft.date,
      vehicleId,
      driverId: draft.driverId,
      coDriverId,
      loaderId,
      destinationId,
      destination,
      notes: (draft.notes ?? '').trim(),
      salaryPaise: parsePay(draft.salary),
      coDriverPayPaise: coDriverId ? parsePay(draft.coDriverPay) : null,
      loaderPayPaise: loaderId ? parsePay(draft.loaderPay) : null
    };
    let trip = this.trips.find(item => item.id === draft.id);
    if (trip) Object.assign(trip, values);
    else {
      trip = { ...values, id: crypto.randomUUID(), code: `TRP-${String(this.nextTripNumber++).padStart(4, '0')}` };
      this.trips.push(trip);
    }
    for (const type of tripExpenseTypes) {
      const amountPaise = toHundredths(draft[type.key] ?? 0);
      const existing = this.tripExpenses.find(expense => expense.tripId === trip.id && expense.kind === type.key);
      if (amountPaise > 0) {
        const expense = { tripId: trip.id, date: trip.date, kind: type.key, categoryId: type.categoryId, amountPaise, notes: type.key === 'other' ? (draft.otherNote ?? '').trim() : '' };
        if (existing) Object.assign(existing, expense);
        else this.tripExpenses.push({ ...expense, id: crypto.randomUUID() });
      } else if (existing) this.tripExpenses.splice(this.tripExpenses.indexOf(existing), 1);
    }
    return { ok: true, record: trip };
  }

  removeTrip(id) {
    const trip = this.trips.find(item => item.id === id);
    if (!trip) return { ok: false, error: 'This trip is no longer available.' };
    const remaining = this.trips.filter(item => item.id !== id);
    for (const empId of [trip.driverId, trip.coDriverId, trip.loaderId].filter(Boolean)) {
      if (driverPaySummary(empId, remaining, this.driverSalaryPayments).duePaise < 0) {
        return { ok: false, error: 'Removing this trip would put recorded salary payments above agreed pay. Correct those payment records first.' };
      }
    }
    this.trips.splice(this.trips.indexOf(trip), 1);
    this.tripExpenses = this.tripExpenses.filter(expense => expense.tripId !== id);
    return { ok: true };
  }

  recordDriverSalary(draft) {
    const errors = validateSalaryPayment(draft, { employees: this.employees, trips: this.trips, payments: this.driverSalaryPayments, paymentModes: this.masters.payments });
    if (Object.keys(errors).length) return { ok: false, errors };
    const previous = draft.id ? this.driverSalaryPayments.find(payment => payment.id === draft.id) : null;
    if (previous) {
      Object.assign(previous, { date: draft.date, amountPaise: toHundredths(draft.amount), paymentModeId: draft.paymentModeId, notes: (draft.notes ?? '').trim() });
      return { ok: true, record: previous };
    }
    const record = { id: crypto.randomUUID(), driverId: draft.driverId, date: draft.date, amountPaise: toHundredths(draft.amount), paymentModeId: draft.paymentModeId, notes: (draft.notes ?? '').trim() };
    this.driverSalaryPayments.push(record);
    return { ok: true, record };
  }

  removeDriverSalary(id) {
    const index = this.driverSalaryPayments.findIndex(payment => payment.id === id);
    if (index < 0) return { ok: false, error: 'This payment is no longer available.' };
    this.driverSalaryPayments.splice(index, 1);
    return { ok: true };
  }

  initializeSales(date) {
    if (this.salesInitialized || !isDateKey(date)) return;
    const sample = createMockSales(date);
    this.sales = sample.sales;
    this.salePayments = sample.payments;
    this.salesInitialized = true;
  }

  saveSale(draft) {
    const errors = validateSale(draft, { sales: this.sales, payments: this.salePayments, contacts: this.contacts, paymentModes: this.masters.payments });
    if (Object.keys(errors).length) return { ok: false, errors };
    let contactId = draft.contactId;
    if (contactId === 'new') {
      const created = this.saveContact({ name: draft.contactName, details: draft.contactDetails ?? '', gpayLast4: draft.contactGpayLast4 ?? '' });
      if (!created.ok) return created;
      contactId = created.record.id;
    }
    const parseGroup = (countRaw, weightsRaw, discountRaw, rateRaw) => {
      const count = Number(countRaw) || 0;
      if (!count) return { count: 0, weightsKg: [], weightKg: 0, discountKg: 0, ratePaise: 0, subtotalPaise: 0 };
      const weightsKg = (Array.isArray(weightsRaw) ? weightsRaw.slice(0, count) : []).map(weight => toHundredths(weight) / 100);
      const weightKg = weightsKg.reduce((sum, weight) => sum + toHundredths(weight), 0) / 100;
      const discountKg = (discountRaw === '' || discountRaw === null || discountRaw === undefined ? 0 : toHundredths(discountRaw)) / 100;
      const ratePaise = toHundredths(rateRaw) ?? 0;
      const subtotalPaise = saleTotalPaise(weightKg, rateRaw, discountKg) ?? 0;
      return { count, weightsKg, weightKg, discountKg, ratePaise, subtotalPaise };
    };
    const pigs = parseGroup(draft.pigCount, draft.pigWeightsKg, draft.discountKg, draft.pricePerKg);
    const piglets = parseGroup(draft.pigletCount, draft.pigletWeightsKg, draft.pigletDiscountKg, draft.pigletPricePerKg);
    const damaged = parseGroup(draft.damagedCount, draft.damagedWeightsKg, draft.damagedDiscountKg, draft.damagedPricePerKg);
    const values = {
      date: draft.date,
      contactId,
      pigCount: pigs.count,
      pigWeightsKg: pigs.weightsKg,
      weightKg: pigs.weightKg,
      discountKg: pigs.discountKg,
      ratePaise: pigs.ratePaise,
      pigletCount: piglets.count,
      pigletWeightsKg: piglets.weightsKg,
      pigletWeightKg: piglets.weightKg,
      pigletDiscountKg: piglets.discountKg,
      pigletRatePaise: piglets.ratePaise,
      damagedCount: damaged.count,
      damagedWeightsKg: damaged.weightsKg,
      damagedWeightKg: damaged.weightKg,
      damagedDiscountKg: damaged.discountKg,
      damagedRatePaise: damaged.ratePaise,
      totalPaise: pigs.subtotalPaise + piglets.subtotalPaise + damaged.subtotalPaise,
      notes: (draft.notes ?? '').trim()
    };
    const existing = this.sales.find(sale => sale.id === draft.id);
    if (existing) { Object.assign(existing, values); return { ok: true, record: existing }; }
    const record = { ...values, id: crypto.randomUUID(), code: `SAL-${String(this.nextSaleNumber++).padStart(4, '0')}` };
    this.sales.push(record);
    const initial = toHundredths(draft.amountReceived ?? 0);
    if (initial > 0) this.salePayments.push({ id: crypto.randomUUID(), saleId: record.id, date: record.date, amountPaise: initial, paymentModeId: draft.paymentModeId, notes: 'Initial collection recorded with sale.' });
    return { ok: true, record };
  }

  recordSalePayment(draft) {
    const errors = validateCollection(draft, { sales: this.sales, payments: this.salePayments, paymentModes: this.masters.payments });
    if (Object.keys(errors).length) return { ok: false, errors };
    const previous = draft.id ? this.salePayments.find(payment => payment.id === draft.id) : null;
    if (previous) {
      Object.assign(previous, { date: draft.date, amountPaise: toHundredths(draft.amount), paymentModeId: draft.paymentModeId, notes: (draft.notes ?? '').trim() });
      return { ok: true, record: previous };
    }
    const record = { id: crypto.randomUUID(), saleId: draft.saleId, date: draft.date, amountPaise: toHundredths(draft.amount), paymentModeId: draft.paymentModeId, notes: (draft.notes ?? '').trim() };
    this.salePayments.push(record);
    return { ok: true, record };
  }

  removeSalePayment(id) {
    const index = this.salePayments.findIndex(payment => payment.id === id);
    if (index < 0) return { ok: false, error: 'This collection is no longer available.' };
    this.salePayments.splice(index, 1);
    return { ok: true };
  }

  initializeAttendance(date) {
    if (this.attendanceInitialized || !isDateKey(date)) return;
    this.attendance = createMockAttendance(date);
    this.attendanceInitialized = true;
  }

  saveAttendance(record) {
    const errors = validateAttendance(record, { employees: this.employees, tasks: this.masters.tasks, records: this.attendance });
    if (Object.keys(errors).length) return { ok: false, errors };
    const existing = this.attendance.find(item => item.id === record.id);
    const sameWorkItems = existing && Array.isArray(record.workItems) && Array.isArray(existing.workItems)
      && record.workItems.length === existing.workItems.length
      && record.workItems.every((item, idx) => item === existing.workItems[idx]);
    const notesChanged = existing && typeof record.notes === 'string' && record.notes !== existing.notes;
    const useWorkItems = Array.isArray(record.workItems) && !(notesChanged && sameWorkItems);
    const workItems = useWorkItems
      ? normalizeWorkItems(record.workItems)
      : normalizeWorkItems(undefined, record.notes ?? '');
    const notes = useWorkItems ? workItems.join('\n') : String(record.notes ?? '').trim();
    const wagePaise = record.wage !== undefined
      ? (record.wage === '' || record.wage === null ? 0 : toHundredths(record.wage) ?? 0)
      : (record.wagePaise ?? existing?.wagePaise ?? 0);
    const wagePaidPaise = record.wagePaid !== undefined
      ? (record.wagePaid === '' || record.wagePaid === null ? 0 : toHundredths(record.wagePaid) ?? 0)
      : (record.wagePaidPaise ?? existing?.wagePaidPaise ?? 0);
    const schoolDuty = record.schoolDuty !== undefined ? Boolean(record.schoolDuty) : Boolean(existing?.schoolDuty);
    const petrolExpensePaise = schoolDuty
      ? (record.petrolExpense !== undefined
        ? (record.petrolExpense === '' || record.petrolExpense === null ? 0 : toHundredths(record.petrolExpense) ?? 0)
        : (record.petrolExpensePaise ?? existing?.petrolExpensePaise ?? 0))
      : 0;
    const petrolPaidPaise = schoolDuty
      ? (record.petrolPaid !== undefined
        ? (record.petrolPaid === '' || record.petrolPaid === null ? 0 : toHundredths(record.petrolPaid) ?? 0)
        : (record.petrolPaidPaise ?? existing?.petrolPaidPaise ?? 0))
      : 0;
    if (existing) {
      Object.assign(existing, { taskId: record.taskId, notes, workItems, wagePaise, wagePaidPaise, schoolDuty, petrolExpensePaise, petrolPaidPaise });
      return { ok: true, record: existing };
    }
    const saved = { id: crypto.randomUUID(), date: record.date, employeeId: record.employeeId, taskId: record.taskId, notes, workItems, wagePaise, wagePaidPaise, schoolDuty, petrolExpensePaise, petrolPaidPaise };
    this.attendance.push(saved);
    return { ok: true, record: saved };
  }

  removeAttendance(id) {
    const index = this.attendance.findIndex(record => record.id === id);
    if (index < 0) return { ok: false, error: 'This check-in is no longer available.' };
    this.attendance.splice(index, 1);
    return { ok: true };
  }

  saveMaster(collection, record) {
    const records = this.masters[collection];
    if (!Array.isArray(records)) return { ok: false, error: 'Unknown reference list.' };
    const clean = value => String(value ?? '').trim().replace(/\s+/g, ' ');
    const existing = record.id ? records.find(item => item.id === record.id) : null;
    if (record.id && !existing) return { ok: false, error: 'This record is no longer available.' };
    if (collection === 'vehicles') {
      const registration = clean(record.registration).toUpperCase();
      if (!/^[A-Z0-9 -]{5,20}$/.test(registration)) {
        return { ok: false, error: 'Use 5–20 letters, numbers, spaces or hyphens for the registration.' };
      }
      const canonical = value => value.replace(/[^A-Z0-9]/g, '');
      if (records.some(item => item.id !== existing?.id && canonical(item.registration) === canonical(registration))) {
        return { ok: false, error: 'This vehicle is already registered. Edit its existing record.' };
      }
      const name = clean(record.name);
      if (name.length > 60) return { ok: false, error: 'Keep the vehicle label within 60 characters.' };
      const driverId = record.driverId ?? '';
      if (driverId && driverId !== existing?.driverId
        && !this.employees.some(employee => employee.id === driverId && employee.active)) {
        return { ok: false, error: 'Choose an active person as driver.' };
      }
      if (existing) {
        Object.assign(existing, { registration, name, driverId });
        return { ok: true, record: existing };
      }
      const saved = { id: crypto.randomUUID(), registration, name, driverId, active: true };
      records.push(saved);
      return { ok: true, record: saved };
    }
    const name = clean(record.name);
    if (!name) return { ok: false, error: 'Enter a name.' };
    const maxNameLen = collection === 'destinations' ? 120 : 60;
    if (name.length > maxNameLen) return { ok: false, error: `Keep the name within ${maxNameLen} characters.` };
    if (records.some(item => item.id !== existing?.id && item.name.trim().replace(/\s+/g, ' ').toLowerCase() === name.toLowerCase())) {
      return { ok: false, error: 'This name already exists. Edit the existing record instead.' };
    }
    const description = String(record.description ?? '').trim();
    if (description.length > 120) return { ok: false, error: 'Keep the description within 120 characters.' };
    if (existing) {
      Object.assign(existing, { name, description });
      if (collection === 'destinations') {
        for (const trip of this.trips) {
          if (trip.destinationId === existing.id) trip.destination = name;
        }
      }
      return { ok: true, record: existing };
    }
    const saved = { id: crypto.randomUUID(), name, description, active: true };
    records.push(saved);
    return { ok: true, record: saved };
  }

  toggleMaster(collection, id) {
    const records = this.masters[collection];
    if (!Array.isArray(records)) return { ok: false, error: 'Unknown reference list.' };
    const record = records.find(item => item.id === id);
    if (!record) return { ok: false, error: 'This record is no longer available.' };
    record.active = !record.active;
    return { ok: true, record };
  }

  removeMaster(collection, id) {
    const records = this.masters[collection];
    if (!Array.isArray(records)) return { ok: false, error: 'Unknown reference list.' };
    const index = records.findIndex(item => item.id === id);
    if (index < 0) return { ok: false, error: 'This record is no longer available.' };
    let used = false;
    if (collection === 'tasks') used = this.attendance.some(row => row.taskId === id);
    else if (collection === 'payments') {
      used = this.salePayments.some(row => row.paymentModeId === id)
        || this.vendorPayments.some(row => row.paymentModeId === id)
        || this.driverSalaryPayments.some(row => row.paymentModeId === id)
        || this.manualTransactions.some(row => row.paymentModeId === id)
        || this.cashAdvances.some(row => row.paymentModeId === id);
    } else if (collection === 'expenses') {
      used = this.purchases.some(row => row.categoryId === id)
        || this.tripExpenses.some(row => row.categoryId === id)
        || this.manualTransactions.some(row => row.categoryId === id)
        || this.advanceExpenses.some(row => row.categoryId === id);
    } else if (collection === 'vehicles') {
      used = this.trips.some(row => row.vehicleId === id);
    } else if (collection === 'destinations') {
      used = this.trips.some(row => row.destinationId === id);
    }
    if (used) return { ok: false, error: 'This record is used in existing history. Deactivate it instead so past reports stay intact.' };
    const [removed] = records.splice(index, 1);
    return { ok: true, record: removed };
  }

  assignedVehicles(driverId) {
    return this.masters.vehicles.filter(vehicle => vehicle.active && vehicle.driverId === driverId);
  }
}
