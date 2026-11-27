<script>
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
  let { onnotify = () => {}, onsaved = () => {} } = $props();
  const demo = getFarmDemo(); const uid = $props.id();
  let open = $state(false);
  let driverId = $state('');
  let date = $state('');
  let amount = $state(undefined);
  let paymentModeId = $state('');
  let notes = $state('');
  let noteOpen = $state(false);
  let errors = $state({});
  let driver = $derived(demo.masters.drivers.find(item => item.id === driverId));
  let summary = $derived(driverPaySummary(driverId, demo.trips, demo.driverSalaryPayments));
  let modes = $derived(demo.masters.payments.filter(mode => mode.active).map(mode => ({ value: mode.id, label: mode.name })));

  export function show(id) {
    if (driverPaySummary(id, demo.trips, demo.driverSalaryPayments).duePaise <= 0) { onnotify('There is no known salary payable. Enter any missing agreed trip pay first.', 'error'); return; }
    driverId = id; date = localDateKey(); amount = undefined; paymentModeId = ''; notes = ''; noteOpen = false; errors = {}; open = true;
  }

  async function save(event) {
    event.preventDefault(); const form = event.currentTarget;
    const result = await demo.recordDriverSalary({ driverId, date, amount, paymentModeId, notes });
    if (!result.ok) { errors = result.errors; await tick(); form.querySelector('[aria-invalid="true"], [role="alert"]')?.focus(); return; }
    open = false; onnotify(`${formatPaise(result.record.amountPaise)} salary payment recorded.`);
    await tick(); onsaved(driverId);
  }
</script>

<Modal busy={Boolean(demo.saving)} bind:open title="Record salary payment" description={driver?.name ?? 'Driver payment'}>
  <form id={`${uid}-form`} class="fleet-form" onsubmit={save} novalidate>
    <div class="fleet-total"><span>Known salary payable</span><strong>{formatPaise(summary.duePaise)}</strong></div>
    {#if summary.unsetCount}<p class="fleet-hint">{summary.unsetCount} {summary.unsetCount === 1 ? 'trip has' : 'trips have'} no agreed pay set and {summary.unsetCount === 1 ? 'is' : 'are'} excluded from this amount.</p>{/if}
    <Input label="Payment date" type="date" lang="en-GB" bind:value={date} required error={errors.date} />
    <div><Input label="Amount paid (₹)" type="number" inputmode="decimal" min="0.01" step="0.01" bind:value={amount} required placeholder="Enter a partial or full payment" error={errors.amount} /><button type="button" class="fleet-text-link" onclick={() => amount = summary.duePaise / 100}>Use known balance</button></div>
    <Select label="Payment mode" bind:value={paymentModeId} options={modes} required placeholder="Choose a payment mode" error={errors.paymentModeId} />
    {#if !modes.length}<p class="fleet-error" role="alert">No active payment mode. <a href="/admin?section=payments">Configure one in Admin & settings.</a></p>{/if}
    <details bind:open={noteOpen}><summary>Payment note (optional)</summary><Textarea label="Payment note" bind:value={notes} maxlength={250} error={errors.notes} /></details>
    {#if errors.record}<p class="fleet-error" role="alert" tabindex="-1">{errors.record}</p>{/if}
    <p class="fleet-hint">Record the amount already paid to this driver.</p>
  </form>
  {#snippet footer()}<Button disabled={Boolean(demo.saving)} variant="outline" onclick={() => open = false}>Cancel</Button><Button loading={Boolean(demo.saving)} type="submit" form={`${uid}-form`} disabled={demo.canWrite === false || !modes.length}><Icon name="Check" size={15} />Record payment</Button>{/snippet}
</Modal>
