<script>
  import { tick } from 'svelte';
  import Modal from '$lib/components/ui/Modal.svelte';
  import Input from '$lib/components/ui/Input.svelte';
  import Select from '$lib/components/ui/Select.svelte';
  import Textarea from '$lib/components/ui/Textarea.svelte';
  import Button from '$lib/components/ui/Button.svelte';
  import { getFarmDemo } from '$lib/stores/context.js';
  import { availableAdvances } from '$lib/utils/report.js';
  import { localDateKey } from '$lib/utils/attendance.js';
  import { contactLabel, decodePartyRef, encodePartyRef, normalizePartyKey, partySelectOptions, personLabel } from '$lib/utils/people.js';
  import { formatPaise } from '$lib/utils/format.js';
  let { onnotify = () => {} } = $props();
  const farm = getFarmDemo(); const uid = $props.id();
  let open = $state(false); let id = $state(''); let advanceId = $state('');
  let date = $state(''); let description = $state(''); let amount = $state(undefined);
  let categoryId = $state(''); let selectedRef = $state(''); let customPaidTo = $state('');
  let notes = $state(''); let errors = $state({});
  let advance = $derived(availableAdvances(farm).find(item => item.id === advanceId));
  let original = $derived(farm.advanceExpenses.find(item => item.id === id));
  let available = $derived((advance?.availablePaise ?? 0) + (original?.amountPaise ?? 0));
  let categories = $derived([{ value: '', label: 'General expense' }, ...farm.masters.expenses.filter(item => item.active || item.id === original?.categoryId).map(item => ({ value: item.id, label: item.name }))]);
  let payeeOptions = $derived([
    { value: '', label: 'Not specified' },
    ...partySelectOptions(farm.contacts, farm.employees, selectedRef === '__other__' ? '' : selectedRef),
    { value: '__other__', label: 'Other (enter name manually)' }
  ]);

  export function show(selectedAdvance, expenseId = '') {
    const source = farm.cashAdvances.find(item => item.id === selectedAdvance && item.direction === 'out');
    if (!source) { onnotify('This advance is no longer available.', 'error'); return; }
    const expense = farm.advanceExpenses.find(item => item.id === expenseId && item.advanceId === selectedAdvance);
    if (expenseId && !expense) { onnotify('This expense is no longer available.', 'error'); return; }
    advanceId = selectedAdvance; id = expenseId; date = expense?.date ?? (localDateKey() < source.date ? source.date : localDateKey());
    description = expense?.description ?? ''; amount = expense ? expense.amountPaise / 100 : undefined;
    categoryId = expense?.categoryId ?? '';
    if (expense?.paidToContactId && farm.contacts.some(c => c.id === expense.paidToContactId)) {
      selectedRef = encodePartyRef('', expense.paidToContactId); customPaidTo = '';
    } else if (expense?.paidToId && farm.employees.some(p => p.id === expense.paidToId)) {
      selectedRef = encodePartyRef(expense.paidToId, ''); customPaidTo = '';
    } else if (expense?.paidTo) {
      const contactMatch = farm.contacts.find(c => normalizePartyKey(c.name) === normalizePartyKey(expense.paidTo));
      const empMatch = !contactMatch ? farm.employees.find(p => personLabel(p).toLowerCase() === expense.paidTo.toLowerCase() || p.name.toLowerCase() === expense.paidTo.toLowerCase()) : null;
      if (contactMatch) { selectedRef = encodePartyRef('', contactMatch.id); customPaidTo = ''; }
      else if (empMatch) { selectedRef = encodePartyRef(empMatch.id, ''); customPaidTo = ''; }
      else { selectedRef = '__other__'; customPaidTo = expense.paidTo; }
    } else {
      selectedRef = ''; customPaidTo = '';
    }
    notes = expense?.notes ?? ''; errors = {}; open = true;
  }

  async function save(event) {
    event.preventDefault(); const form = event.currentTarget;
    const isOther = selectedRef === '__other__';
    const { partyId: paidToId, contactId: paidToContactId } = (!selectedRef || isOther) ? { partyId: '', contactId: '' } : decodePartyRef(selectedRef);
    const contact = paidToContactId ? farm.contacts.find(c => c.id === paidToContactId) : null;
    const person = paidToId ? farm.employees.find(p => p.id === paidToId) : null;
    const paidTo = isOther ? customPaidTo : (contact ? contactLabel(contact) : person ? personLabel(person) : '');
    const result = await farm.saveAdvanceExpense({ id, advanceId, date, description, amount, categoryId, paidToId, paidToContactId, paidTo, notes });
    if (!result.ok) { errors = result.errors; await tick(); form.querySelector('[aria-invalid="true"], [role="alert"]')?.focus(); return; }
    open = false; onnotify(id ? 'Expense updated. Advance balance adjusted.' : 'Expense recorded. Advance balance updated.');
  }
</script>

<Modal bind:open busy={Boolean(farm.saving)} title={id ? 'Edit advance expense' : 'Record expense'} description={advance ? `From ${advance.partyName}’s advance · ${advance.code}` : 'Paid from an advance'}>
  <form id={`${uid}-form`} class="report-form" onsubmit={save} novalidate>
    <div class="report-callout">Available from this advance <strong>{formatPaise(available)}</strong></div>
    <Input label="What was the money spent on?" bind:value={description} maxlength={120} required placeholder="e.g. Fuel for feed collection" error={errors.description} />
    <div><Input label="Amount spent (₹)" type="number" inputmode="decimal" min="0.01" step="0.01" bind:value={amount} required error={errors.amount} /><button type="button" class="report-text-link" onclick={() => amount = available / 100}>Use remaining {formatPaise(available)}</button></div>
    <Input label="Expense date" type="date" bind:value={date} min={advance?.date} required error={errors.date} />
    <details><summary>Category, payee &amp; note (optional)</summary><div class="report-form">
      <Select label="Category" bind:value={categoryId} options={categories} error={errors.categoryId} />
      <Select label="Paid to (optional)" bind:value={selectedRef} options={payeeOptions} error={selectedRef !== '__other__' ? errors.paidTo : ''} />
      {#if selectedRef === '__other__'}
        <Input label="Payee name" bind:value={customPaidTo} maxlength={80} placeholder="Shop, supplier or person" error={errors.paidTo} />
      {/if}
      <Textarea label="Note (optional)" bind:value={notes} maxlength={500} error={errors.notes} />
    </div></details>
    {#if errors.record}<p class="report-error" role="alert" tabindex="-1">{errors.record}</p>{/if}
    <p class="report-hint">Paid from money already given. This reduces the advance balance without recording another cash payment.</p>
  </form>
  {#snippet footer()}<Button variant="outline" disabled={Boolean(farm.saving)} onclick={() => open = false}>Cancel</Button><Button type="submit" form={`${uid}-form`} loading={Boolean(farm.saving)} disabled={farm.canWrite === false}>{id ? 'Save changes' : 'Record expense'}</Button>{/snippet}
</Modal>
