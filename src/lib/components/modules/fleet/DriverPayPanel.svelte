<script>
  import Input from '$lib/components/ui/Input.svelte';
  import Select from '$lib/components/ui/Select.svelte';
  import Badge from '$lib/components/ui/Badge.svelte';
  import Button from '$lib/components/ui/Button.svelte';
  import Icon from '$lib/components/ui/Icon.svelte';
  import ResponsiveTable from '$lib/components/ui/ResponsiveTable.svelte';
  import TableReportModal from '$lib/components/ui/TableReportModal.svelte';
  import { getFarmDemo } from '$lib/stores/context.js';
  import { driverPaySummary } from '$lib/utils/fleet.js';
  import { formatPaise } from '$lib/utils/format.js';
  import { personLabel } from '$lib/utils/people.js';
  let { ondetails = () => {}, onpay = () => {} } = $props();
  const demo = getFarmDemo();
  const columns = [
    { key: 'driver', label: 'Employee' },
    { key: 'trips', label: 'Trips', align: 'right' },
    { key: 'agreed', label: 'Earned', align: 'right' },
    { key: 'paid', label: 'Paid', align: 'right' },
    { key: 'due', label: 'Owed', align: 'right' },
    { key: 'status', label: 'Status' },
    { key: 'actions', label: 'Actions' }
  ];
  const statuses = [{ value: 'all', label: 'All crew' }, { value: 'payable', label: 'Salary owed' }, { value: 'unset', label: 'Pay not set' }, { value: 'settled', label: 'Settled' }];
  let query = $state('');
  let status = $state('all');
  let reportOpen = $state(false);
  let people = $derived(demo.employees.map(person => ({ ...person, ...driverPaySummary(person.id, demo.trips, demo.driverSalaryPayments) })).filter(person => person.tripCount > 0 || person.paidPaise > 0 || person.agreedPaise > 0));
  let rows = $derived(people.filter(person => `${personLabel(person)} ${person.name} ${person.code}`.toLowerCase().includes(query.toLowerCase().trim()) && (status === 'all' || (status === 'payable' ? person.duePaise > 0 : status === 'unset' ? person.unsetCount > 0 : person.tripCount > 0 && person.duePaise === 0 && person.unsetCount === 0))));
  let reportRows = $derived(reportOpen ? rows.map(p => ({
    id: p.id,
    driver: `${personLabel(p)} (${p.code})`,
    trips: `${p.tripCount}${p.unsetCount ? ` (${p.unsetCount} unset)` : ''}`,
    agreed: formatPaise(p.agreedPaise),
    paid: formatPaise(p.paidPaise),
    due: formatPaise(p.duePaise)
  })) : []);
</script>

<section class="panel" aria-labelledby="driver-pay-heading">
  <div class="panel-heading">
    <div><h2 id="driver-pay-heading">Crew pay</h2><p>Drivers, Loader 1 and Loader 2 — trip earnings less recorded salary payments.</p></div>
    <Button variant="outline" onclick={() => reportOpen = true}><Icon name="Printer" size={16} />Print report</Button>
  </div>
  <div class="pay-filters"><Input label="Search crew" type="search" bind:value={query} placeholder="Name or code…" /><Select label="Pay status" bind:value={status} options={statuses} /></div>
  <ResponsiveTable alwaysTable {rows} {columns} caption="Crew pay" emptyTitle="No matching employees" emptyDescription="Try another name or reset your filters.">
    {#snippet cellContent(person, column)}
      {#if column.key === 'driver'}<button type="button" class="fleet-link" onclick={() => ondetails(person.id)} aria-label={`View pay for ${personLabel(person)}`}><strong>{personLabel(person)}</strong></button><span class="fleet-secondary">{person.driverTripCount} driver · {person.loaderTripCount} loader</span>{#if !person.active}<span class="fleet-secondary">Inactive</span>{/if}
      {:else if column.key === 'trips'}<span>{person.tripCount}</span>{#if person.unsetCount}<span class="fleet-secondary fleet-warning">{person.unsetCount} unset</span>{/if}
      {:else if column.key === 'agreed'}<span class="fleet-money">{formatPaise(person.agreedPaise)}</span>
      {:else if column.key === 'paid'}<span class="fleet-money">{formatPaise(person.paidPaise)}</span>
      {:else if column.key === 'due'}<strong class={['fleet-money', { 'fleet-warning': person.duePaise > 0 }]}>{formatPaise(person.duePaise)}</strong>
      {:else if column.key === 'status'}{#if person.duePaise > 0}<Badge tone="warning">Due</Badge>{:else if person.unsetCount}<Badge tone="warning">Not set</Badge>{:else if person.tripCount}<Badge tone="success">Paid</Badge>{:else}<Badge>—</Badge>{/if}
      {:else}<div class="pay-actions">{#if person.duePaise > 0}<Button variant="default" onclick={() => onpay(person.id)} aria-label={`Pay ${personLabel(person)}`}>Pay</Button>{:else}<Button variant="outline" onclick={() => ondetails(person.id)} aria-label={`View pay for ${personLabel(person)}`}>View</Button>{/if}</div>{/if}
    {/snippet}
  </ResponsiveTable>
  <div class="fleet-footer"><span role="status">Showing {rows.length} of {people.length} people with trip work</span>{#if query || status !== 'all'}<button onclick={() => { query = ''; status = 'all'; }}>Reset filters</button>{:else}<span>Payments reflect on each employee’s report automatically.</span>{/if}</div>
</section>

<TableReportModal
  bind:open={reportOpen}
  title="Crew pay report"
  subtitle="Driver, Loader 1 and Loader 2 trip earnings, salary payments and balance owed"
  filters={`Status: ${status}${query ? ` · Search: "${query}"` : ''}`}
  summary={[
    { label: 'Employees', value: String(rows.length) },
    { label: 'Total earned', value: formatPaise(rows.reduce((s, r) => s + r.agreedPaise, 0)) },
    { label: 'Paid', value: formatPaise(rows.reduce((s, r) => s + r.paidPaise, 0)) },
    { label: 'Owed', value: formatPaise(rows.reduce((s, r) => s + r.duePaise, 0)) }
  ]}
  columns={[
    { key: 'driver', label: 'Employee' },
    { key: 'trips', label: 'Trips', align: 'right' },
    { key: 'agreed', label: 'Earned', align: 'right' },
    { key: 'paid', label: 'Paid', align: 'right' },
    { key: 'due', label: 'Owed', align: 'right' }
  ]}
  rows={reportRows}
/>

<style>
  .pay-filters { display: grid; grid-template-columns: minmax(0, 1fr) 180px; gap: 12px; padding: 20px 24px; }
  .pay-actions { display: grid; justify-items: start; gap: 8px; }
  @media (max-width: 600px) { .pay-filters { grid-template-columns: 1fr; padding: 18px; } }
</style>
