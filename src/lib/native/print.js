import { Capacitor, registerPlugin } from '@capacitor/core';

const KooduPrint = registerPlugin('KooduPrint');

export async function printEmployeeReport(employeeCode) {
  if (Capacitor.getPlatform() === 'android') {
    await KooduPrint.print({ jobName: `Koodu employee report - ${employeeCode}` });
  } else window.print();
}
