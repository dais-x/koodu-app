<script>
  import { onMount, tick } from 'svelte';
  import { page } from '$app/state';
  import { goto } from '$app/navigation';
  import { resolve } from '$app/paths';
  import '$lib/styles/fleet.css';
  import Button from '$lib/components/ui/Button.svelte';
  import Icon from '$lib/components/ui/Icon.svelte';
  import SegmentedControl from '$lib/components/ui/SegmentedControl.svelte';
  import Loading from '$lib/components/ui/Loading.svelte';
  import Toast from '$lib/components/ui/Toast.svelte';
  import TripHistory from '$lib/components/modules/fleet/TripHistory.svelte';
  import VehicleRegister from '$lib/components/modules/fleet/VehicleRegister.svelte';
  import DriverPayPanel from '$lib/components/modules/fleet/DriverPayPanel.svelte';
  import TripEditor from '$lib/components/modules/fleet/TripEditor.svelte';
  import TripDetails from '$lib/components/modules/fleet/TripDetails.svelte';
  import SalaryPaymentEditor from '$lib/components/modules/fleet/SalaryPaymentEditor.svelte';
  import DriverPayDetails from '$lib/components/modules/fleet/DriverPayDetails.svelte';
  import { getFarmDemo } from '$lib/stores/context.js';
  import { localDateKey } from '$lib/utils/attendance.js';
  import { driverPaySummary } from '$lib/utils/fleet.js';
  import { formatPaise } from '$lib/utils/format.js';
  const demo = getFarmDemo();
  const views = [{ value: 'trips', label: 'Trip history' }, { value: 'vehicles', label: 'Vehicles' }, { value: 'pay', label: 'Driver pay' }];
  let view = $state('trips');
  let ready = $state(false);
  let vehicleFilter = $state('all');
  let message = $state(''); let tone = $state('success');
  let tripEditor; let tripDetails; let salaryEditor; let payDetails;
  let expenseTotal = $derived(demo.tripExpenses.reduce((sum, expense) => sum + expense.amountPaise, 0));
  let payable = $derived(demo.employees.reduce((sum, person) => sum + driverPaySummary(person.id, demo.trips, demo.driverSalaryPayments).duePaise, 0));
  let unset = $derived(demo.trips.filter(trip => trip.salaryPaise === null).length);
  onMount(() => {
    demo.initializeFleet(localDateKey()); ready = true;
    const salary = page.url.searchParams.get('salary');
    if (salary) { const payment = demo.driverSalaryPayments.find(item => item.id === salary); if (payment) void tick().then(() => salaryEditor.show(payment.driverId, payment.id)); }
    const trip = page.url.searchParams.get('trip');
    if (trip && demo.trips.some(item => item.id === trip)) void tick().then(() => tripEditor.show(trip));
  });
  let notificationSequence = $state(0);
  let savedNotice = '';
  function deferNotice(text, type = 'success') { if (type === 'error') notify(text, type); else savedNotice = text; }
  function notify(text, status = 'success') { notificationSequence += 1; message = text; tone = status; }
  function editTrip(id) { tripEditor.show(id); }
  function viewTrip(id) { tripDetails.show(id); }
  function viewDriver(id) { payDetails.show(id); }
  function payDriver(id) { salaryEditor.show(id); }
  function editPayment(driverId, paymentId) { salaryEditor.show(driverId, paymentId); }
  function vehicleTrips(id) { vehicleFilter = id; view = 'trips'; }
  function viewPerson(id) { if (id) void goto(resolve(`/admin?section=employees&person=${encodeURIComponent(id)}`)); }
</script>

<svelte:head><title>Vehicle & fleet · Koodu</title><meta name="description" content="Log vehicle trips, driver assignments, trip expenses and manually agreed driver pay in Koodu." /></svelte:head>

<div class="fleet-heading"><div><h1>Vehicle & fleet</h1><p>Track trips, their expenses and the driver pay still owed.</p></div><Button mobileAction="Log trip" onclick={() => tripEditor.show()} disabled={!ready}><Icon name="Plus" size={16} />Log trip</Button></div>
{#if !ready}<div class="panel loading-panel"><Loading label="Loading fleet…" /></div>
{:else}
  <div class="fleet-overview" aria-label="Fleet overview for all logged work"><div><span>Registered vehicles</span><strong>{demo.masters.vehicles.length}</strong></div><div><span>Logged trips</span><strong>{demo.trips.length}</strong></div><div><span>Trip expenses</span><strong>{formatPaise(expenseTotal)}</strong></div><div><span>Known salary payable</span><strong>{formatPaise(payable)}</strong>{#if unset}<small>{unset} {unset === 1 ? 'trip’s pay is' : 'trips’ pay is'} not set</small>{/if}</div></div>
  <p class="overview-note">Overview includes all trips. Trip-list filters apply below. Trip expenses exclude salary payments.</p>
  <div class="fleet-views"><SegmentedControl bind:value={view} options={views} label="Fleet view" /></div>
  {#if view === 'trips'}<TripHistory bind:vehicleId={vehicleFilter} ondetails={viewTrip} />{:else if view === 'vehicles'}<VehicleRegister ontrips={vehicleTrips} />{:else}<DriverPayPanel ondetails={viewDriver} onpay={payDriver} />{/if}
{/if}
<TripEditor bind:this={tripEditor} onnotify={deferNotice} onsaved={id => tripDetails.show(id, true, savedNotice)} />
<TripDetails bind:this={tripDetails} onedit={editTrip} onperson={viewPerson} onnotify={notify} />
<SalaryPaymentEditor bind:this={salaryEditor} onnotify={deferNotice} onsaved={id => payDetails.show(id, true, savedNotice)} />
<DriverPayDetails bind:this={payDetails} onpay={payDriver} onedittrip={editTrip} oneditpayment={editPayment} onnotify={notify} />
<Toast sequence={notificationSequence} {message} {tone} ondismiss={() => message = ''} />

<style>
  .fleet-heading { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 18px; margin-bottom: 24px; }
  .fleet-heading p { color: var(--muted); font-size: var(--phone-body, 13px); margin-top: 8px; }
  .fleet-overview { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); border: 1px solid var(--border); border-radius: 9px; background: var(--surface); }
  .fleet-overview > div { padding: 18px; min-width: 0; border-right: 1px solid var(--border); }
  .fleet-overview > div:last-child { border-right: 0; }
  .fleet-overview span { display: block; font-size: var(--phone-caption, 11px); color: var(--muted); margin-bottom: 7px; }
  .fleet-overview strong { display: block; font-size: clamp(17px, 1.6vw, 22px); font-weight: 600; font-variant-numeric: tabular-nums; overflow-wrap: anywhere; letter-spacing: -.4px; }
  .fleet-overview small { display: block; color: var(--warning); font-size: var(--phone-caption, 10px); margin-top: 5px; }
  .overview-note { font-size: var(--phone-caption, 10px); color: var(--muted); margin: 10px 0 24px; }
  .fleet-views { margin-bottom: 22px; }
  .loading-panel { padding: 0 24px; }
  @media (max-width: 600px) {
    .fleet-heading { align-items: stretch; }
    .fleet-heading > :global(button) { width: 100%; }
    .fleet-overview { grid-template-columns: 1fr 1fr; }
    .fleet-overview > div { padding: 14px; }
    .fleet-overview > div:nth-child(2) { border-right: 0; }
    .fleet-overview > div:nth-child(-n+2) { border-bottom: 1px solid var(--border); }
  }
</style>
