<script>
  import { resolve } from '$app/paths';
  import { tick } from 'svelte';
  import Icon from '$lib/components/ui/Icon.svelte';
  import Input from '$lib/components/ui/Input.svelte';
  import Select from '$lib/components/ui/Select.svelte';
  import Textarea from '$lib/components/ui/Textarea.svelte';
  import Button from '$lib/components/ui/Button.svelte';
  import Modal from '$lib/components/ui/Modal.svelte';
  import { getFarmDemo } from '$lib/stores/context.js';
  import { localDateKey } from '$lib/utils/attendance.js';
  import { saleTotalPaise, toHundredths, saleBalance } from '$lib/utils/sales.js';
  import { formatPaise } from '$lib/utils/format.js';
  let { onnotify = () => {}, onsaved = () => {} } = $props();
  const demo = getFarmDemo();
  const uid = $props.id();
  let open = $state(false);
  let editingId = $state('');
  let date = $state('');
  let customerId = $state('');
  let customerName = $state('');
  let customerContact = $state('');
  let weightKg = $state(undefined);
  let pricePerKg = $state(undefined);
  let receivedOverride = $state(undefined);
  let paymentModeId = $state('');
  let notes = $state('');
  let noteOpen = $state(false);
  let errors = $state({});
  let existing = $derived(demo.sales.find(sale => sale.id === editingId));
  let customerOptions = $derived([...demo.customers.map(customer => ({ value: customer.id, label: customer.name })), { value: 'new', label: '+ New customer' }]);
  let paymentOptions = $derived(demo.masters.payments.filter(mode => mode.active).map(mode => ({ value: mode.id, label: mode.name })));
  let totalPaise = $derived(saleTotalPaise(weightKg, pricePerKg));
  let amountReceived = $derived(editingId ? 0 : receivedOverride ?? (totalPaise ?? 0) / 100);
  let receivedPaise = $derived(existing ? saleBalance(existing, demo.salePayments).receivedPaise : toHundredths(amountReceived ?? 0) ?? 0);
  let duePaise = $derived(totalPaise === null ? null : totalPaise - receivedPaise);

  function useFullBalance() {
    if (!totalPaise) return;
    receivedOverride = undefined;
    errors = { ...errors, amountReceived: '' };
  }

  export function show(id = '') {
    const sale = demo.sales.find(item => item.id === id);
    if (id && !sale) { onnotify('This sale is no longer available.', 'error'); return; }
    editingId = sale?.id ?? '';
    date = sale?.date ?? localDateKey();
    customerId = sale?.customerId ?? '';
    customerName = ''; customerContact = '';
    weightKg = sale?.weightKg;
    pricePerKg = sale ? sale.ratePaise / 100 : undefined;
    receivedOverride = undefined; paymentModeId = '';
    notes = sale?.notes ?? ''; noteOpen = Boolean(notes);
    errors = {}; open = true;
  }

  async function save(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const result = await demo.saveSale({ id: editingId || undefined, date, customerId, customerName, customerContact, weightKg, pricePerKg, amountReceived, paymentModeId, notes });
    if (!result.ok) { errors = result.errors; await tick(); form.querySelector('[aria-invalid="true"], [role="alert"]')?.focus(); return; }
    open = false;
    onnotify(`${result.record.code} ${editingId ? 'updated' : 'added'}.`);
    await tick();
    onsaved(result.record.id);
  }
</script>

<Modal busy={Boolean(demo.saving)} bind:open title={editingId ? 'Edit sale' : 'New pig sale'} description="Enter the total weight and price per kilogram.">
  <form id={`${uid}-form`} class="sales-form" onsubmit={save} novalidate>
    <Input label="Sale date" type="date" bind:value={date} required lang="en-GB" error={errors.date} />
    <Select label="Customer" bind:value={customerId} options={customerOptions} placeholder="Choose a customer" required error={errors.customerId} />
    {#if customerId === 'new'}<Input label="Customer name" bind:value={customerName} required maxlength={80} placeholder="e.g. Green Valley Meats" error={errors.customerName} /><Input label="Contact details (optional)" bind:value={customerContact} maxlength={80} placeholder="Phone or a short contact reference" error={errors.customerContact} />{/if}
    <div class="sales-form-pair"><Input label="Total weight (kg)" type="number" inputmode="decimal" min="0.01" step="0.01" bind:value={weightKg} placeholder="e.g. 112.50" required error={errors.weightKg} /><Input label="Price per kg (₹)" type="number" inputmode="decimal" min="0.01" step="0.01" bind:value={pricePerKg} placeholder="e.g. 240.00" required error={errors.pricePerKg} /></div>
    {#if !editingId}<div class="sales-form-section"><h3>Payment at sale</h3><div><Input label="Amount received (₹, optional)" type="number" inputmode="decimal" min="0" step="0.01" bind:value={() => amountReceived, value => receivedOverride = value ?? 0} error={errors.amountReceived} hint="Defaults to the full sale total. Change it for a partial payment, or enter zero if unpaid." /><button type="button" class="full-balance" disabled={!totalPaise} onclick={useFullBalance}>Use full balance</button>{#if !totalPaise}<p class="sales-hint">Enter the weight and price to use the full balance.</p>{/if}</div>{#if Number(amountReceived) > 0}<Select label="Payment mode" bind:value={paymentModeId} options={paymentOptions} placeholder="Choose a payment mode" required error={errors.paymentModeId} />{#if !paymentOptions.length}<p class="sales-form-error" role="alert">No active payment modes. <a href={resolve('/admin')}>Configure a mode in Farm setup.</a></p>{/if}<p class="sales-hint">This initial collection is recorded on the sale date.</p>{/if}</div>{:else}<p class="sales-hint">Recorded collections: <strong>{formatPaise(receivedPaise)}</strong>. Add further payments through Record collection in the sale details.</p>{/if}
    <div class="sales-calculation" aria-live="polite"><div><span>Sale total</span><strong>{totalPaise === null ? '—' : formatPaise(totalPaise)}</strong></div><div><span>Amount received</span><strong>{formatPaise(receivedPaise)}</strong></div><div class="balance"><span>Remaining balance</span><strong>{duePaise === null ? '—' : formatPaise(duePaise)}</strong></div></div>
    {#if errors.total || errors.record}<p class="sales-form-error" role="alert" tabindex="-1">{errors.total || errors.record}</p>{/if}
    <details bind:open={noteOpen}><summary>Sale note (optional)</summary><Textarea label="Sale note" bind:value={notes} maxlength={500} placeholder="A brief note about this sale…" error={errors.notes} /></details>
  </form>
  {#snippet footer()}<Button disabled={Boolean(demo.saving)} variant="outline" onclick={() => open = false}>Cancel</Button><Button loading={Boolean(demo.saving)} disabled={demo.canWrite === false} type="submit" form={`${uid}-form`}><Icon name="Check" size={15} />{editingId ? 'Save changes' : 'Save sale'}</Button>{/snippet}
</Modal>

<style>
  .full-balance { border: 0; background: transparent; padding: 8px 0; color: var(--forest); font-size: var(--phone-label, 12px); text-decoration: underline; }
  .full-balance:disabled { color: var(--muted); opacity: .6; }
</style>
