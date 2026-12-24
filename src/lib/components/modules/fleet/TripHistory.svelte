<script>
  import Input from '$lib/components/ui/Input.svelte';
  import Select from '$lib/components/ui/Select.svelte';
  import Badge from '$lib/components/ui/Badge.svelte';
  import Button from '$lib/components/ui/Button.svelte';
  import Icon from '$lib/components/ui/Icon.svelte';
  import ResponsiveTable from '$lib/components/ui/ResponsiveTable.svelte';
  import TableReportModal from '$lib/components/ui/TableReportModal.svelte';
  import { getFarmDemo } from '$lib/stores/context.js';
  import { filterTrips, summarizeTripExpenses, tripLocations } from '$lib/utils/fleet.js';
  import { historyRangeError } from '$lib/utils/attendance.js';
  import { formatDate, formatPaise } from '$lib/utils/format.js';
  import { personLabel } from '$lib/utils/people.js';
  let { vehicleId = $bindable('all'), ondetails = () => {}, onopenvehicle = null } = $props();
  const demo = getFarmDemo();
  const columns = [
    { key: 'date', label: 'Date' },
    { key: 'destination', label: 'Destination' },
    { key: 'vehicle', label: 'Vehicle' },
    { key: 'driver', label: 'Driver' },
    { key: 'crew', label: 'Loaders' },
    { key: 'expenses', label: 'Expenses', align: 'right' },
    { key: 'salary', label: 'Crew pay', align: 'right' },
    { key: 'total', label: 'Total', align: 'right' }
  ];
  let from = $state(''); let to = $state(''); let query = $state(''); let driverId = $state('all'); let location = $state('all'); let reportOpen = $state(false);
  let vehicles = $derived([{ value: 'all', label: 'All vehicles' }, ...demo.masters.vehicles.map(vehicle => ({ value: vehicle.id, label: vehicle.registration }))]);
  let drivers = $derived([{ value: 'all', label: 'All crew' }, ...demo.employees.filter(person => demo.trips.some(trip => trip.driverId === person.id || trip.coDriverId === person.id || trip.loaderId === person.id)).map(person => ({ value: person.id, label: personLabel(person) }))]);
  let locations = $derived([{ value: 'all', label: 'All destinations' }, ...tripLocations(demo.trips, demo.masters.destinations).map(dest => ({ value: dest, label: dest }))]);
  let rangeError = $derived(historyRangeError(from, to));
  let rows = $derived(filterTrips({ trips: demo.trips, expenses: demo.tripExpenses, vehicles: demo.masters.vehicles, employees: demo.employees, from, to, query, vehicleId, driverId, location }));
  let expenseSummary = $derived(summarizeTripExpenses(rows, demo.tripExpenses));
  const tripCostByKind = (tripId, kind) => demo.tripExpenses.find(e => e.tripId === tripId && e.kind === kind)?.amountPaise ?? 0;
  let reportRows = $derived(reportOpen ? rows.map(trip => ({
    id: trip.id,
    date: formatDate(trip.date),
    trip: trip.code,
    location: trip.destination,
    vehicle: trip.vehicle?.registration ?? '—',
    crew: [
      trip.driver ? `Driver: ${personLabel(trip.driver)}` : '',
      trip.coDriver ? `Loader 1: ${personLabel(trip.coDriver)}` : '',
      trip.loader ? `Loader 2: ${personLabel(trip.loader)}` : ''
    ].filter(Boolean).join('\n') || '—',
    expenses: `Fuel ${formatPaise(tripCostByKind(trip.id, 'fuel'))}\nFood ${formatPaise(tripCostByKind(trip.id, 'food'))}\nTolls ${formatPaise(tripCostByKind(trip.id, 'tolls'))}\nMaint. ${formatPaise(tripCostByKind(trip.id, 'maintenance'))}\nOther ${formatPaise(tripCostByKind(trip.id, 'other'))}`,
    salary: formatPaise(trip.crewPayPaise),
    total: formatPaise(trip.expensePaise)
  })) : []);
  let reportSummary = $derived(reportOpen ? [
    { label: 'Trips', value: String(expenseSummary.tripCount) },
    { label: 'Fuel / Maint.', value: formatPaise(expenseSummary.fuelPaise), detail: `Maint. ${formatPaise(expenseSummary.maintenancePaise)}` },
    { label: 'Food / Tolls / Other', value: formatPaise(expenseSummary.foodPaise + expenseSummary.tollsPaise + expenseSummary.otherPaise) },
    { label: 'Total cost', value: formatPaise(expenseSummary.totalExpensePaise), detail: `Crew pay ${formatPaise(expenseSummary.crewPayPaise)}` }
  ] : []);
  function reset() { from = ''; to = ''; query = ''; vehicleId = 'all'; driverId = 'all'; location = 'all'; }
</script>

<section class="panel" aria-labelledby="trip-history-heading">
  <div class="panel-heading">
    <div><h2 id="trip-history-heading">Trip history</h2><p>Filter by destination, vehicle, crew or date. Total = Fuel + Food + Tolls + Maintenance + Other + Crew pay.</p></div>
    <Button variant="outline" onclick={() => reportOpen = true}><Icon name="Printer" size={16} />Print report</Button>
  </div>
  <div class="trip-filters">
    <Input label="From date" type="date" lang="en-GB" bind:value={from} />
    <Input label="To date" type="date" lang="en-GB" bind:value={to} />
    <Select label="Destination" bind:value={location} options={locations} />
    <Select label="Vehicle" bind:value={vehicleId} options={vehicles} />
    <Select label="Crew" bind:value={driverId} options={drivers} />
    <Input label="Search trips" type="search" bind:value={query} placeholder="Destination, vehicle, driver or loader…" />
  </div>
  {#if rows.length}
    <div class="expense-strip" aria-label="Filtered trip expense breakdown">
      <div><span>Fuel</span><strong>{formatPaise(expenseSummary.fuelPaise)}</strong></div>
      <div><span>Maintenance</span><strong>{formatPaise(expenseSummary.maintenancePaise)}</strong></div>
      <div><span>Food / Tolls / Other</span><strong>{formatPaise(expenseSummary.foodPaise + expenseSummary.tollsPaise + expenseSummary.otherPaise)}</strong></div>
      <div><span>Crew pay</span><strong>{formatPaise(expenseSummary.crewPayPaise)}</strong></div>
      <div class="strip-total"><span>Total trip cost</span><strong>{formatPaise(expenseSummary.totalExpensePaise)}</strong></div>
    </div>
  {/if}
  {#if rangeError}<p class="fleet-error range-error" role="alert">{rangeError}</p>{/if}
  <ResponsiveTable alwaysTable {rows} {columns} caption="Vehicle trip history" emptyTitle={rangeError ? 'Adjust the date range' : 'No trips found'} emptyDescription={rangeError || 'Try a different search, reset the filters, or log a trip.'}>
    {#snippet cellContent(trip, column)}
      {#if column.key === 'date'}{formatDate(trip.date)}
      {:else if column.key === 'destination'}<button type="button" class="fleet-link" onclick={() => ondetails(trip.id)} aria-label={`View ${trip.code} to ${trip.destination}`}><strong>{trip.destination}</strong><span>{trip.code}</span></button>
      {:else if column.key === 'vehicle'}{#if onopenvehicle && trip.vehicle}<button type="button" class="fleet-person-link" onclick={() => onopenvehicle(trip.vehicle.id)}>{trip.vehicle.registration}</button>{:else}<span>{trip.vehicle?.registration ?? '—'}</span>{/if}
      {:else if column.key === 'driver'}<span>{trip.driver ? personLabel(trip.driver) : '—'}</span>
      {:else if column.key === 'crew'}{@const crewList = [trip.coDriver ? `L1: ${personLabel(trip.coDriver)}` : '', trip.loader ? `L2: ${personLabel(trip.loader)}` : ''].filter(Boolean)}<span>{crewList.length ? crewList.join(', ') : '—'}</span>
      {:else if column.key === 'expenses'}<span class="fleet-money">{formatPaise(trip.directExpensePaise)}</span>
      {:else if column.key === 'salary'}{#if trip.salaryPaise === null && !trip.crewPayPaise}<Badge tone="warning">Not set</Badge>{:else}<span class="fleet-money">{formatPaise(trip.crewPayPaise)}</span>{/if}
      {:else}<strong class="fleet-money">{formatPaise(trip.expensePaise)}</strong>{/if}
    {/snippet}
  </ResponsiveTable>
  <div class="fleet-footer"><span role="status">Showing {rows.length} of {demo.trips.length} trips</span>{#if from || to || query || vehicleId !== 'all' || driverId !== 'all' || location !== 'all'}<button onclick={reset}>Reset filters</button>{:else}<span>Total includes expenses and crew pay.</span>{/if}</div>
</section>

<TableReportModal
  bind:open={reportOpen}
  title="Trip history & expenses report"
  subtitle="Crew roles, expenses, maintenance and crew pay per trip"
  filters={`Destination: ${location === 'all' ? 'All' : location}${from || to ? ` · Dates: ${from ? formatDate(from) : 'Start'} – ${to ? formatDate(to) : 'End'}` : ''}${vehicleId !== 'all' ? ` · Vehicle: ${vehicles.find(v => v.value === vehicleId)?.label ?? ''}` : ''}${driverId !== 'all' ? ` · Crew: ${drivers.find(v => v.value === driverId)?.label ?? ''}` : ''}${query ? ` · Search: "${query}"` : ''}`}
  summary={reportSummary}
  columns={[
    { key: 'date', label: 'Date' },
    { key: 'trip', label: 'Trip' },
    { key: 'location', label: 'Destination' },
    { key: 'vehicle', label: 'Vehicle' },
    { key: 'crew', label: 'Crew (Driver / L1 / L2)' },
    { key: 'expenses', label: 'Expenses', align: 'right' },
    { key: 'salary', label: 'Crew pay', align: 'right' },
    { key: 'total', label: 'Total', align: 'right' }
  ]}
  rows={reportRows}
/>

<style>
  .trip-filters { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; padding: 20px 24px; }
  .expense-strip { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 1px; margin: 0 24px 18px; border: 1px solid var(--border); border-radius: 8px; background: var(--border); overflow: hidden; }
  .expense-strip > div { padding: 10px 14px; background: var(--muted-surface); min-width: 0; }
  .expense-strip span { display: block; font-size: 10px; color: var(--muted); }
  .expense-strip strong { display: block; margin-top: 2px; font-size: 13px; font-weight: 600; font-variant-numeric: tabular-nums; overflow-wrap: anywhere; }
  .strip-total strong { color: var(--forest); }
  .range-error { margin: 0 24px 16px; }
  @media (max-width: 1100px) { .trip-filters { grid-template-columns: 1fr 1fr; } .expense-strip { grid-template-columns: repeat(3, minmax(0, 1fr)); } }
  @media (max-width: 600px) { .trip-filters { grid-template-columns: 1fr; padding: 18px; } .expense-strip { margin: 0 18px 16px; grid-template-columns: 1fr 1fr; } .range-error { margin: 0 18px 16px; } }
</style>
