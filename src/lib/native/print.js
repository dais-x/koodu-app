import { Capacitor, registerPlugin } from '@capacitor/core';

const KooduPrint = registerPlugin('KooduPrint');

export async function printReport(jobName = 'Koodu report') {
  if (Capacitor.getPlatform() === 'android') {
    await KooduPrint.print({ jobName });
  } else window.print();
}

export async function printEmployeeReport(employeeCode) {
  return printReport(`Koodu employee report - ${employeeCode}`);
}
