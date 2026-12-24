<script>
  import { onMount, tick } from 'svelte';
  import { page } from '$app/state';
  import '$lib/styles/sales.css';
  import Icon from '$lib/components/ui/Icon.svelte';
  import Button from '$lib/components/ui/Button.svelte';
  import Input from '$lib/components/ui/Input.svelte';
  import Select from '$lib/components/ui/Select.svelte';
  import Loading from '$lib/components/ui/Loading.svelte';
  import Toast from '$lib/components/ui/Toast.svelte';
  import SalesList from '$lib/components/modules/sales/SalesList.svelte';
  import SaleEditor from '$lib/components/modules/sales/SaleEditor.svelte';
  import SaleDetails from '$lib/components/modules/sales/SaleDetails.svelte';
  import CollectionEditor from '$lib/components/modules/sales/CollectionEditor.svelte';
  import TableReportModal from '$lib/components/ui/TableReportModal.svelte';
  import { getFarmDemo } from '$lib/stores/context.js';
  import { localDateKey, historyRangeError } from '$lib/utils/attendance.js';
  import { filterSales, summarizeSales } from '$lib/utils/sales.js';
  import { formatDate, formatPaise, formatWeight } from '$lib/utils/format.js';
  const demo = getFarmDemo();
  const statuses = [{ value: 'all', label: 'All statuses' }, { value: 'outstanding', label: 'Outstanding only' }, { value: 'paid', label: 'Paid' }, { value: 'partial', label: 'Partially paid' }, { value: 'pending', label: 'Pending' }];
  let ready = $state(false);
  let from = $state('');
  let to = $state('');
  let query = $state('');
  let status = $state('all');
  let reportOpen = $state(false);
  let message = $state('');
  let tone = $state('success');
  let editor;
  let details;
  let collector;
  let rangeError = $derived(historyRangeError(from, to));
  let rows = $derived(filterSales({ sales: demo.sales, payments: demo.salePayments, customers: demo.customers, from, to, query, status }));
  let summary = $derived(summarizeSales(rows));

  onMount(() => {
    demo.initializeSales(localDateKey()); ready = true;
    const collection = page.url.searchParams.get('collection');
    if (collection) { const payment = demo.salePayments.find(item => item.id === collection); if (payment) void tick().then(() => collector.show(payment.saleId, payment.id)); }
    const sale = page.url.searchParams.get('sale');
    if (sale) void tick().then(() => editor.show(sale));
  });
  let notificationSequence = $state(0);
  let savedNotice = '';
  function deferNotice(text, type = 'success') { if (type === 'error' || text.includes('already paid')) notify(text, type); else savedNotice = text; }
  function notify(text, type = 'success') { notificationSequence += 1; message = text; tone = type; }
  function showDetails(id) { details.show(id); }
  function editSale(id) { editor.show(id); }
  function collect(id) { collector.show(id); }
  function editPayment(saleId, paymentId) { collector.show(saleId, paymentId); }
  function reset() { from = ''; to = ''; query = ''; status = 'all'; }
</script>

<svelte:head><title>Sales management · Koodu</title><meta name="description" content="Record weight-based pig sales, customer collections and outstanding dues in Koodu." /></svelte:head>

<div class="sales-heading"><div><h1>Sales management</h1><p>Record a sale, collect payments and keep balances clear.</p></div><Button mobileAction="New sale" onclick={() => editor.show()} disabled={!ready || demo.canWrite === false}><Icon name="Plus" size={16} />New sale</Button></div>

{#if !ready}<div class="panel loading-panel"><Loading label="Loading sales…" /></div>
{:else}
  <div class="sales-summary" aria-label="Summary for displayed sales"><div><span>Total sales</span><strong>{formatPaise(summary.totalPaise)}</strong></div><div><span>Amount received</span><strong>{formatPaise(summary.receivedPaise)}</strong></div><div><span>Outstanding dues</span><strong class="sales-due">{formatPaise(summary.duePaise)}</strong></div><div><span>Pending settlements</span><strong>{summary.unsettled}</strong></div></div>
  <p class="summary-note">Summary for shown sales. Received includes all collections against these sales.</p>
  <section class="panel" aria-labelledby="sales-history-heading"><div class="panel-heading"><div><h2 id="sales-history-heading">Sales history</h2><p>Select a sale to see details and its collection history.</p></div><Button variant="outline" onclick={() => reportOpen = true}><Icon name="Printer" size={16} />Print report</Button></div>
    <div class="sales-filters"><Input label="From sale date" type="date" bind:value={from} lang="en-GB" /><Input label="To sale date" type="date" bind:value={to} lang="en-GB" /><Input label="Search sales" type="search" bind:value={query} placeholder="Customer, sale number or notes…" /><Select label="Payment status" bind:value={status} options={statuses} /></div>
    {#if rangeError}<p class="range-error" role="alert">{rangeError}</p>{/if}
    <SalesList {rows} {rangeError} ondetails={showDetails} oncollect={collect} />
    <div class="sales-footer"><span role="status">Showing {rows.length} of {demo.sales.length} sales</span>{#if from || to || query || status !== 'all'}<button onclick={reset}>Reset filters</button>{:else}<span>Weight in kilograms · Amounts in INR</span>{/if}</div>
  </section>
{/if}

<SaleEditor bind:this={editor} onnotify={deferNotice} onsaved={id => details.show(id, true, savedNotice)} />
<CollectionEditor bind:this={collector} onnotify={deferNotice} onsaved={id => details.show(id, true, savedNotice)} />
<SaleDetails bind:this={details} onedit={editSale} oncollect={collect} oneditpayment={editPayment} onnotify={notify} />
<Toast sequence={notificationSequence} {message} {tone} ondismiss={() => message = ''} />

<TableReportModal
  bind:open={reportOpen}
  title="Sales history report"
  subtitle="Pig sales, weights, collections and outstanding dues"
  filters={`Status: ${status}${from || to ? ` · Dates: ${from ? formatDate(from) : 'Start'} – ${to ? formatDate(to) : 'End'}` : ''}${query ? ` · Search: "${query}"` : ''}`}
  summary={[
    { label: 'Total sales', value: formatPaise(summary.totalPaise) },
    { label: 'Received', value: formatPaise(summary.receivedPaise) },
    { label: 'Outstanding dues', value: formatPaise(summary.duePaise) },
    { label: 'Pending settlements', value: String(summary.unsettled) }
  ]}
  columns={[
    { key: 'date', label: 'Date' },
    { key: 'sale', label: 'Sale' },
    { key: 'customer', label: 'Customer' },
    { key: 'weight', label: 'Weight', align: 'right' },
    { key: 'total', label: 'Total', align: 'right' },
    { key: 'received', label: 'Received', align: 'right' },
    { key: 'due', label: 'Due', align: 'right' },
    { key: 'status', label: 'Status' }
  ]}
  rows={reportOpen ? rows.map(s => ({
    id: s.id,
    date: formatDate(s.date),
    sale: s.code,
    customer: s.customer?.name ?? 'Unknown',
    weight: `${s.pigCount ? `${s.pigCount} pigs · ` : ''}${formatWeight(s.weightKg)}${s.discountKg > 0 ? ` (−${formatWeight(s.discountKg)})` : ''}`,
    total: formatPaise(s.totalPaise),
    received: formatPaise(s.receivedPaise),
    due: formatPaise(s.duePaise),
    status: s.status
  })) : []}
/>

<style>
  .sales-heading { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 18px; margin-bottom: 24px; }
  .sales-heading p { color: var(--muted); font-size: var(--phone-body, 13px); margin-top: 8px; }
  .sales-summary { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); border: 1px solid var(--border); border-radius: 9px; background: var(--surface); }
  .sales-summary > div { min-width: 0; padding: 18px; border-right: 1px solid var(--border); }
  .sales-summary > div:last-child { border-right: 0; }
  .sales-summary span { display: block; font-size: var(--phone-caption, 11px); color: var(--muted); margin-bottom: 7px; }
  .sales-summary strong { display: block; font-size: clamp(17px, 1.6vw, 22px); font-weight: 600; font-variant-numeric: tabular-nums; letter-spacing: -.4px; overflow-wrap: anywhere; }
  .summary-note { font-size: var(--phone-caption, 10px); color: var(--muted); margin: 10px 0 24px; }
  .sales-filters { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) minmax(0, 1.5fr) minmax(0, 1fr); gap: 12px; padding: 20px 24px; }
  .range-error { margin: 0 24px 16px; color: var(--danger); font-size: var(--phone-label, 12px); }
  .loading-panel { padding: 0 24px; }
  @media (max-width: 1100px) { .sales-filters { grid-template-columns: 1fr 1fr; } }
  @media (max-width: 600px) {
    .sales-heading { align-items: stretch; }
    .sales-heading > :global(button) { width: 100%; }
    .sales-summary { grid-template-columns: 1fr 1fr; }
    .sales-summary > div { padding: 14px; }
    .sales-summary > div:nth-child(2) { border-right: 0; }
    .sales-summary > div:nth-child(-n+2) { border-bottom: 1px solid var(--border); }
    .sales-filters { grid-template-columns: 1fr; padding: 18px; }
    .range-error { margin: 0 18px 16px; }
  }
</style>
