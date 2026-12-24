<script>
  import { resolve } from '$app/paths';
  import { onMount, tick } from 'svelte';
  import '$lib/styles/report.css';
  import Button from '$lib/components/ui/Button.svelte';
  import Input from '$lib/components/ui/Input.svelte';
  import Select from '$lib/components/ui/Select.svelte';
  import Icon from '$lib/components/ui/Icon.svelte';
  import SegmentedControl from '$lib/components/ui/SegmentedControl.svelte';
  import Loading from '$lib/components/ui/Loading.svelte';
  import Toast from '$lib/components/ui/Toast.svelte';
  import TransactionList from '$lib/components/modules/report/TransactionList.svelte';
  import TransactionDetails from '$lib/components/modules/report/TransactionDetails.svelte';
  import AdvanceList from '$lib/components/modules/report/AdvanceList.svelte';
  import AdvanceDetails from '$lib/components/modules/report/AdvanceDetails.svelte';
  import AdvanceEditor from '$lib/components/modules/report/AdvanceEditor.svelte';
  import AdvanceMatchEditor from '$lib/components/modules/report/AdvanceMatchEditor.svelte';
  import AdvanceExpenseEditor from '$lib/components/modules/report/AdvanceExpenseEditor.svelte';
  import ManualTransactionEditor from '$lib/components/modules/report/ManualTransactionEditor.svelte';
  import TableReportModal from '$lib/components/ui/TableReportModal.svelte';
  import { getFarmDemo } from '$lib/stores/context.js';
  import { localDateKey, isDateKey, shiftDate } from '$lib/utils/attendance.js';
  import { buildLedger, balanceRegister, filterDailyTransactions, dailyTotals, outstandingAsOf, reportSources, sourceName, normalizeParty } from '$lib/utils/report.js';
  import { formatDate, formatPaise } from '$lib/utils/format.js';
  const demo = getFarmDemo();
  const views = [{ value: 'daily', label: 'Balance register' }, { value: 'advances', label: 'Advances & balances' }];
  const kinds = [{ value: 'all', label: 'All transactions' }, { value: 'income', label: 'Income' }, { value: 'expense', label: 'Expenses' }, { value: 'advance', label: 'Cash advances' }];
  const sources = [{ value: 'all', label: 'All sources' }, ...reportSources];
  let view = $state('daily'); let ready = $state(false); let date = $state(''); let query = $state(''); let kind = $state('all');
  let source = $state('all'); let categoryId = $state('all'); let paymentModeId = $state('all'); let person = $state('all'); let moreFilters = $state(false); let reportOpen = $state(false);
  let message = $state(''); let tone = $state('success');
  let transactionDetails; let advanceDetails; let advanceEditor; let matchEditor; let expenseEditor; let transactionEditor;
  let advanceList = $state();
  let ledger = $derived(buildLedger(demo));
  let register = $derived(balanceRegister(ledger.transactions, date));
  let dayRows = $derived(register.rows);
  let personOptions = $derived([{ value: 'all', label: 'All people' }, ...[...new Map(ledger.transactions.map(row => { const key = normalizeParty(row.party); return [key, { value: key, label: row.party || 'Unknown person' }]; })).values()].filter(option => option.value).sort((a, b) => a.label.localeCompare(b.label))]);
  let matchingIds = $derived(new Set(filterDailyTransactions(dayRows, { date, query, kind, source, categoryId, paymentModeId, person }).map(row => row.id)));
  let rows = $derived(dayRows.filter(row => matchingIds.has(row.id)));
  let summary = $derived(dailyTotals(dayRows)); let shown = $derived(dailyTotals(rows));
  let outstanding = $derived(outstandingAsOf(demo, date)); let dateError = $derived(isDateKey(date) ? '' : 'Choose a valid report date.');
  let categories = $derived([{ value: 'all', label: 'All categories' }, ...[...new Map(ledger.transactions.map(row => [row.categoryId, { value: row.categoryId, label: row.categoryName }])).values()].sort((a, b) => a.label.localeCompare(b.label))]);
  let modes = $derived([{ value: 'all', label: 'All payment modes' }, ...demo.masters.payments.map(mode => ({ value: mode.id, label: mode.name })), { value: 'unspecified', label: 'Not recorded' }]);
  let hasFilters = $derived(Boolean(query || kind !== 'all' || source !== 'all' || categoryId !== 'all' || paymentModeId !== 'all' || person !== 'all'));
  onMount(() => { date = localDateKey(); demo.initializeReport(date); ready = true; });
  let notificationSequence = $state(0);
  function notify(text, type = 'success') { notificationSequence += 1; message = text; tone = type; }
  function showAdvance(id) { advanceDetails.show(id); }
  function editAdvance(id) { advanceEditor.show(id); }
  function matchExpense(id, matchId) { matchEditor.show(id, matchId); }
  function recordExpense(id, expenseId) { expenseEditor.show(id, expenseId); }
  async function advanceSaved() { view = 'advances'; await tick(); advanceList?.reset(); }
  function showTransaction(row) { if (row.kind === 'advance') showAdvance(row.originalId); else transactionDetails.show(row.id); }
  function editTransaction(row) { if (row.source === 'manual') transactionEditor.show(row.originalId); else if (row.source === 'advance-expenses') expenseEditor.show(row.advanceId, row.originalId); }
  function reset() { query = ''; kind = 'all'; source = 'all'; categoryId = 'all'; paymentModeId = 'all'; person = 'all'; }
  function moveDate(offset) { if (isDateKey(date)) date = shiftDate(date, offset); }
</script>

<svelte:head><title>Money & advances · Koodu</title><meta name="description" content="Record advances, track their balance and review daily cash flow in Koodu." /></svelte:head>

<div class="report-heading"><div><h1>Money & advances</h1><p>Record transactions, give advances, and keep the balance clear.</p></div><div class="heading-actions"><Button variant="outline" mobileAction="Record advance" onclick={() => advanceEditor.show('', isDateKey(date) ? date : localDateKey())} disabled={!ready || demo.canWrite === false}><Icon name="Plus" size={16} />Record advance</Button><Button mobileAction="Record transaction" onclick={() => transactionEditor.show()} disabled={!ready || demo.canWrite === false}><Icon name="Plus" size={16} />Record transaction</Button></div></div>
{#if !ready}<div class="panel preparing"><Loading label="Preparing daily report…" /></div>
{:else}
  <div class="report-views"><SegmentedControl bind:value={view} options={views} label="Financial report view" /></div>
  {#if view === 'daily'}
    <div class="date-bar"><div class="date-input"><Input label="Register date" type="date" lang="en-GB" bind:value={date} error={dateError} /></div><div class="date-actions"><button class="icon-button" aria-label="Previous report day" onclick={() => moveDate(-1)} disabled={Boolean(dateError)}><Icon name="ChevronLeft" size={18} /></button><Button variant="outline" onclick={() => date = localDateKey()}>Today</Button><button class="icon-button" aria-label="Next report day" onclick={() => moveDate(1)} disabled={Boolean(dateError)}><Icon name="ChevronRight" size={18} /></button></div><span class="date-label">{isDateKey(date) ? formatDate(date) : 'Select a date'} · INR</span></div>
    <div class="report-summary" aria-label="Opening balance, credits, debits and closing balance">
      <div><span>Opening balance</span><strong>{formatPaise(register.openingPaise)}</strong><small>Recorded balance before this day</small></div>
      <div><span>Credits (+)</span><strong class="register-movement">+{formatPaise(summary.inflowPaise)}</strong><small>Receipts + advances received</small></div>
      <div><span>Debits (−)</span><strong class="register-movement">−{formatPaise(summary.outflowPaise)}</strong><small>Payments + advances given</small></div>
      <div><span>Closing balance</span><strong>{formatPaise(register.closingPaise)}</strong><small>Opening + credits − debits</small></div>
    </div>
    <p class="summary-note">Whole-day totals for {isDateKey(date) ? formatDate(date) : 'the selected date'}. Balances include all recorded entries, even when the list is filtered. This is a recorded cash balance, not a bank balance.</p>
    <details class="cash-explained"><summary>How this day’s cash flow adds up</summary><div class="cash-columns"><dl class="report-breakdown"><div><dt>Sales receipts</dt><dd>{formatPaise(summary.incomePaise)}</dd></div><div><dt>Advances received</dt><dd>{formatPaise(summary.advanceInPaise)}</dd></div></dl><dl class="report-breakdown"><div><dt>Recorded expenses / payments</dt><dd>{formatPaise(summary.expensePaise)}</dd></div><div><dt>Already funded by advances</dt><dd>− {formatPaise(summary.fundedExpensePaise)}</dd></div><div><dt>Direct expense payments</dt><dd>{formatPaise(summary.directExpensePaise)}</dd></div><div><dt>Advances given today</dt><dd>+ {formatPaise(summary.advanceOutPaise)}</dd></div></dl></div><p class="report-hint">Only actual receipts and payments count. Advance funding is counted once, on the advance date. Agreed salaries and unpaid invoices do not count as cash movement.</p></details>
    {#if ledger.assessment.issues.length}<div class="report-callout warning review-notice" role="status">{ledger.assessment.issues.length} expense {ledger.assessment.issues.length === 1 ? 'match needs' : 'matches need'} review after a source record changed. Only available amounts are applied. <button class="report-text-link" onclick={() => view = 'advances'}>Review cash advances</button></div>{/if}
    <section class="panel" aria-labelledby="daily-transactions-heading"><div class="panel-heading"><div><h2 id="daily-transactions-heading">Running balance register</h2><p>Credits add to the balance. Debits reduce it. Advance spending is counted once.</p></div><Button variant="outline" onclick={() => reportOpen = true}><Icon name="Printer" size={16} />Print report</Button></div>
      <div class="main-filters"><Input label="Search transactions" type="search" bind:value={query} placeholder="Person, expense, reference or notes…" /><Select label="Person" bind:value={person} options={personOptions} /><Select label="Transaction type" bind:value={kind} options={kinds} /></div>
      <details class="extra-filters" bind:open={moreFilters}><summary>More filters{#if source !== 'all' || categoryId !== 'all' || paymentModeId !== 'all'} · active{/if}</summary><div><Select label="Source module" bind:value={source} options={sources} /><Select label="Category" bind:value={categoryId} options={categories} /><Select label="Payment mode" bind:value={paymentModeId} options={modes} /></div></details>
      <div class="register-boundary"><span>Opening balance · {isDateKey(date) ? formatDate(date) : 'Select a date'}</span><strong>{formatPaise(register.openingPaise)}</strong></div>
      <TransactionList {rows} {dateError} modes={demo.masters.payments} ondetails={showTransaction} />
      <div class="register-boundary closing"><span>Closing balance · All entries for this day</span><strong>{formatPaise(register.closingPaise)}</strong></div>
      <div class="report-footer"><span role="status">Showing {rows.length} of {dayRows.length} transactions · Credits +{formatPaise(shown.inflowPaise)} · Debits −{formatPaise(shown.outflowPaise)}</span>{#if hasFilters}<button onclick={reset}>Reset filters</button>{/if}</div>
    </section>
    <section class="outstanding" aria-labelledby="outstanding-heading"><div><h2 id="outstanding-heading">Outstanding as of {isDateKey(date) ? formatDate(date) : 'selected date'}</h2><p>Balances only · Excluded from cash flow.</p></div><a href={resolve('/sales')}><span>Customer dues</span><strong>{formatPaise(outstanding.customerPaise)}</strong></a><a href={resolve('/purchases')}><span>Vendor payables</span><strong>{formatPaise(outstanding.vendorPaise)}</strong></a></section>
  {:else}<AdvanceList bind:this={advanceList} ondetails={showAdvance} onexpense={recordExpense} />{/if}
{/if}
<TransactionDetails bind:this={transactionDetails} onadvance={showAdvance} onedit={editTransaction} onnotify={notify} />
<ManualTransactionEditor bind:this={transactionEditor} onnotify={notify} />
<AdvanceEditor bind:this={advanceEditor} onnotify={notify} onsaved={advanceSaved} />
<AdvanceDetails bind:this={advanceDetails} onedit={editAdvance} onmatch={matchExpense} onexpense={recordExpense} onnotify={notify} />
<AdvanceExpenseEditor bind:this={expenseEditor} onnotify={notify} />
<AdvanceMatchEditor bind:this={matchEditor} onnotify={notify} ondone={showAdvance} />
<Toast sequence={notificationSequence} {message} {tone} ondismiss={() => message = ''} />

<TableReportModal
  bind:open={reportOpen}
  title="Running balance register"
  subtitle={isDateKey(date) ? `Date: ${formatDate(date)}` : 'Daily cash balance register'}
  filters={`Person: ${person === 'all' ? 'All' : person} · Type: ${kind}${query ? ` · Search: "${query}"` : ''}`}
  summary={[
    { label: 'Opening balance', value: formatPaise(register.openingPaise) },
    { label: 'Credits (+)', value: `+${formatPaise(summary.inflowPaise)}` },
    { label: 'Debits (−)', value: `−${formatPaise(summary.outflowPaise)}` },
    { label: 'Closing balance', value: formatPaise(register.closingPaise) }
  ]}
  columns={[
    { key: 'date', label: 'Date' },
    { key: 'transaction', label: 'Transaction' },
    { key: 'party', label: 'Person / party' },
    { key: 'source', label: 'Source' },
    { key: 'debit', label: 'Debit (−)', align: 'right' },
    { key: 'credit', label: 'Credit (+)', align: 'right' },
    { key: 'balance', label: 'Balance', align: 'right' }
  ]}
  rows={reportOpen ? rows.map(r => ({
    id: r.id,
    date: formatDate(r.date),
    transaction: `${r.reference} · ${r.title}`,
    party: r.party,
    source: sourceName(r.source),
    debit: r.cashOutPaise ? `−${formatPaise(r.cashOutPaise)}` : '—',
    credit: r.cashInPaise ? `+${formatPaise(r.cashInPaise)}` : '—',
    balance: formatPaise(r.balancePaise)
  })) : []}
/>

<style>
  .report-heading { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 18px; margin-bottom: 24px; }
  .report-heading p { margin-top: 8px; color: var(--muted); font-size: var(--phone-body, 13px); }
  .heading-actions { display: flex; flex-wrap: wrap; gap: 10px; }
  .report-views { margin-bottom: 22px; }
  .date-bar { display: flex; flex-wrap: wrap; align-items: flex-end; gap: 12px; margin-bottom: 20px; }
  .date-input { width: 200px; }
  .date-actions { display: flex; gap: 6px; }
  .date-label { margin-left: auto; padding-bottom: 12px; color: var(--muted); font-size: var(--phone-caption, 11px); }
  .report-summary { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); border: 1px solid var(--border); border-radius: 9px; background: var(--surface); }
  .report-summary > div { min-width: 0; padding: 18px; border-right: 1px solid var(--border); }
  .report-summary > div:last-child { border-right: 0; }
  .report-summary span { display: block; margin-bottom: 8px; color: var(--muted); font-size: var(--phone-caption, 11px); }
  .report-summary strong { display: block; font-size: clamp(17px, 1.6vw, 22px); font-weight: 600; font-variant-numeric: tabular-nums; overflow-wrap: anywhere; letter-spacing: -.4px; }
  .report-summary small { display: block; margin-top: 7px; color: var(--muted); font-size: var(--phone-caption, 10px); line-height: 1.6; overflow-wrap: anywhere; }
  .summary-note { color: var(--muted); font-size: var(--phone-caption, 10px); margin: 10px 0 12px; }
  .cash-explained { margin-bottom: 22px; }
  .cash-explained summary, .extra-filters summary { display: list-item; min-height: 44px; padding: 12px 0; color: var(--muted); font-size: var(--phone-label, 12px); cursor: pointer; }
  .cash-columns { display: grid; grid-template-columns: 1fr 1fr; gap: 30px; padding: 12px 0 18px; }
  .review-notice { margin-bottom: 20px; }
  .review-notice button { margin-left: 8px; }
  .main-filters { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 220px) 190px; gap: 12px; padding: 20px 24px 0; }
  .extra-filters { padding: 0 24px 16px; }
  .extra-filters > div { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; margin-top: 4px; }
  .outstanding { display: grid; grid-template-columns: minmax(0, 1.4fr) 1fr 1fr; align-items: center; gap: 20px; padding: 22px 0; margin-top: 12px; border-bottom: 1px solid var(--border); }
  .outstanding h2 { font-size: var(--phone-label, 12px); }
  .outstanding p, .outstanding a span { display: block; color: var(--muted); font-size: var(--phone-caption, 11px); margin-top: 6px; }
  .outstanding a { min-height: 44px; }
  .outstanding a strong { display: block; font-size: 15px; font-weight: 500; margin-top: 5px; font-variant-numeric: tabular-nums; overflow-wrap: anywhere; }
  .outstanding a:hover strong { text-decoration: underline; }
  .preparing { padding: 0 24px; }
  @media (max-width: 1100px) { .report-summary > div { padding: 14px; } .outstanding { grid-template-columns: 1fr 1fr; } .outstanding > div { grid-column: 1 / -1; } }
  @media (max-width: 600px) {
    .report-heading { align-items: stretch; } .heading-actions { flex-direction: column; } .heading-actions :global(button) { width: 100%; }
    .date-input { flex: 1; width: auto; min-width: 150px; } .date-label { display: none; }
    .report-summary { grid-template-columns: 1fr 1fr; } .report-summary > div:nth-child(2) { border-right: 0; } .report-summary > div:nth-child(-n+2) { border-bottom: 1px solid var(--border); }
    .main-filters, .extra-filters > div, .cash-columns { grid-template-columns: 1fr; }
    .main-filters { padding: 18px 18px 0; } .extra-filters { padding: 0 18px 16px; }
    .cash-columns { gap: 18px; }
  }
</style>
