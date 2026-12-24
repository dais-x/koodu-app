<script>
  import { resolve } from '$app/paths';
  import { tick } from 'svelte';
  import Modal from '$lib/components/ui/Modal.svelte';
  import Input from '$lib/components/ui/Input.svelte';
  import Select from '$lib/components/ui/Select.svelte';
  import Textarea from '$lib/components/ui/Textarea.svelte';
  import Button from '$lib/components/ui/Button.svelte';
  import Icon from '$lib/components/ui/Icon.svelte';
  import { getFarmDemo } from '$lib/stores/context.js';
  import { driverPaySummary } from '$lib/utils/fleet.js';
  import { localDateKey } from '$lib/utils/attendance.js';
  import { formatPaise } from '$lib/utils/format.js';
  import { personLabel } from '$lib/utils/people.js';
  let { onnotify = () => {}, onsaved = () => {} } = $props();
  const demo = getFarmDemo(); const uid = $props.id();
  let open = $state(false);
  let driverId = $state('');
  let editingId = $state('');
  let date = $state('');
  let amount = $state(undefined);
  let paymentModeId = $state('');
  let notes = $state('');
  let noteOpen = $state(false);
  let errors = $state({});
  let driver = $derived(demo.employees.find(item => item.id === driverId));
  let existing = $derived(editingId ? demo.driverSalaryPayments.find(payment => payment.id === editingId) : null);
  let summary = $derived(driverPaySummary(driverId, demo.trips, demo.driverSalaryPayments.filter(payment => payment.id !== editingId)));
  let modes = $derived(demo.masters.payments.filter(mode => mode.active || mode.id === existing?.paymentModeId).map(mode => ({ value: mode.id, label: `${mode.name}${mode.active ? '' : ' (inactive)'}` })));

  export function show(id, paymentId = '') {
    const payment = paymentId ? demo.driverSalaryPayments.find(item => item.id === paymentId && item.driverId === id) : null;
    if (paymentId && !payment) { onnotify('This salary payment is no longer available.', 'error'); return; }
    if (!payment && driverPaySummary(id, demo.trips, demo.driverSalaryPayments).duePaise <= 0) { onnotify('There is no known salary payable. Enter any missing agreed trip pay first.', 'error'); return; }
    driverId = id; editingId = payment?.id ?? ''; date = payment?.date ?? localDateKey();
    amount = payment ? payment.amountPaise / 100 : undefined; paymentModeId = payment?.paymentModeId ?? '';
    notes = payment?.notes ?? ''; noteOpen = Boolean(notes); errors = {}; open = true;
  }

  async function save(event) {
    event.preventDefault(); const form = event.currentTarget;
    const result = await demo.recordDriverSalary({ id: editingId || undefined, driverId, date, amount, paymentModeId, notes });
    if (!result.ok) { errors = result.errors; await tick(); form.querySelector('[aria-invalid="true"], [role="alert"]')?.focus(); return; }
    open = false; onnotify(`${formatPaise(result.record.amountPaise)} salary payment ${editingId ? 'updated' : 'recorded'}.`);
    await tick(); onsaved(driverId);
  }
</script>

<Modal busy={Boolean(demo.saving)} bind:open title={editingId ? 'Edit salary payment' : 'Record salary payment'} description={driver ? personLabel(driver) : 'Employee trip salary'}>
  <form id={`${uid}-form`} class="fleet-form" onsubmit={save} novalidate>
    <div class="fleet-total"><span>{editingId ? 'Balance before this payment' : 'Known salary owed'}</span><strong>{formatPaise(summary.duePaise)}</strong></div>
    {#if summary.unsetCount}<p class="fleet-hint">{summary.unsetCount} {summary.unsetCount === 1 ? 'trip has' : 'trips have'} no pay set and {summary.unsetCount === 1 ? 'is' : 'are'} excluded from this amount.</p>{/if}
    <Input label="Payment date" type="date" lang="en-GB" bind:value={date} required error={errors.date} />
    <div><Input label="Amount paid (₹)" type="number" inputmode="decimal" min="0.01" step="0.01" bind:value={amount} required placeholder="Enter a partial or full payment" error={errors.amount} /><button type="button" class="fleet-text-link" onclick={() => amount = summary.duePaise / 100}>Use known balance</button></div>
    <Select label="Payment mode" bind:value={paymentModeId} options={modes} required placeholder="Choose a payment mode" error={errors.paymentModeId} />
    {#if !modes.length}<p class="fleet-error" role="alert">No active payment mode. <a href={resolve('/admin?section=payments')}>Configure one in Setup.</a></p>{/if}
    <details bind:open={noteOpen}><summary>Payment note (optional)</summary><Textarea label="Payment note" bind:value={notes} maxlength={250} error={errors.notes} /></details>
    {#if errors.record}<p class="fleet-error" role="alert" tabindex="-1">{errors.record}</p>{/if}
    <p class="fleet-hint">Covers Driver, Loader 1 and Loader 2 trip earnings, and reflects on the employee’s report.</p>
  </form>
  {#snippet footer()}<Button disabled={Boolean(demo.saving)} variant="outline" onclick={() => open = false}>Cancel</Button><Button loading={Boolean(demo.saving)} type="submit" form={`${uid}-form`} disabled={demo.canWrite === false || !modes.length}><Icon name="Check" size={15} />{editingId ? 'Save changes' : 'Record payment'}</Button>{/snippet}
</Modal>
