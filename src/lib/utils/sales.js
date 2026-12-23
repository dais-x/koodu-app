import { isDateKey, historyRangeError } from './attendance.js';

// Integer paise for this frontend demonstration, with two-decimal weight/rate inputs.
export function toHundredths(value) {
  if (value === '' || value === null || value === undefined) return null;
  const number = Number(value);
  const scaled = number * 100;
  if (!Number.isFinite(number) || number < 0 || !Number.isSafeInteger(Math.round(scaled)) || Math.abs(scaled - Math.round(scaled)) > 0.000001) return null;
  return Math.round(scaled);
}

export const maxSalePigs = 500;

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

export function saleBalance(sale, payments) {
  const receivedPaise = payments.filter(payment => payment.saleId === sale.id).reduce((sum, payment) => sum + payment.amountPaise, 0);
  const duePaise = sale.totalPaise - receivedPaise;
  return { receivedPaise, duePaise, status: duePaise === 0 ? 'paid' : receivedPaise > 0 ? 'partial' : 'pending' };
}

export const paymentStatusLabels = { paid: 'Paid', partial: 'Partially paid', pending: 'Pending' };

export function validateSale(draft, { sales, payments, customers, paymentModes }) {
  const errors = {};
  const existing = draft.id ? sales.find(sale => sale.id === draft.id) : null;
  if (draft.id && !existing) errors.record = 'This sale is no longer available.';
  if (!isDateKey(draft.date)) errors.date = 'Choose a valid sale date.';
  if (draft.customerId === 'new') {
    if (!draft.customerName?.trim()) errors.customerName = 'Enter the customer name.';
    else if (draft.customerName.trim().length > 80) errors.customerName = 'Use no more than 80 characters.';
    else if (customers.some(customer => customer.name.toLowerCase() === draft.customerName.trim().replace(/\s+/g, ' ').toLowerCase())) errors.customerName = 'This customer already exists. Choose them from the list.';
    if ((draft.customerContact ?? '').length > 80) errors.customerContact = 'Keep contact details within 80 characters.';
  } else if (!customers.some(customer => customer.id === draft.customerId)) errors.customerId = 'Choose a customer.';
  const pigCount = parsePigCount(draft.pigCount);
  const pigWeightErrors = [];
  let totalWeightHundredths = null;
  if (pigCount === null) errors.pigCount = `Enter a whole number of pigs from 1 to ${maxSalePigs}.`;
  else {
    const weights = Array.isArray(draft.pigWeightsKg) ? draft.pigWeightsKg : [];
    let running = 0;
    let invalid = false;
    for (let index = 0; index < pigCount; index += 1) {
      const scaled = toHundredths(weights[index]);
      if (!scaled) {
        pigWeightErrors[index] = 'Enter a weight above zero (max 2 decimals).';
        invalid = true;
      } else {
        pigWeightErrors[index] = '';
        running += scaled;
      }
    }
    if (weights.length !== pigCount || invalid) errors.weightKg = 'Enter a valid weight above zero for every pig.';
    else if (!Number.isSafeInteger(running) || running <= 0) errors.weightKg = 'These values are too large or too small to calculate reliably.';
    else totalWeightHundredths = running;
  }
  if (pigWeightErrors.some(Boolean)) errors.pigWeights = pigWeightErrors;
  const weightKg = totalWeightHundredths === null ? null : totalWeightHundredths / 100;
  const discountValue = draft.discountKg === '' || draft.discountKg === null || draft.discountKg === undefined ? 0 : draft.discountKg;
  const discountHundredths = toHundredths(discountValue);
  if (discountHundredths === null) errors.discountKg = 'Enter zero or a positive discount weight, with up to 2 decimal places.';
  else if (totalWeightHundredths !== null && discountHundredths >= totalWeightHundredths) errors.discountKg = 'Discount kg must be less than the total weight.';
  if (!toHundredths(draft.pricePerKg)) errors.pricePerKg = 'Enter a price above zero, with up to 2 decimal places.';
  const totalPaise = weightKg !== null && discountHundredths !== null ? saleTotalPaise(weightKg, draft.pricePerKg, discountHundredths / 100) : null;
  if (!totalPaise && !errors.pigCount && !errors.weightKg && !errors.discountKg && !errors.pricePerKg) errors.total = 'These values are too large or too small to calculate reliably.';
  if ((draft.notes ?? '').length > 500) errors.notes = 'Keep sale notes within 500 characters.';
  if (existing) {
    const received = saleBalance(existing, payments).receivedPaise;
    if (totalPaise !== null && totalPaise < received) errors.total = 'The sale total cannot be lower than its recorded collections.';
    if (payments.some(payment => payment.saleId === existing.id && payment.date < draft.date)) errors.date = 'The sale date cannot be after an existing collection date.';
  } else {
    const initial = toHundredths(draft.amountReceived ?? 0);
    if (initial === null) errors.amountReceived = 'Enter zero or a positive amount, with up to 2 decimal places.';
    else if (totalPaise !== null && initial > totalPaise) errors.amountReceived = 'Amount received cannot exceed the sale total.';
    if (initial > 0 && !paymentModes.some(mode => mode.id === draft.paymentModeId && mode.active)) errors.paymentModeId = 'Choose an active payment mode.';
  }
  return errors;
}

export function validateCustomer(draft, { customers }) {
  const errors = {};
  const existing = draft.id ? customers.find(customer => customer.id === draft.id) : null;
  if (!draft.id || !existing) errors.record = 'This customer is no longer available.';
  const name = typeof draft.name === 'string' ? draft.name.trim().replace(/\s+/g, ' ') : '';
  if (!name) errors.name = 'Enter the customer name.';
  else if (name.length > 80) errors.name = 'Use no more than 80 characters.';
  else if (customers.some(customer => customer.id !== draft.id && customer.name.trim().replace(/\s+/g, ' ').toLowerCase() === name.toLowerCase())) errors.name = 'This customer already exists. Edit the existing record instead.';
  if ((draft.contact ?? '').length > 80) errors.contact = 'Keep contact details within 80 characters.';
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

export function filterSales({ sales, payments, customers, from = '', to = '', query = '', status = 'all' }) {
  if (historyRangeError(from, to)) return [];
  const search = query.toLowerCase().trim();
  return sales.map(sale => ({ ...sale, customer: customers.find(customer => customer.id === sale.customerId), ...saleBalance(sale, payments) }))
    .filter(sale => (!from || sale.date >= from) && (!to || sale.date <= to)
      && (status === 'all' || (status === 'outstanding' ? sale.duePaise > 0 : sale.status === status))
      && `${sale.code} ${sale.customer?.name ?? ''} ${sale.customer?.contact ?? ''} ${sale.notes}`.toLowerCase().includes(search))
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
