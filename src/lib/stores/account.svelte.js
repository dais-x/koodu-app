import { createContext } from 'svelte';
import { backendConfig } from '$lib/data/config.js';
import { createBackendClient } from '$lib/data/client.js';

export const [getAccount, setAccount] = createContext();

export function authMessage(error) {
  if (error?.code === 'invalid_credentials') return 'The email or password is incorrect.';
  if (error?.code === 'email_not_confirmed') return 'Confirm your email address first, then sign in.';
  if (error?.code === 'over_email_send_rate_limit') return 'The email sending limit has been reached. Try again later or contact your administrator.';
  if (error?.code === 'email_address_not_authorized') return 'Email delivery is not configured for this address. Contact your administrator to finish account setup.';
  if (['user_already_exists', 'email_exists'].includes(error?.code)) return 'This email already has an account. Sign in or reset your password.';
  if (error?.status === 429) return 'Too many attempts. Please wait a moment and try again.';
  if (['weak_password', 'same_password'].includes(error?.code)) return 'Choose a different password with at least eight characters.';
  return 'Unable to connect to your account. Check your connection and try again.';
}

export class Account {
  config = backendConfig;
  demoMode = backendConfig.demo;
  configured = backendConfig.configured;
  ready = $state(backendConfig.demo);
  startupFailed = $state(false);
  session = $state(null);
  busy = $state(false);
  recovering = $state(false);
  error = $state('');
  notice = $state('');
  user = $derived(this.session?.user ?? null);
  authenticated = $derived(this.demoMode || Boolean(this.session?.user));
  client; storage; registerAccount; native = false; subscription; appListeners = []; stopSecurity;
  farm; security; initializing = false; disposed = false; generation = 0; nativeSync;
  processedCodes = new Set();

  constructor(farm, security) {
    this.farm = farm; this.security = security;
    this.stopSecurity = security.subscribe(() => { void this.syncNativeLock(); });
  }

  async initialize() {
    if (this.demoMode || this.initializing || this.disposed) return;
    if (!this.configured) { this.ready = true; return; }
    this.initializing = true; this.error = ''; this.startupFailed = false;
    try {
      if (!this.client) {
        Object.assign(this, await createBackendClient(this.config));
        if (this.disposed) { void this.client.auth.stopAutoRefresh(); return; }
        const { data } = this.client.auth.onAuthStateChange((event, session) => {
          if (this.disposed) return;
          if (event === 'SIGNED_OUT') {
            this.generation++; this.session = null; this.farm.clear(); this.ready = true; this.recovering = false;
            queueMicrotask(() => { void this.syncNativeLock(); }); return;
          }
          if (event === 'PASSWORD_RECOVERY') this.recovering = true;
          if (this.initializing || this.busy) return;
          queueMicrotask(() => { void this.acceptSession(session); });
        });
        this.subscription = data.subscription;
        if (this.native) {
          const { App } = await import('@capacitor/app');
          this.appListeners.push(await App.addListener('appUrlOpen', ({ url }) => { void this.handleAuthUrl(url); }));
          this.appListeners.push(await App.addListener('appStateChange', ({ isActive }) => {
            if (isActive) { void this.client.auth.startAutoRefresh(); void this.refreshIfIdle(); }
            else void this.client.auth.stopAutoRefresh();
          }));
          const launch = await App.getLaunchUrl();
          if (launch?.url) await this.handleAuthUrl(launch.url);
        } else await this.handleAuthUrl(window.location.href);
        window.addEventListener('focus', this.onFocus);
      }
      const { data, error } = await this.client.auth.getSession();
      if (error) throw new Error(authMessage(error));
      await this.acceptSession(data.session);
    } catch (error) {
      if (!this.disposed) { this.startupFailed = true; this.error = error.message || 'Unable to open your workspace. Please try again.'; this.ready = true; }
    } finally { this.initializing = false; }
  }

  async acceptSession(session) {
    if (this.disposed) return;
    const generation = ++this.generation;
    const sameUser = this.session?.user?.id === session?.user?.id;
    this.session = session;
    this.error = '';
    if (!session) { this.farm.clear(); this.ready = true; return; }
    if (this.recovering) { this.farm.clear(); this.ready = true; return; }
    if (sameUser && this.farm.ready) { this.ready = true; await this.syncNativeLock(); return; }
    this.ready = false;
    try {
      await this.farm.connect(this.client, session.user.id, this.storage);
      if (generation !== this.generation || this.disposed) return;
      this.ready = true;
      await this.syncNativeLock();
    } catch (error) {
      if (generation === this.generation && !this.disposed) {
        this.error = error.message || 'Unable to load your workspace. Please try again.';
        this.ready = true;
      }
    }
  }

  async syncNativeLock() {
    if (this.demoMode || !this.configured || !this.ready || !this.security.ready || !this.security.mobile || this.security.locked || this.nativeSync || this.disposed) return;
    this.nativeSync = true;
    try {
      if (this.user && this.farm.ready && this.security.accountId !== this.user.id) await this.security.completeLogin(this.user.id);
      else if (!this.user && this.security.eligible) await this.security.signOut();
    } catch (error) {
      if (error.code !== 'LOCKED') this.error = 'Unable to update this device’s sign-in settings. Please reopen the app.';
    } finally { this.nativeSync = false; }
  }

  redirectUrl() { return this.native ? 'com.koodu.farm://auth/callback' : `${window.location.origin}/login`; }

  async signIn(email, password) {
    this.busy = true; this.error = ''; this.notice = '';
    try {
      const { data, error } = await this.client.auth.signInWithPassword({ email: email.trim(), password });
      if (error) return { ok: false, error: authMessage(error) };
      this.recovering = false;
      await this.acceptSession(data.session);
      if (this.error || !this.farm.ready) return { ok: false, error: this.error || 'Unable to load your workspace.' };
      return { ok: true };
    } catch { return { ok: false, error: 'Unable to sign in. Check your connection and try again.' }; }
    finally { this.busy = false; }
  }

  async signUp(email, password) {
    this.busy = true; this.notice = ''; this.error = '';
    try {
      const { data, error } = await this.registerAccount({ email: email.trim(), password, options: { emailRedirectTo: this.redirectUrl() } });
      if (error) return { ok: false, error: authMessage(error) };
      if (data.session) { await this.acceptSession(data.session); return { ok: !this.error, error: this.error }; }
      return { ok: true, confirmation: true, message: 'Check your inbox to confirm your email, then sign in.' };
    } catch { return { ok: false, error: 'Unable to create your account. Please try again.' }; }
    finally { this.busy = false; }
  }

  async requestPasswordReset(email) {
    this.busy = true;
    try {
      const { error } = await this.client.auth.resetPasswordForEmail(email.trim(), { redirectTo: this.redirectUrl() });
      return error ? { ok: false, error: authMessage(error) } : { ok: true, message: 'If an account exists for this email, a password reset link is on its way.' };
    } catch { return { ok: false, error: 'Unable to request a reset link. Please try again.' }; }
    finally { this.busy = false; }
  }

  async updatePassword(password) {
    if (!this.session || !this.recovering) return { ok: false, error: 'Request a new password reset link first.' };
    this.busy = true;
    try {
      const { data, error } = await this.client.auth.updateUser({ password });
      if (error) return { ok: false, error: authMessage(error) };
      this.recovering = false;
      await this.acceptSession({ ...this.session, user: data.user });
      return { ok: !this.error, error: this.error };
    } catch { return { ok: false, error: 'Unable to change your password. Please try again.' }; }
    finally { this.busy = false; }
  }

  async handleAuthUrl(value) {
    if (!this.client || this.disposed) return;
    let url;
    try { url = new URL(value); } catch { return; }
    const allowed = this.native
      ? url.protocol === 'com.koodu.farm:' && url.hostname === 'auth' && url.pathname === '/callback'
      : url.origin === window.location.origin && url.pathname === '/login';
    if (!allowed) return;
    const code = url.searchParams.get('code');
    if (!code || this.processedCodes.has(code)) return;
    this.processedCodes.add(code);
    try {
      const flowId = url.searchParams.get('sb_flow_id');
      const { data, error } = await this.client.auth.exchangeCodeForSession(code, flowId ? { flowId } : undefined);
      if (error) throw error;
      if (data.redirectType === 'PASSWORD_RECOVERY' || data.redirectType === 'recovery') this.recovering = true;
      await this.acceptSession(data.session);
      if (!this.native) window.history.replaceState(window.history.state, '', '/login');
    } catch {
      this.notice = 'This link could not be used. Request a new link or sign in with your password.';
      if (!this.native) window.history.replaceState(window.history.state, '', '/login');
    }
  }

  async signOut() {
    if (this.farm.saving) { this.notice = 'Wait for the current save to finish, then sign out.'; return; }
    this.busy = true;
    try {
      await this.client.auth.signOut({ scope: 'local' });
      this.generation++; this.session = null; this.farm.clear(); this.recovering = false;
      this.ready = true; this.error = ''; this.startupFailed = false;
      await this.syncNativeLock();
    } catch { this.error = 'Unable to finish signing out. Please try again.'; }
    finally { this.busy = false; }
  }

  async refreshIfIdle() {
    if (this.farm.ready && !this.farm.saving && !this.farm.pending && !document.querySelector('dialog[open]')) await this.farm.refresh();
  }
  onFocus = () => { void this.refreshIfIdle(); };

  dispose() {
    this.disposed = true; this.generation++; this.subscription?.unsubscribe();
    this.stopSecurity?.();
    for (const listener of this.appListeners) void listener.remove();
    if (typeof window !== 'undefined') window.removeEventListener('focus', this.onFocus);
    if (this.client) void this.client.auth.stopAutoRefresh();
    this.farm.clear?.();
  }
}
