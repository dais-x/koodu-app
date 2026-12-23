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
  import { personLabel } from '$lib/utils/people.js';
  let { onnotify = () => {} } = $props();
  const farm = getFarmDemo();
  const uid = $props.id();
  const directions = [{ value: 'in', label: 'Credit · money in' }, { value: 'out', label: 'Debit · money out' }];
  let open = $state(false); let id = $state('');
  let date = $state(''); let direction = $state('out'); let amount = $state(undefined);
  let partyId = $state(''); let paymentModeId = $state(''); let categoryId = $state('');
  let notes = $state(''); let errors = $state({});
  let original = $derived(farm.manualTransactions.find(record => record.id === id));
  let people = $derived(farm.employees.filter(person => person.active || person.id === original?.partyId).map(person => ({ value: person.id, label: `${personLabel(person)} · ${person.code}` })));
  let modes = $derived(farm.masters.payments.filter(mode => mode.active || mode.id === original?.paymentModeId).map(mode => ({ value: mode.id, label: `${mode.name}${mode.active ? '' : ' (inactive)'}` })));
  let categories = $derived([{ value: '', label: 'General / no category' }, ...farm.masters.expenses.filter(category => category.active || category.id === original?.categoryId).map(category => ({ value: category.id, label: `${category.name}${category.active ? '' : ' (inactive)'}` }))]);

  export function show(recordId = '') {
    const record = farm.manualTransactions.find(row => row.id === recordId);
    if (recordId && !record) { onnotify('This transaction is no longer available.', 'error'); return; }
    id = record?.id ?? ''; date = record?.date ?? localDateKey(); direction = record?.direction ?? 'out';
    amount = record ? record.amountPaise / 100 : undefined; partyId = record?.partyId ?? '';
    paymentModeId = record?.paymentModeId ?? ''; categoryId = record?.categoryId ?? '';
    notes = record?.notes ?? ''; errors = {}; open = true;
  }

  async function save(event) {
    event.preventDefault(); const form = event.currentTarget;
    const result = await farm.saveManualTransaction({ id: id || undefined, date, direction, amount, partyId, paymentModeId, categoryId, notes });
    if (!result.ok) { errors = result.errors; await tick(); form.querySelector('[aria-invalid="true"], [role="alert"]')?.focus(); return; }
    open = false; onnotify(id ? 'Transaction updated. Balance updated.' : 'Transaction recorded. Balance updated.');
  }
</script>

<Modal busy={Boolean(farm.saving)} bind:open title={id ? 'Edit transaction' : 'Record transaction'} description="Record a standalone credit or debit with the person and reason.">
  <form id={`${uid}-form`} class="report-form" onsubmit={save} novalidate>
    <Select label="Credit or debit" bind:value={direction} options={directions} required error={errors.direction} />
    <Input label="Amount (₹)" type="number" inputmode="decimal" min="0.01" step="0.01" bind:value={amount} required error={errors.amount} />
    <Input label="Date" type="date" lang="en-GB" bind:value={date} required error={errors.date} />
    <Select label="Person" bind:value={partyId} options={people} placeholder="Choose a person" required error={errors.partyId} />
    {#if !people.length}<p class="report-hint">No active people. <a href={resolve('/admin?section=employees')}>Add a person in Admin.</a></p>{/if}
    <Select label="Payment mode" bind:value={paymentModeId} options={modes} placeholder="Choose a payment mode" required error={errors.paymentModeId} />
    {#if !modes.length}<p class="report-hint">No active payment mode. <a href={resolve('/admin?section=payments')}>Configure one in Admin.</a></p>{/if}
    <Select label="Category (optional)" bind:value={categoryId} options={categories} error={errors.categoryId} />
    <Textarea label="Transaction text" bind:value={notes} maxlength={250} required placeholder="e.g. Feed money given for the week" error={errors.notes} />
    {#if errors.record}<p class="report-error" role="alert" tabindex="-1">{errors.record}</p>{/if}
    <p class="report-hint">Credits add to the running cash balance; debits reduce it. This does not create a sale, purchase, trip or advance.</p>
  </form>
  {#snippet footer()}<Button disabled={Boolean(farm.saving)} variant="outline" onclick={() => open = false}>Cancel</Button><Button type="submit" form={`${uid}-form`} loading={Boolean(farm.saving)} disabled={farm.canWrite === false || !people.length || !modes.length}>{id ? 'Save changes' : 'Save transaction'}</Button>{/snippet}
</Modal>
