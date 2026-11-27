export const appearanceStorageKey = 'koodu-theme';
export const pigIconsStorageKey = 'koodu-pig-icons';

export function browserStorage() {
  try { return window.localStorage; } catch { return null; }
}

export function readAppearance(storage) {
  let theme = 'light'; let pigIcons = false; let persistent = Boolean(storage);
  try { theme = storage?.getItem(appearanceStorageKey) === 'dark' ? 'dark' : 'light'; pigIcons = storage?.getItem(pigIconsStorageKey) === 'on'; }
  catch { persistent = false; }
  return { theme, pigIcons, persistent };
}

export function applyAppearance(theme, document) {
  const selected = theme === 'dark' ? 'dark' : 'light';
  document.documentElement.dataset.theme = selected;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', selected === 'dark' ? '#111814' : '#345C48');
}

export function saveAppearance(theme, storage) {
  return savePreference(appearanceStorageKey, theme === 'dark' ? 'dark' : 'light', storage);
}

export function applyPigIcons(enabled, document) {
  document.documentElement.dataset.pigIcons = enabled ? 'on' : 'off';
}

export function savePigIcons(enabled, storage) {
  return savePreference(pigIconsStorageKey, enabled ? 'on' : 'off', storage);
}

function savePreference(key, value, storage) {
  try { if (!storage) return false; storage.setItem(key, value); return true; }
  catch { return false; }
}
