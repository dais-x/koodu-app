import { Capacitor, registerPlugin, SystemBars, SystemBarsStyle } from '@capacitor/core';
import { App } from '@capacitor/app';

const KooduAppearance = registerPlugin('KooduAppearance');

export async function startNativeShell() {
  if (Capacitor.getPlatform() !== 'android') return () => {};
  const updateSystemBars = () => Promise.all([
    SystemBars.setStyle({ style: document.documentElement.dataset.theme === 'dark' ? SystemBarsStyle.Dark : SystemBarsStyle.Light }),
    KooduAppearance.setBackground({ color: getComputedStyle(document.documentElement).getPropertyValue('--surface').trim() })
  ]).catch(error => console.warn('Unable to update Android system bars.', error));
  await updateSystemBars();
  const observer = new MutationObserver(updateSystemBars);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  const back = await App.addListener('backButton', ({ canGoBack }) => {
    const dialog = [...document.querySelectorAll('dialog[open]')].at(-1);
    if (dialog) {
      const close = dialog.dispatchEvent(new Event('cancel', { cancelable: true }));
      if (close && dialog.open) dialog.close();
    } else if (canGoBack) window.history.back();
    else App.minimizeApp().catch(error => console.warn('Unable to minimise the app.', error));
  });
  return () => { observer.disconnect(); void back.remove(); };
}
