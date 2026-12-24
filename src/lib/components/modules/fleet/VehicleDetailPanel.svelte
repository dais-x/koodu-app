<script>
  import Select from '$lib/components/ui/Select.svelte';
  import Input from '$lib/components/ui/Input.svelte';
  import Button from '$lib/components/ui/Button.svelte';
  import Icon from '$lib/components/ui/Icon.svelte';
  import StatusBadge from '$lib/components/ui/StatusBadge.svelte';
  import EmptyState from '$lib/components/ui/EmptyState.svelte';
  import ResponsiveTable from '$lib/components/ui/ResponsiveTable.svelte';
  import TableReportModal from '$lib/components/ui/TableReportModal.svelte';
  import { getFarmDemo } from '$lib/stores/context.js';
  import { filterTrips, summarizeTripExpenses } from '$lib/utils/fleet.js';
  import { historyRangeError } from '$lib/utils/attendance.js';
  import { formatDate, formatPaise } from '$lib/utils/format.js';
  import { personLabel } from '$lib/utils/people.js';

  let { selectedVehicleId = $bindable(''), ondetails = () => {}, onlogtrip = () => {} } = $props();
  const demo = getFarmDemo();
  const columns = [
    { key: 'date', label: 'Date' },
    { key: 'destination', label: 'Destination' },
    { key: 'crew', label: 'Crew' },
    { key: 'fuel', label: 'Fuel', align: 'right' },
    { key: 'maintenance', label: 'Maint.', align: 'right' },
    { key: 'otherCosts', label: 'Food/Tolls/Other', align: 'right' },
    { key: 'crewPay', label: 'Crew pay', align: 'right' },
    { key: 'total', label: 'Total', align: 'right' }
  ];

  let from = $state('');
  let to = $state('');
  let onlyMaintenance = $state(false);
  let reportOpen = $state(false);

  let vehicleOptions = $derived(
    demo.masters.vehicles.map(vehicle => ({
      value: vehicle.id,
      label: `${vehicle.registration}${vehicle.name ? ` · ${vehicle.name}` : ''}${vehicle.active ? '' : ' (inactive)'}`
    }))
  );
  let activeId = $derived(selectedVehicleId && demo.masters.vehicles.some(v => v.id === selectedVehicleId) ? selectedVehicleId : (demo.masters.vehicles[0]?.id ?? ''));
  let vehicle = $derived(demo.masters.vehicles.find(v => v.id === activeId) ?? null);
  let rangeError = $derived(historyRangeError(from, to));
  let allTrips = $derived(activeId ? filterTrips({ trips: demo.trips, expenses: demo.tripExpenses, vehicles: demo.masters.vehicles, employees: demo.employees, vehicleId: activeId, from, to }) : []);
  const costOf = (tripId, kind) => demo.tripExpenses.find(e => e.tripId === tripId && e.kind === kind)?.amountPaise ?? 0;
  let rows = $derived(onlyMaintenance ? allTrips.filter(t => costOf(t.id, 'maintenance') > 0) : allTrips);
  let summary = $derived(summarizeTripExpenses(rows, demo.tripExpenses));
  let reportRows = $derived(reportOpen ? rows.map(trip => ({
    id: trip.id,
    date: formatDate(trip.date),
    trip: `${trip.code} · ${trip.destination}`,
    crew: [
      trip.driver ? `D: ${personLabel(trip.driver)}` : '',
      trip.coDriver ? `L1: ${personLabel(trip.coDriver)}` : '',
      trip.loader ? `L2: ${personLabel(trip.loader)}` : ''
    ].filter(Boolean).join(', ') || '—',
    fuel: formatPaise(costOf(trip.id, 'fuel')),
    maintenance: formatPaise(costOf(trip.id, 'maintenance')),
    other: formatPaise(costOf(trip.id, 'food') + costOf(trip.id, 'tolls') + costOf(trip.id, 'other')),
    crewPay: formatPaise(trip.crewPayPaise),
    total: formatPaise(trip.expensePaise)
  })) : []);
</script>

<section class="panel" aria-labelledby="vehicle-detail-heading">
  <div class="panel-heading">
    <div>
      <h2 id="vehicle-detail-heading">Vehicle ledger</h2>
      <p>Choose a vehicle to inspect every ride, fuel, maintenance, and crew pay.</p>
    </div>
    <div class="head-actions">
      {#if vehicle}<Button variant="outline" onclick={() => onlogtrip(vehicle.id)} disabled={!vehicle.active || demo.canWrite === false}><Icon name="Plus" size={16} />Log trip</Button>{/if}
      <Button variant="outline" onclick={() => reportOpen = true} disabled={!vehicle}><Icon name="Printer" size={16} />Print report</Button>
    </div>
  </div>

  {#if !demo.masters.vehicles.length}
    <div class="empty-wrap"><EmptyState title="No vehicles yet" description="Log a trip to add your first vehicle on the fly, or add one in Setup → Vehicles." /></div>
  {:else}
    <div class="vehicle-filters">
      <Select label="Vehicle" bind:value={selectedVehicleId} options={vehicleOptions} placeholder={vehicle ? `${vehicle.registration}${vehicle.name ? ` · ${vehicle.name}` : ''}` : 'Choose a vehicle'} />
      <Input label="From date" type="date" lang="en-GB" bind:value={from} />
      <Input label="To date" type="date" lang="en-GB" bind:value={to} />
      <div class="maint-toggle">
        <button type="button" class={['toggle-chip', { active: onlyMaintenance }]} onclick={() => onlyMaintenance = !onlyMaintenance}>
          <Icon name="Wrench" size={14} />Maintenance only
        </button>
      </div>
    </div>

    {#if vehicle}
      <div class="vehicle-banner">
        <div>
          <strong>{vehicle.registration}</strong>
          {#if vehicle.name}<span>{vehicle.name}</span>{/if}
        </div>
        <StatusBadge active={vehicle.active} />
      </div>

      <div class="expense-strip" aria-label={`Expense summary for ${vehicle.registration}`}>
        <div><span>Trips</span><strong>{summary.tripCount}</strong></div>
        <div><span>Fuel</span><strong>{formatPaise(summary.fuelPaise)}</strong></div>
        <div class="maint-card"><span>Maintenance</span><strong>{formatPaise(summary.maintenancePaise)}</strong></div>
        <div><span>Food / Tolls / Other</span><strong>{formatPaise(summary.foodPaise + summary.tollsPaise + summary.otherPaise)}</strong></div>
        <div><span>Crew pay</span><strong>{formatPaise(summary.crewPayPaise)}</strong></div>
        <div class="strip-total"><span>Total cost</span><strong>{formatPaise(summary.totalExpensePaise)}</strong></div>
      </div>
    {/if}

    {#if rangeError}<p class="fleet-error range-error" role="alert">{rangeError}</p>{/if}

    <ResponsiveTable alwaysTable {rows} {columns} caption={`Rides and expenses for ${vehicle?.registration ?? 'vehicle'}`} emptyTitle={onlyMaintenance ? 'No maintenance trips recorded' : 'No rides recorded for this vehicle'} emptyDescription={onlyMaintenance ? 'Turn off Maintenance only to see all rides.' : 'Log a trip for this vehicle to see expenses here.'}>
      {#snippet cellContent(trip, column)}
        {#if column.key === 'date'}{formatDate(trip.date)}
        {:else if column.key === 'destination'}<button type="button" class="fleet-link" onclick={() => ondetails(trip.id)}><strong>{trip.destination}</strong><span>{trip.code}</span></button>
        {:else if column.key === 'crew'}{@const list = [trip.driver ? `D: ${personLabel(trip.driver)}` : '', trip.coDriver ? `L1: ${personLabel(trip.coDriver)}` : '', trip.loader ? `L2: ${personLabel(trip.loader)}` : ''].filter(Boolean)}<span>{list.join(', ') || '—'}</span>
        {:else if column.key === 'fuel'}<span class="fleet-money">{formatPaise(costOf(trip.id, 'fuel'))}</span>
        {:else if column.key === 'maintenance'}{@const m = costOf(trip.id, 'maintenance')}<strong class={['fleet-money', { 'fleet-warning': m > 0 }]}>{formatPaise(m)}</strong>
        {:else if column.key === 'otherCosts'}<span class="fleet-money">{formatPaise(costOf(trip.id, 'food') + costOf(trip.id, 'tolls') + costOf(trip.id, 'other'))}</span>
        {:else if column.key === 'crewPay'}<span class="fleet-money">{formatPaise(trip.crewPayPaise)}</span>
        {:else}<strong class="fleet-money">{formatPaise(trip.expensePaise)}</strong>{/if}
      {/snippet}
    </ResponsiveTable>

    <div class="fleet-footer">
      <span role="status">Showing {rows.length} {rows.length === 1 ? 'ride' : 'rides'}{onlyMaintenance ? ' with maintenance' : ''}</span>
      {#if from || to || onlyMaintenance}<button onclick={() => { from = ''; to = ''; onlyMaintenance = false; }}>Reset filters</button>{/if}
    </div>
  {/if}
</section>

<TableReportModal
  bind:open={reportOpen}
  title={`${vehicle?.registration ?? 'Vehicle'} · Expense & maintenance ledger`}
  subtitle={vehicle?.name || 'All rides, fuel, maintenance and crew pay'}
  filters={`${onlyMaintenance ? 'Maintenance only' : 'All rides'}${from || to ? ` · Dates: ${from ? formatDate(from) : 'Start'} – ${to ? formatDate(to) : 'End'}` : ''}`}
  summary={[
    { label: 'Trips', value: String(summary.tripCount) },
    { label: 'Fuel', value: formatPaise(summary.fuelPaise) },
    { label: 'Maintenance', value: formatPaise(summary.maintenancePaise) },
    { label: 'Total cost', value: formatPaise(summary.totalExpensePaise), detail: `Crew pay ${formatPaise(summary.crewPayPaise)}` }
  ]}
  columns={[
    { key: 'date', label: 'Date' },
    { key: 'trip', label: 'Trip' },
    { key: 'crew', label: 'Crew' },
    { key: 'fuel', label: 'Fuel', align: 'right' },
    { key: 'maintenance', label: 'Maint.', align: 'right' },
    { key: 'other', label: 'Other', align: 'right' },
    { key: 'crewPay', label: 'Crew pay', align: 'right' },
    { key: 'total', label: 'Total', align: 'right' }
  ]}
  rows={reportRows}
/>

<style>
  .head-actions { display: flex; flex-wrap: wrap; gap: 10px; align-items: center; }
  .empty-wrap { padding: 24px; }
  .vehicle-filters { display: grid; grid-template-columns: minmax(0, 1.4fr) minmax(0, 1fr) minmax(0, 1fr) auto; gap: 12px; padding: 20px 24px; align-items: end; }
  .maint-toggle { padding-bottom: 2px; }
  .toggle-chip { display: inline-flex; align-items: center; gap: 6px; min-height: 44px; padding: 0 14px; border: 1px solid var(--border); border-radius: 7px; background: var(--surface); color: var(--ink); font-size: var(--phone-label, 12px); font-weight: 500; cursor: pointer; white-space: nowrap; }
  .toggle-chip.active { border-color: var(--warning-border, var(--warning)); background: var(--warning-surface, var(--muted-surface)); color: var(--warning); }
  .vehicle-banner { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 0 24px 12px; }
  .vehicle-banner strong { font-size: 16px; }
  .vehicle-banner span { color: var(--muted); font-size: var(--phone-label, 12px); margin-left: 10px; }
  .expense-strip { display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); gap: 1px; margin: 0 24px 18px; border: 1px solid var(--border); border-radius: 8px; background: var(--border); overflow: hidden; }
  .expense-strip > div { padding: 10px 12px; background: var(--muted-surface); min-width: 0; }
  .expense-strip span { display: block; font-size: 10px; color: var(--muted); }
  .expense-strip strong { display: block; margin-top: 2px; font-size: 13px; font-weight: 600; font-variant-numeric: tabular-nums; overflow-wrap: anywhere; }
  .maint-card strong { color: var(--warning); }
  .strip-total strong { color: var(--forest); }
  .range-error { margin: 0 24px 16px; }
  @media (max-width: 1100px) { .vehicle-filters { grid-template-columns: 1fr 1fr; } .expense-strip { grid-template-columns: repeat(3, minmax(0, 1fr)); } }
  @media (max-width: 600px) { .vehicle-filters { grid-template-columns: 1fr; padding: 18px; } .expense-strip { margin: 0 18px 16px; grid-template-columns: 1fr 1fr; } .range-error { margin: 0 18px 16px; } }
</style>
