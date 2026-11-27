<script>
  import { tick } from 'svelte';
  import Icon from '$lib/components/ui/Icon.svelte';
  import Input from '$lib/components/ui/Input.svelte';
  import Select from '$lib/components/ui/Select.svelte';
  import Textarea from '$lib/components/ui/Textarea.svelte';
  import Button from '$lib/components/ui/Button.svelte';
  import Modal from '$lib/components/ui/Modal.svelte';
  import { getFarmDemo } from '$lib/stores/context.js';
  import { localDateKey } from '$lib/utils/attendance.js';
  import { saleBalance } from '$lib/utils/sales.js';
  import { formatPaise } from '$lib/utils/format.js';
  let { onnotify = () => {}, onsaved = () => {} } = $props();
  const demo = getFarmDemo();
  const uid = $props.id();
  let open = $state(false);
  let saleId = $state('');
  let date = $state('');
  let amount = $state(undefined);
  let paymentModeId = $state('');
  let notes = $state('');
  let noteOpen = $state(false);
  let errors = $state({});
  let sale = $derived(demo.sales.find(item => item.id === saleId));
  let balance = $derived(sale ? saleBalance(sale, demo.salePayments) : null);
  let customer = $derived(demo.customers.find(item => item.id === sale?.customerId));
  let options = $derived(demo.masters.payments.filter(mode => mode.active).map(mode => ({ value: mode.id, label: mode.name })));

  export function show(id) {
    const record = demo.sales.find(item => item.id === id);
    if (!record) { onnotify('This sale is no longer available.', 'error'); return; }
    if (saleBalance(record, demo.salePayments).duePaise <= 0) { onnotify('This sale is already paid in full.'); return; }
    saleId = id;
    const today = localDateKey(); date = today < record.date ? record.date : today;
    amount = undefined; paymentModeId = ''; notes = ''; noteOpen = false; errors = {}; open = true;
  }

  async function save(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const result = await demo.recordSalePayment({ saleId, date, amount, paymentModeId, notes });
    if (!result.ok) { errors = result.errors; await tick(); form.querySelector('[aria-invalid="true"], [role="alert"]')?.focus(); return; }
    open = false;
    onnotify(`${formatPaise(result.record.amountPaise)} collection recorded.`);
    await tick(); onsaved(saleId);
  }
</script>

<Modal busy={Boolean(demo.saving)} bind:open title="Record collection" description={sale ? `${sale.code} · ${customer?.name ?? 'Customer'}` : 'Record a customer collection.'}>
  <form id={`${uid}-form`} class="sales-form" onsubmit={save} novalidate>
    <div class="collection-balance"><span>Outstanding balance</span><strong>{formatPaise(balance?.duePaise ?? 0)}</strong></div>
    <Input label="Collection date" type="date" bind:value={date} min={sale?.date} lang="en-GB" required error={errors.date} />
    <div><Input label="Amount received (₹)" type="number" inputmode="decimal" min="0.01" step="0.01" bind:value={amount} required placeholder="Enter a partial or full payment" error={errors.amount} /><button type="button" class="full-balance" onclick={() => amount = (balance?.duePaise ?? 0) / 100}>Use full balance</button></div>
    <Select label="Payment mode" bind:value={paymentModeId} {options} placeholder="Choose a payment mode" required error={errors.paymentModeId} />
    {#if !options.length}<p class="sales-form-error" role="alert">No active payment modes. <a href="/admin">Configure a mode in Admin & settings.</a></p>{/if}
    {#if errors.record}<p class="sales-form-error" role="alert" tabindex="-1">{errors.record}</p>{/if}
    <details bind:open={noteOpen}><summary>Collection note (optional)</summary><Textarea label="Collection note" bind:value={notes} maxlength={250} placeholder="A short reference for this collection…" error={errors.notes} /></details>
    <p class="sales-hint">Record only the amount received.</p>
  </form>
  {#snippet footer()}<Button disabled={Boolean(demo.saving)} variant="outline" onclick={() => open = false}>Cancel</Button><Button loading={Boolean(demo.saving)} type="submit" form={`${uid}-form`} disabled={demo.canWrite === false || !options.length}><Icon name="Check" size={15} />Record collection</Button>{/snippet}
</Modal>

<style>
  .collection-balance { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 14px; border: 1px solid var(--border); border-radius: 7px; background: var(--muted-surface); font-size: var(--phone-label, 12px); }
  .collection-balance strong { font-size: 17px; color: var(--forest); font-variant-numeric: tabular-nums; }
  .full-balance { border: 0; background: transparent; padding: 8px 0; color: var(--forest); font-size: var(--phone-label, 12px); text-decoration: underline; }
</style>
