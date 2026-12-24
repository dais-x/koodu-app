<script>
  import { tick } from 'svelte';
  import Modal from '$lib/components/ui/Modal.svelte';
  import Button from '$lib/components/ui/Button.svelte';
  import Badge from '$lib/components/ui/Badge.svelte';
  import { getFarmDemo } from '$lib/stores/context.js';
  import { tripExpenseTypes, tripCostPaise, tripCrew, tripCrewPayPaise, tripTotalCostPaise } from '$lib/utils/fleet.js';
  import { personLabel } from '$lib/utils/people.js';
  import { formatDate, formatPaise } from '$lib/utils/format.js';
  let { onedit = () => {}, onperson = () => {}, onnotify = () => {} } = $props();
  const demo = getFarmDemo();
  let open = $state(false);
  let confirmOpen = $state(false);
  let tripId = $state('');
  let error = $state('');
  let trip = $derived(demo.trips.find(item => item.id === tripId));
  let vehicle = $derived(demo.masters.vehicles.find(item => item.id === trip?.vehicleId));
  let crew = $derived(trip ? tripCrew(trip, demo.employees) : null);
  const cost = kind => demo.tripExpenses.find(expense => expense.tripId === tripId && expense.kind === kind);

  let completed = $state(false);
  let completionMessage = '';
  function done() { open = false; if (completed) { completed = false; onnotify(completionMessage || 'Entry recorded successfully.'); completionMessage = ''; } }
  export function show(id, saved = false, message = '') { tripId = id; completed = saved; completionMessage = message; error = ''; open = true; }
  async function edit() { const id = tripId; open = false; await tick(); onedit(id); }
  async function askRemove() { error = ''; open = false; await tick(); confirmOpen = true; }
  function restoreDetails() { if (trip) open = true; }
  async function remove() {
    const result = await demo.removeTrip(tripId);
    if (!result.ok) { error = result.error; return; }
    confirmOpen = false;
    onnotify('Trip and its expenses removed.');
  }
</script>

<Modal busy={Boolean(demo.saving)} bind:open title={trip ? `${trip.code} · Trip details` : 'Trip details'} description={trip?.destination ?? 'Logged trip and expenses'}>
  {#if trip}
    {#if error}<p class="fleet-error" role="alert">{error}</p>{/if}
    <dl class="fleet-detail-list"><div><dt>Date</dt><dd>{formatDate(trip.date)}</dd></div><div><dt>Vehicle</dt><dd>{vehicle?.registration ?? 'Unknown vehicle'}<span class="fleet-secondary">{vehicle?.name}</span></dd></div><div><dt>Destination</dt><dd>{trip.destination}</dd></div>
      {#snippet crewRow(label, person, payPaise)}
        <div>
          <dt>{label}</dt>
          <dd>
            {#if person}
              <button type="button" class="fleet-person-link" onclick={() => onperson(person.id)}>{personLabel(person)}</button>
              {#if payPaise !== null && payPaise !== undefined}<span class="fleet-secondary">{formatPaise(payPaise)}</span>{/if}
            {:else}
              <span class="fleet-secondary">Not recorded</span>
            {/if}
          </dd>
        </div>
      {/snippet}
      {@render crewRow('Driver', crew?.driver, trip.salaryPaise)}
      {@render crewRow('Loader 1', crew?.coDriver, trip.coDriverPayPaise)}
      {@render crewRow('Loader 2', crew?.loader, trip.loaderPayPaise)}
    </dl>
    <section class="fleet-detail-section">
      <h3>Trip expenses</h3>
      <div class="expense-register">
        <dl class="fleet-detail-list">
          {#each tripExpenseTypes as type (type.key)}
            <div><dt>{type.label}</dt><dd class="fleet-money">{formatPaise(cost(type.key)?.amountPaise ?? 0)}</dd></div>
          {/each}
          <div><dt>Crew pay</dt><dd class="fleet-money">{formatPaise(tripCrewPayPaise(trip))}</dd></div>
        </dl>
        <div class="fleet-total expense-total"><span>Total trip cost</span><strong>{formatPaise(tripTotalCostPaise(trip, demo.tripExpenses))}</strong></div>
      </div>
      {#if cost('other')?.notes}<p class="fleet-hint other-note">Other: {cost('other').notes}</p>{/if}
      <p class="fleet-hint pay-hint">Direct expenses: {formatPaise(tripCostPaise(trip.id, demo.tripExpenses))} · Crew pay owed: {formatPaise(tripCrewPayPaise(trip))}</p>
    </section>
    {#if trip.salaryPaise === null}<section class="fleet-detail-section"><Badge tone="warning">Driver pay not set</Badge><p class="fleet-hint pay-hint">Edit this trip when the amount has been agreed.</p></section>{/if}
    {#if trip.notes}<section class="fleet-detail-section"><h3>Work / trip notes</h3><p class="fleet-notes">{trip.notes}</p></section>{/if}
  {:else}<p class="fleet-hint">This trip is no longer available.</p>{/if}
  {#snippet footer()}{#if trip}{#if !completed}<button class="fleet-remove-link" onclick={askRemove}>Remove trip</button>{/if}<Button variant="outline" onclick={edit}>Edit entry</Button>{/if}<Button disabled={Boolean(demo.saving)} onclick={done}>Done</Button>{/snippet}
</Modal>

<Modal busy={Boolean(demo.saving)} bind:open={confirmOpen} onclose={restoreDetails} title="Remove this trip?" description={trip?.code ?? 'Confirm trip removal'}>
  <p class="fleet-hint">The trip and its recorded expenses will be removed. Existing salary payments are preserved. Removal is prevented if those payments would exceed any crew member’s remaining agreed pay.</p>
  {#if error}<p class="request-error" role="alert">{error}</p>{/if}
  {#snippet footer()}<Button disabled={Boolean(demo.saving)} variant="outline" onclick={() => confirmOpen = false}>Keep trip</Button><Button loading={Boolean(demo.saving)} disabled={demo.canWrite === false} variant="danger" onclick={remove}>Remove trip</Button>{/snippet}
</Modal>

<style>
  .expense-register { padding: 14px; border: 1px solid var(--border); border-radius: 7px; background: var(--muted-surface); }
  .expense-register .expense-total { margin-top: 14px; padding: 12px 0 0; border-width: 1px 0 0; border-radius: 0; background: transparent; }
  .other-note, .pay-hint { margin-top: 10px; }
</style>
