<script>
  import { resolve } from '$app/paths';
  import Input from '$lib/components/ui/Input.svelte';
  import Select from '$lib/components/ui/Select.svelte';
  import Button from '$lib/components/ui/Button.svelte';
  import StatusBadge from '$lib/components/ui/StatusBadge.svelte';
  import ResponsiveTable from '$lib/components/ui/ResponsiveTable.svelte';
  import { getFarmDemo } from '$lib/stores/context.js';
  import { personLabel } from '$lib/utils/people.js';
  let { ontrips = () => {} } = $props();
  const demo = getFarmDemo();
  const columns = [{ key: 'vehicle', label: 'Vehicle' }, { key: 'driver', label: 'Assigned driver' }, { key: 'status', label: 'Status' }, { key: 'trips', label: 'Trip history', mobileFullWidth: true }];
  const statuses = [{ value: 'all', label: 'All vehicles' }, { value: 'active', label: 'Active' }, { value: 'inactive', label: 'Inactive' }];
  let query = $state('');
  let status = $state('all');
  const driverName = id => { const person = demo.employees.find(employee => employee.id === id); return person ? personLabel(person) : 'Unassigned'; };
  let rows = $derived(demo.masters.vehicles.filter(vehicle => `${vehicle.registration} ${vehicle.name} ${driverName(vehicle.driverId)}`.toLowerCase().includes(query.toLowerCase().trim()) && (status === 'all' || vehicle.active === (status === 'active'))));
</script>

<section class="panel" aria-labelledby="fleet-vehicles-heading"><div class="panel-heading"><div><h2 id="fleet-vehicles-heading">Vehicle register</h2><p>Shared with Admin & settings. Trip assignments are stored separately.</p></div><a class="fleet-text-link" href={resolve('/admin?section=fleet')}>Manage vehicles</a></div>
  <div class="vehicle-filters"><Input label="Search vehicles or drivers" type="search" bind:value={query} placeholder="Registration, vehicle or driver…" /><Select label="Vehicle status" bind:value={status} options={statuses} /></div>
  <ResponsiveTable {rows} {columns} cardsOnTablet caption="Fleet vehicle records" emptyTitle="No matching vehicles" emptyDescription="Try another search or manage vehicles in Admin & settings.">
    {#snippet cellContent(vehicle, column)}
      {#if column.key === 'vehicle'}<span class="fleet-name">{vehicle.registration}</span><span class="fleet-secondary">{vehicle.name || 'No label added'}</span>
      {:else if column.key === 'driver'}{driverName(vehicle.driverId)}
      {:else if column.key === 'status'}<StatusBadge active={vehicle.active} />
      {:else}<Button variant="outline" onclick={() => ontrips(vehicle.id)} aria-label={`View trips for ${vehicle.registration}`}>{demo.trips.filter(trip => trip.vehicleId === vehicle.id).length} trips</Button>{/if}
    {/snippet}
  </ResponsiveTable>
  <div class="fleet-footer"><span role="status">Showing {rows.length} of {demo.masters.vehicles.length} vehicles</span>{#if query || status !== 'all'}<button onclick={() => { query = ''; status = 'all'; }}>Reset filters</button>{:else}<span>Current driver assignment prefills new trips.</span>{/if}</div>
</section>

<style>
  .vehicle-filters { display: grid; grid-template-columns: minmax(0, 1fr) 180px; gap: 12px; padding: 20px 24px; }
  @media (max-width: 600px) { .vehicle-filters { grid-template-columns: 1fr; padding: 18px; } .panel-heading { flex-wrap: wrap; } }
</style>
