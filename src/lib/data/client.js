import { createClient } from '@supabase/supabase-js';

export async function fetchWithTimeout(input, init = {}) {
  const controller = new AbortController();
  const abort = () => controller.abort();
  if (init.signal?.aborted) abort();
  else init.signal?.addEventListener('abort', abort, { once: true });
  const timer = setTimeout(abort, 20000);
  try { return await fetch(input, { ...init, signal: controller.signal }); }
  finally { clearTimeout(timer); init.signal?.removeEventListener('abort', abort); }
}

export async function registerAccount(config, client, credentials, { request = fetchWithTimeout, create = createClient } = {}) {
  const response = await request(`${config.url}/auth/v1/settings?signup=${Date.now()}`, {
    headers: { apikey: config.key }, cache: 'no-store'
  });
  if (!response.ok) throw new Error('Unable to check account settings.');
  const settings = await response.json();
  if (settings.mailer_autoconfirm !== true) return client.auth.signUp(credentials);

  // Auto-confirmed signup cannot use PKCE. Keep the main/recovery client on PKCE,
  // and adopt the direct signup session through its existing secure storage.
  const signup = create(config.url, config.key, {
    global: { fetch: request },
    auth: { flowType: 'implicit', persistSession: false, autoRefreshToken: false,
      detectSessionInUrl: false, storageKey: `koodu-registration-${crypto.randomUUID()}` }
  });
  try {
    const result = await signup.auth.signUp(credentials);
    if (result.error || !result.data.session) return result;
    const { access_token, refresh_token } = result.data.session;
    const adopted = await client.auth.setSession({ access_token, refresh_token });
    if (adopted.error) return adopted;
    return { ...result, data: { ...result.data, ...adopted.data } };
  } finally { await signup.auth.dispose(); }
}

export async function createBackendClient(config) {
  const { Capacitor, registerPlugin } = await import('@capacitor/core');
  const native = Capacitor.getPlatform() === 'android';
  let storage;
  if (native) {
    const secure = registerPlugin('KooduSessionStore');
    storage = {
      getItem: async key => (await secure.getItem({ key })).value,
      setItem: async (key, value) => { await secure.setItem({ key, value }); },
      removeItem: async key => { await secure.removeItem({ key }); }
    };
  } else {
    storage = {
      getItem: async key => window.localStorage.getItem(key),
      setItem: async (key, value) => window.localStorage.setItem(key, value),
      removeItem: async key => window.localStorage.removeItem(key)
    };
  }
  // Explicit PKCE callback handling also works with Capacitor's custom-scheme links.
  const client = createClient(config.url, config.key, {
    global: { fetch: fetchWithTimeout },
    auth: { storage, persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, flowType: 'pkce' }
  });
  return { client, storage, native, registerAccount: credentials => registerAccount(config, client, credentials) };
}
