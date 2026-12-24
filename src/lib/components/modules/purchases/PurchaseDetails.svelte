<script>
  import { tick } from 'svelte';
  import Modal from '$lib/components/ui/Modal.svelte';
  import Button from '$lib/components/ui/Button.svelte';
  import Icon from '$lib/components/ui/Icon.svelte';
  import Input from '$lib/components/ui/Input.svelte';
  import Badge from '$lib/components/ui/Badge.svelte';
  import EmptyState from '$lib/components/ui/EmptyState.svelte';
  import PaymentStatus from '$lib/components/modules/sales/PaymentStatus.svelte';
  import { getFarmDemo } from '$lib/stores/context.js';
  import { purchaseBalance, purchaseTypeName } from '$lib/utils/purchases.js';
  import { contactLabel } from '$lib/utils/people.js';
  import { assessAdvanceMatches } from '$lib/utils/report.js';
  import { formatDate, formatPaise } from '$lib/utils/format.js';
  let { onedit = () => {}, onpay = () => {}, onrepeat = () => {}, oneditpayment = () => {}, onnotify = () => {} } = $props();
  const demo = getFarmDemo();
  const uid = $props.id();
  let removeError = $state('');
  let open = $state(false); let confirmOpen = $state(false); let purchaseId = $state(''); let pendingId = $state('');
  let vendorOpen = $state(false); let vendorName = $state(''); let vendorContact = $state(''); let vendorErrors = $state({});
  let record = $derived(demo.purchases.find(item => item.id === purchaseId));
  let vendor = $derived(demo.contacts.find(item => item.id === record?.contactId));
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
  async function editPayment(id) { const current = purchaseId; open = false; await tick(); oneditpayment(current, id); }
  function openVendor() { if (!vendor) return; vendorName = vendor.name; vendorContact = vendor.details ?? ''; vendorErrors = {}; vendorOpen = true; }
  async function saveVendor(event) {
    event.preventDefault();
    if (!vendor) return;
    const result = await demo.saveContact({ id: vendor.id, name: vendorName, details: vendorContact, active: vendor.active !== false });
    if (!result.ok) { vendorErrors = result.errors; return; }
    vendorOpen = false; onnotify('F. contact updated.');
  }
  async function requestRemove(id) { removeError = ''; pendingId = id; open = false; await tick(); confirmOpen = true; }
  function restore() { pendingId = ''; if (record) open = true; }
  async function removePayment() { const removed = await demo.removeVendorPayment(pendingId); if (removed?.ok === false) { removeError = removed.error; return; } confirmOpen = false; onnotify(removed ? 'Payment removed. Vendor payable updated.' : 'This payment is no longer available.', removed ? 'success' : 'error'); }
</script>

<Modal busy={Boolean(demo.saving)} bind:open title={record ? `${record.code} · Entry details` : 'Purchase details'} description={vendor ? contactLabel(vendor) : 'F. contact'}>
  {#if record && balance}
    <div class="detail-status"><PaymentStatus status={balance.status} pigIcon /><span>{formatDate(record.date)}</span></div>
    <h3 class="item-name">{record.item}</h3><p class="purchase-hint">{purchaseTypeName(record.kind)}{#if record.kind === 'operating'} · {categoryName(record.categoryId)}{/if}</p>
    {#if vendor}<p class="purchase-hint contact">{vendor.details || 'No contact details'} · <button class="vendor-edit-link" onclick={openVendor}>Edit contact</button></p>{/if}
    {#if record.recurring}<div class="recurring"><Badge>Recurring expense</Badge><p class="purchase-hint">This record covers one occurrence. No future charges are generated.</p><button class="purchase-text-button" onclick={repeat}>Log another occurrence</button></div>{/if}
    {#if record.reference}<p class="reference purchase-hint">Reference: {record.reference}</p>{/if}
    <div class="purchase-calculation"><div><span>Total amount</span><strong>{formatPaise(record.amountPaise)}</strong></div><div><span>Amount paid</span><strong>{formatPaise(balance.paidPaise)}</strong></div><div class="balance"><span>Outstanding payable</span><strong>{formatPaise(balance.duePaise)}</strong></div></div>
    {#if record.notes}<section class="detail-section"><h3>Entry notes</h3><p class="entry-notes">{record.notes}</p></section>{/if}
    <section class="detail-section"><h3>Vendor payments ({payments.length})</h3>{#if payments.length}<ul>{#each payments as payment (payment.id)}{@const funded = funding.get(`purchases:${payment.id}`) ?? 0}<li><div><strong>{formatDate(payment.date)}</strong><span>{funded === payment.amountPaise ? 'Advance balance' : modeName(payment.paymentModeId)}</span></div><strong class="purchase-money">{formatPaise(payment.amountPaise)}</strong><div class="payment-actions"><button class="icon-button edit-payment" disabled={demo.canWrite === false} aria-label={`Edit payment of ${formatPaise(payment.amountPaise)} on ${formatDate(payment.date)}`} onclick={() => editPayment(payment.id)}><Icon name="Pencil" size={14} /></button><button class="icon-button remove-payment" disabled={demo.canWrite === false} aria-label={`Remove payment of ${formatPaise(payment.amountPaise)} on ${formatDate(payment.date)}`} onclick={() => requestRemove(payment.id)}><Icon name="X" size={14} /></button></div>{#if funded > 0}<p>{formatPaise(funded)} from advance{#if funded < payment.amountPaise} · {formatPaise(payment.amountPaise - funded)} as a new payment{/if}</p>{/if}{#if payment.notes}<p>{payment.notes}</p>{/if}</li>{/each}</ul>{:else}<EmptyState title="Payment pending" description="No vendor payments are recorded for this entry." />{/if}</section>
  {:else}<p class="purchase-hint">This entry is no longer available.</p>{/if}
  {#snippet footer()}{#if record}<Button variant="outline" onclick={edit}>Edit entry</Button>{#if !completed && balance?.duePaise > 0}<Button variant="outline" onclick={pay}>Record payment</Button>{/if}{/if}<Button disabled={Boolean(demo.saving)} onclick={done}>Done</Button>{/snippet}
</Modal>

<Modal busy={Boolean(demo.saving)} bind:open={confirmOpen} onclose={restore} title="Remove this vendor payment?" description={pending ? `${formatPaise(pending.amountPaise)} · ${formatDate(pending.date)}` : 'Confirm removal'}>
  <p class="purchase-hint">This removes the payment record and recalculates the outstanding payable. Any advance used by this payment becomes available again.</p>
  {#if removeError}<p class="request-error" role="alert">{removeError}</p>{/if}
  {#snippet footer()}<Button disabled={Boolean(demo.saving)} variant="outline" onclick={() => confirmOpen = false}>Keep payment</Button><Button loading={Boolean(demo.saving)} disabled={demo.canWrite === false} variant="danger" onclick={removePayment}>Remove payment</Button>{/snippet}
</Modal>

<Modal busy={Boolean(demo.saving)} bind:open={vendorOpen} title="Edit F. contact" description={vendor ? contactLabel(vendor) : 'F. contact details'}>
  <form id={`${uid}-vendor-form`} class="purchase-form" onsubmit={saveVendor} novalidate>
    <Input label="Contact name" bind:value={vendorName} required maxlength={80} error={vendorErrors.name} />
    <Input label="Phone / details (optional)" bind:value={vendorContact} maxlength={500} error={vendorErrors.details} />
    {#if vendorErrors.record}<p class="purchase-error" role="alert" tabindex="-1">{vendorErrors.record}</p>{/if}
  </form>
  {#snippet footer()}<Button disabled={Boolean(demo.saving)} variant="outline" onclick={() => vendorOpen = false}>Cancel</Button><Button loading={Boolean(demo.saving)} disabled={demo.canWrite === false} type="submit" form={`${uid}-vendor-form`}><Icon name="Check" size={15} />Save contact</Button>{/snippet}
</Modal>

<style>
  .detail-status { display: flex; justify-content: space-between; align-items: center; gap: 14px; margin-bottom: 16px; }
  .detail-status > span { color: var(--muted); font-size: var(--phone-label, 12px); }
  .item-name { font-size: 14px; margin-bottom: 5px; overflow-wrap: anywhere; }
  .contact { margin: 8px 0 18px; }
  .vendor-edit-link { padding: 0; border: 0; background: transparent; color: var(--forest); font-size: var(--phone-caption, 11px); text-decoration: underline; cursor: pointer; }
  .recurring { margin: 16px 0; }
  .recurring p { margin-top: 8px; }
  .reference { margin-bottom: 16px; }
  .detail-section { border-top: 1px solid var(--border); padding-top: 18px; margin-top: 20px; }
  .detail-section h3 { font-size: var(--phone-body, 13px); margin-bottom: 12px; }
  .entry-notes { color: var(--muted); font-size: var(--phone-label, 12px); line-height: 1.8; overflow-wrap: anywhere; white-space: pre-wrap; }
  ul { list-style: none; padding: 0; margin: 0; }
  li { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) 88px; align-items: center; gap: 6px 10px; padding: 12px 0; border-bottom: 1px solid var(--border); font-size: var(--phone-label, 12px); }
  .payment-actions { display: flex; align-items: center; justify-content: flex-end; gap: 2px; }
  li:last-child { border: 0; }
  li > div strong, li > div span { display: block; }
  li > div strong { font-weight: 500; }
  li > div span { color: var(--muted); font-size: var(--phone-caption, 11px); margin-top: 3px; }
  li > p { grid-column: 1 / -1; color: var(--muted); font-size: var(--phone-caption, 11px); white-space: pre-wrap; overflow-wrap: anywhere; }
  .remove-payment, .edit-payment { border: 0; box-shadow: none; color: var(--muted); }
  .edit-payment:hover { color: var(--forest); background: var(--sage); }
  .remove-payment:hover { color: var(--danger); }
</style>
