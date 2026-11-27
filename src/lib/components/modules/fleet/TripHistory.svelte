<script>
  import Input from '$lib/components/ui/Input.svelte';
  import Select from '$lib/components/ui/Select.svelte';
  import Badge from '$lib/components/ui/Badge.svelte';
  import ResponsiveTable from '$lib/components/ui/ResponsiveTable.svelte';
  import { getFarmDemo } from '$lib/stores/context.js';
  import { filterTrips } from '$lib/utils/fleet.js';
  import { historyRangeError } from '$lib/utils/attendance.js';
  import { formatDate, formatPaise } from '$lib/utils/format.js';
  let { vehicleId = $bindable('all'), ondetails = () => {} } = $props();
  const demo = getFarmDemo();
  const columns = [{ key: 'trip', label: 'Trip / destination' }, { key: 'assignment', label: 'Vehicle & driver' }, { key: 'expenses', label: 'Trip expenses', align: 'right' }, { key: 'salary', label: 'Agreed driver pay', align: 'right' }];
  let from = $state(''); let to = $state(''); let query = $state(''); let driverId = $state('all');
  let vehicles = $derived([{ value: 'all', label: 'All vehicles' }, ...demo.masters.vehicles.map(vehicle => ({ value: vehicle.id, label: vehicle.registration }))]);
  let drivers = $derived([{ value: 'all', label: 'All drivers' }, ...demo.masters.drivers.map(driver => ({ value: driver.id, label: driver.name }))]);
  let rangeError = $derived(historyRangeError(from, to));
  let rows = $derived(filterTrips({ trips: demo.trips, expenses: demo.tripExpenses, vehicles: demo.masters.vehicles, drivers: demo.masters.drivers, from, to, query, vehicleId, driverId }));
  function reset() { from = ''; to = ''; query = ''; vehicleId = 'all'; driverId = 'all'; }
</script>

<section class="panel" aria-labelledby="trip-history-heading"><div class="panel-heading"><div><h2 id="trip-history-heading">Trip history</h2><p>View a trip to review its work, expenses and agreed driver pay.</p></div></div>
  <div class="trip-filters"><Input label="From date" type="date" lang="en-GB" bind:value={from} /><Input label="To date" type="date" lang="en-GB" bind:value={to} /><Input label="Search trips" type="search" bind:value={query} placeholder="Destination, vehicle or driver…" /><Select label="Vehicle" bind:value={vehicleId} options={vehicles} /><Select label="Driver" bind:value={driverId} options={drivers} /></div>
  {#if rangeError}<p class="fleet-error range-error" role="alert">{rangeError}</p>{/if}
  <ResponsiveTable {rows} {columns} cardsOnTablet caption="Vehicle trip history" emptyTitle={rangeError ? 'Adjust the date range' : 'No trips found'} emptyDescription={rangeError || 'Try a different search, reset the filters, or log a trip.'}>
    {#snippet cellContent(trip, column)}
      {#if column.key === 'trip'}<button class="fleet-link" onclick={() => ondetails(trip.id)} aria-label={`View ${trip.code} to ${trip.destination}`}><span>{trip.code} · {formatDate(trip.date)}</span><strong>{trip.destination}</strong></button>
      {:else if column.key === 'assignment'}<span>{trip.vehicle?.registration ?? 'Unknown vehicle'}</span><span class="fleet-secondary">{trip.driver?.name ?? 'Unknown driver'}</span>
      {:else if column.key === 'expenses'}<strong class="fleet-money">{formatPaise(trip.expensePaise)}</strong>
      {:else if trip.salaryPaise === null}<Badge tone="warning">Pay not set</Badge>{:else}<strong class="fleet-money">{formatPaise(trip.salaryPaise)}</strong>{/if}
    {/snippet}
  </ResponsiveTable>
  <div class="fleet-footer"><span role="status">Showing {rows.length} of {demo.trips.length} trips</span>{#if from || to || query || vehicleId !== 'all' || driverId !== 'all'}<button onclick={reset}>Reset filters</button>{:else}<span>Expenses exclude driver salary.</span>{/if}</div>
</section>

<style>
  .trip-filters { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) minmax(0, 1.6fr); gap: 12px; padding: 20px 24px; }
  .range-error { margin: 0 24px 16px; }
  @media (max-width: 1100px) { .trip-filters { grid-template-columns: 1fr 1fr; } }
  @media (max-width: 600px) { .trip-filters { grid-template-columns: 1fr; padding: 18px; } .range-error { margin: 0 18px 16px; } }
</style>
