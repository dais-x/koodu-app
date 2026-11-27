import test from 'node:test';
import assert from 'node:assert/strict';
import { registerAccount } from '../src/lib/data/client.js';

const config = { url: 'https://example.supabase.co', key: 'sb_publishable_test_only' };
const credentials = { email: 'qa@example.test', password: 'fake-test-password', options: { emailRedirectTo: 'com.koodu.farm://auth/callback' } };
const settings = value => async (url, init) => {
  assert.match(url, /\/auth\/v1\/settings\?signup=/);
  assert.equal(init.headers.apikey, config.key);
  return { ok: true, json: async () => ({ mailer_autoconfirm: value }) };
};

test('verified-email signup keeps the main PKCE client', async () => {
  let sent;
  const expected = { data: { session: null }, error: null };
  const result = await registerAccount(config, { auth: { signUp: async args => { sent = args; return expected; } } }, credentials, {
    request: settings(false), create: () => { throw new Error('Unexpected alternate client'); }
  });
  assert.equal(sent, credentials); assert.equal(result, expected);
});

test('auto-confirmed signup adopts an implicit signup session into the main secure client', async () => {
  const session = { access_token: 'fake-access-token', refresh_token: 'fake-refresh-token', user: { id: 'qa-user' } };
  let adopted; let sent; let disposed = false;
  const result = await registerAccount(config, { auth: { setSession: async tokens => {
    adopted = tokens; return { data: { session, user: session.user }, error: null };
  } } }, credentials, {
    request: settings(true), create: (url, key, options) => {
      assert.equal(url, config.url); assert.equal(key, config.key);
      assert.equal(options.auth.flowType, 'implicit'); assert.equal(options.auth.persistSession, false);
      assert.equal(options.auth.autoRefreshToken, false); assert.equal(options.auth.detectSessionInUrl, false);
      return { auth: { dispose: async () => { disposed = true; }, signUp: async args => { sent = args; return { data: { session, user: session.user }, error: null }; } } };
    }
  });
  assert.equal(sent, credentials);
  assert.deepEqual(adopted, { access_token: session.access_token, refresh_token: session.refresh_token });
  assert.equal(result.data.session, session); assert.equal(result.error, null);
  assert.equal(disposed, true);
});

test('signup errors do not install a session or hide the server error', async () => {
  const rejected = { data: { session: null }, error: { code: 'user_already_exists' } };
  const result = await registerAccount(config, { auth: { setSession() { throw new Error('Unexpected adoption'); } } }, credentials, {
    request: settings(true), create: () => ({ auth: { signUp: async () => rejected, dispose: async () => {} } })
  });
  assert.equal(result, rejected);
});

test('failed settings requests cannot start signup with the wrong flow', async () => {
  await assert.rejects(() => registerAccount(config, {}, credentials, {
    request: async () => ({ ok: false }), create: () => { throw new Error('Unexpected signup client'); }
  }), /Unable to check/);
});
