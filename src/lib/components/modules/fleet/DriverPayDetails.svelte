<script>
  import { tick } from 'svelte';
  import Modal from '$lib/components/ui/Modal.svelte';
  import Button from '$lib/components/ui/Button.svelte';
  import Icon from '$lib/components/ui/Icon.svelte';
  import Badge from '$lib/components/ui/Badge.svelte';
  import EmptyState from '$lib/components/ui/EmptyState.svelte';
  import { getFarmDemo } from '$lib/stores/context.js';
  import { driverPaySummary, employeeTripPayFor, employeeTripRole, tripRoleLabels } from '$lib/utils/fleet.js';
  import { formatDate, formatPaise } from '$lib/utils/format.js';
  import { personLabel } from '$lib/utils/people.js';
  let { onpay = () => {}, onedittrip = () => {}, oneditpayment = () => {}, onnotify = () => {} } = $props();
  const demo = getFarmDemo();
  let open = $state(false);
  let confirmOpen = $state(false);
  let driverId = $state('');
  let pendingId = $state('');
  let removeError = $state('');
  let driver = $derived(demo.employees.find(item => item.id === driverId));
  let summary = $derived(driverPaySummary(driverId, demo.trips, demo.driverSalaryPayments));
  let trips = $derived(demo.trips.filter(trip => employeeTripRole(driverId, trip)).sort((a, b) => b.date.localeCompare(a.date)));
  let payments = $derived(demo.driverSalaryPayments.filter(payment => payment.driverId === driverId).sort((a, b) => b.date.localeCompare(a.date)));
  let pending = $derived(demo.driverSalaryPayments.find(payment => payment.id === pendingId));
  const modeName = id => demo.masters.payments.find(mode => mode.id === id)?.name ?? 'Unknown mode';

  let completed = $state(false);
  let completionMessage = '';
  function done() { open = false; if (completed) { completed = false; onnotify(completionMessage || 'Entry recorded successfully.'); completionMessage = ''; } }
  export function show(id, saved = false, message = '') { driverId = id; completed = saved; completionMessage = message; open = true; }
  async function pay() { const id = driverId; open = false; await tick(); onpay(id); }
  async function editTrip(id) { open = false; await tick(); onedittrip(id); }
  async function editPayment(id) { const current = driverId; open = false; await tick(); oneditpayment(current, id); }
  async function requestRemove(id) { removeError = ''; pendingId = id; open = false; await tick(); confirmOpen = true; }
  function restoreDetails() { pendingId = ''; if (driver) open = true; }
  async function remove() { const removed = await demo.removeDriverSalary(pendingId); if (removed?.ok === false) { removeError = removed.error; return; } confirmOpen = false; onnotify(removed ? 'Salary payment removed. Balance updated.' : 'This payment is no longer available.', removed ? 'success' : 'error'); }
</script>

<Modal busy={Boolean(demo.saving)} bind:open title={driver ? personLabel(driver) : 'Crew pay'} description="All trip work (Driver, Loader 1, Loader 2) and salary payments.">
  <dl class="fleet-detail-list"><div><dt>Total earned</dt><dd class="fleet-money">{formatPaise(summary.agreedPaise)}</dd></div><div><dt>Salary paid</dt><dd class="fleet-money">{formatPaise(summary.paidPaise)}</dd></div><div><dt>Balance owed</dt><dd class="fleet-money">{formatPaise(summary.duePaise)}</dd></div></dl>
  {#if summary.unsetCount}<p class="pay-not-set" role="status">{summary.unsetCount} {summary.unsetCount === 1 ? 'trip has' : 'trips have'} no pay set. The balance above is a known subtotal.</p>{/if}
  <p class="fleet-hint policy-note">Drivers can be paid daily and loaders monthly — every payment reflects on the employee’s report.</p>
  <section class="fleet-detail-section">
    <h3>Logged trips ({trips.length})</h3>
    {#if trips.length}
      <ul class="work-list">
        {#each trips as trip (trip.id)}
          {@const role = employeeTripRole(driverId, trip)}
          {@const payPaise = employeeTripPayFor(driverId, trip)}
          <li>
            <button class="fleet-link" onclick={() => editTrip(trip.id)} aria-label={`Edit ${trip.code} and agreed pay`}>
              <span>{trip.code} · {formatDate(trip.date)} · {tripRoleLabels[role]}</span>
              <strong>{trip.destination}</strong>
            </button>
            <div>{#if payPaise === null}<Badge tone="warning">Pay not set</Badge>{:else}<strong class="fleet-money">{formatPaise(payPaise)}</strong>{/if}</div>
          </li>
        {/each}
      </ul>
      <p class="fleet-hint">Select a trip to edit its details or pay amount.</p>
    {:else}
      <p class="fleet-hint">No trips have been logged for this employee.</p>
    {/if}
  </section>
  <section class="fleet-detail-section">
    <h3>Salary payments ({payments.length})</h3>
    {#if payments.length}
      <ul class="payment-list">
        {#each payments as payment (payment.id)}
          <li><div><strong>{formatDate(payment.date)}</strong><span>{modeName(payment.paymentModeId)}</span></div><strong class="fleet-money">{formatPaise(payment.amountPaise)}</strong><div class="payment-actions"><button class="icon-button edit-payment" disabled={demo.canWrite === false} aria-label={`Edit salary payment of ${formatPaise(payment.amountPaise)} on ${formatDate(payment.date)}`} onclick={() => editPayment(payment.id)}><Icon name="Pencil" size={14} /></button><button class="icon-button remove-payment" disabled={demo.canWrite === false} aria-label={`Remove salary payment of ${formatPaise(payment.amountPaise)} on ${formatDate(payment.date)}`} onclick={() => requestRemove(payment.id)}><Icon name="X" size={14} /></button></div>{#if payment.notes}<p>{payment.notes}</p>{/if}</li>
        {/each}
      </ul>
    {:else}
      <EmptyState title="No salary payments yet" description="Record an amount paid when settling trip earnings." />
    {/if}
  </section>
  {#snippet footer()}{#if !completed && summary.duePaise > 0}<Button variant="outline" onclick={pay}>Record payment</Button>{/if}<Button disabled={Boolean(demo.saving)} onclick={done}>Done</Button>{/snippet}
</Modal>

<Modal busy={Boolean(demo.saving)} bind:open={confirmOpen} onclose={restoreDetails} title="Remove this salary payment?" description={pending ? `${formatPaise(pending.amountPaise)} · ${formatDate(pending.date)}` : 'Confirm removal'}>
  <p class="fleet-hint">This removes the payment record and recalculates the balance owed.</p>
  {#if removeError}<p class="request-error" role="alert">{removeError}</p>{/if}
  {#snippet footer()}<Button disabled={Boolean(demo.saving)} variant="outline" onclick={() => confirmOpen = false}>Keep payment</Button><Button loading={Boolean(demo.saving)} disabled={demo.canWrite === false} variant="danger" onclick={remove}>Remove payment</Button>{/snippet}
</Modal>

<style>
  .pay-not-set { margin-top: 16px; padding: 12px; border: 1px solid var(--warning-border); border-radius: 7px; background: var(--warning-surface); color: var(--warning); font-size: var(--phone-label, 12px); }
  .policy-note { margin-top: 12px; }
  ul { list-style: none; padding: 0; margin: 0 0 12px; }
  .work-list li { display: flex; justify-content: space-between; align-items: center; gap: 14px; padding: 10px 0; border-bottom: 1px solid var(--border); font-size: var(--phone-label, 12px); }
  .work-list li > div { flex-shrink: 0; max-width: 45%; overflow-wrap: anywhere; }
  .payment-list li { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) 88px; align-items: center; gap: 6px 10px; padding: 12px 0; border-bottom: 1px solid var(--border); font-size: var(--phone-label, 12px); }
  .payment-actions { display: flex; align-items: center; justify-content: flex-end; gap: 2px; }
  .payment-list li > strong { overflow-wrap: anywhere; }
  .payment-list li > div strong, .payment-list li > div span { display: block; }
  .payment-list li > div strong { font-weight: 500; }
  .payment-list li > div span { color: var(--muted); font-size: var(--phone-caption, 11px); margin-top: 3px; }
  .payment-list li > p { grid-column: 1 / -1; color: var(--muted); font-size: var(--phone-caption, 11px); overflow-wrap: anywhere; white-space: pre-wrap; }
  .remove-payment, .edit-payment { border: 0; box-shadow: none; color: var(--muted); }
  .edit-payment:hover { color: var(--forest); background: var(--sage); }
  .remove-payment:hover { color: var(--danger); }
</style>
