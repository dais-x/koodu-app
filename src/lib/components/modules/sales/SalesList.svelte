<script>
  import Button from '$lib/components/ui/Button.svelte';
  import ResponsiveTable from '$lib/components/ui/ResponsiveTable.svelte';
  import PaymentStatus from './PaymentStatus.svelte';
  import { formatPaise, formatDate, formatWeight } from '$lib/utils/format.js';
  import { netWeightKg } from '$lib/utils/sales.js';
  import { contactLabel } from '$lib/utils/people.js';
  let { rows = [], ondetails = () => {}, oncollect = () => {}, rangeError = '' } = $props();
  const columns = [
    { key: 'date', label: 'Date' },
    { key: 'customer', label: 'Customer' },
    { key: 'pigs', label: 'Pigs', align: 'right' },
    { key: 'kg', label: 'Kg', align: 'right' },
    { key: 'rate', label: 'Rate', align: 'right' },
    { key: 'total', label: 'Total', align: 'right' },
    { key: 'paid', label: 'Paid', align: 'right' },
    { key: 'due', label: 'Due', align: 'right' },
    { key: 'status', label: 'Status' },
    { key: 'actions', label: 'Actions' }
  ];
</script>

<ResponsiveTable alwaysTable {rows} {columns} caption="Pig sales" emptyTitle={rangeError ? 'Adjust the date range' : 'No sales found'} emptyDescription={rangeError || 'Try another search, reset filters, or add a new sale.'}>
  {#snippet cellContent(sale, column)}
    {#if column.key === 'date'}{formatDate(sale.date)}
    {:else if column.key === 'customer'}<button type="button" class="sale-link" onclick={() => ondetails(sale.id)} aria-label={`View ${sale.code}, ${sale.contact ? contactLabel(sale.contact) : 'F. contact'}`}><strong>{sale.contact ? contactLabel(sale.contact) : 'Unknown contact'}</strong><span>{sale.code}</span></button>
    {:else if column.key === 'pigs'}{sale.pigCount || '—'}
    {:else if column.key === 'kg'}{formatWeight(sale.discountKg > 0 ? (netWeightKg(sale.weightKg, sale.discountKg) ?? sale.weightKg) : sale.weightKg)}{#if sale.discountKg > 0}<span class="sales-secondary">−{formatWeight(sale.discountKg)} disc</span>{/if}
    {:else if column.key === 'rate'}{formatPaise(sale.ratePaise)}
    {:else if column.key === 'total'}<strong class="sales-money">{formatPaise(sale.totalPaise)}</strong>
    {:else if column.key === 'paid'}<span class="sales-money">{formatPaise(sale.receivedPaise)}</span>
    {:else if column.key === 'due'}<strong class={['sales-money', { 'sales-due': sale.duePaise > 0 }]}>{formatPaise(sale.duePaise)}</strong>
    {:else if column.key === 'status'}<PaymentStatus status={sale.status} pigIcon />
    {:else}<div class="sales-row-actions"><Button variant="outline" onclick={() => ondetails(sale.id)} aria-label={`View ${sale.code}`}>View</Button>{#if sale.duePaise > 0}<Button variant="default" onclick={() => oncollect(sale.id)} aria-label={`Collect payment for ${sale.code}`}>Collect</Button>{/if}</div>{/if}
  {/snippet}
</ResponsiveTable>
