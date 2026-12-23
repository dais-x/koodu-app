<script>
  import { resolve } from '$app/paths';
  import { tick } from 'svelte';
  import Modal from '$lib/components/ui/Modal.svelte';
  import Button from '$lib/components/ui/Button.svelte';
  import Badge from '$lib/components/ui/Badge.svelte';
  import { getFarmDemo } from '$lib/stores/context.js';
  import { buildLedger, sourceName } from '$lib/utils/report.js';
  import { formatDate, formatPaise } from '$lib/utils/format.js';
  let { onadvance = () => {}, onedit = () => {}, onnotify = () => {} } = $props();
  const demo = getFarmDemo(); let open = $state(false); let id = $state('');
  let confirmOpen = $state(false); let removeError = $state('');
  let ledger = $derived(buildLedger(demo)); let row = $derived(ledger.transactions.find(item => item.id === id));
  let matches = $derived(ledger.assessment.matches.filter(match => match.transactionId === id && match.appliedPaise > 0));
  let mode = $derived(row?.source === 'advance-expenses' ? 'From advance balance' : demo.masters.payments.find(item => item.id === row?.paymentModeId)?.name ?? (row?.paymentModeId ? 'Unknown mode' : 'Not recorded'));
  let directAdvance = $derived(row?.source === 'advance-expenses' ? demo.cashAdvances.find(item => item.id === row.advanceId) : null);
  let editHref = $derived.by(() => {
    if (!row || !['sales', 'purchases', 'salary', 'fleet'].includes(row.source)) return '';
    if (row.source === 'sales') return `/sales?collection=${encodeURIComponent(row.originalId)}`;
    if (row.source === 'purchases') return `/purchases?payment=${encodeURIComponent(row.originalId)}`;
    if (row.source === 'salary') return `/fleet?salary=${encodeURIComponent(row.originalId)}`;
    return row.tripId ? `/fleet?trip=${encodeURIComponent(row.tripId)}` : '';
  });
  export function show(transactionId) { id = transactionId; removeError = ''; open = true; }
  async function advance(advanceId) { open = false; await tick(); onadvance(advanceId); }
  async function edit() { if (!row) return; const current = row; open = false; await tick(); onedit(current); }
  function askRemove() { removeError = ''; confirmOpen = true; }
  async function removeManual() {
    const result = await demo.removeManualTransaction(row.originalId);
    if (result?.ok === false) { removeError = result.error || 'This transaction is no longer available.'; return; }
    confirmOpen = false; open = false; onnotify('Transaction removed. Balance updated.');
  }
</script>

<Modal busy={Boolean(demo.saving)} bind:open title={row?.reference ?? 'Transaction details'} description={row ? `${sourceName(row.source)} · ${formatDate(row.date)}` : 'Source transaction'}>
  {#if row}
    <Badge tone={row.kind === 'income' ? 'success' : 'neutral'}>{row.kind === 'income' ? 'Income' : 'Expense'}</Badge>
    <h3 class="title">{row.title}</h3>
    <dl class="report-breakdown"><div><dt>Person / business</dt><dd>{row.party}</dd></div><div><dt>Category</dt><dd>{row.categoryName}</dd></div><div><dt>Payment mode</dt><dd>{mode}</dd></div><div><dt>Recorded amount</dt><dd class="report-money">{formatPaise(row.amountPaise)}</dd></div>
      {#if row.fundedPaise > 0}<div><dt>Funded from advances</dt><dd>{formatPaise(row.fundedPaise)}</dd></div>{/if}
      <div><dt>{row.direction === 'in' ? 'Money in on this date' : 'Additional money out on this date'}</dt><dd class="report-money">{formatPaise(row.direction === 'in' ? row.cashInPaise : row.cashOutPaise)}</dd></div>
    </dl>
    {#if matches.length}<section class="report-detail-section"><h3>Advance funding</h3>{#each matches as match (match.id)}<div class="funding"><button class="report-text-link" onclick={() => advance(match.advanceId)}>{match.advance.code} · {formatDate(match.advance.date)}</button><span>{formatPaise(match.appliedPaise)}</span></div>{/each}<p class="report-hint">The advance is counted on its own date. This expense adds only the amount paid separately.</p></section>{/if}
    {#if directAdvance}<section class="report-detail-section"><h3>Paid from advance</h3><button class="report-text-link" onclick={() => advance(directAdvance.id)}>{directAdvance.code} · {directAdvance.partyName}</button><p class="report-hint">This spending reduces the advance balance. The money was already counted when the advance was given.</p></section>{/if}
    {#if row.notes && row.source !== 'manual'}<section class="report-detail-section"><h3>Notes</h3><p class="report-notes">{row.notes}</p></section>{/if}
    <p class="report-hint source-note">Review or change this record in its source module.{#if row.source === 'fleet'} Trip payment modes were not captured in Fleet.{/if}</p>
  {:else}<p class="report-hint">This source transaction is no longer available.</p>{/if}
  {#snippet footer()}{#if row?.source === 'manual'}<button class="report-remove-link" disabled={demo.canWrite === false || Boolean(demo.saving)} onclick={askRemove}>Remove</button>{/if}<Button disabled={Boolean(demo.saving)} variant="outline" onclick={() => open = false}>Close</Button>{#if directAdvance}<Button onclick={() => advance(directAdvance.id)}>View advance</Button>{/if}{#if row && ['manual', 'advance-expenses'].includes(row.source)}<Button disabled={demo.canWrite === false} onclick={edit}>{row.source === 'manual' ? 'Edit transaction' : 'Edit expense'}</Button>{:else if row && editHref}<a class="source-link" href={resolve(editHref)}>Edit in {row.source === 'sales' ? 'Sales' : row.source === 'purchases' ? 'Purchases' : 'Fleet'}</a>{/if}{/snippet}
</Modal>

<Modal busy={Boolean(demo.saving)} bind:open={confirmOpen} title="Remove this transaction?" description={row ? `${formatPaise(row.amountPaise)} · ${formatDate(row.date)} · ${row.party}` : 'Confirm removal'}>
  <p class="report-hint">This removes the manual transaction and recalculates the running cash balance.</p>
  {#if removeError}<p class="request-error" role="alert">{removeError}</p>{/if}
  {#snippet footer()}<Button disabled={Boolean(demo.saving)} variant="outline" onclick={() => confirmOpen = false}>Keep transaction</Button><Button loading={Boolean(demo.saving)} disabled={demo.canWrite === false} variant="danger" onclick={removeManual}>Remove transaction</Button>{/snippet}
</Modal>

<style>
  .title { margin: 16px 0 20px; font-size: 14px; overflow-wrap: anywhere; }
  .funding { display: flex; justify-content: space-between; align-items: center; gap: 16px; font-size: var(--phone-label, 12px); }
  .source-note { margin-top: 20px; }
  .source-link { display: inline-flex; align-items: center; justify-content: center; min-height: 44px; padding: 10px 16px; border-radius: 6px; background: var(--primary); color: var(--primary-foreground); font-size: var(--phone-label, 12px); }
</style>
