<script>
  import { onMount, tick } from 'svelte';
  import { page } from '$app/state';
  import '$lib/styles/purchases.css';
  import Button from '$lib/components/ui/Button.svelte';
  import Input from '$lib/components/ui/Input.svelte';
  import Select from '$lib/components/ui/Select.svelte';
  import Icon from '$lib/components/ui/Icon.svelte';
  import SegmentedControl from '$lib/components/ui/SegmentedControl.svelte';
  import Loading from '$lib/components/ui/Loading.svelte';
  import Toast from '$lib/components/ui/Toast.svelte';
  import PurchaseList from '$lib/components/modules/purchases/PurchaseList.svelte';
  import VendorPayables from '$lib/components/modules/purchases/VendorPayables.svelte';
  import PurchaseEditor from '$lib/components/modules/purchases/PurchaseEditor.svelte';
  import PurchaseDetails from '$lib/components/modules/purchases/PurchaseDetails.svelte';
  import VendorPaymentEditor from '$lib/components/modules/purchases/VendorPaymentEditor.svelte';
  import TableReportModal from '$lib/components/ui/TableReportModal.svelte';
  import { getFarmDemo } from '$lib/stores/context.js';
  import { localDateKey, historyRangeError } from '$lib/utils/attendance.js';
  import { purchaseTypes, purchaseTypeName, filterPurchases, summarizePurchases } from '$lib/utils/purchases.js';
  import { formatDate, formatPaise } from '$lib/utils/format.js';
  const demo = getFarmDemo();
  const views = [{ value: 'history', label: 'Purchase history' }, { value: 'vendors', label: 'Vendor payables' }];
  const statuses = [{ value: 'all', label: 'All statuses' }, { value: 'outstanding', label: 'Outstanding only' }, { value: 'paid', label: 'Paid' }, { value: 'partial', label: 'Partially paid' }, { value: 'pending', label: 'Pending' }];
  const kinds = [{ value: 'all', label: 'All entry types' }, ...purchaseTypes];
  let view = $state('history'); let ready = $state(false); let query = $state(''); let status = $state('all');
  let from = $state(''); let to = $state(''); let vendorId = $state('all'); let kind = $state('all'); let moreFilters = $state(false); let reportOpen = $state(false);
  let message = $state(''); let tone = $state('success');
  let editor; let details; let paymentEditor;
  let vendors = $derived([{ value: 'all', label: 'All vendors' }, ...demo.vendors.map(vendor => ({ value: vendor.id, label: vendor.name }))]);
  let rangeError = $derived(historyRangeError(from, to));
  let allRows = $derived(filterPurchases({ purchases: demo.purchases, payments: demo.vendorPayments, vendors: demo.vendors }));
  let rows = $derived(filterPurchases({ purchases: demo.purchases, payments: demo.vendorPayments, vendors: demo.vendors, from, to, query, vendorId, kind, status }));
  let summary = $derived(summarizePurchases(view === 'history' ? rows : allRows));
  onMount(() => {
    demo.initializePurchases(localDateKey()); ready = true;
    const advance = page.url.searchParams.get('advance');
    if (advance && demo.cashAdvances.some(item => item.id === advance && item.direction === 'out')) void tick().then(() => editor.show('', false, advance));
    const payment = page.url.searchParams.get('payment');
    if (payment) { const record = demo.vendorPayments.find(item => item.id === payment); if (record) void tick().then(() => paymentEditor.show(record.purchaseId, record.id)); }
    const purchase = page.url.searchParams.get('purchase');
    if (purchase) void tick().then(() => editor.show(purchase));
  });
  let notificationSequence = $state(0);
  let savedNotice = '';
  function deferNotice(text, type = 'success') { if (type === 'error' || text.includes('already paid')) notify(text, type); else savedNotice = text; }
  function notify(text, type = 'success') { notificationSequence += 1; message = text; tone = type; }
  function showDetails(id) { details.show(id); }
  function editEntry(id) { editor.show(id); }
  function repeatEntry(id) { editor.show(id, true); }
  function pay(id) { paymentEditor.show(id); }
  function editPayment(purchaseId, paymentId) { paymentEditor.show(purchaseId, paymentId); }
  function reset() { from = ''; to = ''; query = ''; vendorId = 'all'; kind = 'all'; status = 'all'; }
  function vendorEntries(id, outstanding) { reset(); vendorId = id; status = outstanding ? 'outstanding' : 'all'; moreFilters = true; view = 'history'; }
</script>

<svelte:head><title>Purchase history · Koodu</title><meta name="description" content="Log feed, supplies, rent and operational expenses, record vendor payments and monitor payables in Koodu." /></svelte:head>

<div class="purchases-heading"><div><h1>Purchase history</h1><p>Log purchases and operational costs. Keep vendor dues clear.</p></div><Button mobileAction="New purchase / expense" onclick={() => editor.show()} disabled={!ready || demo.canWrite === false}><Icon name="Plus" size={16} />New entry</Button></div>
{#if !ready}<div class="panel loading-panel"><Loading label="Loading purchases…" /></div>
{:else}
  <div class="purchases-summary" aria-label={view === 'history' ? 'Summary for shown entries' : 'Summary for all vendor entries'}><div><span>Purchases & expenses</span><strong>{formatPaise(summary.totalPaise)}</strong></div><div><span>Amount paid</span><strong>{formatPaise(summary.paidPaise)}</strong></div><div><span>Outstanding payables</span><strong class="purchase-warning">{formatPaise(summary.duePaise)}</strong></div><div><span>Operational expenses</span><strong>{formatPaise(summary.operatingPaise)}</strong></div></div>
  <p class="summary-note">{view === 'history' ? 'Summary for shown entries.' : 'Summary for all vendor entries.'} Operational expenses are included in the total. Paid includes all payments against these entries.</p>
  <div class="purchase-views"><SegmentedControl bind:value={view} options={views} label="Purchase view" /></div>
  {#if view === 'history'}<section class="panel" aria-labelledby="purchase-history-heading"><div class="panel-heading"><div><h2 id="purchase-history-heading">Purchases & expenses</h2><p>Feed, operational supplies and individual recurring expense occurrences.</p></div><Button variant="outline" onclick={() => reportOpen = true}><Icon name="Printer" size={16} />Print report</Button></div>
    <div class="main-filters"><Input label="Search entries" type="search" bind:value={query} placeholder="Vendor, item, reference or notes…" /><Select label="Payment status" bind:value={status} options={statuses} /></div>
    <details class="extra-filters" bind:open={moreFilters}><summary>More filters{#if from || to || vendorId !== 'all' || kind !== 'all'} · active{/if}</summary><div><Input label="From entry date" type="date" lang="en-GB" bind:value={from} /><Input label="To entry date" type="date" lang="en-GB" bind:value={to} /><Select label="Vendor / payee" bind:value={vendorId} options={vendors} /><Select label="Entry type" bind:value={kind} options={kinds} /></div></details>
    {#if rangeError}<p class="purchase-error range-error" role="alert">{rangeError}</p>{/if}
    <PurchaseList {rows} {rangeError} ondetails={showDetails} onpay={pay} />
    <div class="purchase-footer"><span role="status">Showing {rows.length} of {demo.purchases.length} entries</span>{#if from || to || query || vendorId !== 'all' || kind !== 'all' || status !== 'all'}<button onclick={reset}>Reset filters</button>{:else}<span>Amounts in INR · Dates DD/MM/YYYY</span>{/if}</div>
  </section>{:else}<VendorPayables onrecords={vendorEntries} />{/if}
{/if}
<PurchaseEditor bind:this={editor} onnotify={deferNotice} onsaved={id => details.show(id, true, savedNotice)} />
<PurchaseDetails bind:this={details} onedit={editEntry} onpay={pay} onrepeat={repeatEntry} oneditpayment={editPayment} onnotify={notify} />
<VendorPaymentEditor bind:this={paymentEditor} onnotify={deferNotice} onsaved={id => details.show(id, true, savedNotice)} />
<Toast sequence={notificationSequence} {message} {tone} ondismiss={() => message = ''} />

<TableReportModal
  bind:open={reportOpen}
  title="Purchases & expenses report"
  subtitle="Feed, supplies and operational expenses"
  filters={`Status: ${status} · Type: ${kind}${from || to ? ` · Dates: ${from ? formatDate(from) : 'Start'} – ${to ? formatDate(to) : 'End'}` : ''}${query ? ` · Search: "${query}"` : ''}`}
  summary={[
    { label: 'Total amount', value: formatPaise(summary.totalPaise) },
    { label: 'Paid', value: formatPaise(summary.paidPaise) },
    { label: 'Outstanding', value: formatPaise(summary.duePaise) },
    { label: 'Operational', value: formatPaise(summary.operatingPaise) }
  ]}
  columns={[
    { key: 'date', label: 'Date' },
    { key: 'entry', label: 'Entry' },
    { key: 'vendor', label: 'Vendor' },
    { key: 'type', label: 'Type' },
    { key: 'amount', label: 'Amount', align: 'right' },
    { key: 'paid', label: 'Paid', align: 'right' },
    { key: 'due', label: 'Due', align: 'right' }
  ]}
  rows={reportOpen ? rows.map(r => ({
    id: r.id,
    date: formatDate(r.date),
    entry: `${r.code}\n${r.item}`,
    vendor: r.vendor?.name ?? 'Unknown',
    type: purchaseTypeName(r.kind),
    amount: formatPaise(r.amountPaise),
    paid: formatPaise(r.paidPaise),
    due: formatPaise(r.duePaise)
  })) : []}
/>

<style>
  .purchases-heading { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 18px; margin-bottom: 24px; }
  .purchases-heading p { color: var(--muted); font-size: var(--phone-body, 13px); margin-top: 8px; }
  .purchases-summary { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); border: 1px solid var(--border); border-radius: 9px; background: var(--surface); }
  .purchases-summary > div { padding: 18px; min-width: 0; border-right: 1px solid var(--border); }
  .purchases-summary > div:last-child { border-right: 0; }
  .purchases-summary span { display: block; font-size: var(--phone-caption, 11px); color: var(--muted); margin-bottom: 7px; }
  .purchases-summary strong { display: block; font-size: clamp(17px, 1.6vw, 22px); font-weight: 600; font-variant-numeric: tabular-nums; letter-spacing: -.4px; overflow-wrap: anywhere; }
  .summary-note { font-size: var(--phone-caption, 10px); color: var(--muted); margin: 10px 0 24px; }
  .purchase-views { margin-bottom: 22px; }
  .main-filters { display: grid; grid-template-columns: minmax(0, 1fr) 180px; gap: 12px; padding: 20px 24px 0; }
  .extra-filters { padding: 0 24px 16px; }
  .extra-filters summary { display: list-item; cursor: pointer; min-height: 44px; padding: 12px 0; font-size: var(--phone-label, 12px); color: var(--muted); }
  .extra-filters > div { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px; margin-top: 4px; }
  .range-error { margin: 0 24px 16px; }
  .loading-panel { padding: 0 24px; }
  @media (max-width: 1100px) { .extra-filters > div { grid-template-columns: 1fr 1fr; } }
  @media (max-width: 600px) {
    .purchases-heading { align-items: stretch; }
    .purchases-heading > :global(button) { width: 100%; }
    .purchases-summary { grid-template-columns: 1fr 1fr; }
    .purchases-summary > div { padding: 14px; }
    .purchases-summary > div:nth-child(2) { border-right: 0; }
    .purchases-summary > div:nth-child(-n+2) { border-bottom: 1px solid var(--border); }
    .main-filters { grid-template-columns: 1fr; padding: 18px 18px 0; }
    .extra-filters { padding: 0 18px 16px; }
    .extra-filters > div { grid-template-columns: 1fr; }
    .range-error { margin: 0 18px 16px; }
  }
</style>
