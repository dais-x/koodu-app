<script>
  import { tick } from 'svelte';
  import Modal from '$lib/components/ui/Modal.svelte';
  import Button from '$lib/components/ui/Button.svelte';
  import Icon from '$lib/components/ui/Icon.svelte';
  import Badge from '$lib/components/ui/Badge.svelte';
  import EmptyState from '$lib/components/ui/EmptyState.svelte';
  import PaymentStatus from '$lib/components/modules/sales/PaymentStatus.svelte';
  import { getFarmDemo } from '$lib/stores/context.js';
  import { purchaseBalance, purchaseTypeName } from '$lib/utils/purchases.js';
  import { assessAdvanceMatches } from '$lib/utils/report.js';
  import { formatDate, formatPaise } from '$lib/utils/format.js';
  let { onedit = () => {}, onpay = () => {}, onrepeat = () => {}, onnotify = () => {} } = $props();
  const demo = getFarmDemo();
  let removeError = $state('');
  let open = $state(false); let confirmOpen = $state(false); let purchaseId = $state(''); let pendingId = $state('');
  let record = $derived(demo.purchases.find(item => item.id === purchaseId));
  let vendor = $derived(demo.vendors.find(item => item.id === record?.vendorId));
  let balance = $derived(record ? purchaseBalance(record, demo.vendorPayments) : null);
  let payments = $derived(demo.vendorPayments.filter(payment => payment.purchaseId === purchaseId).sort((a, b) => b.date.localeCompare(a.date)));
  let pending = $derived(demo.vendorPayments.find(payment => payment.id === pendingId));
  let funding = $derived(assessAdvanceMatches(demo).usedExpense);
  const modeName = id => demo.masters.payments.find(mode => mode.id === id)?.name ?? 'Unknown mode';
  const categoryName = id => demo.masters.expenses.find(category => category.id === id)?.name ?? 'Unknown category';
  let completed = $state(false);
  let completionMessage = '';
  function done() { open = false; if (completed) { completed = false; onnotify(completionMessage || 'Entry recorded successfully.'); completionMessage = ''; } }
  export function show(id, saved = false, message = '') { purchaseId = id; completed = saved; completionMessage = message; open = true; }
  async function edit() { const id = purchaseId; open = false; await tick(); onedit(id); }
  async function pay() { const id = purchaseId; open = false; await tick(); onpay(id); }
  async function repeat() { const id = purchaseId; open = false; await tick(); onrepeat(id); }
  async function requestRemove(id) { removeError = ''; pendingId = id; open = false; await tick(); confirmOpen = true; }
  function restore() { pendingId = ''; if (record) open = true; }
  async function removePayment() { const removed = await demo.removeVendorPayment(pendingId); if (removed?.ok === false) { removeError = removed.error; return; } confirmOpen = false; onnotify(removed ? 'Payment removed. Vendor payable updated.' : 'This payment is no longer available.', removed ? 'success' : 'error'); }
</script>

<Modal busy={Boolean(demo.saving)} bind:open title={record ? `${record.code} · Entry details` : 'Purchase details'} description={vendor?.name ?? 'Vendor / payee'}>
  {#if record && balance}
    <div class="detail-status"><PaymentStatus status={balance.status} pigIcon /><span>{formatDate(record.date)}</span></div>
    <h3 class="item-name">{record.item}</h3><p class="purchase-hint">{purchaseTypeName(record.kind)}{#if record.kind === 'operating'} · {categoryName(record.categoryId)}{/if}</p>
    {#if vendor?.contact}<p class="purchase-hint contact">{vendor.contact}</p>{/if}
    {#if record.recurring}<div class="recurring"><Badge>Recurring expense</Badge><p class="purchase-hint">This record covers one occurrence. No future charges are generated.</p><button class="purchase-text-button" onclick={repeat}>Log another occurrence</button></div>{/if}
    {#if record.reference}<p class="reference purchase-hint">Reference: {record.reference}</p>{/if}
    <div class="purchase-calculation"><div><span>Total amount</span><strong>{formatPaise(record.amountPaise)}</strong></div><div><span>Amount paid</span><strong>{formatPaise(balance.paidPaise)}</strong></div><div class="balance"><span>Outstanding payable</span><strong>{formatPaise(balance.duePaise)}</strong></div></div>
    {#if record.notes}<section class="detail-section"><h3>Entry notes</h3><p class="entry-notes">{record.notes}</p></section>{/if}
    <section class="detail-section"><h3>Vendor payments ({payments.length})</h3>{#if payments.length}<ul>{#each payments as payment (payment.id)}{@const funded = funding.get(`purchases:${payment.id}`) ?? 0}<li><div><strong>{formatDate(payment.date)}</strong><span>{funded === payment.amountPaise ? 'Advance balance' : modeName(payment.paymentModeId)}</span></div><strong class="purchase-money">{formatPaise(payment.amountPaise)}</strong><button class="icon-button remove-payment" aria-label={`Remove payment of ${formatPaise(payment.amountPaise)} on ${formatDate(payment.date)}`} onclick={() => requestRemove(payment.id)}><Icon name="X" size={14} /></button>{#if funded > 0}<p>{formatPaise(funded)} from advance{#if funded < payment.amountPaise}{' · '}{formatPaise(payment.amountPaise - funded)} as a new payment{/if}</p>{/if}{#if payment.notes}<p>{payment.notes}</p>{/if}</li>{/each}</ul>{:else}<EmptyState title="Payment pending" description="No vendor payments are recorded for this entry." />{/if}</section>
  {:else}<p class="purchase-hint">This entry is no longer available.</p>{/if}
  {#snippet footer()}{#if record}<Button variant="outline" onclick={edit}>Edit entry</Button>{#if !completed && balance?.duePaise > 0}<Button variant="outline" onclick={pay}>Record payment</Button>{/if}{/if}<Button disabled={Boolean(demo.saving)} onclick={done}>Done</Button>{/snippet}
</Modal>

<Modal busy={Boolean(demo.saving)} bind:open={confirmOpen} onclose={restore} title="Remove this vendor payment?" description={pending ? `${formatPaise(pending.amountPaise)} · ${formatDate(pending.date)}` : 'Confirm removal'}>
  <p class="purchase-hint">This removes the payment record and recalculates the outstanding payable. Any advance used by this payment becomes available again.</p>
  {#if removeError}<p class="request-error" role="alert">{removeError}</p>{/if}
  {#snippet footer()}<Button disabled={Boolean(demo.saving)} variant="outline" onclick={() => confirmOpen = false}>Keep payment</Button><Button loading={Boolean(demo.saving)} disabled={demo.canWrite === false} variant="danger" onclick={removePayment}>Remove payment</Button>{/snippet}
</Modal>

<style>
  .detail-status { display: flex; justify-content: space-between; align-items: center; gap: 14px; margin-bottom: 16px; }
  .detail-status > span { color: var(--muted); font-size: var(--phone-label, 12px); }
  .item-name { font-size: 14px; margin-bottom: 5px; overflow-wrap: anywhere; }
  .contact { margin: 8px 0 18px; }
  .recurring { margin: 16px 0; }
  .recurring p { margin-top: 8px; }
  .reference { margin-bottom: 16px; }
  .detail-section { border-top: 1px solid var(--border); padding-top: 18px; margin-top: 20px; }
  .detail-section h3 { font-size: var(--phone-body, 13px); margin-bottom: 12px; }
  .entry-notes { color: var(--muted); font-size: var(--phone-label, 12px); line-height: 1.8; overflow-wrap: anywhere; white-space: pre-wrap; }
  ul { list-style: none; padding: 0; margin: 0; }
  li { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) 44px; align-items: center; gap: 6px 10px; padding: 12px 0; border-bottom: 1px solid var(--border); font-size: var(--phone-label, 12px); }
  li:last-child { border: 0; }
  li > div strong, li > div span { display: block; }
  li > div strong { font-weight: 500; }
  li > div span { color: var(--muted); font-size: var(--phone-caption, 11px); margin-top: 3px; }
  li > p { grid-column: 1 / -1; color: var(--muted); font-size: var(--phone-caption, 11px); white-space: pre-wrap; overflow-wrap: anywhere; }
  .remove-payment { border: 0; box-shadow: none; color: var(--muted); }
  .remove-payment:hover { color: var(--danger); }
</style>
