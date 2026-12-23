import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile, unlink } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { randomUUID } from 'node:crypto';
import { compileModule } from 'svelte/compiler';
import { PGlite } from '@electric-sql/pglite';
import { applyMigrations } from './migration-source.mjs';
import { backendConfiguration } from '../src/lib/data/backend-config.js';
import { mapSnapshot } from '../src/lib/data/snapshot.js';
import { buildLedger } from '../src/lib/utils/report.js';
import { saleBalance } from '../src/lib/utils/sales.js';
import { employeeTrips } from '../src/lib/utils/fleet.js';

const generated = resolve('.svelte-kit/ui-tests/cloud-farm.mjs');
const source = (await readFile('src/lib/stores/cloud-farm.svelte.js', 'utf8'))
  .replace(/\$lib\/([^'"]+)/g, (_, relative) => pathToFileURL(resolve('src/lib', relative)).href);
await mkdir(resolve('.svelte-kit/ui-tests'), { recursive: true });
await writeFile(generated, compileModule(source, { filename: 'cloud-farm.svelte.js', generate: 'client' }).js.code);
const { CloudFarm } = await import(pathToFileURL(generated).href);
after(() => unlink(generated));

test('backend configuration accepts only public credentials and explicit demo mode', () => {
  const url = 'https://example.supabase.co';
  const key = 'sb_publishable_' + 'test'.repeat(8);
  assert.equal(backendConfiguration({}).configured, false);
  assert.equal(backendConfiguration({ VITE_DATA_MODE: 'demo' }).demo, true);
  assert.equal(backendConfiguration({ VITE_SUPABASE_URL: url, VITE_SUPABASE_PUBLISHABLE_KEY: key }).configured, true);
  for (const value of ['sb_secret_' + 'test'.repeat(8), `eyJhbGciOiJIUzI1NiJ9.${btoa(JSON.stringify({role:'service_role'}))}.signature`]) {
    assert.equal(backendConfiguration({ VITE_SUPABASE_URL: url, VITE_SUPABASE_PUBLISHABLE_KEY: value }).configured, false);
  }
  for (const value of ['http://example.supabase.co','https://user:pass@example.supabase.co','https://example.supabase.co/path','https://example.supabase.co?key=x']) {
    assert.equal(backendConfiguration({ VITE_SUPABASE_URL: value, VITE_SUPABASE_PUBLISHABLE_KEY: key }).configured, false);
  }
  assert.equal(backendConfiguration({ VITE_SUPABASE_URL: 'http://127.0.0.1:54321', VITE_SUPABASE_PUBLISHABLE_KEY: key }).configured, true);
  const anon = `eyJhbGciOiJIUzI1NiJ9.${btoa(JSON.stringify({role:'anon'}))}.signature`;
  assert.equal(backendConfiguration({ VITE_SUPABASE_URL: url, VITE_SUPABASE_ANON_KEY: anon }).configured, true);
  const claims = { role: 'anon', pad: 'x' };
  let encodedClaims = btoa(JSON.stringify(claims));
  while (!encodedClaims.endsWith('=')) { claims.pad += 'x'; encodedClaims = btoa(JSON.stringify(claims)); }
  const unpaddedAnon = `eyJhbGciOiJIUzI1NiJ9.${encodedClaims.replaceAll('=', '').replaceAll('+', '-').replaceAll('/', '_')}.signature`;
  assert.equal(backendConfiguration({ VITE_SUPABASE_URL: url, VITE_SUPABASE_ANON_KEY: unpaddedAnon }).configured, true);
  const unpaddedService = `eyJhbGciOiJIUzI1NiJ9.${btoa(JSON.stringify({role:'service_role', pad:'x'})).replaceAll('=', '')}.signature`;
  assert.equal(backendConfiguration({ VITE_SUPABASE_URL: url, VITE_SUPABASE_ANON_KEY: unpaddedService }).configured, false);
  assert.throws(() => mapSnapshot({ farm: { id: 'x', revision: 0 } }), /Incomplete/);
});

test('cloud store executes the real migration through an RPC-shaped PostgreSQL transport', async t => {
  const db = new PGlite();
  try {
    await db.exec(`create role anon; create role authenticated;
      create schema auth; create table auth.users(id uuid primary key,email text);
      create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
      grant usage on schema public,auth to anon,authenticated;
      grant execute on function auth.uid() to anon,authenticated;`);
    await applyMigrations(db);
    let queue = Promise.resolve();
    const storage = () => {
      const values = new Map();
      return { values, getItem: async key => values.get(key) ?? null, setItem: async (key, value) => { values.set(key, value); }, removeItem: async key => { values.delete(key); } };
    };
    const transport = user => {
      const client = { loseNext: false, calls: 0, rpc(name, args = {}) {
        const run = async () => {
          client.calls++;
          await db.exec('reset role');
          await db.query("select set_config('request.jwt.claim.sub',$1,false)", [user]);
          await db.exec('set role authenticated');
          const queries = {
            koodu_bootstrap: ['select public.koodu_bootstrap() as data', []],
            koodu_snapshot: ['select public.koodu_snapshot($1) as data', [args.p_farm_id]],
            koodu_mutate: ['select public.koodu_mutate($1,$2,$3,$4,$5::jsonb) as data', [args.p_farm_id,args.p_expected_revision,args.p_request_id,args.p_action,JSON.stringify(args.p_payload)]]
          };
          try {
            const [sql, values] = queries[name];
            const data = (await db.query(sql, values)).rows[0].data;
            if (client.loseNext && name === 'koodu_mutate') { client.loseNext = false; return { data: null, error: { message: 'Connection lost after commit' } }; }
            return { data, error: null };
          } catch (error) { return { data: null, error: { code: error.code, message: error.message } }; }
        };
        // Serialize the harness's connection-local JWT/role, rather than emulating any SQL behavior.
        const promise = queue.then(run); queue = promise.catch(() => {});
        promise.abortSignal = () => promise;
        return promise;
      } };
      return client;
    };
    const open = async ({ user = randomUUID(), client = transport(user), disk = storage() } = {}) => {
      await db.exec('reset role');
      await db.query('insert into auth.users(id,email) values($1,$2) on conflict do nothing', [user, `${user}@example.test`]);
      const farm = new CloudFarm(); await farm.connect(client, user, disk);
      return { farm, user, client, disk };
    };
    const sale = { date: '2026-11-20', customerId: 'new', customerName: 'Test customer', pigCount: 2, pigWeightsKg: ['1.2', '1.3'], discountKg: '0', pricePerKg: '120', amountReceived: '100', paymentModeId: 'pay-cash', notes: '' };

    await t.test('fresh workspace is empty; confirmed writes map into existing balances and reports', async () => {
      const { farm, disk } = await open();
      assert.equal(farm.canManage, true); assert.equal(farm.canWrite, true);
      assert.deepEqual([...farm.sales], []);
      const result = await farm.saveSale(sale);
      assert.equal(result.ok, true); assert.equal(result.record.totalPaise, 30000);
      assert.equal(farm.sales[0].weightKg, 2.5);
      assert.equal(farm.sales[0].pigCount, 2);
      assert.deepEqual(farm.sales[0].pigWeightsKg, [1.2, 1.3]);
      assert.equal(farm.sales[0].discountKg, 0);
      assert.deepEqual(saleBalance(farm.sales[0], farm.salePayments), { receivedPaise: 10000, duePaise: 20000, status: 'partial' });
      assert.equal(buildLedger(farm).transactions[0].cashInPaise, 10000);
      assert.equal(disk.values.size, 0); assert.equal(farm.revision, 1);
      assert.equal((await farm.recordSalePayment({ saleId: farm.sales[0].id, date: sale.date, amount: '200', paymentModeId: 'pay-cash' })).ok, true);
      assert.equal(saleBalance(farm.sales[0], farm.salePayments).status, 'paid');
      assert.equal(buildLedger(farm).transactions.reduce((n, row) => n + row.cashInPaise, 0), 30000);
    });

    await t.test('people tags, manual transactions and in-place edits round-trip through the real RPC', async () => {
      const { farm } = await open();
      const person = await farm.saveEmployee({ name: 'Hari', tags: 'e', details: 'Staff member' });
      assert.equal(person.ok, true); assert.equal(person.record.tags, 'E');
      const manual = await farm.saveManualTransaction({ date: '2026-11-20', direction: 'in', partyId: person.record.id, amount: '5000', paymentModeId: 'pay-cash', notes: 'Feed money received' });
      assert.equal(manual.ok, true); assert.equal(manual.record.source, 'manual');
      assert.equal(farm.manualTransactions.length, 1); assert.equal(farm.manualTransactions[0].partyId, person.record.id);
      const manualRow = buildLedger(farm).transactions.find(row => row.id === `manual:${manual.record.id}`);
      assert.equal(manualRow.party, 'E.Hari'); assert.equal(manualRow.cashInPaise, 500000); assert.equal(manualRow.kind, 'income');
      const updatedManual = await farm.saveManualTransaction({ id: manual.record.id, date: '2026-11-21', direction: 'out', partyId: person.record.id, amount: '1200', paymentModeId: 'pay-gpay', categoryId: 'expense-fuel', notes: 'Feed purchase paid' });
      assert.equal(updatedManual.ok, true); assert.equal(updatedManual.record.id, manual.record.id); assert.equal(updatedManual.record.direction, 'out');
      assert.equal(buildLedger(farm).transactions.find(row => row.id === `manual:${manual.record.id}`).cashOutPaise, 120000);
      assert.equal((await farm.removeManualTransaction(manual.record.id)).ok, true);
      assert.equal(farm.manualTransactions.length, 0);

      const savedSale = await farm.saveSale(sale);
      assert.equal(savedSale.ok, true);
      const renamed = await farm.saveCustomer({ id: savedSale.record.customerId, name: 'Renamed customer', contact: 'New contact' });
      assert.equal(renamed.ok, true); assert.equal(farm.customers.find(customer => customer.id === savedSale.record.customerId).name, 'Renamed customer');
      const collection = farm.salePayments.find(payment => payment.saleId === savedSale.record.id);
      const edited = await farm.recordSalePayment({ id: collection.id, saleId: savedSale.record.id, date: sale.date, amount: '200', paymentModeId: 'pay-cash', notes: 'Edited collection' });
      assert.equal(edited.ok, true); assert.equal(edited.record.id, collection.id);
      assert.equal(farm.salePayments.find(payment => payment.id === collection.id).amountPaise, 20000);
    });

    await t.test('trip roles round-trip through the cloud store and resolve employee profiles', async () => {
      const { farm } = await open();
      const driver = await farm.saveEmployee({ name: 'Cloud driver' });
      const coDriver = await farm.saveEmployee({ name: 'Cloud co-driver' });
      const loader = await farm.saveEmployee({ name: 'Cloud loader' });
      const vehicle = await farm.saveMaster('vehicles', { registration: 'KL 01 XY 1234', name: 'Cloud truck', driverId: driver.record.id });
      const trip = await farm.saveTrip({ date: '2026-11-20', vehicleId: vehicle.record.id, driverId: driver.record.id, coDriverId: coDriver.record.id, loaderId: loader.record.id, destination: 'Cloud route', salary: '500', fuel: '0', food: '0', tolls: '0', other: '0' });
      assert.equal(trip.ok, true);
      assert.equal(farm.trips[0].coDriverId, coDriver.record.id);
      assert.equal(farm.trips[0].loaderId, loader.record.id);
      const profile = employeeTrips(coDriver.record.id, { trips: farm.trips, expenses: farm.tripExpenses, vehicles: farm.masters.vehicles, employees: farm.employees });
      assert.equal(profile.length, 1);
      assert.equal(profile[0].role, 'co-driver');
      assert.deepEqual(profile[0].others.map(entry => [entry.label, entry.person.name]), [['Driver', 'Cloud driver'], ['Loader', 'Cloud loader']]);
    });

    await t.test('lost response retains a durable request and confirmation never duplicates a sale or receipt', async () => {
      const { farm, client, disk } = await open(); client.loseNext = true;
      assert.equal((await farm.saveSale(sale)).ok, false);
      assert.equal(farm.pending, true); assert.equal(farm.sales.length, 0); assert.equal(disk.values.size, 1);
      assert.equal((await farm.saveEmployee({ name: 'Must wait' })).ok, false);
      const confirmed = await farm.confirmPending();
      assert.equal(confirmed.ok, true); assert.equal(farm.pending, false);
      assert.equal(farm.sales.length, 1); assert.equal(farm.salePayments.length, 1); assert.equal(farm.revision, 1);
      assert.equal(disk.values.size, 0);
    });

    await t.test('a pending operation survives reload and is reconciled with its original receipt', async () => {
      const { farm, user, client, disk } = await open(); client.loseNext = true;
      await farm.saveEmployee({ name: 'One employee' }); farm.clear();
      const restored = new CloudFarm(); await restored.connect(client, user, disk);
      assert.equal(restored.pending, true); assert.equal(restored.employees.length, 1);
      assert.equal((await restored.confirmPending()).ok, true);
      assert.equal(restored.employees.length, 1); assert.equal(restored.revision, 1);
    });

    await t.test('stale device is rejected, and refresh is required before another write', async () => {
      const { farm, user, client } = await open();
      const other = new CloudFarm(); await other.connect(client, user, storage());
      await farm.saveEmployee({ name: 'First device' });
      assert.equal((await other.saveEmployee({ name: 'Second device' })).ok, false);
      assert.equal(other.stale, true); assert.equal(other.pending, false); assert.equal(other.employees.length, 0);
      assert.equal((await other.saveEmployee({ name: 'Second device' })).ok, false);
      await other.refresh();
      assert.equal((await other.saveEmployee({ name: 'Second device' })).ok, true);
      assert.equal(other.employees.length, 2);
    });

    await t.test('storage failures prevent transmission and malformed journals prevent opening the workspace', async () => {
      const { farm, client, disk, user } = await open(); const calls = client.calls;
      disk.setItem = async () => { throw new Error('Storage unavailable'); };
      assert.equal((await farm.saveEmployee({ name: 'Unsent' })).ok, false);
      assert.equal(client.calls, calls); assert.equal(farm.pending, false);
      disk.values.set(farm.journalKey(), '{broken');
      const reloaded = new CloudFarm();
      await assert.rejects(() => reloaded.connect(client, user, disk), /unreadable pending save/);
      assert.equal(reloaded.ready, false);
    });

    await t.test('validation never sends a request; server rejection preserves confirmed state', async () => {
      const { farm, client } = await open(); const calls = client.calls;
      assert.equal((await farm.saveSale({ ...sale, amountReceived: '301' })).ok, false);
      assert.equal(client.calls, calls);
      const first = await farm.saveEmployee({ name: 'Existing employee' });
      assert.equal((await farm.saveEmployee({ id: randomUUID(), name: 'Missing employee' })).ok, false);
      assert.equal(farm.employees.length, 1); assert.equal(farm.employees[0].id, first.record.id);
      assert.equal(farm.pending, false);
    });

    await t.test('direct spending and funded purchase use the same confirmed advance balance', async () => {
      const { farm } = await open();
      const advance = await farm.saveCashAdvance({ date: '2026-11-19', direction: 'out', partyName: 'UX recipient', purpose: 'Supplies', amount: '500', paymentModeId: 'pay-cash' });
      assert.equal(advance.ok, true);
      const spending = await farm.saveAdvanceExpense({ advanceId: advance.record.id, date: '2026-11-20', description: 'Travel', amount: '100' });
      assert.equal(spending.ok, true); assert.equal(farm.advanceExpenses.length, 1);
      const purchase = await farm.savePurchase({ date: '2026-11-20', kind: 'feed', item: 'Feed', vendorId: 'new', vendorName: 'UX supplier', amount: '600', amountPaid: '600', paymentModeId: 'pay-cash', advanceId: advance.record.id });
      assert.equal(purchase.ok, true); assert.equal(farm.advanceMatches[0].amountPaise, 40000);
      assert.equal(buildLedger(farm).transactions.reduce((n, r) => n + r.cashOutPaise, 0), 70000);
      assert.equal((await farm.removeAdvanceExpense(spending.record.id)).ok, true);
      assert.equal(farm.advanceExpenses.length, 0);
    });

    await t.test('signing out during a request cannot repopulate the previous account', async () => {
      const { farm, client } = await open();
      const original = client.rpc;
      let release; const pause = new Promise(resolve => { release = resolve; });
      client.rpc = (name, args) => {
        const result = original(name, args);
        if (name !== 'koodu_mutate') return result;
        const delayed = result.then(async value => { await pause; return value; });
        delayed.abortSignal = () => delayed; return delayed;
      };
      const saving = farm.saveEmployee({ name: 'Finishing request' });
      await new Promise(resolve => setTimeout(resolve, 10));
      farm.clear(); release();
      assert.equal((await saving).ok, false);
      assert.equal(farm.ready, false); assert.equal(farm.employees.length, 0); assert.equal(farm.farm, null);
    });
  } finally { await db.close(); }
});
