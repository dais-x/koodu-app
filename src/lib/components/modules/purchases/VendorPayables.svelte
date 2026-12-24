<script>
  import Input from '$lib/components/ui/Input.svelte';
  import Select from '$lib/components/ui/Select.svelte';
  import Button from '$lib/components/ui/Button.svelte';
  import Icon from '$lib/components/ui/Icon.svelte';
  import Badge from '$lib/components/ui/Badge.svelte';
  import ResponsiveTable from '$lib/components/ui/ResponsiveTable.svelte';
  import TableReportModal from '$lib/components/ui/TableReportModal.svelte';
  import { getFarmDemo } from '$lib/stores/context.js';
  import { vendorPayables } from '$lib/utils/purchases.js';
  import { formatPaise } from '$lib/utils/format.js';
  let { onrecords = () => {} } = $props();
  const demo = getFarmDemo();
  const columns = [
    { key: 'vendor', label: 'Vendor' },
    { key: 'records', label: 'Bills', align: 'right' },
    { key: 'total', label: 'Total', align: 'right' },
    { key: 'paid', label: 'Paid', align: 'right' },
    { key: 'due', label: 'Due', align: 'right' },
    { key: 'status', label: 'Status' },
    { key: 'actions', label: 'Actions' }
  ];
  const statuses = [
    { value: 'all', label: 'All vendors' },
    { value: 'due', label: 'Money owed' },
    { value: 'settled', label: 'Paid off' }
  ];
  let query = $state(''); let status = $state('all'); let reportOpen = $state(false);
  let rows = $derived(vendorPayables({ purchases: demo.purchases, payments: demo.vendorPayments, vendors: demo.vendors }).filter(vendor => `${vendor.name} ${vendor.contact}`.toLowerCase().includes(query.toLowerCase().trim()) && (status === 'all' || (status === 'due' ? vendor.duePaise > 0 : vendor.count > 0 && vendor.duePaise === 0))));
  let reportRows = $derived(reportOpen ? rows.map(v => ({
    id: v.id,
    vendor: `${v.name}${v.contact ? `\n${v.contact}` : ''}`,
    bills: `${v.count}${v.unsettled ? ` (${v.unsettled} unpaid)` : ''}`,
    total: formatPaise(v.paidPaise + v.duePaise),
    paid: formatPaise(v.paidPaise),
    due: formatPaise(v.duePaise)
  })) : []);
</script>

<section class="panel" aria-labelledby="vendor-balances-heading">
  <div class="panel-heading">
    <div><h2 id="vendor-balances-heading">Vendor balances</h2><p>How much you were billed, paid, and still owe each supplier or shop.</p></div>
    <Button variant="outline" onclick={() => reportOpen = true}><Icon name="Printer" size={16} />Print report</Button>
  </div>
  <div class="vendor-filters"><Input label="Search vendors" type="search" bind:value={query} placeholder="Vendor name or phone…" /><Select label="Status" bind:value={status} options={statuses} /></div>
  <ResponsiveTable alwaysTable {rows} {columns} caption="Vendor balances" emptyTitle="No matching vendors" emptyDescription="Try another search or reset your filters.">
    {#snippet cellContent(vendor, column)}
      {#if column.key === 'vendor'}<button type="button" class="purchase-link" onclick={() => onrecords(vendor.id, false)} aria-label={`View bills for ${vendor.name}`}><strong>{vendor.name}</strong></button>{#if vendor.contact}<span class="purchase-secondary">{vendor.contact}</span>{/if}
      {:else if column.key === 'records'}<span>{vendor.count}</span>{#if vendor.unsettled}<span class="purchase-secondary">{vendor.unsettled} unpaid</span>{/if}
      {:else if column.key === 'total'}<strong class="purchase-money">{formatPaise(vendor.paidPaise + vendor.duePaise)}</strong>
      {:else if column.key === 'paid'}<span class="purchase-money">{formatPaise(vendor.paidPaise)}</span>
      {:else if column.key === 'due'}<strong class={['purchase-money', { 'purchase-warning': vendor.duePaise > 0 }]}>{formatPaise(vendor.duePaise)}</strong>
      {:else if column.key === 'status'}{#if vendor.duePaise > 0}<Badge tone="warning">Due</Badge>{:else}<Badge tone={vendor.count ? 'success' : 'neutral'}>{vendor.count ? 'Paid' : 'No bills'}</Badge>{/if}
      {:else}<div class="purchase-actions"><Button variant="outline" onclick={() => onrecords(vendor.id, vendor.duePaise > 0)}>{vendor.duePaise > 0 ? 'View unpaid' : 'View bills'}</Button></div>{/if}
    {/snippet}
  </ResponsiveTable>
  <div class="purchase-footer"><span role="status">Showing {rows.length} of {demo.vendors.length} vendors</span>{#if query || status !== 'all'}<button onclick={() => { query = ''; status = 'all'; }}>Reset filters</button>{:else}<span>Click a vendor name to see all their bills in Purchase history.</span>{/if}</div>
</section>

<TableReportModal
  bind:open={reportOpen}
  title="Vendor balances report"
  subtitle="Total billed, paid, and still owed by vendor"
  filters={`Status: ${status}${query ? ` · Search: "${query}"` : ''}`}
  summary={[
    { label: 'Vendors', value: String(rows.length) },
    { label: 'Total billed', value: formatPaise(rows.reduce((s, v) => s + v.paidPaise + v.duePaise, 0)) },
    { label: 'Paid', value: formatPaise(rows.reduce((s, v) => s + v.paidPaise, 0)) },
    { label: 'Still owed', value: formatPaise(rows.reduce((s, v) => s + v.duePaise, 0)) }
  ]}
  columns={[
    { key: 'vendor', label: 'Vendor' },
    { key: 'bills', label: 'Bills', align: 'right' },
    { key: 'total', label: 'Total', align: 'right' },
    { key: 'paid', label: 'Paid', align: 'right' },
    { key: 'due', label: 'Due', align: 'right' }
  ]}
  rows={reportRows}
/>

<style>
  .vendor-filters { display: grid; grid-template-columns: minmax(0, 1fr) 200px; gap: 12px; padding: 20px 24px; }
  @media (max-width: 600px) { .vendor-filters { grid-template-columns: 1fr; padding: 18px; } }
</style>
