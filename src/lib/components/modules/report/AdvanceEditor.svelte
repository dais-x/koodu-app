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
  import { contactLabel, decodePartyRef, encodePartyRef, normalizePartyKey, partySelectOptions, personLabel } from '$lib/utils/people.js';
  let { onnotify = () => {}, onsaved = () => {} } = $props();
  const demo = getFarmDemo(); const uid = $props.id();
  const directions = [{ value: 'out', label: 'Money given' }, { value: 'in', label: 'Money received' }];
  let open = $state(false); let id = $state(''); let date = $state(''); let direction = $state('out');
  let selectedRef = $state(''); let customPartyName = $state('');
  let purpose = $state(''); let amount = $state(undefined);
  let paymentModeId = $state(''); let notes = $state(''); let errors = $state({}); let noteOpen = $state(false);
  let previous = $derived(demo.cashAdvances.find(record => record.id === id));
  let modes = $derived(demo.masters.payments.filter(mode => mode.active || mode.id === previous?.paymentModeId).map(mode => ({ value: mode.id, label: `${mode.name}${mode.active ? '' : ' (inactive)'}` })));
  let partyOptions = $derived([
    ...partySelectOptions(demo.contacts, demo.employees, selectedRef === '__other__' ? '' : selectedRef),
    { value: '__other__', label: 'Other (enter name manually)' }
  ]);

  export function show(recordId = '', selectedDate = localDateKey(), preset = {}) {
    const record = demo.cashAdvances.find(item => item.id === recordId);
    if (recordId && !record) { onnotify('This advance is no longer available.', 'error'); return; }
    id = recordId; date = record?.date ?? selectedDate; direction = record?.direction ?? preset.direction ?? 'out';
    if (record) {
      if (record.contactId && demo.contacts.some(c => c.id === record.contactId)) {
        selectedRef = encodePartyRef('', record.contactId);
        customPartyName = '';
      } else if (record.partyId && demo.employees.some(p => p.id === record.partyId)) {
        selectedRef = encodePartyRef(record.partyId, '');
        customPartyName = '';
      } else {
        const contactMatch = demo.contacts.find(c => normalizePartyKey(c.name) === normalizePartyKey(record.partyName));
        const empMatch = !contactMatch ? demo.employees.find(p => personLabel(p).toLowerCase() === record.partyName.toLowerCase() || p.name.toLowerCase() === record.partyName.toLowerCase()) : null;
        if (contactMatch) { selectedRef = encodePartyRef('', contactMatch.id); customPartyName = ''; }
        else if (empMatch) { selectedRef = encodePartyRef(empMatch.id, ''); customPartyName = ''; }
        else { selectedRef = '__other__'; customPartyName = record.partyName ?? ''; }
      }
    } else {
      selectedRef = encodePartyRef(preset.partyId ?? '', preset.contactId ?? '');
      customPartyName = '';
    }
    purpose = record?.purpose ?? ''; amount = record ? record.amountPaise / 100 : undefined;
    paymentModeId = record?.paymentModeId ?? (modes.length === 1 ? modes[0].value : ''); notes = record?.notes ?? ''; errors = {}; noteOpen = Boolean(notes); open = true;
  }

  async function save(event) {
    event.preventDefault(); const form = event.currentTarget;
    const isOther = selectedRef === '__other__';
    const { partyId, contactId } = isOther ? { partyId: '', contactId: '' } : decodePartyRef(selectedRef);
    const contact = contactId ? demo.contacts.find(c => c.id === contactId) : null;
    const person = partyId ? demo.employees.find(p => p.id === partyId) : null;
    const partyName = isOther ? customPartyName : (contact ? contactLabel(contact) : person ? personLabel(person) : '');
    const result = await demo.saveCashAdvance({ id, date, direction, partyId, contactId, partyName, purpose, amount, paymentModeId, notes });
    if (!result.ok) { errors = result.errors; await tick(); form.querySelector('[aria-invalid="true"], [role="alert"]')?.focus(); return; }
    open = false; onnotify(id ? 'Advance updated.' : 'Advance saved.'); await tick(); onsaved(result.record.id);
  }
</script>

<Modal busy={Boolean(demo.saving)} bind:open title={id ? 'Edit advance' : 'Record an advance'} description="Save the money given or received. F. contacts are listed first.">
  <form id={`${uid}-form`} class="report-form" onsubmit={save} novalidate>
    <Select label="What are you recording?" bind:value={direction} options={directions} required error={errors.direction} />
    <Input label="Amount (₹)" type="number" inputmode="decimal" min="0.01" step="0.01" bind:value={amount} required error={errors.amount} />
    <Select label={direction === 'out' ? 'Given to' : 'Received from'} bind:value={selectedRef} options={partyOptions} placeholder="Choose an F. contact or employee" required error={selectedRef !== '__other__' ? errors.partyName : ''} />
    {#if selectedRef === '__other__'}
      <Input label="Name" bind:value={customPartyName} maxlength={80} placeholder="Person or business name" required error={errors.partyName} />
    {/if}
    {#if !demo.contacts.some(c => c.active !== false)}
      <p class="report-hint"><a href={resolve('/admin?section=finance')}>Add F. contacts in Setup.</a></p>
    {/if}
    <Input label="What is it for?" bind:value={purpose} maxlength={120} placeholder="e.g. Trip costs or next feed purchase" required error={errors.purpose} />
    <Input label="Date given or received" type="date" lang="en-GB" bind:value={date} required error={errors.date} />
    <Select label="Payment mode" bind:value={paymentModeId} options={modes} placeholder="Choose a payment mode" required error={errors.paymentModeId} />
    {#if !modes.length}<p class="report-error" role="alert">No active payment mode. <a href={resolve('/admin?section=payments')}>Configure one in Farm setup.</a></p>{/if}
    <details bind:open={noteOpen}><summary>Note (optional)</summary><Textarea label="Advance note" bind:value={notes} maxlength={500} error={errors.notes} /></details>
    {#if errors.record}<p class="report-error" role="alert" tabindex="-1">{errors.record}</p>{/if}
    <p class="report-hint">{direction === 'out' ? 'Done for now. Later, record spending here or use this balance when paying a supplier.' : 'This records money received in advance, separately from sales.'}</p>
  </form>
  {#snippet footer()}<Button disabled={Boolean(demo.saving)} variant="outline" onclick={() => open = false}>Cancel</Button><Button loading={Boolean(demo.saving)} type="submit" form={`${uid}-form`} disabled={demo.canWrite === false || !modes.length}>Save advance</Button>{/snippet}
</Modal>
