<script>
  import { resolve } from '$app/paths';
  import { onMount, tick } from 'svelte';
  import '$lib/styles/report.css';
  import Button from '$lib/components/ui/Button.svelte';
  import Input from '$lib/components/ui/Input.svelte';
  import Icon from '$lib/components/ui/Icon.svelte';
  import SegmentedControl from '$lib/components/ui/SegmentedControl.svelte';
  import Loading from '$lib/components/ui/Loading.svelte';
  import Toast from '$lib/components/ui/Toast.svelte';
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
  import { buildLedger, balanceRegister, dailyTotals, outstandingAsOf } from '$lib/utils/report.js';
  import { formatDate, formatPaise } from '$lib/utils/format.js';
  const demo = getFarmDemo();
  const views = [{ value: 'daily', label: 'Daily book' }, { value: 'advances', label: 'Advances' }];
  let view = $state('daily'); let ready = $state(false); let date = $state(''); let reportOpen = $state(false);
  let message = $state(''); let tone = $state('success');
  let transactionDetails; let advanceDetails; let advanceEditor; let matchEditor; let expenseEditor; let transactionEditor;
  let advanceList = $state();
  let ledger = $derived(buildLedger(demo));
  let register = $derived(balanceRegister(ledger.transactions, date));
  let dayRows = $derived(register.rows);
  let moneyInRows = $derived(dayRows.filter(row => row.cashInPaise > 0));
  let moneyOutRows = $derived(dayRows.filter(row => row.cashOutPaise > 0));
  let summary = $derived(dailyTotals(dayRows));
  let totalAvailable = $derived(register.openingPaise + summary.inflowPaise);
  let outstanding = $derived(outstandingAsOf(demo, date));
  let dateError = $derived(isDateKey(date) ? '' : 'Choose a valid date.');
  let modeMap = $derived(new Map(demo.masters.payments.map(mode => [mode.id, mode.name])));
  const modeLabel = row => row.source === 'advance-expenses' ? 'Advance' : (modeMap.get(row.paymentModeId) ?? '—');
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
  function moveDate(offset) { if (isDateKey(date)) date = shiftDate(date, offset); }
</script>

<svelte:head><title>Daily book · Koodu</title><meta name="description" content="Daily cash sheet: old balance, money in, money out, and balance left." /></svelte:head>

<div class="report-heading">
  <div><h1>Daily book</h1><p>Old balance, money in, spent today, and balance left.</p></div>
  <div class="heading-actions">
    {#if view === 'advances'}
      <Button variant="outline" mobileAction="Add advance" onclick={() => advanceEditor.show('', isDateKey(date) ? date : localDateKey())} disabled={!ready || demo.canWrite === false}><Icon name="Plus" size={16} />Add advance</Button>
    {:else}
      <Button variant="outline" onclick={() => reportOpen = true} disabled={!ready || Boolean(dateError)}><Icon name="Printer" size={16} />Print</Button>
    {/if}
    <Button mobileAction="Add entry" onclick={() => transactionEditor.show()} disabled={!ready || demo.canWrite === false}><Icon name="Plus" size={16} />Add entry</Button>
  </div>
</div>

{#if !ready}<div class="panel preparing"><Loading label="Opening daily book…" /></div>
{:else}
  <div class="report-views"><SegmentedControl bind:value={view} options={views} label="Daily book view" /></div>
  {#if view === 'daily'}
    <div class="date-bar">
      <div class="date-input"><Input label="Date" type="date" lang="en-GB" bind:value={date} error={dateError} /></div>
      <div class="date-actions">
        <button class="icon-button" aria-label="Previous day" onclick={() => moveDate(-1)} disabled={Boolean(dateError)}><Icon name="ChevronLeft" size={18} /></button>
        <Button variant="outline" onclick={() => date = localDateKey()}>Today</Button>
        <button class="icon-button" aria-label="Next day" onclick={() => moveDate(1)} disabled={Boolean(dateError)}><Icon name="ChevronRight" size={18} /></button>
      </div>
      <span class="date-label">{isDateKey(date) ? formatDate(date) : ''}</span>
    </div>

    {#if ledger.assessment.issues.length}
      <div class="report-callout warning review-notice" role="status">
        {ledger.assessment.issues.length} advance {ledger.assessment.issues.length === 1 ? 'link needs' : 'links need'} a quick check.
        <button class="report-text-link" onclick={() => view = 'advances'}>Open Advances</button>
      </div>
    {/if}

    <div class="diary-grid">
      <section class="panel diary-sheet" aria-labelledby="money-in-heading">
        <div class="panel-heading diary-head">
          <h2 id="money-in-heading">Money in</h2>
          <strong class="diary-total in">{formatPaise(totalAvailable)}</strong>
        </div>
        <div class="diary-table-wrap">
          <table class="diary-table">
            <thead>
              <tr><th scope="col">From / Note</th><th scope="col">Mode</th><th scope="col" class="num">Amount</th></tr>
            </thead>
            <tbody>
              <tr class="old-balance-row">
                <td>Old balance</td>
                <td class="muted">—</td>
                <td class="num"><strong>{formatPaise(register.openingPaise)}</strong></td>
              </tr>
              {#each moneyInRows as row (row.id)}
                <tr>
                  <td>
                    <button type="button" class="diary-row-btn" onclick={() => showTransaction(row)}>
                      <strong>{row.party || row.title}</strong>
                      {#if row.party && row.title && row.title !== row.party}<span>{row.title}</span>{/if}
                    </button>
                  </td>
                  <td>{modeLabel(row)}</td>
                  <td class="num"><strong class="in">{formatPaise(row.cashInPaise)}</strong></td>
                </tr>
              {:else}
                <tr><td colspan="3" class="diary-empty">No money received today.</td></tr>
              {/each}
            </tbody>
            <tfoot>
              <tr>
                <td colspan="2"><strong>Total available</strong></td>
                <td class="num"><strong class="in">{formatPaise(totalAvailable)}</strong></td>
              </tr>
            </tfoot>
          </table>
        </div>
      </section>

      <section class="panel diary-sheet" aria-labelledby="money-out-heading">
        <div class="panel-heading diary-head">
          <h2 id="money-out-heading">Money out (Spent)</h2>
          <strong class="diary-total out">{formatPaise(summary.outflowPaise)}</strong>
        </div>
        <div class="diary-table-wrap">
          <table class="diary-table">
            <thead>
              <tr><th scope="col">Item / Person</th><th scope="col">Mode</th><th scope="col" class="num">Amount</th></tr>
            </thead>
            <tbody>
              {#each moneyOutRows as row (row.id)}
                <tr>
                  <td>
                    <button type="button" class="diary-row-btn" onclick={() => showTransaction(row)}>
                      <strong>{row.title}</strong>
                      {#if row.party && row.party !== row.title}<span>{row.party}</span>{/if}
                    </button>
                  </td>
                  <td>{modeLabel(row)}</td>
                  <td class="num"><strong>{formatPaise(row.cashOutPaise)}</strong></td>
                </tr>
              {:else}
                <tr><td colspan="3" class="diary-empty">Nothing spent today.</td></tr>
              {/each}
            </tbody>
            <tfoot>
              <tr>
                <td colspan="2"><strong>Total spent</strong></td>
                <td class="num"><strong class="out">{formatPaise(summary.outflowPaise)}</strong></td>
              </tr>
            </tfoot>
          </table>
        </div>
      </section>
    </div>

    <div class="balance-bar" aria-label="Closing balance">
      <div class="balance-math">
        <span>{formatPaise(totalAvailable)}</span>
        <span class="op">−</span>
        <span>{formatPaise(summary.outflowPaise)}</span>
        <span class="op">=</span>
      </div>
      <div class="balance-result">
        <span>Balance left</span>
        <strong>{formatPaise(register.closingPaise)}</strong>
      </div>
    </div>

    <section class="outstanding" aria-labelledby="outstanding-heading">
      <div><h2 id="outstanding-heading">Pending bills</h2><p>As of {isDateKey(date) ? formatDate(date) : 'today'}</p></div>
      <a href={resolve('/sales')}><span>Sales due</span><strong>{formatPaise(outstanding.customerPaise)}</strong></a>
      <a href={resolve('/purchases')}><span>Purchases due</span><strong>{formatPaise(outstanding.vendorPaise)}</strong></a>
    </section>
  {:else}
    <AdvanceList bind:this={advanceList} ondetails={showAdvance} onexpense={recordExpense} />
  {/if}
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
  title="Daily book"
  subtitle={isDateKey(date) ? `Date: ${formatDate(date)}` : 'Daily cash sheet'}
  filters={isDateKey(date) ? formatDate(date) : 'Selected day'}
  summary={[
    { label: 'Old balance', value: formatPaise(register.openingPaise) },
    { label: 'Money in', value: formatPaise(summary.inflowPaise) },
    { label: 'Spent', value: formatPaise(summary.outflowPaise) },
    { label: 'Balance left', value: formatPaise(register.closingPaise) }
  ]}
  columns={[
    { key: 'date', label: 'Date' },
    { key: 'item', label: 'Item / Person' },
    { key: 'mode', label: 'Mode' },
    { key: 'in', label: 'Money in', align: 'right' },
    { key: 'out', label: 'Spent', align: 'right' },
    { key: 'balance', label: 'Balance', align: 'right' }
  ]}
  rows={reportOpen ? dayRows.map(r => ({
    id: r.id,
    date: formatDate(r.date),
    item: r.party ? `${r.title} (${r.party})` : r.title,
    mode: modeLabel(r),
    in: r.cashInPaise ? formatPaise(r.cashInPaise) : '—',
    out: r.cashOutPaise ? formatPaise(r.cashOutPaise) : '—',
    balance: formatPaise(r.balancePaise)
  })) : []}
/>

<style>
  .report-heading { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 18px; margin-bottom: 20px; }
  .report-heading p { margin-top: 6px; color: var(--muted); font-size: var(--phone-body, 13px); }
  .heading-actions { display: flex; flex-wrap: wrap; gap: 10px; }
  .report-views { margin-bottom: 18px; }
  .date-bar { display: flex; flex-wrap: wrap; align-items: flex-end; gap: 10px; margin-bottom: 18px; }
  .date-input { width: 190px; }
  .date-actions { display: flex; gap: 6px; }
  .date-label { margin-left: auto; padding-bottom: 12px; color: var(--muted); font-size: var(--phone-label, 12px); }
  .review-notice { margin-bottom: 16px; }
  .review-notice button { margin-left: 8px; }
  .diary-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 18px; align-items: start; }
  .diary-sheet { overflow: hidden; }
  .diary-head { padding: 16px 20px; }
  .diary-total { font-size: 18px; font-weight: 700; font-variant-numeric: tabular-nums; }
  .in { color: var(--success); }
  .out { color: var(--danger); }
  .diary-table-wrap { overflow-x: auto; -webkit-overflow-scrolling: touch; }
  .diary-table { width: 100%; border-collapse: collapse; font-size: 13.5px; }
  .diary-table th { background: var(--table-header); color: var(--muted-foreground); font-size: 12px; font-weight: 600; text-align: left; padding: 10px 14px; border-top: 1px solid var(--border); border-bottom: 1px solid var(--border); border-right: 1px solid var(--border); white-space: nowrap; }
  .diary-table th:last-child, .diary-table td:last-child { border-right: 0; }
  .diary-table td { padding: 10px 14px; border-bottom: 1px solid var(--border); border-right: 1px solid var(--border); vertical-align: top; }
  .diary-table tbody tr:nth-child(even) { background: var(--table-header); }
  .diary-table tfoot td { background: var(--muted-surface); border-top: 2px solid var(--border); border-bottom: 0; padding: 12px 14px; font-variant-numeric: tabular-nums; }
  .num { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
  .old-balance-row td { background: var(--sage); font-weight: 600; }
  .diary-empty { text-align: center; color: var(--muted); padding: 22px 14px !important; }
  .diary-row-btn { display: grid; gap: 2px; padding: 0; min-height: 0; border: 0; background: transparent; text-align: left; color: inherit; width: 100%; }
  .diary-row-btn strong { font-weight: 500; font-size: 13.5px; }
  .diary-row-btn span { font-size: 11.5px; color: var(--muted); }
  .diary-row-btn:hover strong { color: var(--forest); text-decoration: underline; }
  .balance-bar { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 16px; margin-top: 18px; padding: 18px 24px; border: 2px solid var(--forest); border-radius: 10px; background: var(--sage); }
  .balance-math { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; font-size: 16px; font-weight: 500; font-variant-numeric: tabular-nums; color: var(--muted-foreground); }
  .balance-math .op { color: var(--forest); font-weight: 700; }
  .balance-result { text-align: right; }
  .balance-result span { display: block; font-size: 11px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.08em; color: var(--forest); }
  .balance-result strong { display: block; font-size: 26px; font-weight: 700; font-variant-numeric: tabular-nums; color: var(--forest); line-height: 1.2; }
  .outstanding { display: grid; grid-template-columns: minmax(0, 1.4fr) 1fr 1fr; align-items: center; gap: 20px; padding: 18px 0; margin-top: 12px; border-top: 1px solid var(--border); }
  .outstanding h2 { font-size: 13px; }
  .outstanding p, .outstanding a span { display: block; color: var(--muted); font-size: 11px; margin-top: 3px; }
  .outstanding a strong { display: block; font-size: 16px; font-weight: 600; margin-top: 3px; font-variant-numeric: tabular-nums; }
  .outstanding a:hover strong { text-decoration: underline; }
  .preparing { padding: 0 24px; }
  @media (max-width: 900px) { .diary-grid { grid-template-columns: 1fr; } }
  @media (max-width: 600px) {
    .report-heading { align-items: stretch; }
    .heading-actions { width: 100%; }
    .heading-actions > :global(button) { flex: 1; }
    .date-input { flex: 1; width: auto; min-width: 140px; }
    .date-label { display: none; }
    .balance-result { text-align: left; }
    .outstanding { grid-template-columns: 1fr 1fr; }
    .outstanding > div { grid-column: 1 / -1; }
  }
</style>
