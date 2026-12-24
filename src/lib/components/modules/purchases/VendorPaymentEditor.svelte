<script>
  import { resolve } from '$app/paths';
  import { tick } from 'svelte';
  import Modal from '$lib/components/ui/Modal.svelte';
  import Input from '$lib/components/ui/Input.svelte';
  import Select from '$lib/components/ui/Select.svelte';
  import Textarea from '$lib/components/ui/Textarea.svelte';
  import Button from '$lib/components/ui/Button.svelte';
  import Icon from '$lib/components/ui/Icon.svelte';
  import AdvanceFunding from '$lib/components/modules/report/AdvanceFunding.svelte';
  import { getFarmDemo } from '$lib/stores/context.js';
  import { localDateKey } from '$lib/utils/attendance.js';
  import { purchaseBalance } from '$lib/utils/purchases.js';
  import { contactLabel } from '$lib/utils/people.js';
  import { formatPaise } from '$lib/utils/format.js';
  let { onnotify = () => {}, onsaved = () => {} } = $props();
  const demo = getFarmDemo(); const uid = $props.id();
  let open = $state(false); let purchaseId = $state(''); let editingId = $state(''); let date = $state('');
  let amount = $state(undefined); let paymentModeId = $state(''); let notes = $state('');
  let noteOpen = $state(false); let errors = $state({});
  let advanceId = $state(''); let advanceAmount = $state(undefined);
  let existing = $derived(editingId ? demo.vendorPayments.find(payment => payment.id === editingId) : null);
  let record = $derived(demo.purchases.find(item => item.id === purchaseId));
  let balance = $derived(record ? purchaseBalance(record, demo.vendorPayments.filter(payment => payment.id !== editingId)) : null);
  let vendor = $derived(demo.contacts.find(item => item.id === record?.contactId));
  let modes = $derived(demo.masters.payments.filter(mode => mode.active || mode.id === existing?.paymentModeId).map(mode => ({ value: mode.id, label: `${mode.name}${mode.active ? '' : ' (inactive)'}` })));
  let linkedFunded = $derived(editingId ? demo.advanceMatches.filter(match => match.transactionId === `purchases:${editingId}`).reduce((sum, match) => sum + match.amountPaise, 0) : 0);

  export function show(id, paymentId = '') {
    const entry = demo.purchases.find(item => item.id === id);
    if (!entry) { onnotify('This entry is no longer available.', 'error'); return; }
    const payment = paymentId ? demo.vendorPayments.find(item => item.id === paymentId && item.purchaseId === id) : null;
    if (paymentId && !payment) { onnotify('This vendor payment is no longer available.', 'error'); return; }
    if (!payment && purchaseBalance(entry, demo.vendorPayments).duePaise <= 0) { onnotify('This entry is already paid in full.'); return; }
    purchaseId = id; editingId = payment?.id ?? '';
    const today = localDateKey(); date = payment?.date ?? (today < entry.date ? entry.date : today);
    amount = payment ? payment.amountPaise / 100 : undefined; paymentModeId = payment?.paymentModeId ?? '';
    notes = payment?.notes ?? ''; noteOpen = Boolean(notes); errors = {}; open = true;
    advanceId = ''; advanceAmount = undefined;
  }

  async function save(event) {
    event.preventDefault(); const form = event.currentTarget;
    const draft = { id: editingId || undefined, purchaseId, date, amount, paymentModeId, notes };
    if (!editingId) { draft.advanceId = advanceId; draft.advanceAmount = advanceAmount; }
    const result = await demo.recordVendorPayment(draft);
    if (!result.ok) { errors = result.errors; await tick(); form.querySelector('[aria-invalid="true"], [role="alert"]')?.focus(); return; }
    open = false; onnotify(`${formatPaise(result.record.amountPaise)} vendor payment ${editingId ? 'updated' : 'recorded'}.`);
    await tick(); onsaved(purchaseId);
  }
</script>

<Modal busy={Boolean(demo.saving)} bind:open title={editingId ? 'Edit vendor payment' : 'Record vendor payment'} description={record ? `${record.code} · ${vendor ? contactLabel(vendor) : 'F. contact'}` : 'Bill payment'}>
  <form id={`${uid}-form`} class="purchase-form" onsubmit={save} novalidate>
    <div class="purchase-calculation"><div class="balance"><span>{editingId ? 'Payable before this payment' : 'Outstanding payable'}</span><strong>{formatPaise(balance?.duePaise ?? 0)}</strong></div></div>
    <Input label="Payment date" type="date" lang="en-GB" bind:value={date} min={record?.date} required error={errors.date} />
    <div><Input label="Amount paid (₹)" type="number" inputmode="decimal" min="0.01" step="0.01" bind:value={amount} required placeholder="Partial or full payment" error={errors.amount} /><button type="button" class="purchase-text-button" onclick={() => amount = (balance?.duePaise ?? 0) / 100}>Use full payable</button></div>
    <Select label="Payment mode" bind:value={paymentModeId} options={modes} required placeholder="Choose a payment mode" error={errors.paymentModeId} />
    {#if !editingId}<AdvanceFunding {amount} {date} bind:advanceId bind:advanceAmount {errors} />{:else if linkedFunded > 0}<p class="purchase-hint">{formatPaise(linkedFunded)} of this payment is linked to an advance. Keep the date on or after the advance and the amount at least that high; adjust links from the advance details.</p>{/if}
    {#if !modes.length}<p class="purchase-error" role="alert">No active payment mode. <a href={resolve('/admin?section=payments')}>Configure one in Admin.</a></p>{/if}
    <details bind:open={noteOpen}><summary>Payment note (optional)</summary><Textarea label="Payment note" bind:value={notes} maxlength={250} error={errors.notes} /></details>
    {#if errors.record}<p class="purchase-error" role="alert" tabindex="-1">{errors.record}</p>{/if}
    <p class="purchase-hint">Record the amount already paid against this entry.</p>
  </form>
  {#snippet footer()}<Button disabled={Boolean(demo.saving)} variant="outline" onclick={() => open = false}>Cancel</Button><Button loading={Boolean(demo.saving)} type="submit" form={`${uid}-form`} disabled={demo.canWrite === false || !modes.length}><Icon name="Check" size={15} />{editingId ? 'Save changes' : 'Record payment'}</Button>{/snippet}
</Modal>
