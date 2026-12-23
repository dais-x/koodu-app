<script>
  import Button from '$lib/components/ui/Button.svelte';
  import ResponsiveTable from '$lib/components/ui/ResponsiveTable.svelte';
  import PaymentStatus from './PaymentStatus.svelte';
  import { formatPaise, formatDate, formatWeight } from '$lib/utils/format.js';
  import { netWeightKg } from '$lib/utils/sales.js';
  let { rows = [], ondetails = () => {}, oncollect = () => {}, rangeError = '' } = $props();
  const columns = [{ key: 'sale', label: 'Sale / customer' }, { key: 'weight', label: 'Weight & rate', align: 'right' }, { key: 'total', label: 'Sale total', align: 'right' }, { key: 'balance', label: 'Received / due', align: 'right' }, { key: 'status', label: 'Payment status', mobileFullWidth: true }];
</script>

<ResponsiveTable {rows} {columns} cardsOnTablet caption="Pig sales history and payment balances" emptyTitle={rangeError ? 'Adjust the date range' : 'No sales found'} emptyDescription={rangeError || 'Try another search, reset the filters, or add a new sale.'}>
  {#snippet cellContent(sale, column)}
    {#if column.key === 'sale'}<button class="sale-link" onclick={() => ondetails(sale.id)} aria-label={`View ${sale.code}, ${sale.customer?.name ?? 'customer'}`}><span>{sale.code}</span><strong>{sale.customer?.name ?? 'Unknown customer'}</strong></button><span class="sales-secondary">{formatDate(sale.date)}</span>
    {:else if column.key === 'weight'}<span>{#if sale.pigCount}{sale.pigCount} {sale.pigCount === 1 ? 'pig' : 'pigs'} · {/if}{formatWeight(sale.discountKg > 0 ? (netWeightKg(sale.weightKg, sale.discountKg) ?? sale.weightKg) : sale.weightKg)}</span><span class="sales-secondary">{#if sale.discountKg > 0}{formatWeight(sale.weightKg)} − {formatWeight(sale.discountKg)} · {/if}{formatPaise(sale.ratePaise)} / kg</span>
    {:else if column.key === 'total'}<strong class="sales-money">{formatPaise(sale.totalPaise)}</strong>
    {:else if column.key === 'balance'}<span class="sales-money">{formatPaise(sale.receivedPaise)}</span><span class={['sales-secondary', { 'sales-due': sale.duePaise > 0 }]}>Due {formatPaise(sale.duePaise)}</span>
    {:else}<div class="sales-row-actions"><PaymentStatus status={sale.status} pigIcon />{#if sale.duePaise > 0}<Button variant="outline" onclick={() => oncollect(sale.id)} aria-label={`Record collection for ${sale.code}`}>Collect</Button>{/if}</div>{/if}
  {/snippet}
</ResponsiveTable>

<style>
  .sale-link { display: grid; align-content: center; gap: 3px; padding: 0; border: 0; background: transparent; text-align: left; }
  .sale-link > span { color: var(--forest); font-size: var(--phone-caption, 11px); font-weight: 500; }
  .sale-link > strong { font-size: var(--phone-label, 12px); font-weight: 500; overflow-wrap: anywhere; }
  .sale-link:hover > span { text-decoration: underline; }
</style>
