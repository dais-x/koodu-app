<script>
  import Input from '$lib/components/ui/Input.svelte';
  import Select from '$lib/components/ui/Select.svelte';
  import Badge from '$lib/components/ui/Badge.svelte';
  import Button from '$lib/components/ui/Button.svelte';
  import ResponsiveTable from '$lib/components/ui/ResponsiveTable.svelte';
  import { getFarmDemo } from '$lib/stores/context.js';
  import { driverPaySummary } from '$lib/utils/fleet.js';
  import { formatPaise } from '$lib/utils/format.js';
  let { ondetails = () => {}, onpay = () => {} } = $props();
  const demo = getFarmDemo();
  const columns = [{ key: 'driver', label: 'Driver' }, { key: 'work', label: 'Logged work', align: 'right' }, { key: 'pay', label: 'Agreed / paid / payable', align: 'right' }, { key: 'actions', label: 'Status & actions' }];
  const statuses = [{ value: 'all', label: 'All drivers' }, { value: 'payable', label: 'Salary payable' }, { value: 'unset', label: 'Pay not set' }, { value: 'settled', label: 'Settled' }];
  let query = $state('');
  let status = $state('all');
  let rows = $derived(demo.masters.drivers.map(driver => ({ ...driver, ...driverPaySummary(driver.id, demo.trips, demo.driverSalaryPayments) })).filter(driver => driver.name.toLowerCase().includes(query.toLowerCase().trim()) && (status === 'all' || (status === 'payable' ? driver.duePaise > 0 : status === 'unset' ? driver.unsetCount > 0 : driver.tripCount > 0 && driver.duePaise === 0 && driver.unsetCount === 0))));
</script>

<section class="panel" aria-labelledby="driver-pay-heading"><div class="panel-heading"><div><h2 id="driver-pay-heading">Driver pay</h2><p>Agreed trip amounts less recorded salary payments. All logged work.</p></div></div>
  <div class="pay-filters"><Input label="Search drivers" type="search" bind:value={query} placeholder="Driver name…" /><Select label="Pay status" bind:value={status} options={statuses} /></div>
  <ResponsiveTable {rows} {columns} cardsOnTablet caption="Driver salary monitoring" emptyTitle="No matching drivers" emptyDescription="Try another name or reset your filters.">
    {#snippet cellContent(driver, column)}
      {#if column.key === 'driver'}<button class="fleet-link" onclick={() => ondetails(driver.id)} aria-label={`View pay for ${driver.name}`}><span>View pay details</span><strong>{driver.name}</strong></button>{#if !driver.active}<span class="fleet-secondary">Inactive driver</span>{/if}
      {:else if column.key === 'work'}<span>{driver.tripCount} {driver.tripCount === 1 ? 'trip' : 'trips'}</span>{#if driver.unsetCount}<span class="fleet-secondary fleet-warning">{driver.unsetCount} with pay not set</span>{/if}
      {:else if column.key === 'pay'}<span class="fleet-money">Agreed {formatPaise(driver.agreedPaise)}</span><span class="fleet-secondary">Paid {formatPaise(driver.paidPaise)}</span><span class="fleet-secondary fleet-warning">Payable {formatPaise(driver.duePaise)}</span>
      {:else}<div class="pay-actions">{#if driver.duePaise > 0}<Badge tone="warning">Payable</Badge><Button variant="outline" onclick={() => onpay(driver.id)} aria-label={`Record salary payment for ${driver.name}`}>Record payment</Button>{:else if driver.unsetCount}<Badge tone="warning">Pay not set</Badge><Button variant="outline" onclick={() => ondetails(driver.id)} aria-label={`Set agreed trip pay for ${driver.name}`}>Set trip pay</Button>{:else if driver.tripCount}<Badge tone="success">Settled</Badge>{:else}<Badge>No trips</Badge>{/if}</div>{/if}
    {/snippet}
  </ResponsiveTable>
  <div class="fleet-footer"><span role="status">Showing {rows.length} of {demo.masters.drivers.length} drivers</span>{#if query || status !== 'all'}<button onclick={() => { query = ''; status = 'all'; }}>Reset filters</button>{:else}<span>Trip pay is entered manually; no salary formula is assumed.</span>{/if}</div>
</section>

<style>
  .pay-filters { display: grid; grid-template-columns: minmax(0, 1fr) 180px; gap: 12px; padding: 20px 24px; }
  .pay-actions { display: grid; justify-items: start; gap: 8px; }
  @media (max-width: 600px) { .pay-filters { grid-template-columns: 1fr; padding: 18px; } }
</style>
