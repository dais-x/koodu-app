import { isDateKey, historyRangeError } from './attendance.js';
import { normalizePartyKey, stripFPrefix, validateGpayLast4 } from './people.js';

// Integer paise for this frontend demonstration, with two-decimal weight/rate inputs.
export function toHundredths(value) {
  if (value === '' || value === null || value === undefined) return null;
  const number = Number(value);
  const scaled = number * 100;
  if (!Number.isFinite(number) || number < 0 || !Number.isSafeInteger(Math.round(scaled)) || Math.abs(scaled - Math.round(scaled)) > 0.000001) return null;
  return Math.round(scaled);
}

export const maxSalePigs = 500;

export const saleAnimalGroups = [
  { key: 'pig', label: 'Pigs', singular: 'Pig', countField: 'pigCount', weightsField: 'pigWeightsKg', weightField: 'weightKg', discountField: 'discountKg', rateField: 'pricePerKg', ratePaiseField: 'ratePaise' },
  { key: 'piglet', label: 'Piglets', singular: 'Piglet', countField: 'pigletCount', weightsField: 'pigletWeightsKg', weightField: 'pigletWeightKg', discountField: 'pigletDiscountKg', rateField: 'pigletPricePerKg', ratePaiseField: 'pigletRatePaise' },
  { key: 'damaged', label: 'Damaged pigs', singular: 'Damaged pig', countField: 'damagedCount', weightsField: 'damagedWeightsKg', weightField: 'damagedWeightKg', discountField: 'damagedDiscountKg', rateField: 'damagedPricePerKg', ratePaiseField: 'damagedRatePaise' }
];

export function parsePigCount(value) {
  if (value === '' || value === null || value === undefined) return null;
  const text = String(value).trim();
  if (!/^[1-9][0-9]{0,2}$/.test(text)) return null;
  const count = Number(text);
  return count >= 1 && count <= maxSalePigs ? count : null;
}

export function sumPigWeightsHundredths(pigWeightsKg) {
  if (!Array.isArray(pigWeightsKg) || !pigWeightsKg.length) return { totalHundredths: null, weightsHundredths: [], complete: false };
  const weightsHundredths = [];
  let totalHundredths = 0;
  let complete = true;
  for (const weight of pigWeightsKg) {
    const scaled = toHundredths(weight);
    if (!scaled) {
      weightsHundredths.push(null);
      complete = false;
    } else {
      weightsHundredths.push(scaled);
      totalHundredths += scaled;
    }
  }
  if (!Number.isSafeInteger(totalHundredths)) return { totalHundredths: null, weightsHundredths, complete: false };
  return { totalHundredths: totalHundredths > 0 ? totalHundredths : null, weightsHundredths, complete };
}

export function netWeightKg(weightKg, discountKg = 0) {
  const weight = toHundredths(weightKg);
  const discount = discountKg === '' || discountKg === null || discountKg === undefined ? 0 : toHundredths(discountKg);
  if (!weight || discount === null || discount >= weight) return null;
  return (weight - discount) / 100;
}

export function saleTotalPaise(weightKg, pricePerKg, discountKg = 0) {
  const weight = toHundredths(weightKg);
  const discount = discountKg === '' || discountKg === null || discountKg === undefined ? 0 : toHundredths(discountKg);
  const price = toHundredths(pricePerKg);
  if (!weight || discount === null || !price) return null;
  const net = weight - discount;
  if (net <= 0 || !Number.isSafeInteger(weight * price) || !Number.isSafeInteger(net * price)) return null;
  return Math.round(net * price / 100);
}

export function computeSaleTotals(draft) {
  let grandTotalPaise = 0;
  let totalCount = 0;
  let totalWeightHundredths = 0;
  let hasAny = false;
  let complete = true;
  for (const group of saleAnimalGroups) {
    const rawCount = draft[group.countField];
    if (rawCount === '' || rawCount === null || rawCount === undefined || Number(rawCount) === 0) continue;
    hasAny = true;
    const count = parsePigCount(rawCount);
    if (!count) { complete = false; continue; }
    totalCount += count;
    const weights = Array.isArray(draft[group.weightsField]) ? draft[group.weightsField].slice(0, count) : [];
    const summary = sumPigWeightsHundredths(weights);
    if (!summary.complete || summary.totalHundredths === null || weights.length !== count) { complete = false; continue; }
    totalWeightHundredths += summary.totalHundredths;
    const discountRaw = draft[group.discountField];
    const discountValue = discountRaw === '' || discountRaw === null || discountRaw === undefined ? 0 : discountRaw;
    const sub = saleTotalPaise(summary.totalHundredths / 100, draft[group.rateField], discountValue);
    if (sub === null) { complete = false; continue; }
    grandTotalPaise += sub;
  }
  if (!hasAny) return { hasAny: false, complete: false, totalCount: 0, totalWeightKg: null, totalPaise: null };
  return {
    hasAny: true,
    complete,
    totalCount,
    totalWeightKg: totalWeightHundredths > 0 ? totalWeightHundredths / 100 : null,
    totalPaise: complete && grandTotalPaise > 0 ? grandTotalPaise : null
  };
}

export function saleCountSummary(sale) {
  if (!sale) return '—';
  const parts = [];
  if (sale.pigCount > 0) parts.push(`${sale.pigCount} ${sale.pigCount === 1 ? 'pig' : 'pigs'}`);
  if (sale.pigletCount > 0) parts.push(`${sale.pigletCount} ${sale.pigletCount === 1 ? 'piglet' : 'piglets'}`);
  if (sale.damagedCount > 0) parts.push(`${sale.damagedCount} dmg`);
  return parts.length ? parts.join(', ') : '—';
}

export function saleBalance(sale, payments) {
  const receivedPaise = payments.filter(payment => payment.saleId === sale.id).reduce((sum, payment) => sum + payment.amountPaise, 0);
  const duePaise = sale.totalPaise - receivedPaise;
  return { receivedPaise, duePaise, status: duePaise === 0 ? 'paid' : receivedPaise > 0 ? 'partial' : 'pending' };
}

export const paymentStatusLabels = { paid: 'Paid', partial: 'Partially paid', pending: 'Pending' };

export function validateSale(draft, { sales, payments, contacts, paymentModes }) {
  const errors = {};
  const existing = draft.id ? sales.find(sale => sale.id === draft.id) : null;
  if (draft.id && !existing) errors.record = 'This sale is no longer available.';
  if (!isDateKey(draft.date)) errors.date = 'Choose a valid sale date.';
  if (draft.contactId === 'new') {
    const cleanName = stripFPrefix(draft.contactName);
    if (!cleanName) errors.contactName = 'Enter the F. contact name.';
    else if (cleanName.length > 80) errors.contactName = 'Use no more than 80 characters.';
    else if (contacts.some(contact => normalizePartyKey(contact.name) === cleanName.toLowerCase())) errors.contactName = 'This F. contact already exists. Choose them from the list.';
    if ((draft.contactDetails ?? '').length > 500) errors.contactDetails = 'Keep contact details within 500 characters.';
    const gpayErr = validateGpayLast4(draft.contactGpayLast4);
    if (gpayErr) errors.contactGpayLast4 = gpayErr;
  } else if (!contacts.some(contact => contact.id === draft.contactId)) errors.contactId = 'Choose an F. contact.';

  let anyGroup = false;
  let totalPaise = 0;
  let hasGroupError = false;

  for (const group of saleAnimalGroups) {
    const rawCount = draft[group.countField];
    const isEmpty = rawCount === '' || rawCount === null || rawCount === undefined || Number(rawCount) === 0;
    if (isEmpty) continue;
    anyGroup = true;
    const count = parsePigCount(rawCount);
    const weightErrKey = group.key === 'pig' ? 'weightKg' : `${group.key}WeightKg`;
    const weightsErrKey = group.key === 'pig' ? 'pigWeights' : `${group.key}Weights`;
    const groupErrors = [];
    let groupWeightH = null;

    if (count === null) {
      errors[group.countField] = `Enter a whole number of ${group.label.toLowerCase()} from 1 to ${maxSalePigs}.`;
      hasGroupError = true;
    } else {
      const weights = Array.isArray(draft[group.weightsField]) ? draft[group.weightsField] : [];
      let running = 0;
      let invalid = false;
      for (let index = 0; index < count; index += 1) {
        const scaled = toHundredths(weights[index]);
        if (!scaled) {
          groupErrors[index] = 'Enter a weight above zero (max 2 decimals).';
          invalid = true;
        } else {
          groupErrors[index] = '';
          running += scaled;
        }
      }
      if (weights.length !== count || invalid) {
        errors[weightErrKey] = `Enter a valid weight above zero for every ${group.singular.toLowerCase()}.`;
        hasGroupError = true;
      } else if (!Number.isSafeInteger(running) || running <= 0) {
        errors[weightErrKey] = 'These values are too large or too small to calculate reliably.';
        hasGroupError = true;
      } else {
        groupWeightH = running;
      }
    }
    if (groupErrors.some(Boolean)) errors[weightsErrKey] = groupErrors;

    const discountRaw = draft[group.discountField];
    const discountValue = discountRaw === '' || discountRaw === null || discountRaw === undefined ? 0 : discountRaw;
    const discountH = toHundredths(discountValue);
    if (discountH === null) {
      errors[group.discountField] = 'Enter zero or a positive discount weight, with up to 2 decimal places.';
      hasGroupError = true;
    } else if (groupWeightH !== null && discountH >= groupWeightH) {
      errors[group.discountField] = 'Discount kg must be less than the total weight.';
      hasGroupError = true;
    }
    if (!toHundredths(draft[group.rateField])) {
      errors[group.rateField] = 'Enter a price above zero, with up to 2 decimal places.';
      hasGroupError = true;
    }
    if (groupWeightH !== null && discountH !== null && toHundredths(draft[group.rateField])) {
      const sub = saleTotalPaise(groupWeightH / 100, draft[group.rateField], discountH / 100);
      if (sub === null) { hasGroupError = true; errors.total = 'These values are too large or too small to calculate reliably.'; }
      else totalPaise += sub;
    }
  }

  if (!anyGroup) {
    errors.pigCount = 'Add at least one pig, piglet, or damaged pig.';
    hasGroupError = true;
  }

  const finalTotal = !hasGroupError && totalPaise > 0 ? totalPaise : null;
  if ((draft.notes ?? '').length > 500) errors.notes = 'Keep sale notes within 500 characters.';
  if (existing) {
    const received = saleBalance(existing, payments).receivedPaise;
    if (finalTotal !== null && finalTotal < received) errors.total = 'The sale total cannot be lower than its recorded collections.';
    if (payments.some(payment => payment.saleId === existing.id && payment.date < draft.date)) errors.date = 'The sale date cannot be after an existing collection date.';
  } else {
    const initial = toHundredths(draft.amountReceived ?? 0);
    if (initial === null) errors.amountReceived = 'Enter zero or a positive amount, with up to 2 decimal places.';
    else if (finalTotal !== null && initial > finalTotal) errors.amountReceived = 'Amount received cannot exceed the sale total.';
    if (initial > 0 && !paymentModes.some(mode => mode.id === draft.paymentModeId && mode.active)) errors.paymentModeId = 'Choose an active payment mode.';
  }
  return errors;
}

export function validateCollection(draft, { sales, payments, paymentModes }) {
  const errors = {};
  const existing = draft.id ? payments.find(payment => payment.id === draft.id) : null;
  if (draft.id && !existing) errors.record = 'This collection is no longer available.';
  const saleId = existing?.saleId ?? draft.saleId;
  const sale = sales.find(item => item.id === saleId);
  if (!sale) errors.record = 'This sale is no longer available.';
  if (!isDateKey(draft.date)) errors.date = 'Choose a valid collection date.';
  else if (sale && draft.date < sale.date) errors.date = 'Collection date cannot be before the sale date.';
  const amount = toHundredths(draft.amount);
  if (!amount) errors.amount = 'Enter an amount above zero, with up to 2 decimal places.';
  else if (sale && amount > saleBalance(sale, payments.filter(payment => payment.id !== draft.id)).duePaise) errors.amount = 'This amount exceeds the outstanding balance.';
  if (!paymentModes.some(mode => mode.id === draft.paymentModeId && (mode.active || existing?.paymentModeId === draft.paymentModeId))) errors.paymentModeId = 'Choose an active payment mode.';
  if ((draft.notes ?? '').length > 250) errors.notes = 'Keep collection notes within 250 characters.';
  return errors;
}

export function filterSales({ sales, payments, contacts, from = '', to = '', query = '', status = 'all' }) {
  if (historyRangeError(from, to)) return [];
  const search = query.toLowerCase().trim();
  const byId = new Map(contacts.map(contact => [contact.id, contact]));
  return sales.map(sale => ({ ...sale, contact: byId.get(sale.contactId), ...saleBalance(sale, payments) }))
    .filter(sale => (!from || sale.date >= from) && (!to || sale.date <= to)
      && (status === 'all' || (status === 'outstanding' ? sale.duePaise > 0 : sale.status === status))
      && `${sale.code} f.${sale.contact?.name ?? ''} ${sale.contact?.name ?? ''} ${sale.contact?.details ?? ''} ${sale.notes}`.toLowerCase().includes(search))
    .sort((a, b) => b.date.localeCompare(a.date) || b.code.localeCompare(a.code));
}

export function summarizeSales(rows) {
  return rows.reduce((summary, sale) => ({
    totalPaise: summary.totalPaise + sale.totalPaise,
    receivedPaise: summary.receivedPaise + sale.receivedPaise,
    duePaise: summary.duePaise + sale.duePaise,
    unsettled: summary.unsettled + (sale.duePaise > 0 ? 1 : 0)
  }), { totalPaise: 0, receivedPaise: 0, duePaise: 0, unsettled: 0 });
}
