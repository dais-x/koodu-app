<script>
  import Button from '$lib/components/ui/Button.svelte';
  import Badge from '$lib/components/ui/Badge.svelte';
  import ResponsiveTable from '$lib/components/ui/ResponsiveTable.svelte';
  import PaymentStatus from '$lib/components/modules/sales/PaymentStatus.svelte';
  import { purchaseTypeName } from '$lib/utils/purchases.js';
  import { formatDate, formatPaise } from '$lib/utils/format.js';
  let { rows = [], rangeError = '', ondetails = () => {}, onpay = () => {} } = $props();
  const columns = [
    { key: 'date', label: 'Date' },
    { key: 'item', label: 'Item / expense' },
    { key: 'vendor', label: 'Vendor' },
    { key: 'amount', label: 'Amount / paid', align: 'right' },
    { key: 'due', label: 'Outstanding', align: 'right' },
    { key: 'actions', label: 'Payment status' }
  ];
</script>

<ResponsiveTable {rows} {columns} caption="Purchase and operational expense history" emptyTitle={rangeError ? 'Adjust the date range' : 'No entries found'} emptyDescription={rangeError || 'Try another search, reset filters, or log a purchase or expense.'}>
  {#snippet cellContent(record, column)}
    {#if column.key === 'date'}{formatDate(record.date)}
    {:else if column.key === 'item'}<button class="purchase-link" onclick={() => ondetails(record.id)} aria-label={`View ${record.code}, ${record.item}`}><strong>{record.item}</strong><span>{record.code}</span></button><span class="purchase-secondary">{purchaseTypeName(record.kind)}</span>{#if record.recurring}<Badge>Recurring</Badge>{/if}
    {:else if column.key === 'vendor'}<span>{record.vendor?.name ?? 'Unknown vendor'}</span>
    {:else if column.key === 'amount'}<strong class="purchase-money">{formatPaise(record.amountPaise)}</strong><span class="purchase-secondary">Paid {formatPaise(record.paidPaise)}</span>
    {:else if column.key === 'due'}<strong class={['purchase-money', { 'purchase-warning': record.duePaise > 0 }]}>{formatPaise(record.duePaise)}</strong>
    {:else}<div class="purchase-actions"><PaymentStatus status={record.status} pigIcon />{#if record.duePaise > 0}<Button variant="outline" onclick={() => onpay(record.id)} aria-label={`Record vendor payment for ${record.code}`}>Record payment</Button>{/if}</div>{/if}
  {/snippet}
</ResponsiveTable>
