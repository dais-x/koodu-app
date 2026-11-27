import { createContext } from 'svelte';
import { applyAppearance, applyPigIcons, readAppearance, saveAppearance, savePigIcons } from '$lib/utils/appearance.js';

export const [getAppearance, setAppearance] = createContext();

export class Appearance {
  dark = $state(false);
  pigIcons = $state(false);
  ready = $state(false);
  persistent = $state(true);
  document = null;
  storage = null;

  initialize(document, storage) {
    this.document = document;
    this.storage = storage;
    const preference = readAppearance(storage);
    this.dark = preference.theme === 'dark';
    this.pigIcons = preference.pigIcons;
    this.persistent = preference.persistent;
    applyAppearance(preference.theme, document);
    applyPigIcons(preference.pigIcons, document);
    this.ready = true;
  }

  setDark(enabled) {
    if (!this.ready) return;
    this.dark = Boolean(enabled);
    const theme = this.dark ? 'dark' : 'light';
    applyAppearance(theme, this.document);
    this.persistent = saveAppearance(theme, this.storage);
  }

  setPigIcons(enabled) {
    if (!this.ready) return;
    this.pigIcons = Boolean(enabled);
    applyPigIcons(this.pigIcons, this.document);
    this.persistent = savePigIcons(this.pigIcons, this.storage);
  }
}
