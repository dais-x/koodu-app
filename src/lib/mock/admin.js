// Fictional reference data, shared with future modules only after their approval.
export const masterSections = [
  { id: 'tasks', label: 'Task types', singular: 'task type', icon: 'Sprout', description: 'Keep daily task selection short and familiar.', placeholder: 'e.g. Farming', help: 'These options are used for daily employee check-in.' },
  { id: 'payments', label: 'Payment modes', singular: 'payment mode', icon: 'Wallet', description: 'The ways your business receives and makes payments.', placeholder: 'e.g. Cash', help: 'Use simple names that are easy to recognise during data entry.' },
  { id: 'employees', label: 'People & employees', singular: 'person', icon: 'UsersRound', description: 'People, tag prefixes (E = daily, EH = monthly, F = finance) and wage details.' },
  { id: 'finance', label: 'Finance people', singular: 'finance person', icon: 'Wallet', description: 'Finance contacts prefixed with F. shown in advance and payment dropdowns.' },
  { id: 'aadhar', label: 'EH Aadhar details', singular: 'Aadhar record', icon: 'Fingerprint', description: 'Safely record Aadhar IDs for monthly-wage (EH) employees.' },
  { id: 'fleet', label: 'Vehicles', singular: 'vehicle', icon: 'Truck', description: 'Your vehicle register. Drivers are assigned per trip, not bound to a vehicle.' },
  { id: 'expenses', label: 'Expense categories', singular: 'expense category', icon: 'ReceiptText', description: 'A clear, consistent home for operational spending.', placeholder: 'e.g. Fuel', help: 'Categories organise operational and trip expenses.' }
];

export function createMockMasters() {
  return {
    tasks: [
      { id: 'task-farming', name: 'Farming', description: 'Everyday farm work', active: true },
      { id: 'task-welding', name: 'Welding', description: 'Metalwork and repairs', active: true },
      { id: 'task-plumbing', name: 'Plumbing', description: 'Water lines and fittings', active: true },
      { id: 'task-masonry', name: 'Masonry', description: 'Building and maintenance', active: true },
      { id: 'task-school-duty', name: 'School duty', description: 'School drop-off and pickup duty', active: true }
    ],
    payments: [
      { id: 'pay-cash', name: 'Cash', description: 'Cash in hand', active: true },
      { id: 'pay-gpay', name: 'GPay', description: 'Digital payment', active: true }
    ],
    expenses: [
      { id: 'expense-fuel', name: 'Fuel', description: 'Vehicle fuel costs', active: true },
      { id: 'expense-food', name: 'Driver Food', description: 'Meals during trips', active: true },
      { id: 'expense-tolls', name: 'Tolls', description: 'Road and highway tolls', active: true },
      { id: 'expense-rent', name: 'Rent', description: 'Recurring rent expenses', active: true },
      { id: 'expense-other', name: 'Other', description: 'Other operational expenses', active: true }
    ],
    vehicles: [
      { id: 'vehicle-01', registration: 'KL 07 CN 4821', name: 'Farm pickup', driverId: 'driver-arun', active: true },
      { id: 'vehicle-02', registration: 'KL 40 P 2659', name: 'Feed carrier', driverId: 'driver-binu', active: true },
      { id: 'vehicle-03', registration: 'KL 07 DB 1038', name: 'Mini truck', driverId: '', active: true }
    ]
  };
}

export const demoCredentials = { username: 'admin', password: 'PiguDemo!26' };
