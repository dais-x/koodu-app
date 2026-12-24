<script>
  import { tick } from 'svelte';
  import Modal from '$lib/components/ui/Modal.svelte';
  import Button from '$lib/components/ui/Button.svelte';
  import Icon from '$lib/components/ui/Icon.svelte';
  import Input from '$lib/components/ui/Input.svelte';
  import EmptyState from '$lib/components/ui/EmptyState.svelte';
  import PaymentStatus from './PaymentStatus.svelte';
  import { getFarmDemo } from '$lib/stores/context.js';
  import { saleBalance, netWeightKg } from '$lib/utils/sales.js';
  import { contactLabel } from '$lib/utils/people.js';
  import { formatPaise, formatDate, formatWeight } from '$lib/utils/format.js';
  let { onedit = () => {}, oncollect = () => {}, oneditpayment = () => {}, onnotify = () => {} } = $props();
  const demo = getFarmDemo();
  const uid = $props.id();
  let open = $state(false);
  let saleId = $state('');
  let confirmOpen = $state(false);
  let pendingPaymentId = $state('');
  let removeError = $state('');
  let customerOpen = $state(false);
  let customerName = $state('');
  let customerContact = $state('');
  let customerGpayLast4 = $state('');
  let customerErrors = $state({});
  let sale = $derived(demo.sales.find(item => item.id === saleId));
  let customer = $derived(demo.contacts.find(item => item.id === sale?.contactId));
  let balance = $derived(sale ? saleBalance(sale, demo.salePayments) : null);
  let payments = $derived(demo.salePayments.filter(payment => payment.saleId === saleId).sort((a, b) => a.date.localeCompare(b.date)));
  let pendingPayment = $derived(demo.salePayments.find(payment => payment.id === pendingPaymentId));
  const modeName = id => demo.masters.payments.find(mode => mode.id === id)?.name ?? 'Unknown mode';

  let completed = $state(false);
  let completionMessage = '';
  function done() { open = false; if (completed) { completed = false; onnotify(completionMessage || 'Entry recorded successfully.'); completionMessage = ''; } }
  export function show(id, saved = false, message = '') { saleId = id; completed = saved; completionMessage = message; open = true; }
  async function edit() { const id = saleId; open = false; await tick(); onedit(id); }
  async function collect() { const id = saleId; open = false; await tick(); oncollect(id); }
  async function editPayment(id) { const currentSale = saleId; open = false; await tick(); oneditpayment(currentSale, id); }
  function openCustomer() { if (!customer) return; customerName = customer.name; customerContact = customer.details ?? ''; customerGpayLast4 = customer.gpayLast4 ?? ''; customerErrors = {}; customerOpen = true; }
  async function saveCustomer(event) {
    event.preventDefault();
    if (!customer) return;
    const result = await demo.saveContact({ id: customer.id, name: customerName, details: customerContact, gpayLast4: customerGpayLast4, active: customer.active !== false });
    if (!result.ok) { customerErrors = result.errors; return; }
    customerOpen = false; onnotify('F. contact updated.');
  }
  async function requestRemove(id) { removeError = ''; pendingPaymentId = id; open = false; await tick(); confirmOpen = true; }
  function restoreDetails() { pendingPaymentId = ''; if (sale) open = true; }
  async function removeCollection() {
    const removed = await demo.removeSalePayment(pendingPaymentId);
    if (removed?.ok === false) { removeError = removed.error; return; }
    confirmOpen = false;
    onnotify(removed ? 'Collection removed. Balance and status updated.' : 'This collection is no longer available.', removed ? 'success' : 'error');
  }
</script>

<Modal busy={Boolean(demo.saving)} bind:open title={sale ? `${sale.code} · Sale details` : 'Sale details'} description={customer ? contactLabel(customer) : 'F. contact sale record'}>
  {#if sale && balance}
    <div class="detail-status"><PaymentStatus status={balance.status} pigIcon /><span>{formatDate(sale.date)}</span></div>
    {#if customer}<p class="customer-contact">{#if customer.gpayLast4}GPay ••••{customer.gpayLast4} · {/if}{customer.details || 'No contact details'} · <button class="customer-edit-link" onclick={openCustomer}>Edit contact</button></p>{/if}
    {#if sale.pigCount > 0 || (sale.weightKg > 0)}
      <dl class="weight-details">
        {#if sale.pigCount}<div><dt>No. of pigs</dt><dd>{sale.pigCount}</dd></div>{/if}
        <div><dt>Total weight</dt><dd>{formatWeight(sale.weightKg)}</dd></div>
        {#if sale.discountKg > 0}<div><dt>Discount kg</dt><dd>−{formatWeight(sale.discountKg)}</dd></div><div><dt>Net weight</dt><dd>{formatWeight(netWeightKg(sale.weightKg, sale.discountKg) ?? sale.weightKg)}</dd></div>{/if}
        <div><dt>Price per kg</dt><dd>{formatPaise(sale.ratePaise)}</dd></div>
      </dl>
      {#if sale.pigWeightsKg?.length}
        <details class="pig-breakdown"><summary>Individual pig weights ({sale.pigWeightsKg.length})</summary><ul>{#each sale.pigWeightsKg as weight, index (index)}<li><span>Pig {index + 1}</span><strong>{formatWeight(weight)}</strong></li>{/each}</ul></details>
      {/if}
    {/if}
    {#if sale.pigletCount > 0}
      <dl class="weight-details">
        <div><dt>Piglets</dt><dd>{sale.pigletCount}</dd></div>
        <div><dt>Weight</dt><dd>{formatWeight(sale.pigletWeightKg)}</dd></div>
        {#if sale.pigletDiscountKg > 0}<div><dt>Discount kg</dt><dd>−{formatWeight(sale.pigletDiscountKg)}</dd></div>{/if}
        <div><dt>Rate / kg</dt><dd>{formatPaise(sale.pigletRatePaise)}</dd></div>
      </dl>
      {#if sale.pigletWeightsKg?.length}
        <details class="pig-breakdown"><summary>Individual piglet weights ({sale.pigletWeightsKg.length})</summary><ul>{#each sale.pigletWeightsKg as weight, index (index)}<li><span>Piglet {index + 1}</span><strong>{formatWeight(weight)}</strong></li>{/each}</ul></details>
      {/if}
    {/if}
    {#if sale.damagedCount > 0}
      <dl class="weight-details">
        <div><dt>Damaged pigs</dt><dd>{sale.damagedCount}</dd></div>
        <div><dt>Weight</dt><dd>{formatWeight(sale.damagedWeightKg)}</dd></div>
        {#if sale.damagedDiscountKg > 0}<div><dt>Discount kg</dt><dd>−{formatWeight(sale.damagedDiscountKg)}</dd></div>{/if}
        <div><dt>Rate / kg</dt><dd>{formatPaise(sale.damagedRatePaise)}</dd></div>
      </dl>
      {#if sale.damagedWeightsKg?.length}
        <details class="pig-breakdown"><summary>Individual damaged pig weights ({sale.damagedWeightsKg.length})</summary><ul>{#each sale.damagedWeightsKg as weight, index (index)}<li><span>Damaged {index + 1}</span><strong>{formatWeight(weight)}</strong></li>{/each}</ul></details>
      {/if}
    {/if}
    <div class="sales-calculation"><div><span>Sale total</span><strong>{formatPaise(sale.totalPaise)}</strong></div><div><span>Amount received</span><strong>{formatPaise(balance.receivedPaise)}</strong></div><div class="balance"><span>Outstanding balance</span><strong>{formatPaise(balance.duePaise)}</strong></div></div>
    {#if sale.notes}<div class="sale-note"><h3>Sale note</h3><p>{sale.notes}</p></div>{/if}
    <section class="collections" aria-labelledby="sale-collections-heading"><h3 id="sale-collections-heading">Collections <span>({payments.length})</span></h3>
      {#if payments.length}<ul>{#each payments as payment (payment.id)}<li><div><strong>{formatDate(payment.date)}</strong><span>{modeName(payment.paymentModeId)}</span></div><strong class="sales-money">{formatPaise(payment.amountPaise)}</strong><div class="payment-actions"><button class="icon-button edit-collection" disabled={demo.canWrite === false} aria-label={`Edit collection of ${formatPaise(payment.amountPaise)} on ${formatDate(payment.date)}`} onclick={() => editPayment(payment.id)}><Icon name="Pencil" size={14} /></button><button class="icon-button remove-collection" disabled={demo.canWrite === false} aria-label={`Remove collection of ${formatPaise(payment.amountPaise)} on ${formatDate(payment.date)}`} onclick={() => requestRemove(payment.id)}><Icon name="X" size={14} /></button></div>{#if payment.notes}<p>{payment.notes}</p>{/if}</li>{/each}</ul>{:else}<EmptyState title="Payment pending" description="No collections have been recorded for this sale." />{/if}
    </section>
    <p class="sales-hint">Only recorded collections count as received. Outstanding amounts remain due.</p>
  {:else}<p class="sales-hint">This sale is no longer available.</p>{/if}
  {#snippet footer()}{#if sale}<Button variant="outline" onclick={edit}>Edit entry</Button>{#if !completed && balance?.duePaise > 0}<Button variant="outline" onclick={collect}>Record collection</Button>{/if}{/if}<Button disabled={Boolean(demo.saving)} onclick={done}>Done</Button>{/snippet}
</Modal>

<Modal busy={Boolean(demo.saving)} bind:open={confirmOpen} onclose={restoreDetails} title="Remove this collection?" description={pendingPayment ? `${formatPaise(pendingPayment.amountPaise)} · ${formatDate(pendingPayment.date)} · ${modeName(pendingPayment.paymentModeId)}` : 'Confirm collection removal'}>
  <p class="sales-hint">This removes the collection record and recalculates the sale’s balance and payment status.</p>
  {#if removeError}<p class="request-error" role="alert">{removeError}</p>{/if}
  {#snippet footer()}<Button disabled={Boolean(demo.saving)} variant="outline" onclick={() => confirmOpen = false}>Keep collection</Button><Button loading={Boolean(demo.saving)} disabled={demo.canWrite === false} variant="danger" onclick={removeCollection}>Remove collection</Button>{/snippet}
</Modal>

<Modal busy={Boolean(demo.saving)} bind:open={customerOpen} title="Edit F. contact" description={customer ? contactLabel(customer) : 'F. contact details'}>
  <form id={`${uid}-customer-form`} class="sales-form" onsubmit={saveCustomer} novalidate>
    <Input label="Contact name" bind:value={customerName} required maxlength={80} error={customerErrors.name} />
    <Input label="GPay last 4 digits (optional)" bind:value={customerGpayLast4} maxlength={4} inputmode="numeric" placeholder="e.g. 4821" error={customerErrors.gpayLast4} />
    <Input label="Phone / details (optional)" bind:value={customerContact} maxlength={500} placeholder="Phone or a short contact reference" error={customerErrors.details} />
    {#if customerErrors.record}<p class="sales-form-error" role="alert" tabindex="-1">{customerErrors.record}</p>{/if}
  </form>
  {#snippet footer()}<Button disabled={Boolean(demo.saving)} variant="outline" onclick={() => customerOpen = false}>Cancel</Button><Button loading={Boolean(demo.saving)} disabled={demo.canWrite === false} type="submit" form={`${uid}-customer-form`}><Icon name="Check" size={15} />Save contact</Button>{/snippet}
</Modal>

<style>
  .detail-status { display: flex; align-items: center; justify-content: space-between; gap: 16px; margin-bottom: 12px; }
  .detail-status > span { font-size: var(--phone-label, 12px); color: var(--muted); }
  .customer-contact { color: var(--muted); font-size: var(--phone-label, 12px); margin-bottom: 18px; overflow-wrap: anywhere; }
  .customer-edit-link { padding: 0; border: 0; background: transparent; color: var(--forest); font-size: var(--phone-caption, 11px); text-decoration: underline; cursor: pointer; }
  .weight-details { display: flex; flex-wrap: wrap; gap: 14px 32px; margin: 0 0 18px; font-size: var(--phone-label, 12px); }
  .weight-details dt { color: var(--muted); }
  .weight-details dd { margin: 4px 0 0; font-weight: 500; font-variant-numeric: tabular-nums; }
  .pig-breakdown { margin: -4px 0 18px; border: 1px solid var(--border); border-radius: 7px; padding: 0 14px; background: var(--muted-surface); }
  .pig-breakdown summary { cursor: pointer; min-height: 44px; display: list-item; padding: 12px 0; font-size: var(--phone-label, 12px); color: var(--muted); }
  .pig-breakdown ul { list-style: none; margin: 0 0 10px; padding: 0; display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 6px 18px; border-top: 1px solid var(--border); padding-top: 10px; }
  .pig-breakdown li { display: flex; justify-content: space-between; align-items: center; padding: 4px 0; border-bottom: 0; font-size: var(--phone-label, 12px); }
  .pig-breakdown li span { color: var(--muted); }
  .pig-breakdown li strong { font-weight: 500; font-variant-numeric: tabular-nums; }
  .sale-note { margin-top: 18px; }
  .sale-note h3 { font-size: var(--phone-label, 12px); }
  .sale-note p { white-space: pre-wrap; overflow-wrap: anywhere; margin-top: 6px; color: var(--muted); font-size: var(--phone-label, 12px); }
  .collections { margin-top: 22px; border-top: 1px solid var(--border); padding-top: 18px; }
  .collections h3 { font-size: var(--phone-body, 13px); }
  .collections h3 span { color: var(--muted); font-weight: 400; }
  ul { list-style: none; padding: 0; margin: 8px 0 16px; }
  li { display: grid; grid-template-columns: minmax(0, 1fr) auto 88px; align-items: center; gap: 6px 10px; padding: 12px 0; border-bottom: 1px solid var(--border); font-size: var(--phone-label, 12px); }
  .payment-actions { display: flex; align-items: center; justify-content: flex-end; gap: 2px; }
  li:last-child { border-bottom: 0; }
  li > div strong { display: block; font-weight: 500; }
  li > div span { display: block; font-size: var(--phone-caption, 11px); color: var(--muted); margin-top: 3px; }
  li > p { grid-column: 1 / -1; font-size: var(--phone-caption, 11px); color: var(--muted); white-space: pre-wrap; overflow-wrap: anywhere; }
  .remove-collection, .edit-collection { border: 0; box-shadow: none; color: var(--muted); }
  .edit-collection:hover { color: var(--forest); background: var(--sage); }
  .remove-collection:hover { color: var(--danger); background: var(--danger-surface); }
</style>
