<script>
  import { tick } from 'svelte';
  import Modal from '$lib/components/ui/Modal.svelte';
  import Input from '$lib/components/ui/Input.svelte';
  import Select from '$lib/components/ui/Select.svelte';
  import Button from '$lib/components/ui/Button.svelte';
  import { getFarmDemo } from '$lib/stores/context.js';
  import { sourceTransactions, assessAdvanceMatches, advanceMatchSources } from '$lib/utils/report.js';
  import { formatDate, formatPaise } from '$lib/utils/format.js';
  let { onnotify = () => {}, ondone = () => {} } = $props();
  const demo = getFarmDemo(); const uid = $props.id();
  let open = $state(false); let id = $state(''); let advanceId = $state(''); let transactionId = $state('');
  let amount = $state(undefined); let query = $state(''); let errors = $state({});
  let advance = $derived(demo.cashAdvances.find(record => record.id === advanceId));
  let transactions = $derived(sourceTransactions(demo));
  let assessment = $derived(assessAdvanceMatches(demo, transactions, id));
  let available = $derived(Math.max(0, (advance?.amountPaise ?? 0) - (assessment.usedAdvance.get(advanceId) ?? 0)));
  let eligible = $derived(transactions.filter(row => row.kind === 'expense' && advanceMatchSources.includes(row.source) && row.date >= (advance?.date ?? '')
    && (row.id === transactionId || (!demo.advanceMatches.some(match => match.id !== id && match.advanceId === advanceId && match.transactionId === row.id) && row.amountPaise > (assessment.usedExpense.get(row.id) ?? 0)))));
  let options = $derived(eligible.filter(row => row.id === transactionId || `${row.reference} ${row.title} ${row.party}`.toLowerCase().includes(query.trim().toLowerCase()))
    .sort((a, b) => b.date.localeCompare(a.date)).map(row => ({ value: row.id, label: `${formatDate(row.date)} · ${row.reference} · ${row.title} · ${formatPaise(row.amountPaise - (assessment.usedExpense.get(row.id) ?? 0))} available` })));
  let expense = $derived(transactions.find(row => row.id === transactionId));
  let maximum = $derived(Math.max(0, Math.min(available, (expense?.amountPaise ?? 0) - (assessment.usedExpense.get(transactionId) ?? 0))));
  export function show(recordId, matchId = '') {
    const match = demo.advanceMatches.find(item => item.id === matchId);
    advanceId = recordId; id = matchId; transactionId = match?.transactionId ?? ''; amount = match ? match.amountPaise / 100 : undefined;
    query = ''; errors = {}; open = true;
  }
  function done() { ondone(advanceId); }
  async function save(event) {
    event.preventDefault(); const form = event.currentTarget;
    const result = await demo.saveAdvanceMatch({ id, advanceId, transactionId, amount });
    if (!result.ok) { errors = result.errors; await tick(); form.querySelector('[aria-invalid="true"], [role="alert"]')?.focus(); return; }
    open = false; onnotify('Expense match saved. Cash flow recalculated.');
  }
</script>

<Modal busy={Boolean(demo.saving)} bind:open onclose={done} title={id ? 'Edit expense link' : 'Link an existing expense'} description={advance ? `${advance.code} · ${advance.partyName}` : 'Outgoing advance'}>
  <form id={`${uid}-form`} class="report-form" onsubmit={save} novalidate>
    <div class="report-callout">Advance available to match: <strong>{formatPaise(available)}</strong></div>
    <Input label="Find an expense" type="search" bind:value={query} placeholder="Reference, expense or person…" />
    <Select label="Existing expense / payment" bind:value={transactionId} {options} placeholder="Choose an expense" required error={errors.transactionId} />
    {#if !options.length}<p class="report-hint">No recorded expenses to link here. Your advance is already saved. Use Record expense on the advance to add new spending directly.</p>{/if}
    {#if expense}<p class="report-hint">{expense.party} · {formatDate(expense.date)} · Recorded {formatPaise(expense.amountPaise)}</p>{/if}
    <div><Input label="Amount funded by this advance (₹)" type="number" inputmode="decimal" min="0.01" step="0.01" bind:value={amount} required error={errors.amount} />{#if maximum > 0}<button type="button" class="report-text-link" onclick={() => amount = maximum / 100}>Use available {formatPaise(maximum)}</button>{/if}</div>
    {#if errors.record}<p class="report-error" role="alert" tabindex="-1">{errors.record}</p>{/if}
    <p class="report-hint">The expense stays in its original module. This match marks its funding so only the remaining amount counts as additional money out.</p>
  </form>
  {#snippet footer()}<Button disabled={Boolean(demo.saving)} variant="outline" onclick={() => open = false}>Back to advance</Button><Button loading={Boolean(demo.saving)} disabled={demo.canWrite === false || !transactionId} type="submit" form={`${uid}-form`}>Link expense</Button>{/snippet}
</Modal>
