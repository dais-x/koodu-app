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
  import { decodePartyRef, encodePartyRef, partySelectOptions } from '$lib/utils/people.js';
  let { onnotify = () => {} } = $props();
  const farm = getFarmDemo();
  const uid = $props.id();
  const directions = [{ value: 'in', label: 'Money in' }, { value: 'out', label: 'Money out (Spent)' }];
  let open = $state(false); let id = $state('');
  let date = $state(''); let direction = $state('out'); let amount = $state(undefined);
  let partyRef = $state(''); let paymentModeId = $state(''); let categoryId = $state('');
  let notes = $state(''); let errors = $state({});
  let original = $derived(farm.manualTransactions.find(record => record.id === id));
  let selectedRef = $derived(original ? encodePartyRef(original.partyId, original.contactId) : partyRef);
  let people = $derived(partySelectOptions(farm.contacts, farm.employees, selectedRef));
  let modes = $derived(farm.masters.payments.filter(mode => mode.active || mode.id === original?.paymentModeId).map(mode => ({ value: mode.id, label: `${mode.name}${mode.active ? '' : ' (inactive)'}` })));
  let categories = $derived([{ value: '', label: 'General / no category' }, ...farm.masters.expenses.filter(category => category.active || category.id === original?.categoryId).map(category => ({ value: category.id, label: `${category.name}${category.active ? '' : ' (inactive)'}` }))]);

  export function show(recordId = '', preset = {}) {
    const record = farm.manualTransactions.find(row => row.id === recordId);
    if (recordId && !record) { onnotify('This transaction is no longer available.', 'error'); return; }
    id = record?.id ?? ''; date = record?.date ?? localDateKey(); direction = record?.direction ?? preset.direction ?? 'out';
    amount = record ? record.amountPaise / 100 : undefined;
    partyRef = record ? encodePartyRef(record.partyId, record.contactId) : encodePartyRef(preset.partyId ?? '', preset.contactId ?? '');
    paymentModeId = record?.paymentModeId ?? ''; categoryId = record?.categoryId ?? '';
    notes = record?.notes ?? ''; errors = {}; open = true;
  }

  async function save(event) {
    event.preventDefault(); const form = event.currentTarget;
    const { partyId, contactId } = decodePartyRef(partyRef);
    const result = await farm.saveManualTransaction({ id: id || undefined, date, direction, amount, partyId, contactId, paymentModeId, categoryId, notes });
    if (!result.ok) { errors = result.errors; await tick(); form.querySelector('[aria-invalid="true"], [role="alert"]')?.focus(); return; }
    open = false; onnotify(id ? 'Transaction updated. Balance updated.' : 'Transaction recorded. Balance updated.');
  }
</script>

<Modal busy={Boolean(farm.saving)} bind:open title={id ? 'Edit entry' : 'Add entry'} description="Log money received or spent.">
  <form id={`${uid}-form`} class="report-form" onsubmit={save} novalidate>
    <Select label="Money in or out" bind:value={direction} options={directions} required error={errors.direction} />
    <Input label="Amount (₹)" type="number" inputmode="decimal" min="0.01" step="0.01" bind:value={amount} required error={errors.amount} />
    <Input label="Date" type="date" lang="en-GB" bind:value={date} required error={errors.date} />
    <Select label="F. contact / Employee" bind:value={partyRef} options={people} placeholder="Choose an F. contact or employee" required error={errors.partyId} />
    {#if !people.length}<p class="report-hint">No active contacts or people. <a href={resolve('/admin?section=finance')}>Add one in Setup.</a></p>{/if}
    <Select label="Payment mode" bind:value={paymentModeId} options={modes} placeholder="Choose Cash or GPay" required error={errors.paymentModeId} />
    {#if !modes.length}<p class="report-hint">No active payment mode. <a href={resolve('/admin?section=payments')}>Configure one in Setup.</a></p>{/if}
    <Select label="Category (optional)" bind:value={categoryId} options={categories} error={errors.categoryId} />
    <Textarea label="What for" bind:value={notes} maxlength={250} required placeholder="e.g. Feed money, diesel, medicine, tea…" error={errors.notes} />
    {#if errors.record}<p class="report-error" role="alert" tabindex="-1">{errors.record}</p>{/if}
  </form>
  {#snippet footer()}<Button disabled={Boolean(farm.saving)} variant="outline" onclick={() => open = false}>Cancel</Button><Button type="submit" form={`${uid}-form`} loading={Boolean(farm.saving)} disabled={farm.canWrite === false || !people.length || !modes.length}>{id ? 'Save changes' : 'Save entry'}</Button>{/snippet}
</Modal>
