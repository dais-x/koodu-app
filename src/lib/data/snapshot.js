const camel = key => key.replace(/_([a-z])/g, (_, letter) => letter.toUpperCase());

export function mapRecord(row) {
  if (!row) return row;
  const result = {};
  for (const [key, value] of Object.entries(row)) {
    if (key === 'farm_id') continue;
    result[camel(key)] = value;
  }
  if ('weightHundredths' in result) result.weightKg = result.weightHundredths / 100;
  if ('discountWeightHundredths' in result) result.discountKg = result.discountWeightHundredths / 100;
  if (Array.isArray(result.pigWeightsHundredths)) result.pigWeightsKg = result.pigWeightsHundredths.map(weight => weight / 100);
  return result;
}

export function emptyFarm() {
  return {
    masters: { tasks: [], payments: [], expenses: [], vehicles: [] },
    employees: [], contacts: [], attendance: [], sales: [], salePayments: [],
    trips: [], tripExpenses: [], driverSalaryPayments: [], purchases: [],
    vendorPayments: [], manualTransactions: [], cashAdvances: [], advanceMatches: [], advanceExpenses: []
  };
}

export function mapSnapshot(raw) {
  if (!raw?.farm?.id || !Number.isSafeInteger(raw.farm.revision)) throw new Error('Invalid workspace response.');
  const list = key => {
    if (!Array.isArray(raw[key])) throw new Error(`Incomplete workspace response: ${key}`);
    return raw[key].map(mapRecord);
  };
  const transactions = list('financial_transactions');
  return {
    masters: {
      tasks: list('tasks'), payments: list('payment_modes'), expenses: list('expense_categories'),
      vehicles: list('vehicles').map(row => ({ ...row, driverId: row.driverId ?? '' }))
    },
    employees: list('employees').map(row => ({ ...row, defaultWagePaise: row.defaultWagePaise ?? 0, aadharNumber: row.aadharNumber ?? '' })),
    contacts: list('contacts').map(row => ({ ...row, details: row.details ?? '', active: row.active !== false })),
    attendance: list('attendance').map(row => ({
      ...row,
      workItems: Array.isArray(row.workItems) ? row.workItems : (row.notes ? String(row.notes).split(/\r?\n/).map(item => item.trim()).filter(Boolean) : []),
      wagePaise: row.wagePaise ?? 0,
      wagePaidPaise: row.wagePaidPaise ?? 0,
      schoolDuty: Boolean(row.schoolDuty),
      petrolExpensePaise: row.petrolExpensePaise ?? 0,
      petrolPaidPaise: row.petrolPaidPaise ?? 0
    })),
    sales: list('sales'),
    trips: list('trips').map(row => ({ ...row, coDriverId: row.coDriverId ?? '', loaderId: row.loaderId ?? '' })),
    purchases: list('purchases').map(row => ({ ...row, categoryId: row.categoryId ?? '' })),
    salePayments: transactions.filter(row => row.source === 'sales'),
    vendorPayments: transactions.filter(row => row.source === 'purchases'),
    driverSalaryPayments: transactions.filter(row => row.source === 'salary'),
    tripExpenses: transactions.filter(row => row.source === 'fleet').map(row => ({ ...row, kind: row.expenseKind })),
    manualTransactions: transactions.filter(row => row.source === 'manual').map(row => ({ ...row, partyId: row.partyId ?? '', contactId: row.contactId ?? '' })),
    cashAdvances: list('cash_advances').map(row => ({ ...row, partyId: row.partyId ?? '', contactId: row.contactId ?? '' })),
    advanceExpenses: list('advance_expenses').map(row => ({ ...row, categoryId: row.categoryId ?? '', paidToId: row.paidToId ?? '', paidToContactId: row.paidToContactId ?? '' })),
    advanceMatches: list('advance_matches').map(row => ({ ...row, transactionId: row.transactionRef })),
    farm: mapRecord(raw.farm), role: raw.role, revision: raw.farm.revision
  };
}

export function databaseMessage(error) {
  if (error?.code === '40001') return 'Records changed on another device. Close this form, refresh your data and try again.';
  if (error?.code === '42501') return 'You do not have permission to make this change.';
  if (error?.code === '23505') return 'This record already exists. Refresh your data and edit the existing entry.';
  if (error?.code === '23503') return 'A linked record is no longer available. Refresh your data and try again.';
  if (error?.code === 'P0002') return 'This record is no longer available. Close this form and refresh your data.';
  if (error?.code === '23514' && error.message && !error.message.includes('constraint')) return error.message;
  if (['22023', '22P02', '22003', '22007', '22008', '23502', '23514'].includes(error?.code)) return 'Please check the dates, amounts and required fields, then try again.';
  if (error?.code === 'PGRST202') return 'Workspace setup is incomplete. Please contact your administrator.';
  return 'Unable to complete this request. Check your connection and try again.';
}
