<script>
  import ResponsiveTable from '$lib/components/ui/ResponsiveTable.svelte';
  import { sourceName } from '$lib/utils/report.js';
  import { formatDate, formatPaise } from '$lib/utils/format.js';
  let { rows = [], ondetails = () => {}, modes = [], dateError = '' } = $props();
  const columns = [
    { key: 'date', label: 'Date' },
    { key: 'transaction', label: 'Transaction' },
    { key: 'out', label: 'Debit (−)', align: 'right' },
    { key: 'in', label: 'Credit (+)', align: 'right' },
    { key: 'balance', label: 'Running balance', align: 'right' }
  ];
  const modeName = id => modes.find(mode => mode.id === id)?.name ?? (id ? 'Unknown mode' : 'Not recorded');
</script>

<ResponsiveTable {rows} {columns} caption="Running balance register" emptyTitle={dateError ? 'Choose a report date' : 'No transactions found'} emptyDescription={dateError || 'Try another date or reset the filters. Payments recorded in Sales, Purchases and Fleet appear here.'}>
  {#snippet cellContent(row, column)}
    {#if column.key === 'date'}{formatDate(row.date)}
    {:else if column.key === 'transaction'}<button class="report-link" onclick={() => ondetails(row)} aria-label={`View ${row.reference}, ${row.title}`}><strong>{row.title}</strong><span>{row.reference} · {sourceName(row.source)}</span></button><span class="report-secondary">{row.party}</span>
      <span class="report-secondary">{row.categoryName} · {row.source === 'advance-expenses' ? 'Advance balance' : modeName(row.paymentModeId)}</span>
      {#if row.fundedPaise > 0}<span class="report-secondary">{formatPaise(row.fundedPaise)} from advance · already counted</span>{/if}
    {:else if column.key === 'in'}<strong class="report-money register-movement">{row.cashInPaise ? `+${formatPaise(row.cashInPaise)}` : '—'}</strong>
    {:else if column.key === 'out'}<strong class="report-money register-movement">{row.cashOutPaise ? `−${formatPaise(row.cashOutPaise)}` : '—'}</strong>
    {:else}<strong class="report-money">{formatPaise(row.balancePaise)}</strong>{/if}
  {/snippet}
</ResponsiveTable>
