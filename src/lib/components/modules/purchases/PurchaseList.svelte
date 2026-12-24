<script>
  import Button from '$lib/components/ui/Button.svelte';
  import Badge from '$lib/components/ui/Badge.svelte';
  import ResponsiveTable from '$lib/components/ui/ResponsiveTable.svelte';
  import PaymentStatus from '$lib/components/modules/sales/PaymentStatus.svelte';
  import { purchaseTypeName } from '$lib/utils/purchases.js';
  import { contactLabel } from '$lib/utils/people.js';
  import { formatDate, formatPaise } from '$lib/utils/format.js';
  let { rows = [], rangeError = '', ondetails = () => {}, onpay = () => {} } = $props();
  const columns = [
    { key: 'date', label: 'Date' },
    { key: 'item', label: 'Item' },
    { key: 'vendor', label: 'Vendor' },
    { key: 'type', label: 'Type' },
    { key: 'total', label: 'Total', align: 'right' },
    { key: 'paid', label: 'Paid', align: 'right' },
    { key: 'due', label: 'Due', align: 'right' },
    { key: 'status', label: 'Status' },
    { key: 'actions', label: 'Actions' }
  ];
</script>

<ResponsiveTable alwaysTable {rows} {columns} caption="Purchase history" emptyTitle={rangeError ? 'Adjust the date range' : 'No purchases found'} emptyDescription={rangeError || 'Try another search, reset filters, or add a purchase.'}>
  {#snippet cellContent(record, column)}
    {#if column.key === 'date'}{formatDate(record.date)}
    {:else if column.key === 'item'}<button type="button" class="purchase-link" onclick={() => ondetails(record.id)} aria-label={`View ${record.code}, ${record.item}`}><strong>{record.item}</strong><span>{record.code}</span></button>{#if record.recurring} <Badge>Recurring</Badge>{/if}
    {:else if column.key === 'vendor'}<span>{record.contact ? contactLabel(record.contact) : 'Unknown contact'}</span>
    {:else if column.key === 'type'}<span>{purchaseTypeName(record.kind)}</span>
    {:else if column.key === 'total'}<strong class="purchase-money">{formatPaise(record.amountPaise)}</strong>
    {:else if column.key === 'paid'}<span class="purchase-money">{formatPaise(record.paidPaise)}</span>
    {:else if column.key === 'due'}<strong class={['purchase-money', { 'purchase-warning': record.duePaise > 0 }]}>{formatPaise(record.duePaise)}</strong>
    {:else if column.key === 'status'}<PaymentStatus status={record.status} pigIcon />
    {:else}<div class="purchase-actions"><Button variant="outline" onclick={() => ondetails(record.id)} aria-label={`View ${record.code}`}>View</Button>{#if record.duePaise > 0}<Button variant="default" onclick={() => onpay(record.id)} aria-label={`Pay ${record.code}`}>Pay</Button>{/if}</div>{/if}
  {/snippet}
</ResponsiveTable>
