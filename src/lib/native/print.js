import { Capacitor, registerPlugin } from '@capacitor/core';

const KooduPrint = registerPlugin('KooduPrint');

let cleanupTimer;

function mountPrintRoot(element) {
  if (typeof document === 'undefined' || !element) return () => {};
  const previous = document.getElementById('koodu-print-root');
  if (previous) previous.remove();
  clearTimeout(cleanupTimer);

  const root = document.createElement('div');
  root.id = 'koodu-print-root';
  root.appendChild(element.cloneNode(true));
  document.body.appendChild(root);
  document.body.classList.add('koodu-printing');

  const cleanup = () => {
    clearTimeout(cleanupTimer);
    document.body.classList.remove('koodu-printing');
    root.remove();
    window.removeEventListener('afterprint', cleanup);
  };

  window.addEventListener('afterprint', cleanup);
  // Fallback cleanup for Android PrintManager where afterprint may not fire.
  cleanupTimer = setTimeout(cleanup, 60000);
  return cleanup;
}

export async function printReport(jobName = 'Koodu report', element = null) {
  if (element) mountPrintRoot(element);
  if (Capacitor.getPlatform() === 'android') {
    await KooduPrint.print({ jobName });
  } else {
    window.print();
  }
}

export async function printEmployeeReport(employeeCode, element = null) {
  return printReport(`Koodu employee report - ${employeeCode}`, element);
}
