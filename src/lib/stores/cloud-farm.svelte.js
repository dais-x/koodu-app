import { emptyFarm, mapSnapshot, mapRecord, databaseMessage } from '$lib/data/snapshot.js';
import { validateAttendance } from '$lib/utils/attendance.js';
import { validateTrip, validateSalaryPayment } from '$lib/utils/fleet.js';
import { validatePurchase, validateVendorPayment, validateVendor } from '$lib/utils/purchases.js';
import { validateSale, validateCollection, validateCustomer } from '$lib/utils/sales.js';
import { validateCashAdvance, validateAdvanceMatch, validateAdvanceExpense, advanceFunding, validateManualTransaction } from '$lib/utils/report.js';
import { validateEmployee } from '$lib/utils/people.js';

export class CloudFarm {
  masters = $state.raw({ tasks: [], payments: [], expenses: [], drivers: [], vehicles: [] });
  employees = $state.raw([]); attendance = $state.raw([]); customers = $state.raw([]); sales = $state.raw([]); salePayments = $state.raw([]);
  trips = $state.raw([]); tripExpenses = $state.raw([]); driverSalaryPayments = $state.raw([]);
  vendors = $state.raw([]); purchases = $state.raw([]); vendorPayments = $state.raw([]); manualTransactions = $state.raw([]);
  cashAdvances = $state.raw([]); advanceMatches = $state.raw([]); advanceExpenses = $state.raw([]);
  farm = $state.raw(null); role = $state(''); revision = $state(0);
  ready = $state(false); saving = $state(false); refreshing = $state(false);
  stale = $state(false); pending = $state(false); message = $state(''); lastSaved = $state('');
  demoSignedIn = $state(false);
  client; storage; userId; envelope; generation = 0;
  canManage = $derived(['owner', 'admin'].includes(this.role));
  canWrite = $derived(['owner', 'admin', 'staff'].includes(this.role));

  apply(raw) {
    const state = mapSnapshot(raw);
    for (const [key, value] of Object.entries(state)) this[key] = value;
    this.ready = true;
  }

  clear() {
    this.generation++;
    for (const [key, value] of Object.entries(emptyFarm())) this[key] = value;
    this.farm = null; this.role = ''; this.revision = 0; this.ready = false;
    this.saving = false; this.refreshing = false; this.stale = false; this.pending = false;
    this.message = ''; this.lastSaved = ''; this.envelope = undefined; this.userId = undefined;
  }

  async connect(client, userId, storage) {
    this.clear(); const generation = this.generation;
    this.client = client; this.storage = storage; this.userId = userId;
    const { data: id, error } = await this.rpc('koodu_bootstrap');
    if (generation !== this.generation) return;
    if (error) throw new Error(databaseMessage(error));
    this.farm = { id };
    const stored = await storage.getItem(this.journalKey());
    if (generation !== this.generation) return;
    if (stored) {
      try {
        const envelope = JSON.parse(stored);
        if (envelope.p_farm_id !== id || envelope.userId !== userId || !envelope.p_request_id || !envelope.p_action || !envelope.p_payload) throw new Error();
        this.envelope = envelope; this.pending = true;
      } catch { throw new Error('This device has an unreadable pending save. Please contact your administrator before changing records.'); }
    }
    await this.refresh();
  }

  journalKey() { return `koodu-pending-${this.userId}-${this.farm.id}`; }

  async rpc(action, args) {
    const abort = new AbortController(); const timer = setTimeout(() => abort.abort(), 20000);
    try { return await this.client.rpc(action, args).abortSignal(abort.signal); }
    finally { clearTimeout(timer); }
  }

  async refresh() {
    if (this.saving || this.refreshing || !this.farm || !this.userId) return;
    const generation = this.generation; this.refreshing = true; this.message = '';
    try {
      const { data, error } = await this.rpc('koodu_snapshot', { p_farm_id: this.farm.id });
      if (generation !== this.generation) return;
      if (error) throw new Error(databaseMessage(error));
      this.apply(data); this.stale = false;
      if (this.pending) this.message = 'A previous save needs confirmation. Confirm it before adding or changing records.';
    } catch (error) {
      if (generation === this.generation) { this.message = error.message || 'Unable to refresh. Please try again.'; if (!this.ready) throw error; }
    } finally { if (generation === this.generation) this.refreshing = false; }
  }

  async confirmPending() {
    if (!this.envelope || this.saving) return;
    return this.command(this.envelope.p_action, this.envelope.p_payload, true);
  }

  failure(message) { return { ok: false, error: message, errors: { record: message } }; }

  async command(action, raw, confirming = false) {
    if (this.saving || this.refreshing) return this.failure('Please wait for the current request to finish.');
    if (!this.ready || !this.canWrite) return this.failure('You do not have permission to make this change.');
    if (this.stale && !confirming) return this.failure('Close this form and refresh your data before saving.');
    const payload = JSON.parse(JSON.stringify(raw));
    if (this.pending && !confirming && JSON.stringify([action, payload]) !== JSON.stringify([this.envelope.p_action, this.envelope.p_payload])) {
      return this.failure('A previous save needs confirmation. Close this form and confirm that save first.');
    }
    const generation = this.generation;
    this.saving = true; this.message = '';
    const envelope = this.envelope ?? {
      userId: this.userId, p_farm_id: this.farm.id, p_expected_revision: this.revision,
      p_request_id: crypto.randomUUID(), p_action: action, p_payload: payload
    };
    try {
      // Persist the retry identifier before sending any financial mutation.
      await this.storage.setItem(this.journalKey(), JSON.stringify(envelope));
      if (generation !== this.generation) return this.failure('Your account changed. Please sign in again.');
      this.envelope = envelope;
      const { userId: _userId, ...args } = envelope;
      const { data, error } = await this.rpc('koodu_mutate', args);
      if (generation !== this.generation) return this.failure('Your account changed. Please sign in again.');
      if (error) {
        // A database SQLSTATE is a definite rollback. Transport failures remain uncertain.
        if (/^[0-9A-Z]{5}$/.test(error.code ?? '') && !error.code.startsWith('PGRST')) {
          await this.storage.removeItem(this.journalKey());
          if (generation !== this.generation) return this.failure('Your account changed. Please sign in again.');
          this.envelope = undefined; this.pending = false;
          this.stale = ['40001', 'P0002', '23503', '23505'].includes(error.code);
          this.message = databaseMessage(error);
          return this.failure(this.message);
        }
        throw new Error('Unable to confirm whether the save finished. Confirm the pending save when your connection returns.');
      }
      this.apply(data.state);
      await this.storage.removeItem(this.journalKey());
      if (generation !== this.generation) return this.failure('Your account changed. Please sign in again.');
      this.envelope = undefined; this.pending = false; this.stale = false;
      this.lastSaved = new Date().toISOString();
      return { ...data.result, record: mapRecord(data.result.record) };
    } catch {
      if (generation === this.generation) {
        this.pending = Boolean(this.envelope);
        this.message = this.pending ? 'Unable to confirm the save. Close this form and confirm the pending save before continuing.' : 'This device could not save the request status. Check app storage and try again.';
      }
      return this.failure(this.message || 'Unable to save. Please try again.');
    } finally { if (generation === this.generation) this.saving = false; }
  }

  validated(action, draft, errors) { return Object.values(errors).some(Boolean) ? { ok: false, errors } : this.command(action, draft); }
  initializeAttendance() {} initializeSales() {} initializeFleet() {} initializePurchases() {} initializeReport() {}
  assignedVehicles(driverId) { return this.masters.vehicles.filter(vehicle => vehicle.active && vehicle.driverId === driverId); }
  saveEmployee(draft) {
    const { errors, values } = validateEmployee(draft, this.employees);
    return this.validated('saveEmployee', { ...(draft.id ? { id: draft.id } : {}), ...values }, errors);
  }
  removeEmployee(id) { return this.command('removeEmployee', { id }); }
  saveCustomer(draft) { return this.validated('saveCustomer', { id: draft.id, name: draft.name, contact: draft.contact ?? '' }, validateCustomer(draft, { customers: this.customers })); }
  saveVendor(draft) { return this.validated('saveVendor', { id: draft.id, name: draft.name, contact: draft.contact ?? '' }, validateVendor(draft, { vendors: this.vendors })); }
  saveManualTransaction(draft) { return this.validated('saveManualTransaction', draft, validateManualTransaction(draft, this)); }
  removeManualTransaction(id) { return this.command('removeManualTransaction', { id }); }
  saveMaster(collection, draft) { return this.command('saveMaster', { ...draft, collection }); }
  toggleMaster(collection, id) { return this.command('toggleMaster', { collection, id }); }
  removeMaster(collection, id) { return this.command('removeMaster', { collection, id }); }
  saveAttendance(draft) { return this.validated('saveAttendance', draft, validateAttendance(draft, { employees: this.employees, tasks: this.masters.tasks, records: this.attendance })); }
  saveSale(draft) { return this.validated('saveSale', draft, validateSale(draft, { sales: this.sales, payments: this.salePayments, customers: this.customers, paymentModes: this.masters.payments })); }
  recordSalePayment(draft) { return this.validated('recordSalePayment', draft, validateCollection(draft, { sales: this.sales, payments: this.salePayments, paymentModes: this.masters.payments })); }
  saveTrip(draft) { return this.validated('saveTrip', draft, validateTrip(draft, { trips: this.trips, vehicles: this.masters.vehicles, employees: this.employees, salaryPayments: this.driverSalaryPayments })); }
  recordDriverSalary(draft) { return this.validated('recordDriverSalary', draft, validateSalaryPayment(draft, { employees: this.employees, trips: this.trips, payments: this.driverSalaryPayments, paymentModes: this.masters.payments })); }
  savePurchase(draft) { return this.validated('savePurchase', draft, { ...validatePurchase(draft, { purchases: this.purchases, payments: this.vendorPayments, vendors: this.vendors, categories: this.masters.expenses, paymentModes: this.masters.payments }), ...advanceFunding(draft, this, draft.amountPaid).errors }); }
  recordVendorPayment(draft) { return this.validated('recordVendorPayment', draft, { ...validateVendorPayment(draft, { purchases: this.purchases, payments: this.vendorPayments, paymentModes: this.masters.payments, advanceMatches: this.advanceMatches, cashAdvances: this.cashAdvances }), ...(draft.id ? {} : advanceFunding(draft, this, draft.amount).errors) }); }
  saveAdvanceExpense(draft) { return this.validated('saveAdvanceExpense', draft, validateAdvanceExpense(draft, this)); }
  removeAdvanceExpense(id) { return this.command('removeAdvanceExpense', { id }); }
  saveCashAdvance(draft) { return this.validated('saveCashAdvance', draft, validateCashAdvance(draft, this)); }
  saveAdvanceMatch(draft) { return this.validated('saveAdvanceMatch', draft, validateAdvanceMatch(draft, this)); }
  removeAttendance(id) { return this.command('removeAttendance', { id }); }
  removeSalePayment(id) { return this.command('removeSalePayment', { id }); }
  removeTrip(id) { return this.command('removeTrip', { id }); }
  removeDriverSalary(id) { return this.command('removeDriverSalary', { id }); }
  removeVendorPayment(id) { return this.command('removeVendorPayment', { id }); }
  removeCashAdvance(id) { return this.command('removeCashAdvance', { id }); }
  removeAdvanceMatch(id) { return this.command('removeAdvanceMatch', { id }); }
}
