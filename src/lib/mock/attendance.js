import { shiftDate } from '../utils/attendance.js';

export function createMockEmployees() {
  return [
    { id: 'employee-01', code: 'EMP-001', name: 'Akhil Menon', tags: 'E', details: '', defaultWagePaise: 70000, aadharNumber: '', active: true },
    { id: 'employee-02', code: 'EMP-002', name: 'Meera Das', tags: 'E', details: '', defaultWagePaise: 65000, aadharNumber: '', active: true },
    { id: 'employee-03', code: 'EMP-003', name: 'Suresh Babu', tags: 'EH', details: 'North Indian / Hindi', defaultWagePaise: 1800000, aadharNumber: '', active: true },
    { id: 'employee-04', code: 'EMP-004', name: 'Latha Pillai', tags: 'E', details: '', defaultWagePaise: 65000, aadharNumber: '', active: true },
    { id: 'employee-05', code: 'EMP-005', name: 'Nithin Raj', tags: 'E', details: '', defaultWagePaise: 70000, aadharNumber: '', active: true },
    { id: 'employee-06', code: 'EMP-006', name: 'Devika Mohan', tags: 'E', details: '', defaultWagePaise: 65000, aadharNumber: '', active: true },
    { id: 'driver-arun', code: 'EMP-007', name: 'Arun Kumar', tags: 'E', details: 'Driver', defaultWagePaise: 80000, aadharNumber: '', active: true },
    { id: 'driver-binu', code: 'EMP-008', name: 'Binu Thomas', tags: 'E', details: 'Driver', defaultWagePaise: 80000, aadharNumber: '', active: true },
    { id: 'driver-rajesh', code: 'EMP-009', name: 'Rajesh Nair', tags: 'E', details: 'Driver', defaultWagePaise: 80000, aadharNumber: '', active: true },
    { id: 'finance-ramesh', code: 'EMP-010', name: 'Ramesh Nair', tags: 'F', details: 'Local finance contact', defaultWagePaise: 0, aadharNumber: '', active: true },
    { id: 'finance-sujatha', code: 'EMP-011', name: 'Sujatha Menon', tags: 'F', details: 'Accounts & advances', defaultWagePaise: 0, aadharNumber: '', active: true }
  ];
}

// Seed relative to the browser's local date, once per preview session.
export function createMockAttendance(date) {
  return [
    { id: 'attendance-01', date, employeeId: 'employee-01', taskId: 'task-farming', notes: 'Cleaned the pens and prepared the morning feed.', workItems: ['Cleaned the pens', 'Prepared the morning feed'], wagePaise: 70000, wagePaidPaise: 70000, schoolDuty: false, petrolExpensePaise: 0, petrolPaidPaise: 0 },
    { id: 'attendance-02', date, employeeId: 'employee-02', taskId: 'task-farming', notes: 'Checked the drinkers and cleaned the feeding area.', workItems: ['Checked the drinkers', 'Cleaned the feeding area'], wagePaise: 65000, wagePaidPaise: 30000, schoolDuty: false, petrolExpensePaise: 0, petrolPaidPaise: 0 },
    { id: 'attendance-03', date, employeeId: 'employee-03', taskId: 'task-welding', notes: '', workItems: [], wagePaise: 0, wagePaidPaise: 0, schoolDuty: false, petrolExpensePaise: 0, petrolPaidPaise: 0 },
    { id: 'attendance-04', date: shiftDate(date, -1), employeeId: 'employee-01', taskId: 'task-farming', notes: 'Washed the pen floors and cleared the drainage channel.', workItems: ['Washed the pen floors', 'Cleared the drainage channel'], wagePaise: 70000, wagePaidPaise: 0, schoolDuty: true, petrolExpensePaise: 25000, petrolPaidPaise: 10000 },
    { id: 'attendance-05', date: shiftDate(date, -1), employeeId: 'employee-04', taskId: 'task-masonry', notes: 'Repaired the damaged edge of the wash area.', workItems: ['Repaired the damaged edge of the wash area'], wagePaise: 65000, wagePaidPaise: 65000, schoolDuty: false, petrolExpensePaise: 0, petrolPaidPaise: 0 },
    { id: 'attendance-06', date: shiftDate(date, -1), employeeId: 'employee-05', taskId: 'task-plumbing', notes: 'Replaced a leaking pipe fitting near the feed shed.', workItems: ['Replaced a leaking pipe fitting near the feed shed'], wagePaise: 70000, wagePaidPaise: 0, schoolDuty: false, petrolExpensePaise: 0, petrolPaidPaise: 0 },
    { id: 'attendance-07', date: shiftDate(date, -2), employeeId: 'employee-02', taskId: 'task-farming', notes: 'Prepared feed and cleaned the storage shelves.', workItems: ['Prepared feed', 'Cleaned the storage shelves'], wagePaise: 65000, wagePaidPaise: 65000, schoolDuty: false, petrolExpensePaise: 0, petrolPaidPaise: 0 },
    { id: 'attendance-08', date: shiftDate(date, -2), employeeId: 'employee-06', taskId: 'task-farming', notes: 'Cleaned the water troughs and swept the feed shed.', workItems: ['Cleaned the water troughs', 'Swept the feed shed'], wagePaise: 65000, wagePaidPaise: 0, schoolDuty: false, petrolExpensePaise: 0, petrolPaidPaise: 0 }
  ];
}
