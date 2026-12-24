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
  let date = $state('');
  let vehicleId = $state('');
  let vehicleRegistration = $state('');
  let vehicleName = $state('');
  let driverId = $state('');
  let coDriverId = $state('');
  let loaderId = $state('');
  let destinationId = $state('');
  let destinationName = $state('');
  let costs = $state({ fuel: 0, food: 0, tolls: 0, maintenance: 0, other: 0 });
  let otherNote = $state('');
  let salary = $state(undefined);
  let coDriverPay = $state(undefined);
  let loaderPay = $state(undefined);
  let notes = $state('');
  let noteOpen = $state(false);
  let errors = $state({});

  let original = $derived(demo.trips.find(trip => trip.id === editingId));
  let vehicles = $derived([
    ...demo.masters.vehicles
      .filter(vehicle => vehicle.active || vehicle.id === original?.vehicleId)
      .map(vehicle => ({ value: vehicle.id, label: `${vehicle.registration}${vehicle.name ? ` · ${vehicle.name}` : ''}${vehicle.active ? '' : ' (inactive)'}` })),
    { value: 'new', label: '+ Add new vehicle' }
  ]);
  let destinations = $derived([
    ...(demo.masters.destinations ?? [])
      .filter(dest => dest.active || dest.id === original?.destinationId)
      .slice()
      .sort((a, b) => a.name.localeCompare(b.name))
      .map(dest => ({ value: dest.id, label: `${dest.name}${dest.active ? '' : ' (inactive)'}` })),
    { value: 'new', label: '+ Add new destination' }
  ]);
  let personOptions = (selectedId = '') => demo.employees
    .filter(person => person.active || person.id === selectedId)
    .map(person => ({ value: person.id, label: `${personLabel(person)} · ${person.code}${person.active ? '' : ' (inactive)'}` }));
  let driverOptions = $derived(personOptions(driverId || original?.driverId || ''));
  let loader1Options = $derived([{ value: '', label: 'No Loader 1' }, ...personOptions(coDriverId || original?.coDriverId || '')]);
  let loader2Options = $derived([{ value: '', label: 'No Loader 2' }, ...personOptions(loaderId || original?.loaderId || '')]);

  let directExpenseTotal = $derived.by(() => {
    let total = 0;
    for (const type of tripExpenseTypes) {
      const amount = toHundredths(costs[type.key] ?? 0);
      if (amount === null) return null;
      total += amount;
    }
    return total;
  });
  let crewPayTotal = $derived.by(() => {
    let total = 0;
    for (const [val, active] of [[salary, true], [coDriverPay, Boolean(coDriverId)], [loaderPay, Boolean(loaderId)]]) {
      if (!active || val === '' || val === undefined || val === null) continue;
      const amount = toHundredths(val);
      if (amount === null) return null;
      total += amount;
    }
    return total;
  });
  let grandTotal = $derived(directExpenseTotal === null || crewPayTotal === null ? null : directExpenseTotal + crewPayTotal);

  export function show(id = '', preset = {}) {
    const trip = demo.trips.find(item => item.id === id);
    if (id && !trip) { onnotify('This trip is no longer available.', 'error'); return; }
    editingId = trip?.id ?? '';
    date = trip?.date ?? localDateKey();
    vehicleId = trip?.vehicleId ?? preset.vehicleId ?? '';
    vehicleRegistration = '';
    vehicleName = '';
    driverId = trip?.driverId ?? preset.driverId ?? '';
    coDriverId = trip?.coDriverId ?? preset.coDriverId ?? '';
    loaderId = trip?.loaderId ?? preset.loaderId ?? '';
    if (trip?.destinationId) {
      destinationId = trip.destinationId;
      destinationName = '';
    } else if (trip?.destination) {
      const match = (demo.masters.destinations ?? []).find(d => d.name.trim().toLowerCase() === trip.destination.trim().toLowerCase());
      destinationId = match?.id ?? 'new';
      destinationName = match ? '' : trip.destination;
    } else {
      destinationId = '';
      destinationName = '';
    }
    costs = Object.fromEntries(tripExpenseTypes.map(type => [type.key, (demo.tripExpenses.find(expense => expense.tripId === trip?.id && expense.kind === type.key)?.amountPaise ?? 0) / 100]));
    otherNote = demo.tripExpenses.find(expense => expense.tripId === trip?.id && expense.kind === 'other')?.notes ?? '';
    salary = trip?.salaryPaise === null || trip?.salaryPaise === undefined ? undefined : trip.salaryPaise / 100;
    coDriverPay = trip?.coDriverPayPaise === null || trip?.coDriverPayPaise === undefined ? undefined : trip.coDriverPayPaise / 100;
    loaderPay = trip?.loaderPayPaise === null || trip?.loaderPayPaise === undefined ? undefined : trip.loaderPayPaise / 100;
    notes = trip?.notes ?? '';
    noteOpen = Boolean(notes);
    errors = {};
    open = true;
  }

  async function save(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const result = await demo.saveTrip({
      id: editingId || undefined,
      date,
      vehicleId,
      vehicleRegistration,
      vehicleName,
      driverId,
      coDriverId,
      loaderId,
      destinationId,
      destinationName,
      ...costs,
      otherNote,
      salary,
      coDriverPay: coDriverId ? coDriverPay : undefined,
      loaderPay: loaderId ? loaderPay : undefined,
      notes
    });
    if (!result.ok) { errors = result.errors; await tick(); form.querySelector('[aria-invalid="true"], [role="alert"]')?.focus(); return; }
    open = false;
    onnotify(`${result.record.code} ${editingId ? 'updated' : 'logged'}.`);
    await tick();
    onsaved(result.record.id);
  }
</script>

<Modal busy={Boolean(demo.saving)} bind:open title={editingId ? 'Edit trip' : 'Log a trip'} description="Choose or add a vehicle and destination, assign crew, and record trip costs and crew pay.">
  <form id={`${uid}-form`} class="fleet-form" onsubmit={save} novalidate>
    <Input label="Trip date" type="date" lang="en-GB" bind:value={date} required error={errors.date} />
    <Select label="Vehicle" bind:value={vehicleId} options={vehicles} placeholder="Choose a vehicle" required error={errors.vehicleId} />
    {#if vehicleId === 'new'}
      <div class="fleet-form-pair">
        <Input label="Vehicle registration" bind:value={vehicleRegistration} required maxlength={20} placeholder="e.g. KL 07 AB 1234" error={errors.vehicleRegistration} />
        <Input label="Vehicle label (optional)" bind:value={vehicleName} maxlength={60} placeholder="e.g. Farm pickup" error={errors.vehicleName} />
      </div>
    {/if}

    <Select label="Destination" bind:value={destinationId} options={destinations} placeholder="Choose a destination" required error={errors.destinationId || errors.destination} />
    {#if destinationId === 'new'}
      <Input label="New destination name" bind:value={destinationName} required maxlength={120} placeholder="e.g. Aluva feed supplier" error={errors.destinationName} />
    {/if}

    <Select label="Driver" bind:value={driverId} options={driverOptions} placeholder="Choose the driver for this trip" required error={errors.driverId} />
    <div class="fleet-form-pair">
      <Select label="Loader 1 (optional)" bind:value={coDriverId} options={loader1Options} error={errors.coDriverId} />
      <Select label="Loader 2 (optional)" bind:value={loaderId} options={loader2Options} error={errors.loaderId} />
    </div>
    {#if !driverOptions.length}<p class="fleet-error" role="alert">Add an active employee first in <a href={resolve('/admin?section=employees')}>Setup → People</a>.</p>{/if}

    <div class="fleet-form-section">
      <h3>Trip expenses</h3>
      <div class="fleet-form-pair">
        {#each tripExpenseTypes as type (type.key)}
          <Input label={`${type.label} (₹)`} type="number" inputmode="decimal" min="0" step="0.01" bind:value={costs[type.key]} error={errors[type.key]} />
        {/each}
      </div>
      {#if Number(costs.other) > 0}
        <Input label="Other expense note (optional)" bind:value={otherNote} maxlength={120} placeholder="e.g. Loading and handling" error={errors.otherNote} />
      {/if}
    </div>

    <div class="fleet-form-section">
      <h3>Crew pay (logged to each account)</h3>
      <Input label="Driver pay (₹, optional)" type="number" inputmode="decimal" min="0" step="0.01" bind:value={salary} placeholder="e.g. 1200" error={errors.salary} hint="Added to the driver’s owed balance. Can be paid daily or later." />
      {#if coDriverId || loaderId}
        <div class="fleet-form-pair">
          {#if coDriverId}
            <Input label="Loader 1 pay (₹, optional)" type="number" inputmode="decimal" min="0" step="0.01" bind:value={coDriverPay} placeholder="e.g. 200" error={errors.coDriverPay} />
          {/if}
          {#if loaderId}
            <Input label="Loader 2 pay (₹, optional)" type="number" inputmode="decimal" min="0" step="0.01" bind:value={loaderPay} placeholder="e.g. 200" error={errors.loaderPay} />
          {/if}
        </div>
      {/if}
      <div class="fleet-total"><span>Total trip cost (expenses + crew pay)</span><strong>{grandTotal === null ? '—' : formatPaise(grandTotal)}</strong></div>
      <p class="fleet-hint">Expenses: {directExpenseTotal === null ? '—' : formatPaise(directExpenseTotal)} · Crew pay: {crewPayTotal === null ? '—' : formatPaise(crewPayTotal)}</p>
    </div>

    <details bind:open={noteOpen}><summary>Work / trip notes (optional)</summary><Textarea label="Trip notes" bind:value={notes} maxlength={500} placeholder="Briefly describe the trip or work completed…" error={errors.notes} /></details>
    {#if errors.record}<p class="fleet-error" role="alert" tabindex="-1">{errors.record}</p>{/if}
  </form>
  {#snippet footer()}<Button disabled={Boolean(demo.saving)} variant="outline" onclick={() => open = false}>Cancel</Button><Button loading={Boolean(demo.saving)} type="submit" form={`${uid}-form`} disabled={demo.canWrite === false || !driverOptions.length}><Icon name="Check" size={15} />{editingId ? 'Save changes' : 'Log trip'}</Button>{/snippet}
</Modal>
