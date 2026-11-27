<script>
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
  import { formatPaise } from '$lib/utils/format.js';
  let { onnotify = () => {}, onsaved = () => {} } = $props();
  const demo = getFarmDemo(); const uid = $props.id();
  let open = $state(false); let purchaseId = $state(''); let date = $state('');
  let amount = $state(undefined); let paymentModeId = $state(''); let notes = $state('');
  let noteOpen = $state(false); let errors = $state({});
  let advanceId = $state(''); let advanceAmount = $state(undefined);
  let record = $derived(demo.purchases.find(item => item.id === purchaseId));
  let balance = $derived(record ? purchaseBalance(record, demo.vendorPayments) : null);
  let vendor = $derived(demo.vendors.find(item => item.id === record?.vendorId));
  let modes = $derived(demo.masters.payments.filter(mode => mode.active).map(mode => ({ value: mode.id, label: mode.name })));

  export function show(id) {
    const entry = demo.purchases.find(item => item.id === id);
    if (!entry) { onnotify('This entry is no longer available.', 'error'); return; }
    if (purchaseBalance(entry, demo.vendorPayments).duePaise <= 0) { onnotify('This entry is already paid in full.'); return; }
    purchaseId = id; const today = localDateKey(); date = today < entry.date ? entry.date : today;
    amount = undefined; paymentModeId = ''; notes = ''; noteOpen = false; errors = {}; open = true;
    advanceId = ''; advanceAmount = undefined;
  }

  async function save(event) {
    event.preventDefault(); const form = event.currentTarget;
    const result = await demo.recordVendorPayment({ purchaseId, date, amount, paymentModeId, notes, advanceId, advanceAmount });
    if (!result.ok) { errors = result.errors; await tick(); form.querySelector('[aria-invalid="true"], [role="alert"]')?.focus(); return; }
    open = false; onnotify(`${formatPaise(result.record.amountPaise)} vendor payment recorded.`);
    await tick(); onsaved(purchaseId);
  }
</script>

<Modal busy={Boolean(demo.saving)} bind:open title="Record vendor payment" description={record ? `${record.code} · ${vendor?.name ?? 'Vendor'}` : 'Vendor payment'}>
  <form id={`${uid}-form`} class="purchase-form" onsubmit={save} novalidate>
    <div class="purchase-calculation"><div class="balance"><span>Outstanding payable</span><strong>{formatPaise(balance?.duePaise ?? 0)}</strong></div></div>
    <Input label="Payment date" type="date" lang="en-GB" bind:value={date} min={record?.date} required error={errors.date} />
    <div><Input label="Amount paid (₹)" type="number" inputmode="decimal" min="0.01" step="0.01" bind:value={amount} required placeholder="Partial or full payment" error={errors.amount} /><button type="button" class="purchase-text-button" onclick={() => amount = (balance?.duePaise ?? 0) / 100}>Use full payable</button></div>
    <Select label="Payment mode" bind:value={paymentModeId} options={modes} required placeholder="Choose a payment mode" error={errors.paymentModeId} />
    <AdvanceFunding {amount} {date} bind:advanceId bind:advanceAmount {errors} />
    {#if !modes.length}<p class="purchase-error" role="alert">No active payment mode. <a href="/admin?section=payments">Configure one in Admin.</a></p>{/if}
    <details bind:open={noteOpen}><summary>Payment note (optional)</summary><Textarea label="Payment note" bind:value={notes} maxlength={250} error={errors.notes} /></details>
    {#if errors.record}<p class="purchase-error" role="alert" tabindex="-1">{errors.record}</p>{/if}
    <p class="purchase-hint">Record the amount already paid against this entry.</p>
  </form>
  {#snippet footer()}<Button disabled={Boolean(demo.saving)} variant="outline" onclick={() => open = false}>Cancel</Button><Button loading={Boolean(demo.saving)} type="submit" form={`${uid}-form`} disabled={demo.canWrite === false || !modes.length}><Icon name="Check" size={15} />Record payment</Button>{/snippet}
</Modal>
