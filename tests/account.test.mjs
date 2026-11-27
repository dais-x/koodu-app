import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, writeFile, mkdir, unlink } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { compileModule } from 'svelte/compiler';

// Auth service responses are controlled here; live Supabase authentication is a separate check.
globalThis.kooduAccountTest = { config: { demo: false, configured: true }, factory: undefined };
globalThis.window = {
  location: { origin: 'http://127.0.0.1:5174', href: 'http://127.0.0.1:5174/login' },
  addEventListener() {}, removeEventListener() {}, history: { state: null, replaceState() {} }
};
globalThis.document = { querySelector: () => null };
const generated = resolve('.svelte-kit/ui-tests/account.mjs');
let source = await readFile('src/lib/stores/account.svelte.js', 'utf8');
source = source.replace("import { backendConfig } from '$lib/data/config.js';", 'const backendConfig = globalThis.kooduAccountTest.config;')
  .replace("import { createBackendClient } from '$lib/data/client.js';", 'const createBackendClient = (...args) => globalThis.kooduAccountTest.factory(...args);');
await mkdir(resolve('.svelte-kit/ui-tests'), { recursive: true });
await writeFile(generated, compileModule(source, { filename: 'account.svelte.js', generate: 'client' }).js.code);
const { Account, authMessage } = await import(pathToFileURL(generated).href);
after(async () => { await unlink(generated); delete globalThis.kooduAccountTest; delete globalThis.window; delete globalThis.document; });

function fixture() {
  let callback;
  const farm = { ready: false, saving: false, pending: false, connects: [], clears: 0,
    clear() { this.ready = false; this.clears++; },
    async connect(client, userId) { this.connects.push(userId); this.ready = true; }, async refresh() {} };
  const security = { ready: true, mobile: false, locked: false, eligible: false, accountId: '',
    subscribe() { return () => {}; },
    async completeLogin(id) { this.accountId = id; this.eligible = true; },
    async signOut() { this.accountId = ''; this.eligible = false; } };
  const session = { user: { id: 'first-user', email: 'test@example.test' } };
  const client = { auth: {
    onAuthStateChange(fn) { callback = fn; return { data: { subscription: { unsubscribe() {} } } }; },
    async getSession() { return { data: { session: null }, error: null }; },
    async signInWithPassword() { return { data: { session }, error: null }; },
    async signUp() { return { data: { session: null }, error: null }; },
    async resetPasswordForEmail() { return { error: null }; },
    async updateUser() { return { data: { user: session.user }, error: null }; },
    async exchangeCodeForSession() { return { data: { session, redirectType: 'recovery' }, error: null }; },
    async signOut() { callback('SIGNED_OUT', null); return { error: null }; },
    async stopAutoRefresh() {}
  } };
  const storage = {};
  globalThis.kooduAccountTest.factory = async () => ({ client, storage, native: false, registerAccount: credentials => client.auth.signUp(credentials) });
  const account = new Account(farm, security);
  return { farm, security, session, client, account, emit: (...args) => callback(...args) };
}

test('account initialization failure is retryable before rendering a sign-in form', async () => {
  const { account } = fixture();
  const factory = globalThis.kooduAccountTest.factory;
  globalThis.kooduAccountTest.factory = async () => { throw new Error('Storage unavailable'); };
  await account.initialize();
  assert.equal(account.startupFailed, true); assert.equal(account.ready, true); assert.equal(account.authenticated, false);
  globalThis.kooduAccountTest.factory = factory;
  await account.initialize();
  assert.equal(account.startupFailed, false); assert.equal(account.error, '');
  account.dispose();
});

test('server credentials control sign-in and first real account is bound to the mobile lock', async () => {
  const { account, client, security, farm } = fixture(); security.mobile = true;
  // Initialize with the web test transport, then mark the already-created security context native.
  await account.initialize();
  client.auth.signInWithPassword = async () => ({ data: {}, error: { code: 'invalid_credentials' } });
  assert.equal((await account.signIn('test@example.test', 'wrong')).ok, false);
  assert.equal(account.authenticated, false); assert.equal(security.eligible, false);
  client.auth.signInWithPassword = async () => ({ data: { session: { user: { id: 'real-user' } } }, error: null });
  assert.equal((await account.signIn('test@example.test', 'correct')).ok, true);
  assert.equal(farm.ready, true); assert.equal(security.accountId, 'real-user');
  await account.signOut();
  assert.equal(account.authenticated, false); assert.equal(farm.ready, false); assert.equal(security.eligible, false);
  account.dispose();
});

test('expired server session clears business records immediately and defers native reset while locked', async () => {
  const { account, security, emit, farm } = fixture();
  await account.initialize(); await account.signIn('test@example.test', 'correct');
  security.mobile = true; security.eligible = true; security.accountId = 'first-user'; security.locked = true;
  emit('SIGNED_OUT', null);
  assert.equal(account.authenticated, false); assert.equal(farm.ready, false);
  await account.syncNativeLock(); assert.equal(security.eligible, true);
  security.locked = false; await account.syncNativeLock(); assert.equal(security.eligible, false);
  account.dispose();
});

test('email confirmation does not open a workspace; reset callback requires a new password first', async () => {
  const { account, farm, client } = fixture(); await account.initialize();
  assert.equal((await account.signUp('test@example.test', 'long-password')).confirmation, true);
  assert.equal(farm.ready, false); assert.equal(account.authenticated, false);
  assert.equal((await account.updatePassword('long-password')).ok, false);
  let exchanges = 0;
  const exchange = client.auth.exchangeCodeForSession;
  client.auth.exchangeCodeForSession = async (...args) => { exchanges++; return exchange(...args); };
  await account.handleAuthUrl('https://untrusted.example/login?code=ignored');
  assert.equal(exchanges, 0);
  await account.handleAuthUrl('http://127.0.0.1:5174/login?code=one-use-code');
  assert.equal(account.recovering, true); assert.equal(farm.ready, false);
  await account.handleAuthUrl('http://127.0.0.1:5174/login?code=one-use-code');
  assert.equal(exchanges, 1);
  assert.equal((await account.updatePassword('new-long-password')).ok, true);
  assert.equal(account.recovering, false); assert.equal(farm.ready, true);
  account.dispose();
});

test('token refresh for the same account preserves the connected workspace', async () => {
  const { account, farm, session } = fixture(); await account.initialize();
  await account.acceptSession(session); await account.acceptSession({ ...session, access_token: 'rotated-test-token' });
  assert.deepEqual(farm.connects, ['first-user']);
  assert.match(authMessage({ code: 'email_not_confirmed' }), /Confirm your email/);
  assert.match(authMessage({ status: 429 }), /Too many/);
  account.dispose();
});

test('email delivery failures explain the provider problem before the generic rate limit message', () => {
  assert.match(authMessage({ code: 'over_email_send_rate_limit', status: 429 }), /email sending limit/);
  assert.doesNotMatch(authMessage({ code: 'over_email_send_rate_limit', status: 429 }), /Too many attempts/);
  assert.match(authMessage({ code: 'email_address_not_authorized', status: 403 }), /Email delivery is not configured/);
  assert.match(authMessage({ code: 'over_request_rate_limit', status: 429 }), /Too many attempts/);
});

test('signup with an immediate server session opens the workspace without waiting for confirmation', async () => {
  const { account, client, session, farm } = fixture();
  await account.initialize();
  client.auth.signUp = async () => ({ data: { session }, error: null });
  const result = await account.signUp('test@example.test', 'long-password');
  assert.equal(result.ok, true); assert.equal(result.confirmation, undefined);
  assert.equal(account.authenticated, true); assert.equal(farm.ready, true);
  assert.deepEqual(farm.connects, ['first-user']);
  account.dispose();
});
