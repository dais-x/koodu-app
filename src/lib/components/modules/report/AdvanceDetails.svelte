<script>
  import { resolve } from '$app/paths';
  import { tick } from 'svelte';
  import Modal from '$lib/components/ui/Modal.svelte';
  import Button from '$lib/components/ui/Button.svelte';
  import Badge from '$lib/components/ui/Badge.svelte';
  import { getFarmDemo } from '$lib/stores/context.js';
  import { assessAdvanceMatches } from '$lib/utils/report.js';
  import { formatDate, formatPaise } from '$lib/utils/format.js';
  let { onedit = () => {}, onmatch = () => {}, onexpense = () => {}, onnotify = () => {} } = $props();
  const demo = getFarmDemo();
  let open = $state(false); let id = $state(''); let confirmOpen = $state(false);
  let pendingMatch = $state(''); let pendingExpense = $state(''); let removeError = $state('');
  let record = $derived(demo.cashAdvances.find(item => item.id === id));
  let assessment = $derived(assessAdvanceMatches(demo));
  let matches = $derived(assessment.matches.filter(match => match.advanceId === id));
  let spending = $derived(demo.advanceExpenses.filter(expense => expense.advanceId === id).sort((a,b) => b.date.localeCompare(a.date)));
  let used = $derived(assessment.usedAdvance.get(id) ?? 0);
  let mode = $derived(demo.masters.payments.find(item => item.id === record?.paymentModeId)?.name ?? 'Not recorded');
  export function show(recordId) { id = recordId; open = true; }
  async function edit() { open = false; await tick(); onedit(id); }
  async function expense(expenseId = '') { open = false; await tick(); onexpense(id, expenseId); }
  async function match(matchId = '') { open = false; await tick(); onmatch(id, matchId); }
  async function requestRemove(matchId = '', expenseId = '') { pendingMatch = matchId; pendingExpense = expenseId; removeError = ''; open = false; await tick(); confirmOpen = true; }
  function restore() { if (record) open = true; }
  async function remove() {
    const result = pendingExpense ? await demo.removeAdvanceExpense(pendingExpense) : pendingMatch ? await demo.removeAdvanceMatch(pendingMatch) : await demo.removeCashAdvance(id);
    if (result?.ok === false || result === false) { removeError = result?.error || 'This record is no longer available.'; return; }
    confirmOpen = false;
    onnotify(pendingExpense ? 'Expense removed. The balance is available again.' : pendingMatch ? 'Expense link removed. The original payment is kept.' : 'Advance and its recorded spending removed.');
  }
</script>

<Modal busy={Boolean(demo.saving)} bind:open title={record ? `${record.code} · Advance` : 'Advance'} description={record?.partyName ?? 'Advance details'}>
  {#if record}
    <div class="advance-heading"><Badge tone="pink">{record.direction === 'out' ? 'Money given' : 'Money received'}</Badge><span>{formatDate(record.date)}</span></div>
    <h3 class="purpose">{record.purpose}</h3>
    {#if record.direction === 'out'}<div class="balance-card"><span>Balance remaining</span><strong>{formatPaise(record.amountPaise - used)}</strong><small>{formatPaise(used)} spent from {formatPaise(record.amountPaise)} given</small></div>{/if}
    <dl class="report-breakdown"><div><dt>{record.direction === 'out' ? 'Advance given' : 'Advance received'}</dt><dd class="report-money">{formatPaise(record.amountPaise)}</dd></div><div><dt>Payment mode</dt><dd>{mode}</dd></div></dl>
    {#if record.notes}<section class="report-detail-section"><h3>Note</h3><p class="report-notes">{record.notes}</p></section>{/if}
    {#if record.direction === 'out'}
      <section class="report-detail-section"><h3>Spending ({spending.length + matches.length})</h3>
        {#if !spending.length && !matches.length}<p class="report-hint">Nothing spent yet. This advance is saved and ready to use whenever an expense comes up.</p>{/if}
        <ul>{#each spending as item (item.id)}<li><div class="spending-line"><strong>{item.description}</strong><span>{formatPaise(item.amountPaise)}</span></div><span class="report-secondary">{formatDate(item.date)}{#if item.paidTo} · {item.paidTo}{/if}</span>{#if item.notes}<p class="report-notes">{item.notes}</p>{/if}<div class="match-actions"><button disabled={demo.canWrite === false} class="report-text-link" onclick={() => expense(item.id)}>Edit expense</button><button disabled={demo.canWrite === false} class="report-remove-link" onclick={() => requestRemove('', item.id)}>Remove expense</button></div></li>{/each}
        {#each matches as item (item.id)}<li><div class="spending-line"><strong>{item.expense?.title ?? 'Linked expense is unavailable'}</strong><span>{formatPaise(item.appliedPaise)}</span></div><span class="report-secondary">{item.expense ? `${formatDate(item.expense.date)} · ${item.expense.reference}` : 'Needs review'}</span>{#if item.issue}<p class="report-callout warning">{item.issue}</p>{/if}<div class="match-actions"><button disabled={demo.canWrite === false} class="report-text-link" onclick={() => match(item.id)}>Edit link</button><button disabled={demo.canWrite === false} class="report-remove-link" onclick={() => requestRemove(item.id)}>Remove link</button></div></li>{/each}</ul>
      </section>
      <details class="existing-expense"><summary>Paying a supplier or already recorded the expense?</summary><p class="report-hint">For a supplier purchase, choose this advance as the payment source. If the expense is already in Purchases or Fleet, link it here instead of adding it twice.</p><div class="other-actions"><a class="report-text-link" href={resolve(`/purchases?advance=${encodeURIComponent(id)}`)}>Record supplier purchase</a><button class="report-text-link" disabled={demo.canWrite === false || record.amountPaise <= used} onclick={() => match()}>Link existing expense</button></div></details>
    {:else}<p class="report-callout">Recorded as money received in advance, separate from sales.</p>{/if}
  {:else}<p class="report-hint">This advance is no longer available.</p>{/if}
  {#snippet footer()}{#if record}<button class="report-remove-link" disabled={demo.canWrite === false} onclick={() => requestRemove()}>Remove advance</button>{/if}<Button variant="outline" disabled={Boolean(demo.saving)} onclick={() => open = false}>Close</Button>{#if record}<Button variant="ghost" disabled={demo.canWrite === false} onclick={edit}>Edit</Button>{#if record.direction === 'out' && record.amountPaise > used}<Button disabled={demo.canWrite === false} onclick={() => expense()}>Record expense</Button>{/if}{/if}{/snippet}
</Modal>

<Modal busy={Boolean(demo.saving)} bind:open={confirmOpen} onclose={restore} title={pendingExpense ? 'Remove this expense?' : pendingMatch ? 'Remove this expense link?' : 'Remove this advance?'} description={record?.code ?? 'Confirm removal'}>
  <p class="report-hint">{pendingExpense ? 'The amount will become available in this advance again. The original advance payment stays recorded.' : pendingMatch ? 'The original expense stays recorded and counts as a separate payment again.' : 'This removes the advance and spending recorded directly from it. Linked purchases and fleet payments are kept.'}</p>
  {#if removeError}<p class="request-error" role="alert">{removeError}</p>{/if}
  {#snippet footer()}<Button variant="outline" disabled={Boolean(demo.saving)} onclick={() => confirmOpen = false}>Keep it</Button><Button variant="danger" loading={Boolean(demo.saving)} disabled={demo.canWrite === false} onclick={remove}>Remove {pendingExpense ? 'expense' : pendingMatch ? 'link' : 'advance'}</Button>{/snippet}
</Modal>

<style>
  .advance-heading, .spending-line { display: flex; align-items: center; justify-content: space-between; gap: 16px; } .advance-heading { margin-bottom: 16px; }
  .advance-heading > span { color: var(--muted); font-size: var(--phone-label, 12px); } .purpose { font-size: 14px; margin-bottom: 20px; overflow-wrap: anywhere; }
  .balance-card { display: grid; gap: 8px; padding: 18px; border: 1px solid var(--border); border-radius: 8px; background: var(--sage); margin-bottom: 20px; }
  .balance-card > span, small { color: var(--muted); font-size: var(--phone-caption, 11px); } .balance-card strong { font-size: 26px; font-weight: 600; font-variant-numeric: tabular-nums; }
  ul { list-style: none; padding: 0; margin: 0; } li { padding: 14px 0; border-bottom: 1px solid var(--border); } .spending-line { font-size: var(--phone-label, 12px); } .spending-line strong { font-weight: 500; overflow-wrap: anywhere; } .spending-line > span { flex-shrink: 0; font-variant-numeric: tabular-nums; }
  .match-actions, .other-actions { display: flex; flex-wrap: wrap; gap: 18px; } .existing-expense { border-top: 1px solid var(--border); margin-top: 20px; padding-top: 8px; }
  summary { cursor: pointer; min-height: 44px; padding: 12px 0; color: var(--muted); font-size: var(--phone-label, 12px); }
</style>
