<script>
  import { resolve } from '$app/paths';
  import { tick } from 'svelte';
  import Input from '$lib/components/ui/Input.svelte';
  import Select from '$lib/components/ui/Select.svelte';
  import Textarea from '$lib/components/ui/Textarea.svelte';
  import Button from '$lib/components/ui/Button.svelte';
  import Modal from '$lib/components/ui/Modal.svelte';
  import Icon from '$lib/components/ui/Icon.svelte';
  import { getFarmDemo } from '$lib/stores/context.js';
  import { localDateKey } from '$lib/utils/attendance.js';
  import { toHundredths } from '$lib/utils/sales.js';
  import { tripExpenseTypes } from '$lib/utils/fleet.js';
  import { personLabel } from '$lib/utils/people.js';
  import { formatPaise } from '$lib/utils/format.js';
  let { onnotify = () => {}, onsaved = () => {} } = $props();
  const demo = getFarmDemo();
  const uid = $props.id();
  let open = $state(false);
  let editingId = $state('');
  let presetDriverId = $state('');
  let date = $state('');
  let vehicleId = $state('');
  let driverId = $state('');
  let coDriverId = $state('');
  let loaderId = $state('');
  let destination = $state('');
  let costs = $state({ fuel: 0, food: 0, tolls: 0, other: 0 });
  let otherNote = $state('');
  let salary = $state(undefined);
  let notes = $state('');
  let noteOpen = $state(false);
  let errors = $state({});
  let original = $derived(demo.trips.find(trip => trip.id === editingId));
  let vehicles = $derived(demo.masters.vehicles.filter(vehicle => vehicle.active || vehicle.id === original?.vehicleId).map(vehicle => ({ value: vehicle.id, label: `${vehicle.registration}${vehicle.name ? ` · ${vehicle.name}` : ''}${vehicle.active ? '' : ' (inactive)'}` })));
  let personOptions = (selectedId = '') => demo.employees
    .filter(person => person.active || person.id === selectedId)
    .map(person => ({ value: person.id, label: `${personLabel(person)} · ${person.code}${person.active ? '' : ' (inactive)'}` }));
  let driverOptions = $derived(personOptions(driverId || original?.driverId || ''));
  let coDriverOptions = $derived([{ value: '', label: 'No co-driver' }, ...personOptions(coDriverId || original?.coDriverId || '')]);
  let loaderOptions = $derived([{ value: '', label: 'No loader' }, ...personOptions(loaderId || original?.loaderId || '')]);
  let expenseTotal = $derived.by(() => {
    let total = 0;
    for (const type of tripExpenseTypes) { const amount = toHundredths(costs[type.key] ?? 0); if (amount === null) return null; total += amount; }
    return total;
  });

  export function show(id = '', preset = {}) {
    const trip = demo.trips.find(item => item.id === id);
    if (id && !trip) { onnotify('This trip is no longer available.', 'error'); return; }
    editingId = trip?.id ?? ''; presetDriverId = trip ? '' : (preset.driverId ?? ''); date = trip?.date ?? localDateKey();
    vehicleId = trip?.vehicleId ?? preset.vehicleId ?? '';
    driverId = trip?.driverId ?? preset.driverId ?? '';
    coDriverId = trip?.coDriverId ?? preset.coDriverId ?? '';
    loaderId = trip?.loaderId ?? preset.loaderId ?? '';
    destination = trip?.destination ?? '';
    costs = Object.fromEntries(tripExpenseTypes.map(type => [type.key, (demo.tripExpenses.find(expense => expense.tripId === trip?.id && expense.kind === type.key)?.amountPaise ?? 0) / 100]));
    otherNote = demo.tripExpenses.find(expense => expense.tripId === trip?.id && expense.kind === 'other')?.notes ?? '';
    salary = trip?.salaryPaise === null || trip?.salaryPaise === undefined ? undefined : trip.salaryPaise / 100;
    notes = trip?.notes ?? ''; noteOpen = Boolean(notes); errors = {}; open = true;
  }

  function chooseVehicle(event) {
    vehicleId = event.currentTarget.value;
    if (presetDriverId) return;
    const assignedId = demo.masters.vehicles.find(vehicle => vehicle.id === vehicleId)?.driverId;
    driverId = demo.employees.some(person => person.id === assignedId && person.active) ? assignedId : '';
  }

  async function save(event) {
    event.preventDefault(); const form = event.currentTarget;
    const result = await demo.saveTrip({ id: editingId || undefined, date, vehicleId, driverId, coDriverId, loaderId, destination, ...costs, otherNote, salary, notes });
    if (!result.ok) { errors = result.errors; await tick(); form.querySelector('[aria-invalid="true"], [role="alert"]')?.focus(); return; }
    open = false; onnotify(`${result.record.code} ${editingId ? 'updated' : 'logged'}.`);
    await tick(); onsaved(result.record.id);
  }
</script>

<Modal busy={Boolean(demo.saving)} bind:open title={editingId ? 'Edit trip' : 'Log a trip'} description="Choose a vehicle, its driver and the destination.">
  <form id={`${uid}-form`} class="fleet-form" onsubmit={save} novalidate>
    <Input label="Trip date" type="date" lang="en-GB" bind:value={date} required error={errors.date} />
    <Select label="Vehicle" bind:value={vehicleId} options={vehicles} placeholder="Choose a vehicle" required error={errors.vehicleId} onchange={chooseVehicle} />
    <Select label="Driver" bind:value={driverId} options={driverOptions} placeholder="Choose the driver for this trip" required error={errors.driverId} />
    <div class="fleet-form-pair">
      <Select label="Co-driver (optional)" bind:value={coDriverId} options={coDriverOptions} error={errors.coDriverId} />
      <Select label="Loader / helper (optional)" bind:value={loaderId} options={loaderOptions} error={errors.loaderId} />
    </div>
    {#if !vehicles.length || !driverOptions.length}<p class="fleet-error" role="alert">Active vehicles and people are needed. <a href={resolve('/admin?section=fleet')}>Manage vehicles</a> or <a href={resolve('/admin?section=employees')}>add people</a> in Admin & settings.</p>{/if}
    <Input label="Destination" bind:value={destination} placeholder="e.g. Aluva feed supplier" required maxlength={120} error={errors.destination} />
    <div class="fleet-form-section"><h3>Trip expenses</h3><div class="fleet-form-pair">{#each tripExpenseTypes as type (type.key)}<Input label={`${type.label} (₹)`} type="number" inputmode="decimal" min="0" step="0.01" bind:value={costs[type.key]} error={errors[type.key]} />{/each}</div>{#if Number(costs.other) > 0}<Input label="Other expense note (optional)" bind:value={otherNote} maxlength={120} placeholder="e.g. Loading and handling" error={errors.otherNote} />{/if}<div class="fleet-total"><span>Total trip expenses</span><strong>{expenseTotal === null ? '—' : formatPaise(expenseTotal)}</strong></div><p class="fleet-hint">Leave unused expenses at zero. Expenses use the trip date; driver salary is tracked separately.</p></div>
    <div class="fleet-form-section"><h3>Driver pay</h3><Input label="Agreed pay for this trip (₹, optional)" type="number" inputmode="decimal" min="0" step="0.01" bind:value={salary} placeholder="Leave blank if not agreed yet" error={errors.salary} hint="Enter the agreed amount manually. No salary formula is applied." /></div>
    <details bind:open={noteOpen}><summary>Work / trip notes (optional)</summary><Textarea label="Trip notes" bind:value={notes} maxlength={500} placeholder="Briefly describe the trip or work completed…" error={errors.notes} /></details>
    {#if errors.record}<p class="fleet-error" role="alert" tabindex="-1">{errors.record}</p>{/if}
  </form>
  {#snippet footer()}<Button disabled={Boolean(demo.saving)} variant="outline" onclick={() => open = false}>Cancel</Button><Button loading={Boolean(demo.saving)} type="submit" form={`${uid}-form`} disabled={demo.canWrite === false || !vehicles.length || !driverOptions.length}><Icon name="Check" size={15} />{editingId ? 'Save changes' : 'Log trip'}</Button>{/snippet}
</Modal>
