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
  const columns = [{ key: 'driver', label: 'Driver' }, { key: 'work', label: 'Logged work', align: 'right' }, { key: 'pay', label: 'Agreed / paid / payable', align: 'right' }, { key: 'actions', label: 'Status & actions' }];
  const statuses = [{ value: 'all', label: 'All drivers' }, { value: 'payable', label: 'Salary payable' }, { value: 'unset', label: 'Pay not set' }, { value: 'settled', label: 'Settled' }];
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
    <div><h2 id="driver-pay-heading">Driver pay</h2><p>Agreed trip amounts less recorded salary payments. All logged work.</p></div>
    <Button variant="outline" onclick={() => reportOpen = true}><Icon name="Printer" size={16} />Print report</Button>
  </div>
  <div class="pay-filters"><Input label="Search drivers" type="search" bind:value={query} placeholder="Driver name or code…" /><Select label="Pay status" bind:value={status} options={statuses} /></div>
  <ResponsiveTable {rows} {columns} caption="Driver salary monitoring" emptyTitle="No matching people" emptyDescription="Try another name or reset your filters.">
    {#snippet cellContent(person, column)}
      {#if column.key === 'driver'}<button class="fleet-link" onclick={() => ondetails(person.id)} aria-label={`View pay for ${personLabel(person)}`}><span>View pay details</span><strong>{personLabel(person)}</strong></button>{#if !person.active}<span class="fleet-secondary">Inactive person</span>{/if}
      {:else if column.key === 'work'}<span>{person.tripCount} {person.tripCount === 1 ? 'trip' : 'trips'}</span>{#if person.unsetCount}<span class="fleet-secondary fleet-warning">{person.unsetCount} with pay not set</span>{/if}
      {:else if column.key === 'pay'}<span class="fleet-money">Agreed {formatPaise(person.agreedPaise)}</span><span class="fleet-secondary">Paid {formatPaise(person.paidPaise)}</span><span class="fleet-secondary fleet-warning">Payable {formatPaise(person.duePaise)}</span>
      {:else}<div class="pay-actions">{#if person.duePaise > 0}<Badge tone="warning">Payable</Badge><Button variant="outline" onclick={() => onpay(person.id)} aria-label={`Record salary payment for ${personLabel(person)}`}>Record payment</Button>{:else if person.unsetCount}<Badge tone="warning">Pay not set</Badge><Button variant="outline" onclick={() => ondetails(person.id)} aria-label={`Set agreed trip pay for ${personLabel(person)}`}>Set trip pay</Button>{:else if person.tripCount}<Badge tone="success">Settled</Badge>{:else}<Badge>No trips</Badge>{/if}</div>{/if}
    {/snippet}
  </ResponsiveTable>
  <div class="fleet-footer"><span role="status">Showing {rows.length} of {people.length} people with driver work</span>{#if query || status !== 'all'}<button onclick={() => { query = ''; status = 'all'; }}>Reset filters</button>{:else}<span>Trip pay is entered manually; no salary formula is assumed.</span>{/if}</div>
</section>

<TableReportModal
  bind:open={reportOpen}
  title="Driver pay report"
  subtitle="Agreed trip pay, salary payments and remaining payables"
  filters={`Status: ${status}${query ? ` · Search: "${query}"` : ''}`}
  summary={[
    { label: 'Drivers', value: String(rows.length) },
    { label: 'Agreed pay', value: formatPaise(rows.reduce((s, r) => s + r.agreedPaise, 0)) },
    { label: 'Paid', value: formatPaise(rows.reduce((s, r) => s + r.paidPaise, 0)) },
    { label: 'Payable', value: formatPaise(rows.reduce((s, r) => s + r.duePaise, 0)) }
  ]}
  columns={[
    { key: 'driver', label: 'Driver' },
    { key: 'trips', label: 'Trips', align: 'right' },
    { key: 'agreed', label: 'Agreed', align: 'right' },
    { key: 'paid', label: 'Paid', align: 'right' },
    { key: 'due', label: 'Payable', align: 'right' }
  ]}
  rows={reportRows}
/>

<style>
  .pay-filters { display: grid; grid-template-columns: minmax(0, 1fr) 180px; gap: 12px; padding: 20px 24px; }
  .pay-actions { display: grid; justify-items: start; gap: 8px; }
  @media (max-width: 600px) { .pay-filters { grid-template-columns: 1fr; padding: 18px; } }
</style>
