// This advance reuses an actual mock trip expense; no financial source totals are copied.
export function createMockReportAdvance(state, date) {
  const expense = state.tripExpenses.find(record => record.kind === 'fuel' && record.date <= date && record.amountPaise > 0);
  if (!expense) return { advances: [], matches: [] };
  const trip = state.trips.find(record => record.id === expense.tripId);
  const driver = state.masters.drivers.find(record => record.id === trip?.driverId);
  const amountPaise = Math.min(100000, expense.amountPaise);
  return {
    advances: [{ id: 'advance-01', code: 'ADV-0001', date: expense.date, direction: 'out', partyName: driver?.name ?? 'Demo driver', purpose: 'Funds for trip fuel', amountPaise, paymentModeId: 'pay-cash', notes: 'Demo advance matched to an existing trip expense.' }],
    matches: [{ id: 'advance-match-01', advanceId: 'advance-01', transactionId: `fleet:${expense.id}`, amountPaise }]
  };
}
