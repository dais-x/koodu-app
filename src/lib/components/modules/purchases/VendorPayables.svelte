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
  const columns = [{ key: 'vendor', label: 'Vendor / payee' }, { key: 'records', label: 'Entries', align: 'right' }, { key: 'paid', label: 'Amount paid', align: 'right' }, { key: 'due', label: 'Outstanding payable', align: 'right' }, { key: 'actions', label: 'Actions' }];
  const statuses = [{ value: 'all', label: 'All vendors' }, { value: 'due', label: 'With outstanding dues' }, { value: 'settled', label: 'Settled' }];
  let query = $state(''); let status = $state('all'); let reportOpen = $state(false);
  let rows = $derived(vendorPayables({ purchases: demo.purchases, payments: demo.vendorPayments, vendors: demo.vendors }).filter(vendor => `${vendor.name} ${vendor.contact}`.toLowerCase().includes(query.toLowerCase().trim()) && (status === 'all' || (status === 'due' ? vendor.duePaise > 0 : vendor.count > 0 && vendor.duePaise === 0))));
  let reportRows = $derived(reportOpen ? rows.map(v => ({
    id: v.id,
    vendor: `${v.name}${v.contact ? `\n${v.contact}` : ''}`,
    entries: `${v.count}${v.unsettled ? ` (${v.unsettled} unsettled)` : ''}`,
    paid: formatPaise(v.paidPaise),
    due: formatPaise(v.duePaise)
  })) : []);
</script>

<section class="panel" aria-labelledby="vendor-payables-heading">
  <div class="panel-heading">
    <div><h2 id="vendor-payables-heading">Vendor payables</h2><p>Review balances across all purchase and expense entries.</p></div>
    <Button variant="outline" onclick={() => reportOpen = true}><Icon name="Printer" size={16} />Print report</Button>
  </div>
  <div class="vendor-filters"><Input label="Search vendors" type="search" bind:value={query} placeholder="Vendor name or contact reference…" /><Select label="Payable status" bind:value={status} options={statuses} /></div>
  <ResponsiveTable {rows} {columns} caption="Outstanding vendor payables" emptyTitle="No matching vendors" emptyDescription="Try another search or reset your filters.">
    {#snippet cellContent(vendor, column)}
      {#if column.key === 'vendor'}<button class="purchase-link" onclick={() => onrecords(vendor.id, false)} aria-label={`View entries for ${vendor.name}`}><span>View vendor entries</span><strong>{vendor.name}</strong></button><span class="purchase-secondary">{vendor.contact}</span>
      {:else if column.key === 'records'}{vendor.count} {vendor.count === 1 ? 'entry' : 'entries'}<span class="purchase-secondary">{vendor.unsettled} unsettled</span>
      {:else if column.key === 'paid'}<strong class="purchase-money">{formatPaise(vendor.paidPaise)}</strong>
      {:else if column.key === 'due'}<strong class={['purchase-money', { 'purchase-warning': vendor.duePaise > 0 }]}>{formatPaise(vendor.duePaise)}</strong>
      {:else}<div class="purchase-actions">{#if vendor.duePaise > 0}<Badge tone="warning">Payable</Badge><Button variant="outline" onclick={() => onrecords(vendor.id, true)}>View unpaid</Button>{:else}<Badge tone={vendor.count ? 'success' : 'neutral'}>{vendor.count ? 'Settled' : 'No entries'}</Badge><Button variant="outline" onclick={() => onrecords(vendor.id, false)}>View entries</Button>{/if}</div>{/if}
    {/snippet}
  </ResponsiveTable>
  <div class="purchase-footer"><span role="status">Showing {rows.length} of {demo.vendors.length} vendors</span>{#if query || status !== 'all'}<button onclick={() => { query = ''; status = 'all'; }}>Reset filters</button>{:else}<span>Payments are recorded against individual entries.</span>{/if}</div>
</section>

<TableReportModal
  bind:open={reportOpen}
  title="Vendor payables report"
  subtitle="Paid amounts and outstanding balances by vendor"
  filters={`Status: ${status}${query ? ` · Search: "${query}"` : ''}`}
  summary={[
    { label: 'Vendors', value: String(rows.length) },
    { label: 'Paid', value: formatPaise(rows.reduce((s, v) => s + v.paidPaise, 0)) },
    { label: 'Outstanding', value: formatPaise(rows.reduce((s, v) => s + v.duePaise, 0)) }
  ]}
  columns={[
    { key: 'vendor', label: 'Vendor' },
    { key: 'entries', label: 'Entries', align: 'right' },
    { key: 'paid', label: 'Paid', align: 'right' },
    { key: 'due', label: 'Outstanding', align: 'right' }
  ]}
  rows={reportRows}
/>

<style>
  .vendor-filters { display: grid; grid-template-columns: minmax(0, 1fr) 200px; gap: 12px; padding: 20px 24px; }
  @media (max-width: 600px) { .vendor-filters { grid-template-columns: 1fr; padding: 18px; } }
</style>
