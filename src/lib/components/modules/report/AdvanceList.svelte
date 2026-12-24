<script>
  import Input from '$lib/components/ui/Input.svelte';
  import Select from '$lib/components/ui/Select.svelte';
  import Badge from '$lib/components/ui/Badge.svelte';
  import Button from '$lib/components/ui/Button.svelte';
  import Icon from '$lib/components/ui/Icon.svelte';
  import ResponsiveTable from '$lib/components/ui/ResponsiveTable.svelte';
  import TableReportModal from '$lib/components/ui/TableReportModal.svelte';
  import { getFarmDemo } from '$lib/stores/context.js';
  import { assessAdvanceMatches } from '$lib/utils/report.js';
  import { formatDate, formatPaise } from '$lib/utils/format.js';
  import { personLabel } from '$lib/utils/people.js';
  let { ondetails = () => {}, onexpense = () => {} } = $props();
  const demo = getFarmDemo(); let query = $state(''); let status = $state('all'); let filtersOpen = $state(false); let reportOpen = $state(false);
  const statuses = [{ value: 'all', label: 'All advances' }, { value: 'unmatched', label: 'Has balance remaining' }, { value: 'used', label: 'Used in full' }, { value: 'review', label: 'Needs review' }, { value: 'in', label: 'Received' }];
  const columns = [{ key: 'date', label: 'Date' }, { key: 'advance', label: 'Advance / purpose' }, { key: 'person', label: 'Given to / received from' }, { key: 'amount', label: 'Amount', align: 'right' }, { key: 'balance', label: 'Balance', align: 'right' }, { key: 'actions', label: 'Actions' }];
  export function reset() { query = ''; status = 'all'; filtersOpen = false; }
  let assessment = $derived(assessAdvanceMatches(demo));
  let rows = $derived(demo.cashAdvances.map(record => {
    const partyPerson = record.partyId ? demo.employees.find(person => person.id === record.partyId) : null;
    const partyDisplay = partyPerson ? personLabel(partyPerson) : record.partyName;
    return { ...record, partyDisplay, fundedPaise: assessment.usedAdvance.get(record.id) ?? 0, review: assessment.issues.some(match => match.advanceId === record.id) };
  })
    .filter(record => `${record.code} ${record.partyDisplay} ${record.partyName} ${record.purpose} ${record.notes}`.toLowerCase().includes(query.trim().toLowerCase())
      && (status === 'all' || (status === 'in' && record.direction === 'in') || (status === 'review' && record.review) || (status === 'used' && record.direction === 'out' && record.amountPaise === record.fundedPaise) || (status === 'unmatched' && record.direction === 'out' && record.amountPaise > record.fundedPaise)))
    .sort((a, b) => b.date.localeCompare(a.date) || b.code.localeCompare(a.code)));
  let reportRows = $derived(reportOpen ? rows.map(r => ({
    id: r.id,
    date: formatDate(r.date),
    advance: `${r.code}\n${r.purpose}`,
    person: r.partyDisplay,
    direction: r.direction === 'out' ? 'Given' : 'Received',
    amount: formatPaise(r.amountPaise),
    balance: r.direction === 'in' ? '—' : formatPaise(r.amountPaise - r.fundedPaise)
  })) : []);
</script>

<section class="panel" aria-labelledby="advance-history-heading">
  <div class="panel-heading">
    <div><h2 id="advance-history-heading">Advances</h2><p>All dates · Available balances at a glance.</p></div>
    <Button variant="outline" onclick={() => reportOpen = true}><Icon name="Printer" size={16} />Print report</Button>
  </div>
  <details class="advance-filters" bind:open={filtersOpen}><summary>Search &amp; filter advances{#if query || status !== 'all'} · active{/if}</summary><div class="filters"><Input label="Search advances" type="search" bind:value={query} placeholder="Person, purpose or reference…" /><Select label="Advance status" bind:value={status} options={statuses} /></div></details>
  <ResponsiveTable {rows} {columns} caption="Advances across all dates" emptyTitle={demo.cashAdvances.length ? 'No matching advances' : 'No advances yet'} emptyDescription={demo.cashAdvances.length ? 'Try another name or reset the filters.' : 'Record money given to a person or supplier. Add the expenses later.'}>
    {#snippet cellContent(record, column)}
      {#if column.key === 'date'}{formatDate(record.date)}
      {:else if column.key === 'advance'}<button class="report-link" onclick={() => ondetails(record.id)} aria-label={`View ${record.code}, ${record.purpose}`}><strong>{record.purpose}</strong><span>{record.code}</span></button>
      {:else if column.key === 'person'}<span>{record.partyDisplay}</span>
      {:else if column.key === 'amount'}<strong class="report-money">{formatPaise(record.amountPaise)}</strong><span class="report-secondary">{record.direction === 'out' ? 'Given · Money out' : 'Received · Money in'}</span>
      {:else if column.key === 'balance'}{#if record.direction === 'in'}<span class="report-secondary">Money received</span>{:else}<strong class="report-money">{formatPaise(record.amountPaise - record.fundedPaise)}</strong><span class="report-secondary"><Badge tone={record.review ? 'warning' : record.fundedPaise === record.amountPaise ? 'success' : 'neutral'}>{record.review ? 'Needs review' : record.fundedPaise === record.amountPaise ? 'Used in full' : 'Available to spend'}</Badge></span>{/if}
      {:else if record.direction === 'out' && record.amountPaise > record.fundedPaise}<Button variant="outline" disabled={demo.canWrite === false} onclick={() => onexpense(record.id)} aria-label={`Record expense from ${record.code}`}>Record expense</Button>{:else}<button class="report-text-link" onclick={() => ondetails(record.id)}>View details</button>{/if}
    {/snippet}
  </ResponsiveTable>
  <div class="report-footer"><span role="status">Showing {rows.length} of {demo.cashAdvances.length} advances · All dates</span>{#if query || status !== 'all'}<button onclick={() => { query = ''; status = 'all'; }}>Reset filters</button>{/if}</div>
</section>

<TableReportModal
  bind:open={reportOpen}
  title="Cash advances report"
  subtitle="Advances given, received and remaining balances"
  filters={`Status: ${status}${query ? ` · Search: "${query}"` : ''}`}
  summary={[
    { label: 'Advances', value: String(rows.length) },
    { label: 'Total given', value: formatPaise(rows.filter(r => r.direction === 'out').reduce((s, r) => s + r.amountPaise, 0)) },
    { label: 'Remaining balance', value: formatPaise(rows.filter(r => r.direction === 'out').reduce((s, r) => s + (r.amountPaise - r.fundedPaise), 0)) }
  ]}
  columns={[
    { key: 'date', label: 'Date' },
    { key: 'advance', label: 'Advance / purpose' },
    { key: 'person', label: 'Person' },
    { key: 'direction', label: 'Type' },
    { key: 'amount', label: 'Amount', align: 'right' },
    { key: 'balance', label: 'Balance', align: 'right' }
  ]}
  rows={reportRows}
/>

<style>
  .filters { display: grid; grid-template-columns: minmax(0, 1fr) 180px; gap: 12px; padding: 20px 24px; }
  .advance-filters > summary { min-height: 44px; padding: 14px 24px; color: var(--muted); font-size: var(--phone-label, 12px); cursor: pointer; }
  @media (max-width: 600px) { .filters { grid-template-columns: 1fr; padding: 18px; } }
</style>
