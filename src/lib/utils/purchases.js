import { isDateKey, historyRangeError } from './attendance.js';
import { toHundredths } from './sales.js';
import { normalizePartyKey, stripFPrefix, validateGpayLast4 } from './people.js';

export const purchaseTypes = [{ value: 'feed', label: 'Pig feed' }, { value: 'supplies', label: 'Operational supplies' }, { value: 'operating', label: 'Operational expense' }];
export const purchaseTypeName = value => purchaseTypes.find(type => type.value === value)?.label ?? 'Unknown type';

export function purchaseBalance(record, payments) {
  const paidPaise = payments.filter(payment => payment.purchaseId === record.id).reduce((sum, payment) => sum + payment.amountPaise, 0);
  const duePaise = record.amountPaise - paidPaise;
  return { paidPaise, duePaise, status: duePaise === 0 ? 'paid' : paidPaise > 0 ? 'partial' : 'pending' };
}

export function validatePurchase(draft, { purchases, payments, contacts, categories, paymentModes }) {
  const errors = {};
  const previous = draft.id ? purchases.find(record => record.id === draft.id) : null;
  if (draft.id && !previous) errors.record = 'This entry is no longer available.';
  if (!isDateKey(draft.date)) errors.date = 'Choose a valid purchase or expense date.';
  if (!purchaseTypes.some(type => type.value === draft.kind)) errors.kind = 'Choose an entry type.';
  if (!draft.item?.trim()) errors.item = 'Enter the purchased item or expense description.';
  else if (draft.item.trim().length > 100) errors.item = 'Keep the description within 100 characters.';
  if (draft.contactId === 'new') {
    const cleanName = stripFPrefix(draft.contactName);
    if (!cleanName) errors.contactName = 'Enter the F. contact name.';
    else if (cleanName.length > 80) errors.contactName = 'Keep the contact name within 80 characters.';
    else if (contacts.some(contact => normalizePartyKey(contact.name) === cleanName.toLowerCase())) errors.contactName = 'This F. contact already exists. Choose them from the list.';
    if ((draft.contactDetails ?? '').length > 500) errors.contactDetails = 'Keep contact details within 500 characters.';
    const gpayErr = validateGpayLast4(draft.contactGpayLast4);
    if (gpayErr) errors.contactGpayLast4 = gpayErr;
  } else if (!contacts.some(contact => contact.id === draft.contactId)) errors.contactId = 'Choose an F. contact.';
  const amount = toHundredths(draft.amount);
  if (!amount) errors.amount = 'Enter an amount above zero, with up to 2 decimal places.';
  if (draft.kind === 'operating') {
    const category = categories.find(item => item.id === draft.categoryId);
    if (!category || (!category.active && previous?.categoryId !== draft.categoryId)) errors.categoryId = 'Choose an active expense category.';
  }
  if ((draft.reference ?? '').length > 80) errors.reference = 'Keep the reference within 80 characters.';
  if ((draft.notes ?? '').length > 500) errors.notes = 'Keep notes within 500 characters.';
  if (previous) {
    if (amount !== null && amount < purchaseBalance(previous, payments).paidPaise) errors.amount = 'Amount cannot be lower than the payments already recorded.';
    if (payments.some(payment => payment.purchaseId === previous.id && payment.date < draft.date)) errors.date = 'The entry date cannot be after an existing payment date.';
  } else {
    const paid = toHundredths(draft.amountPaid ?? 0);
    if (paid === null) errors.amountPaid = 'Enter zero or a positive payment, with up to 2 decimal places.';
    else if (amount !== null && paid > amount) errors.amountPaid = 'Amount paid cannot exceed the entry amount.';
    if (paid > 0 && !paymentModes.some(mode => mode.id === draft.paymentModeId && mode.active)) errors.paymentModeId = 'Choose an active payment mode.';
  }
  return errors;
}

export function validateVendorPayment(draft, { purchases, payments, paymentModes, advanceMatches = [], cashAdvances = [] }) {
  const errors = {};
  const existing = draft.id ? payments.find(payment => payment.id === draft.id) : null;
  if (draft.id && !existing) errors.record = 'This vendor payment is no longer available.';
  const purchaseId = existing?.purchaseId ?? draft.purchaseId;
  const record = purchases.find(item => item.id === purchaseId);
  if (!record) errors.record = 'This purchase or expense is no longer available.';
  if (!isDateKey(draft.date)) errors.date = 'Choose a valid payment date.';
  else if (record && draft.date < record.date) errors.date = 'Payment date cannot be before the entry date.';
  const amount = toHundredths(draft.amount);
  if (!amount) errors.amount = 'Enter an amount above zero, with up to 2 decimal places.';
  else if (record && amount > purchaseBalance(record, payments.filter(payment => payment.id !== draft.id)).duePaise) errors.amount = 'This payment exceeds the outstanding payable.';
  if (!paymentModes.some(mode => mode.id === draft.paymentModeId && (mode.active || existing?.paymentModeId === draft.paymentModeId))) errors.paymentModeId = 'Choose an active payment mode.';
  if ((draft.notes ?? '').length > 250) errors.notes = 'Keep payment notes within 250 characters.';
  if (existing) {
    const links = advanceMatches.filter(match => match.transactionId === `purchases:${existing.id}`);
    const linkedAdvances = links.map(match => cashAdvances.find(advance => advance.id === match.advanceId)).filter(Boolean);
    if (isDateKey(draft.date) && linkedAdvances.some(advance => draft.date < advance.date)) errors.date = 'Payment date cannot be before its linked advance date.';
    const funded = links.reduce((sum, match) => sum + match.amountPaise, 0);
    if (amount !== null && amount < funded) errors.amount = 'Payment cannot be below the amount funded by an advance. Edit the advance link first.';
  }
  return errors;
}

export function filterPurchases({ purchases, payments, contacts, from = '', to = '', query = '', contactId = 'all', kind = 'all', status = 'all' }) {
  if (historyRangeError(from, to)) return [];
  const search = query.toLowerCase().trim();
  const byId = new Map(contacts.map(contact => [contact.id, contact]));
  return purchases.map(record => ({ ...record, contact: byId.get(record.contactId), ...purchaseBalance(record, payments) }))
    .filter(record => (!from || record.date >= from) && (!to || record.date <= to) && (contactId === 'all' || record.contactId === contactId) && (kind === 'all' || record.kind === kind)
      && (status === 'all' || (status === 'outstanding' ? record.duePaise > 0 : record.status === status))
      && `${record.code} ${record.item} f.${record.contact?.name ?? ''} ${record.contact?.name ?? ''} ${record.reference} ${record.notes} ${purchaseTypeName(record.kind)} ${record.recurring ? 'recurring' : ''}`.toLowerCase().includes(search))
    .sort((a, b) => b.date.localeCompare(a.date) || b.code.localeCompare(a.code));
}

export function summarizePurchases(rows) {
  return rows.reduce((summary, record) => ({ totalPaise: summary.totalPaise + record.amountPaise, paidPaise: summary.paidPaise + record.paidPaise, duePaise: summary.duePaise + record.duePaise, operatingPaise: summary.operatingPaise + (record.kind === 'operating' ? record.amountPaise : 0) }), { totalPaise: 0, paidPaise: 0, duePaise: 0, operatingPaise: 0 });
}

export function contactPayables({ purchases, payments, contacts }) {
  const rows = filterPurchases({ purchases, payments, contacts });
  return contacts.map(contact => {
    const records = rows.filter(record => record.contactId === contact.id);
    return { ...contact, count: records.length, unsettled: records.filter(record => record.duePaise > 0).length, ...summarizePurchases(records) };
  });
}
