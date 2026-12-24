<script>
  import { resolve } from '$app/paths';
  import Input from '$lib/components/ui/Input.svelte';
  import Select from '$lib/components/ui/Select.svelte';
  import Button from '$lib/components/ui/Button.svelte';
  import Icon from '$lib/components/ui/Icon.svelte';
  import StatusBadge from '$lib/components/ui/StatusBadge.svelte';
  import ResponsiveTable from '$lib/components/ui/ResponsiveTable.svelte';
  import TableReportModal from '$lib/components/ui/TableReportModal.svelte';
  import { getFarmDemo } from '$lib/stores/context.js';
  let { ontrips = () => {} } = $props();
  const demo = getFarmDemo();
  const columns = [{ key: 'vehicle', label: 'Vehicle' }, { key: 'status', label: 'Status' }, { key: 'trips', label: 'Trip history', mobileFullWidth: true }];
  const statuses = [{ value: 'all', label: 'All vehicles' }, { value: 'active', label: 'Active' }, { value: 'inactive', label: 'Inactive' }];
  let query = $state('');
  let status = $state('all');
  let reportOpen = $state(false);
  let rows = $derived(demo.masters.vehicles.filter(vehicle => `${vehicle.registration} ${vehicle.name}`.toLowerCase().includes(query.toLowerCase().trim()) && (status === 'all' || vehicle.active === (status === 'active'))));
  let reportRows = $derived(reportOpen ? rows.map(v => ({
    id: v.id,
    registration: v.registration,
    label: v.name || '—',
    status: v.active ? 'Active' : 'Inactive',
    trips: String(demo.trips.filter(t => t.vehicleId === v.id).length)
  })) : []);
</script>

<section class="panel" aria-labelledby="fleet-vehicles-heading">
  <div class="panel-heading">
    <div><h2 id="fleet-vehicles-heading">Vehicle register</h2><p>Shared with Farm setup. Drivers are assigned per trip, not bound to a vehicle.</p></div>
    <div class="head-actions"><Button variant="outline" onclick={() => reportOpen = true}><Icon name="Printer" size={16} />Print report</Button><a class="fleet-text-link" href={resolve('/admin?section=fleet')}>Manage vehicles</a></div>
  </div>
  <div class="vehicle-filters"><Input label="Search vehicles" type="search" bind:value={query} placeholder="Registration or vehicle label…" /><Select label="Vehicle status" bind:value={status} options={statuses} /></div>
  <ResponsiveTable {rows} {columns} caption="Fleet vehicle records" emptyTitle="No matching vehicles" emptyDescription="Try another search or manage vehicles in Farm setup.">
    {#snippet cellContent(vehicle, column)}
      {#if column.key === 'vehicle'}<span class="fleet-name">{vehicle.registration}</span><span class="fleet-secondary">{vehicle.name || 'No label added'}</span>
      {:else if column.key === 'status'}<StatusBadge active={vehicle.active} />
      {:else}<Button variant="outline" onclick={() => ontrips(vehicle.id)} aria-label={`View trips for ${vehicle.registration}`}>{demo.trips.filter(trip => trip.vehicleId === vehicle.id).length} trips</Button>{/if}
    {/snippet}
  </ResponsiveTable>
  <div class="fleet-footer"><span role="status">Showing {rows.length} of {demo.masters.vehicles.length} vehicles</span>{#if query || status !== 'all'}<button onclick={() => { query = ''; status = 'all'; }}>Reset filters</button>{:else}<span>Any active employee can be assigned as driver, co-driver or loader on each trip.</span>{/if}</div>
</section>

<TableReportModal
  bind:open={reportOpen}
  title="Fleet vehicle register"
  subtitle="All vehicles and trip counts"
  filters={`Status: ${status}${query ? ` · Search: "${query}"` : ''}`}
  summary={[
    { label: 'Vehicles shown', value: String(rows.length) },
    { label: 'Active', value: String(rows.filter(v => v.active).length) }
  ]}
  columns={[
    { key: 'registration', label: 'Registration' },
    { key: 'label', label: 'Label' },
    { key: 'status', label: 'Status' },
    { key: 'trips', label: 'Trips', align: 'right' }
  ]}
  rows={reportRows}
/>

<style>
  .head-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 12px; }
  .vehicle-filters { display: grid; grid-template-columns: minmax(0, 1fr) 180px; gap: 12px; padding: 20px 24px; }
  @media (max-width: 600px) { .vehicle-filters { grid-template-columns: 1fr; padding: 18px; } .panel-heading { flex-wrap: wrap; } }
</style>
