import { createContext } from 'svelte';

export const [getMobileSecurity, setMobileSecurity] = createContext();

export class MobileSecurity {
  mobile = $state(false);
  ready = $state(import.meta.env.VITE_CAPACITOR_BUILD !== 'true');
  eligible = $state(false);
  locked = $state(false);
  accountId = $state('');
  enabled = $state(false);
  biometricEnabled = $state(false);
  biometricAvailable = $state(false);
  biometricReason = $state('Checking this device…');
  startupError = $state('');
  api;
  listener;
  disposed = false;
  observers = new Set();
  subscribe(listener) { this.observers.add(listener); return () => this.observers.delete(listener); }
  emit() { for (const listener of this.observers) listener(); }

  apply(status) {
    this.eligible = status.eligible === true;
    this.locked = status.locked === true;
    this.accountId = status.accountId || '';
    this.enabled = status.enabled === true;
    this.biometricEnabled = status.biometricEnabled === true;
    this.biometricAvailable = status.biometricAvailable === true;
    this.biometricReason = status.biometricReason || 'Use your app passcode when biometrics are unavailable.';
    this.emit();
  }

  async initialize() {
    if (import.meta.env.VITE_CAPACITOR_BUILD !== 'true' || this.disposed) return;
    this.startupError = '';
    try {
      const { Capacitor, registerPlugin } = await import('@capacitor/core');
      if (Capacitor.getPlatform() !== 'android') { this.ready = true; return; }
      this.mobile = true;
      this.api ??= registerPlugin('KooduAppLock');
      if (!this.listener) {
        const listener = await this.api.addListener('securityChanged', status => { if (!this.disposed) this.apply(status); });
        if (this.disposed) { await listener.remove(); return; }
        this.listener = listener;
      }
      const status = await this.api.getStatus();
      if (!this.disposed) { this.apply(status); this.ready = true; this.emit(); }
    } catch {
      if (!this.disposed) this.startupError = 'Unable to start app security. Please try again.';
    }
  }

  async completeLogin(accountId = '') {
    if (this.mobile) this.apply(await this.api.completeLogin(accountId ? { accountId } : {}));
  }

  async signOut() { if (this.mobile) this.apply(await this.api.signOut()); }

  async refresh() { if (this.mobile && this.api) this.apply(await this.api.getStatus()); }

  async configure(method, options = {}) {
    if (!this.mobile || !this.api || !this.eligible) throw new Error('Sign in to the mobile app first.');
    this.apply(await this.api[method](options));
  }

  dispose() { this.disposed = true; void this.listener?.remove(); this.listener = undefined; }
}
