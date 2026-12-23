<script>
  import { resolve } from '$app/paths';
  import { tick } from 'svelte';
  import Modal from '$lib/components/ui/Modal.svelte';
  import Input from '$lib/components/ui/Input.svelte';
  import Select from '$lib/components/ui/Select.svelte';
  import Textarea from '$lib/components/ui/Textarea.svelte';
  import Button from '$lib/components/ui/Button.svelte';
  import { getFarmDemo } from '$lib/stores/context.js';
  import { localDateKey } from '$lib/utils/attendance.js';
  let { onnotify = () => {}, onsaved = () => {} } = $props();
  const demo = getFarmDemo(); const uid = $props.id();
  const directions = [{ value: 'out', label: 'Money given' }, { value: 'in', label: 'Money received' }];
  let open = $state(false); let id = $state(''); let date = $state(''); let direction = $state('out');
  let partyName = $state(''); let purpose = $state(''); let amount = $state(undefined);
  let paymentModeId = $state(''); let notes = $state(''); let errors = $state({}); let noteOpen = $state(false);
  let previous = $derived(demo.cashAdvances.find(record => record.id === id));
  let modes = $derived(demo.masters.payments.filter(mode => mode.active || mode.id === previous?.paymentModeId).map(mode => ({ value: mode.id, label: `${mode.name}${mode.active ? '' : ' (inactive)'}` })));
  export function show(recordId = '', selectedDate = localDateKey()) {
    const record = demo.cashAdvances.find(item => item.id === recordId);
    if (recordId && !record) { onnotify('This advance is no longer available.', 'error'); return; }
    id = recordId; date = record?.date ?? selectedDate; direction = record?.direction ?? 'out'; partyName = record?.partyName ?? '';
    purpose = record?.purpose ?? ''; amount = record ? record.amountPaise / 100 : undefined;
    paymentModeId = record?.paymentModeId ?? (modes.length === 1 ? modes[0].value : ''); notes = record?.notes ?? ''; errors = {}; noteOpen = Boolean(notes); open = true;
  }
  async function save(event) {
    event.preventDefault(); const form = event.currentTarget;
    const result = await demo.saveCashAdvance({ id, date, direction, partyName, purpose, amount, paymentModeId, notes });
    if (!result.ok) { errors = result.errors; await tick(); form.querySelector('[aria-invalid="true"], [role="alert"]')?.focus(); return; }
    open = false; onnotify(id ? 'Advance updated.' : 'Advance saved.'); await tick(); onsaved(result.record.id);
  }
</script>

<Modal busy={Boolean(demo.saving)} bind:open title={id ? 'Edit advance' : 'Record an advance'} description="Save the money given or received. No expense is needed to get started.">
  <form id={`${uid}-form`} class="report-form" onsubmit={save} novalidate>
    <Select label="What are you recording?" bind:value={direction} options={directions} required error={errors.direction} />
    <Input label="Amount (₹)" type="number" inputmode="decimal" min="0.01" step="0.01" bind:value={amount} required error={errors.amount} />
    <Input label={direction === 'out' ? 'Given to' : 'Received from'} bind:value={partyName} maxlength={80} placeholder="Person or business name" required error={errors.partyName} />
    <Input label="What is it for?" bind:value={purpose} maxlength={120} placeholder="e.g. Trip costs or next feed purchase" required error={errors.purpose} />
    <Input label="Date given or received" type="date" lang="en-GB" bind:value={date} required error={errors.date} />
    <Select label="Payment mode" bind:value={paymentModeId} options={modes} placeholder="Choose a payment mode" required error={errors.paymentModeId} />
    {#if !modes.length}<p class="report-error" role="alert">No active payment mode. <a href={resolve('/admin?section=payments')}>Configure one in Admin.</a></p>{/if}
    <details bind:open={noteOpen}><summary>Note (optional)</summary><Textarea label="Advance note" bind:value={notes} maxlength={500} error={errors.notes} /></details>
    {#if errors.record}<p class="report-error" role="alert" tabindex="-1">{errors.record}</p>{/if}
    <p class="report-hint">{direction === 'out' ? 'Done for now. Later, record spending here or use this balance when paying a supplier.' : 'This records money received in advance, separately from sales.'}</p>
  </form>
  {#snippet footer()}<Button disabled={Boolean(demo.saving)} variant="outline" onclick={() => open = false}>Cancel</Button><Button loading={Boolean(demo.saving)} type="submit" form={`${uid}-form`} disabled={demo.canWrite === false || !modes.length}>Save advance</Button>{/snippet}
</Modal>
