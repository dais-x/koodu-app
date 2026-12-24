<script>
  import Button from '$lib/components/ui/Button.svelte';
  import ResponsiveTable from '$lib/components/ui/ResponsiveTable.svelte';
  import PaymentStatus from './PaymentStatus.svelte';
  import { formatPaise, formatDate, formatWeight } from '$lib/utils/format.js';
  import { netWeightKg, saleCountSummary } from '$lib/utils/sales.js';
  import { contactLabel } from '$lib/utils/people.js';
  let { rows = [], ondetails = () => {}, oncollect = () => {}, rangeError = '' } = $props();
  const columns = [
    { key: 'date', label: 'Date' },
    { key: 'customer', label: 'Customer' },
    { key: 'pigs', label: 'Qty', align: 'right' },
    { key: 'kg', label: 'Kg', align: 'right' },
    { key: 'total', label: 'Total', align: 'right' },
    { key: 'paid', label: 'Paid', align: 'right' },
    { key: 'due', label: 'Due', align: 'right' },
    { key: 'status', label: 'Status' },
    { key: 'actions', label: 'Actions' }
  ];
  function totalNetKg(sale) {
    const pNet = sale.weightKg > 0 ? (netWeightKg(sale.weightKg, sale.discountKg) ?? sale.weightKg) : 0;
    const plNet = sale.pigletWeightKg > 0 ? (netWeightKg(sale.pigletWeightKg, sale.pigletDiscountKg) ?? sale.pigletWeightKg) : 0;
    const dNet = sale.damagedWeightKg > 0 ? (netWeightKg(sale.damagedWeightKg, sale.damagedDiscountKg) ?? sale.damagedWeightKg) : 0;
    return Math.round((pNet + plNet + dNet) * 100) / 100;
  }
  function totalDiscKg(sale) {
    return Math.round(((sale.discountKg ?? 0) + (sale.pigletDiscountKg ?? 0) + (sale.damagedDiscountKg ?? 0)) * 100) / 100;
  }
</script>

<ResponsiveTable alwaysTable {rows} {columns} caption="Pig sales" emptyTitle={rangeError ? 'Adjust the date range' : 'No sales found'} emptyDescription={rangeError || 'Try another search, reset filters, or add a new sale.'}>
  {#snippet cellContent(sale, column)}
    {#if column.key === 'date'}{formatDate(sale.date)}
    {:else if column.key === 'customer'}<button type="button" class="sale-link" onclick={() => ondetails(sale.id)} aria-label={`View ${sale.code}, ${sale.contact ? contactLabel(sale.contact) : 'F. contact'}`}><strong>{sale.contact ? contactLabel(sale.contact) : 'Unknown contact'}</strong><span>{sale.code}</span></button>
    {:else if column.key === 'pigs'}{saleCountSummary(sale)}
    {:else if column.key === 'kg'}{@const disc = totalDiscKg(sale)}{formatWeight(totalNetKg(sale))}{#if disc > 0}<span class="sales-secondary">−{formatWeight(disc)} disc</span>{/if}
    {:else if column.key === 'total'}<strong class="sales-money">{formatPaise(sale.totalPaise)}</strong>
    {:else if column.key === 'paid'}<span class="sales-money">{formatPaise(sale.receivedPaise)}</span>
    {:else if column.key === 'due'}<strong class={['sales-money', { 'sales-due': sale.duePaise > 0 }]}>{formatPaise(sale.duePaise)}</strong>
    {:else if column.key === 'status'}<PaymentStatus status={sale.status} pigIcon />
    {:else}<div class="sales-row-actions"><Button variant="outline" onclick={() => ondetails(sale.id)} aria-label={`View ${sale.code}`}>View</Button>{#if sale.duePaise > 0}<Button variant="default" onclick={() => oncollect(sale.id)} aria-label={`Collect payment for ${sale.code}`}>Collect</Button>{/if}</div>{/if}
  {/snippet}
</ResponsiveTable>
