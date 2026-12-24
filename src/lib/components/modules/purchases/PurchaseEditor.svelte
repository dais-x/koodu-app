<script>
  import { resolve } from '$app/paths';
  import { tick } from 'svelte';
  import Modal from '$lib/components/ui/Modal.svelte';
  import Input from '$lib/components/ui/Input.svelte';
  import Select from '$lib/components/ui/Select.svelte';
  import Checkbox from '$lib/components/ui/Checkbox.svelte';
  import Textarea from '$lib/components/ui/Textarea.svelte';
  import Button from '$lib/components/ui/Button.svelte';
  import Icon from '$lib/components/ui/Icon.svelte';
  import AdvanceFunding from '$lib/components/modules/report/AdvanceFunding.svelte';
  import { availableAdvances } from '$lib/utils/report.js';
  import { getFarmDemo } from '$lib/stores/context.js';
  import { localDateKey } from '$lib/utils/attendance.js';
  import { purchaseTypes, purchaseBalance } from '$lib/utils/purchases.js';
  import { contactOptions, normalizePartyKey } from '$lib/utils/people.js';
  import { toHundredths } from '$lib/utils/sales.js';
  import { formatPaise } from '$lib/utils/format.js';
  let { onnotify = () => {}, onsaved = () => {} } = $props();
  const demo = getFarmDemo(); const uid = $props.id();
  let open = $state(false); let editingId = $state(''); let date = $state(''); let repeating = $state(false);
  let kind = $state('feed'); let item = $state(''); let contactId = $state('');
  let contactName = $state(''); let contactDetails = $state(''); let contactGpayLast4 = $state(''); let amount = $state(undefined);
  let categoryId = $state(''); let recurring = $state(false); let reference = $state('');
  let amountPaid = $state(0); let paymentModeId = $state(''); let notes = $state('');
  let noteOpen = $state(false); let errors = $state({});
  let advanceId = $state(''); let advanceAmount = $state(undefined);
  let selectedAdvance = $derived(availableAdvances(demo).find(entry => entry.id === advanceId));
  let original = $derived(demo.purchases.find(record => record.id === editingId));
  let contacts = $derived(contactOptions(demo.contacts, original?.contactId));
  let categories = $derived(demo.masters.expenses.filter(category => category.active || category.id === original?.categoryId).map(category => ({ value: category.id, label: `${category.name}${category.active ? '' : ' (inactive)'}` })));
  let modes = $derived(demo.masters.payments.filter(mode => mode.active).map(mode => ({ value: mode.id, label: mode.name })));
  let totalPaise = $derived(toHundredths(amount));
  let paidPaise = $derived(original ? purchaseBalance(original, demo.vendorPayments).paidPaise : toHundredths(amountPaid ?? 0) ?? 0);

  function chooseAdvance(id) {
    const advance = demo.cashAdvances.find(entry => entry.id === id);
    if (!paymentModeId && demo.masters.payments.some(mode => mode.active && mode.id === advance?.paymentModeId)) paymentModeId = advance.paymentModeId;
  }
  export function show(id = '', copy = false, selectedAdvanceId = '') {
    const record = demo.purchases.find(entry => entry.id === id);
    if (id && !record) { onnotify('This entry is no longer available.', 'error'); return; }
    editingId = copy ? '' : record?.id ?? ''; repeating = copy; date = copy ? localDateKey() : record?.date ?? localDateKey();
    kind = record?.kind ?? 'feed'; item = record?.item ?? ''; contactId = record?.contactId ?? '';
    contactName = ''; contactDetails = ''; contactGpayLast4 = ''; amount = record ? record.amountPaise / 100 : undefined;
    categoryId = record?.categoryId ?? ''; recurring = record?.recurring ?? false; reference = record?.reference ?? '';
    amountPaid = 0; paymentModeId = ''; notes = record?.notes ?? ''; noteOpen = Boolean(notes); errors = {}; open = true;
    advanceId = selectedAdvanceId; advanceAmount = undefined;
    const advance = demo.cashAdvances.find(entry => entry.id === selectedAdvanceId && entry.direction === 'out');
    if (advance && !record) {
      const contact = advance.contactId
        ? demo.contacts.find(entry => entry.id === advance.contactId)
        : demo.contacts.find(entry => normalizePartyKey(entry.name) === normalizePartyKey(advance.partyName));
      contactId = contact?.id ?? 'new'; contactName = contact ? '' : advance.partyName; chooseAdvance(advance.id);
    }
  }

  async function save(event) {
    event.preventDefault(); const form = event.currentTarget;
    const result = await demo.savePurchase({ id: editingId || undefined, date, kind, item, contactId, contactName, contactDetails, contactGpayLast4, amount, categoryId, recurring, reference, amountPaid, paymentModeId, notes, advanceId, advanceAmount });
    if (!result.ok) { errors = result.errors; await tick(); form.querySelector('[aria-invalid="true"], [role="alert"]')?.focus(); return; }
    open = false; onnotify(`${result.record.code} ${editingId ? 'updated' : 'added'}.`);
    await tick(); onsaved(result.record.id);
  }
</script>

<Modal busy={Boolean(demo.saving)} bind:open title={editingId ? 'Edit purchase / expense' : 'New purchase / expense'} description="Log an item or one operational expense occurrence.">
  <form id={`${uid}-form`} class="purchase-form" onsubmit={save} novalidate>
    {#if repeating}<p class="purchase-hint">Review the date and period/reference for this new occurrence. Previous payments are not copied.</p>{/if}
    {#if selectedAdvance}<p class="purchase-hint">Using {selectedAdvance.partyName}’s advance: {formatPaise(selectedAdvance.availablePaise)} available. Enter the purchase and how much was paid.</p>{/if}
    <Input label="Entry date" type="date" lang="en-GB" bind:value={date} required error={errors.date} />
    <Select label="Entry type" bind:value={kind} options={purchaseTypes} required error={errors.kind} />
    <Input label="Item / expense description" bind:value={item} required maxlength={100} placeholder={kind === 'feed' ? 'e.g. Pig feed · Grower mix' : kind === 'operating' ? 'e.g. Farm shed rent' : 'e.g. Cleaning supplies'} error={errors.item} />
    <Select label="Vendor / F. contact" bind:value={contactId} options={contacts} required placeholder="Choose a contact" error={errors.contactId} />
    {#if contactId === 'new'}<Input label="Contact name" bind:value={contactName} required maxlength={80} placeholder="e.g. CP Feed" error={errors.contactName} /><Input label="GPay last 4 digits (optional)" bind:value={contactGpayLast4} maxlength={4} inputmode="numeric" placeholder="e.g. 4821" error={errors.contactGpayLast4} /><Input label="Phone / note (optional)" bind:value={contactDetails} maxlength={500} placeholder="Phone or note" error={errors.contactDetails} />{/if}
    <Input label="Total amount (₹)" type="number" inputmode="decimal" min="0.01" step="0.01" bind:value={amount} required placeholder="Enter the purchase or expense amount" error={errors.amount} />
    {#if kind === 'operating'}<Select label="Expense category" bind:value={categoryId} options={categories} required placeholder="Choose an expense category" error={errors.categoryId} />{#if !categories.length}<p class="purchase-error" role="alert">No active category. <a href={resolve('/admin?section=expenses')}>Configure expense categories in Admin.</a></p>{/if}<div><Checkbox label="This is a recurring expense" bind:checked={recurring} />{#if recurring}<p class="purchase-hint">Only this occurrence is recorded. Future charges and payments are not generated.</p>{/if}</div>{/if}
    <Input label={recurring && kind === 'operating' ? 'Period / reference (optional)' : 'Bill / reference (optional)'} bind:value={reference} maxlength={80} placeholder={recurring ? 'e.g. November rent' : 'Optional vendor reference'} error={errors.reference} />
    {#if !editingId}<div class="purchase-form-section"><h3>Payment at purchase</h3>
      <Input label="Amount paid (₹)" type="number" inputmode="decimal" min="0" step="0.01" bind:value={amountPaid} hint="Include any advance used. Leave at zero if nothing has been paid." error={errors.amountPaid} />
      <div class="quick-payment"><button type="button" class="purchase-text-button" disabled={!totalPaise} onclick={() => amountPaid = (totalPaise ?? 0) / 100}>Use full amount</button>{#if selectedAdvance}<button type="button" class="purchase-text-button" disabled={!totalPaise} onclick={() => amountPaid = Math.min(totalPaise ?? 0, selectedAdvance.availablePaise) / 100}>Use advance balance</button>{/if}</div>
      <AdvanceFunding amount={amountPaid} {date} bind:advanceId bind:advanceAmount {errors} onchoose={chooseAdvance} />
      {#if Number(amountPaid) > 0}<Select label="Payment mode" bind:value={paymentModeId} options={modes} required placeholder="Choose a payment mode" error={errors.paymentModeId} />{#if !modes.length}<p class="purchase-error" role="alert">No active payment mode. <a href={resolve('/admin?section=payments')}>Configure one in Admin.</a></p>{/if}{/if}
    </div>{:else}<p class="purchase-hint">Payments already recorded: {formatPaise(paidPaise)}. Record further payments from the entry details.</p>{/if}
    <div class="purchase-calculation" aria-live="polite"><div><span>Total amount</span><strong>{totalPaise === null ? '—' : formatPaise(totalPaise)}</strong></div><div><span>Amount paid</span><strong>{formatPaise(paidPaise)}</strong></div><div class="balance"><span>Outstanding payable</span><strong>{totalPaise === null ? '—' : formatPaise(totalPaise - paidPaise)}</strong></div></div>
    <details bind:open={noteOpen}><summary>Notes (optional)</summary><Textarea label="Entry notes" bind:value={notes} maxlength={500} error={errors.notes} /></details>
    {#if errors.record}<p class="purchase-error" role="alert" tabindex="-1">{errors.record}</p>{/if}
    <p class="purchase-hint">Simple procurement log. Record trip costs in Fleet to keep entries distinct.</p>
  </form>
  {#snippet footer()}<Button disabled={Boolean(demo.saving)} variant="outline" onclick={() => open = false}>Cancel</Button><Button loading={Boolean(demo.saving)} disabled={demo.canWrite === false} type="submit" form={`${uid}-form`}><Icon name="Check" size={15} />{editingId ? 'Save changes' : 'Save entry'}</Button>{/snippet}
</Modal>

<style>.quick-payment { display: flex; gap: 18px; flex-wrap: wrap; }</style>
