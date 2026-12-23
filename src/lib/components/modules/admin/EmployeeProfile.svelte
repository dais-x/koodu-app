<script>
  import { resolve } from '$app/paths';
  import { onMount, tick } from 'svelte';
  import Icon from '$lib/components/ui/Icon.svelte';
  import Button from '$lib/components/ui/Button.svelte';
  import Input from '$lib/components/ui/Input.svelte';
  import Textarea from '$lib/components/ui/Textarea.svelte';
  import Checkbox from '$lib/components/ui/Checkbox.svelte';
  import Badge from '$lib/components/ui/Badge.svelte';
  import StatusBadge from '$lib/components/ui/StatusBadge.svelte';
  import EmptyState from '$lib/components/ui/EmptyState.svelte';
  import SegmentedControl from '$lib/components/ui/SegmentedControl.svelte';
  import Modal from '$lib/components/ui/Modal.svelte';
  import TripDetails from '$lib/components/modules/fleet/TripDetails.svelte';
  import TripEditor from '$lib/components/modules/fleet/TripEditor.svelte';
  import { getFarmDemo } from '$lib/stores/context.js';
  import { localDateKey } from '$lib/utils/attendance.js';
  import { employeeAttendanceRows, employeeWorkSummary } from '$lib/utils/attendance-report.js';
  import { driverPaySummary, employeeTrips } from '$lib/utils/fleet.js';
  import { formatDate, formatPaise } from '$lib/utils/format.js';
  import { personLabel } from '$lib/utils/people.js';
  let { employeeId, onback = () => {}, onopenperson = () => {}, onnotify = () => {} } = $props();
  const demo = getFarmDemo();
  const uid = $props.id();
  let tab = $state('trips');
  let roleFilter = $state('all');
  let today = $state('');
  let editOpen = $state(false);
  let editName = $state('');
  let editTags = $state('E');
  let editDetails = $state('');
  let editActive = $state(true);
  let editErrors = $state({});
  let tripEditor = $state(); let tripDetails = $state();
  let employee = $derived(demo.employees.find(item => item.id === employeeId));
  let trips = $derived(employee ? employeeTrips(employeeId, { trips: demo.trips, expenses: demo.tripExpenses, vehicles: demo.masters.vehicles, employees: demo.employees }) : []);
  let tripsByRole = $derived({
    driver: trips.filter(trip => trip.role === 'driver').length,
    'co-driver': trips.filter(trip => trip.role === 'co-driver').length,
    loader: trips.filter(trip => trip.role === 'loader').length
  });
  let roleOptions = $derived([
    { value: 'all', label: 'All trips', meta: trips.length },
    { value: 'driver', label: 'Driver', meta: tripsByRole.driver },
    { value: 'co-driver', label: 'Co-driver', meta: tripsByRole['co-driver'] },
    { value: 'loader', label: 'Loader', meta: tripsByRole.loader }
  ]);
  let filteredTrips = $derived(roleFilter === 'all' ? trips : trips.filter(trip => trip.role === roleFilter));
  let totalExpensesPaise = $derived(trips.reduce((sum, trip) => sum + trip.expensePaise, 0));
  let lastTrip = $derived(trips[0] ?? null);
  let attendanceRows = $derived(today && employee ? employeeAttendanceRows({ records: demo.attendance, employees: demo.employees, tasks: demo.masters.tasks, employeeId, from: `${today.slice(0, 7)}-01`, to: today }) : []);
  let attendanceSummary = $derived(employeeWorkSummary(attendanceRows));
  let payments = $derived(demo.driverSalaryPayments.filter(payment => payment.driverId === employeeId).sort((a, b) => b.date.localeCompare(a.date)));
  let paySummary = $derived(driverPaySummary(employeeId, demo.trips, demo.driverSalaryPayments));
  let hasPay = $derived(tripsByRole.driver > 0 || payments.length > 0);
  let tabOptions = $derived([
    { value: 'trips', label: 'Trips', meta: trips.length },
    { value: 'attendance', label: 'Attendance', meta: attendanceRows.length },
    ...(hasPay ? [{ value: 'pay', label: 'Driver pay' }] : [])
  ]);
  let modeName = id => demo.masters.payments.find(mode => mode.id === id)?.name ?? 'Unknown mode';
  onMount(() => { today = localDateKey(); });

  function startEdit() {
    if (!employee) return;
    editName = employee.name; editTags = employee.tags ?? 'E'; editDetails = employee.details ?? ''; editActive = employee.active !== false; editErrors = {}; editOpen = true;
  }
  async function saveEdit(event) {
    event.preventDefault(); const form = event.currentTarget;
    const result = await demo.saveEmployee({ id: employeeId, name: editName, tags: editTags, details: editDetails, active: editActive });
    if (!result.ok) { editErrors = result.errors; await tick(); form.querySelector('[aria-invalid="true"], [role="alert"]')?.focus(); return; }
    editOpen = false;
    onnotify(`${personLabel(result.record)} updated.`);
  }
  function logTrip() { if (employee?.active) tripEditor.show('', { driverId: employeeId }); }
  function editTrip(id) { tripEditor.show(id); }
  function openTrip(id) { tripDetails.show(id); }
  function openPerson(id) { if (id && id !== employeeId) onopenperson(id); }
  const roleTone = role => role === 'driver' ? 'success' : role === 'co-driver' ? 'pink' : 'neutral';
</script>

{#if !employee}
  <div class="profile-missing panel">
    <EmptyState title="This person is no longer available" description="Return to the people list and choose another person." />
    <Button variant="outline" onclick={onback}><Icon name="ChevronLeft" size={16} />Back to people</Button>
  </div>
{:else}
  <nav class="profile-breadcrumb" aria-label="Breadcrumb">
    <button class="profile-back" onclick={onback}><Icon name="ChevronLeft" size={16} />Back to people</button>
    <span aria-hidden="true">/</span><span>Farm setup</span><span aria-hidden="true">/</span><span aria-current="page">{personLabel(employee)}</span>
  </nav>

  <section class="panel profile-panel" aria-labelledby={`${uid}-heading`}>
    <header class="profile-header">
      <div class="profile-identity">
        <div class="profile-title-line"><h2 id={`${uid}-heading`}>{personLabel(employee)}</h2><StatusBadge active={employee.active} /></div>
        <p class="profile-code">{employee.code} · {employee.tags ?? 'E'}{#if employee.details} · {employee.details}{/if}</p>
      </div>
      <div class="profile-actions">
        <Button variant="outline" disabled={demo.canManage === false} onclick={startEdit}><Icon name="Pencil" size={15} />Edit person</Button>
        <Button mobileAction="Log trip" onclick={logTrip} disabled={demo.canWrite === false || !employee.active}><Icon name="Plus" size={15} />Log trip</Button>
      </div>
    </header>
    {#if !employee.active}<p class="profile-note">This person is inactive. Historical trips and attendance stay visible; reactivate them to assign new trip work.</p>{/if}

    <div class="profile-stats" aria-label={`Summary for ${personLabel(employee)}`}>
      <div><span>Trips</span><strong>{trips.length}</strong><small>{tripsByRole.driver} driver · {tripsByRole['co-driver']} co-driver · {tripsByRole.loader} loader</small></div>
      <div><span>Trip expenses</span><strong>{formatPaise(totalExpensesPaise)}</strong><small>Across all recorded roles</small></div>
      <div><span>Last trip</span><strong>{lastTrip ? formatDate(lastTrip.date) : '—'}</strong><small>{lastTrip?.destination ?? 'No trips yet'}</small></div>
      <div><span>Attendance this month</span><strong>{attendanceSummary.daysPresent}</strong><small>{attendanceSummary.daysPresent === 1 ? 'day' : 'days'} present · {attendanceSummary.daysWithNotes} with work notes</small></div>
    </div>

    <div class="profile-tabs"><SegmentedControl bind:value={tab} options={tabOptions} label={`${personLabel(employee)} sections`} /></div>

    {#if tab === 'trips'}
      <section class="profile-section" aria-labelledby={`${uid}-trips-heading`}>
        <div class="profile-section-heading">
          <div><h2 id={`${uid}-trips-heading`}>Trip history</h2><p>Every logged trip where {employee.name.split(' ')[0]} is driver, co-driver or loader.</p></div>
          <Button variant="outline" onclick={logTrip} disabled={demo.canWrite === false || !employee.active}><Icon name="Plus" size={15} />Log trip</Button>
        </div>
        <div class="profile-role-filter"><SegmentedControl bind:value={roleFilter} options={roleOptions} label="Filter trips by role" mobileColumns={2} /></div>
        {#if filteredTrips.length}
          <ul class="profile-trip-list">
            {#each filteredTrips as trip (trip.id)}
              <li>
                <button type="button" class="profile-trip" onclick={() => openTrip(trip.id)} aria-label={`View trip ${trip.code} to ${trip.destination}`}>
                  <div class="trip-top"><Badge tone={roleTone(trip.role)}>{trip.roleLabel}</Badge><span class="trip-date">{trip.code} · {formatDate(trip.date)}</span></div>
                  <strong class="trip-destination">{trip.destination}</strong>
                  <span class="trip-line"><Icon name="Truck" size={14} />{trip.vehicle ? `${trip.vehicle.registration}${trip.vehicle.name ? ` · ${trip.vehicle.name}` : ''}` : 'Unknown vehicle'}</span>
                  {#if trip.others.length}<span class="trip-line trip-with">With: {trip.others.map(other => `${other.label}: ${other.person ? personLabel(other.person) : 'Unknown person'}`).join(' · ')}</span>{/if}
                  <div class="trip-meta">
                    <span>Expenses {formatPaise(trip.expensePaise)}</span>
                    {#if trip.role === 'driver'}
                      {#if trip.salaryPaise === null}<Badge tone="warning">Pay not set</Badge>{:else}<span>Agreed pay {formatPaise(trip.salaryPaise)}</span>{/if}
                    {/if}
                  </div>
                </button>
              </li>
            {/each}
          </ul>
        {:else if roleFilter !== 'all'}
          <EmptyState title="No trips in this role" description="Choose another role filter or log a new trip."><Button variant="outline" onclick={() => roleFilter = 'all'}>Show all trips</Button></EmptyState>
        {:else}
          <EmptyState title="No trips recorded yet" description={employee.active ? 'Log the first trip to build this person’s trip history.' : 'Historical trips will appear here once recorded.'}>
            {#if employee.active}<Button onclick={logTrip} disabled={demo.canWrite === false}><Icon name="Plus" size={15} />Log trip</Button>{/if}
          </EmptyState>
        {/if}
      </section>
    {:else if tab === 'attendance'}
      <section class="profile-section" aria-labelledby={`${uid}-attendance-heading`}>
        <div class="profile-section-heading">
          <div><h2 id={`${uid}-attendance-heading`}>Attendance this month</h2><p>Check-ins and work notes recorded for {personLabel(employee)}.</p></div>
          <a class="profile-link" href={resolve(`/attendance?employee=${encodeURIComponent(employeeId)}`)}>Open full attendance report</a>
        </div>
        <div class="profile-attendance-summary" aria-label="Attendance summary this month">
          <div><span>Days present</span><strong>{attendanceSummary.daysPresent}</strong></div>
          <div><span>Days with notes</span><strong>{attendanceSummary.daysWithNotes}</strong></div>
          <div><span>Task types</span><strong>{attendanceSummary.taskTypes}</strong></div>
        </div>
        {#if attendanceRows.length}
          <ul class="profile-attendance-list">
            {#each attendanceRows.slice(0, 8) as record (record.id)}
              <li><div><strong>{formatDate(record.date)}</strong><span>{record.taskName ?? 'Unknown task'}</span></div><p>{record.notes || 'No work notes recorded.'}</p></li>
            {/each}
          </ul>
          {#if attendanceRows.length > 8}<p class="profile-more">Showing the latest 8 of {attendanceRows.length} check-ins this month.</p>{/if}
        {:else}
          <EmptyState title="No attendance this month" description={employee.active ? 'Check this person in from Daily attendance to record work.' : 'No check-ins were recorded for this inactive person this month.'} />
        {/if}
      </section>
    {:else if tab === 'pay'}
      <section class="profile-section" aria-labelledby={`${uid}-pay-heading`}>
        <div class="profile-section-heading">
          <div><h2 id={`${uid}-pay-heading`}>Driver pay</h2><p>Manually agreed pay for trips driven by {personLabel(employee)}.</p></div>
          <a class="profile-link" href={resolve('/fleet')}>Manage driver pay in Fleet</a>
        </div>
        <div class="profile-attendance-summary" aria-label="Driver pay summary">
          <div><span>Agreed trip pay</span><strong>{formatPaise(paySummary.agreedPaise)}</strong></div>
          <div><span>Salary paid</span><strong>{formatPaise(paySummary.paidPaise)}</strong></div>
          <div><span>Known payable</span><strong>{formatPaise(paySummary.duePaise)}</strong></div>
        </div>
        {#if paySummary.unsetCount}<p class="profile-note" role="status">{paySummary.unsetCount} {paySummary.unsetCount === 1 ? 'trip has' : 'trips have'} no agreed pay set. The payable above is a known subtotal.</p>{/if}
        <h3 class="profile-subheading">Salary payments ({payments.length})</h3>
        {#if payments.length}
          <ul class="profile-payment-list">
            {#each payments as payment (payment.id)}
              <li><div><strong>{formatDate(payment.date)}</strong><span>{modeName(payment.paymentModeId)}{#if payment.notes} · {payment.notes}{/if}</span></div><strong class="profile-money">{formatPaise(payment.amountPaise)}</strong></li>
            {/each}
          </ul>
        {:else}
          <EmptyState title="No salary payments yet" description="Record a payment in Fleet → Driver pay when settling agreed trip work." />
        {/if}
      </section>
    {/if}
  </section>

  <Modal busy={Boolean(demo.saving)} bind:open={editOpen} title="Edit person" description={employee.code}>
    <form id={`${uid}-edit-form`} class="admin-form" onsubmit={saveEdit} novalidate>
      <Input label="Name" bind:value={editName} required maxlength={80} placeholder="Enter the person’s name" error={editErrors.name} autocomplete="off" />
      <Input label="Tag prefix" bind:value={editTags} required maxlength={6} placeholder="E, EH or F" hint="1–6 capital letters shown as prefix. Include E to show in attendance." error={editErrors.tags} />
      <Textarea label="Details (optional)" bind:value={editDetails} maxlength={500} placeholder="Tag meanings or additional notes" error={editErrors.details} />
      <Checkbox label="Active" bind:checked={editActive} />
      <p class="admin-form-note">Attendances, trips and salary payments stay linked to this person.</p>
      {#if editErrors.record}<p class="profile-error" role="alert" tabindex="-1">{editErrors.record}</p>{/if}
    </form>
    {#snippet footer()}<Button disabled={Boolean(demo.saving)} variant="outline" onclick={() => editOpen = false}>Cancel</Button><Button loading={Boolean(demo.saving)} disabled={demo.canManage === false} type="submit" form={`${uid}-edit-form`}><Icon name="Check" size={15} />Save changes</Button>{/snippet}
  </Modal>
  <TripEditor bind:this={tripEditor} onnotify={onnotify} onsaved={(id) => tripDetails.show(id)} />
  <TripDetails bind:this={tripDetails} onedit={editTrip} onperson={openPerson} onnotify={onnotify} />
{/if}

<style>
  .profile-breadcrumb { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin-bottom: 18px; color: var(--muted); font-size: var(--phone-label, 12px); }
  .profile-back { display: inline-flex; align-items: center; gap: 4px; min-height: 44px; padding: 0 8px 0 0; border: 0; background: transparent; color: var(--forest); font-size: var(--phone-label, 12px); font-weight: 500; }
  .profile-back:hover { text-decoration: underline; }
  .profile-header { display: flex; flex-wrap: wrap; align-items: flex-start; justify-content: space-between; gap: 18px; padding: 24px; border-bottom: 1px solid var(--border); }
  .profile-title-line { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; }
  .profile-title-line h2 { margin: 0; font-size: clamp(22px, 2.2vw, 26px); font-weight: 600; overflow-wrap: anywhere; }
  .profile-code { margin-top: 6px; color: var(--muted); font-size: var(--phone-body, 13px); overflow-wrap: anywhere; }
  .profile-actions { display: flex; flex-wrap: wrap; gap: 10px; }
  .profile-note { padding: 12px 24px; color: var(--muted); font-size: var(--phone-label, 12px); background: var(--muted-surface); border-bottom: 1px solid var(--border); line-height: 1.7; }
  .profile-stats { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); border-bottom: 1px solid var(--border); }
  .profile-stats > div { min-width: 0; padding: 18px 24px; border-right: 1px solid var(--border); }
  .profile-stats > div:last-child { border-right: 0; }
  .profile-stats span { display: block; color: var(--muted); font-size: var(--phone-caption, 11px); }
  .profile-stats strong { display: block; margin-top: 6px; font-size: clamp(18px, 1.8vw, 23px); font-weight: 600; font-variant-numeric: tabular-nums; overflow-wrap: anywhere; letter-spacing: -.3px; }
  .profile-stats small { display: block; margin-top: 4px; color: var(--muted); font-size: var(--phone-caption, 10px); line-height: 1.6; overflow-wrap: anywhere; }
  .profile-tabs { padding: 16px 24px; border-bottom: 1px solid var(--border); }
  .profile-section { padding: 22px 24px 24px; }
  .profile-section-heading { display: flex; flex-wrap: wrap; align-items: flex-start; justify-content: space-between; gap: 14px; margin-bottom: 16px; }
  .profile-section-heading p { margin-top: 4px; color: var(--muted); font-size: var(--phone-label, 12px); }
  .profile-role-filter { margin-bottom: 16px; }
  .profile-trip-list, .profile-attendance-list, .profile-payment-list { list-style: none; padding: 0; margin: 0; display: grid; gap: 10px; }
  .profile-trip { display: grid; gap: 7px; width: 100%; min-height: 44px; padding: 16px; border: 1px solid var(--border); border-radius: 8px; background: var(--surface); text-align: left; box-shadow: var(--shadow-xs); transition: border-color 160ms, background 160ms; }
  .profile-trip:hover { border-color: var(--forest); background: var(--muted-surface); }
  .trip-top, .trip-meta { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
  .trip-date { color: var(--muted); font-size: var(--phone-caption, 11px); font-variant-numeric: tabular-nums; }
  .trip-destination { font-size: var(--phone-body, 14px); font-weight: 600; overflow-wrap: anywhere; }
  .trip-line { display: inline-flex; align-items: flex-start; gap: 6px; color: var(--muted); font-size: var(--phone-label, 12px); line-height: 1.6; overflow-wrap: anywhere; }
  .trip-with { color: var(--foreground); }
  .trip-meta { margin-top: 4px; color: var(--muted); font-size: var(--phone-caption, 11px); }
  .trip-meta > span { margin-right: 4px; }
  .profile-attendance-summary { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 1px; margin-bottom: 16px; border: 1px solid var(--border); border-radius: 8px; background: var(--border); overflow: hidden; }
  .profile-attendance-summary > div { padding: 14px; background: var(--surface); min-width: 0; }
  .profile-attendance-summary span { display: block; color: var(--muted); font-size: var(--phone-caption, 11px); }
  .profile-attendance-summary strong { display: block; margin-top: 4px; font-size: 18px; font-weight: 600; font-variant-numeric: tabular-nums; overflow-wrap: anywhere; }
  .profile-attendance-list li, .profile-payment-list li { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 6px 14px; padding: 12px 0; border-bottom: 1px solid var(--border); font-size: var(--phone-label, 12px); }
  .profile-attendance-list li { display: block; }
  .profile-attendance-list strong, .profile-payment-list strong { font-weight: 500; }
  .profile-attendance-list span, .profile-payment-list span { display: block; margin-top: 3px; color: var(--muted); font-size: var(--phone-caption, 11px); }
  .profile-attendance-list p { margin-top: 5px; color: var(--muted); font-size: var(--phone-caption, 11px); line-height: 1.65; white-space: pre-wrap; overflow-wrap: anywhere; }
  .profile-money { font-variant-numeric: tabular-nums; }
  .profile-more { margin-top: 10px; color: var(--muted); font-size: var(--phone-caption, 11px); }
  .profile-subheading { margin: 18px 0 8px; font-size: var(--phone-label, 12px); font-weight: 600; }
  .profile-link { display: inline-flex; align-items: center; min-height: 44px; color: var(--forest); font-size: var(--phone-label, 12px); text-decoration: underline; }
  .profile-error { color: var(--danger); font-size: var(--phone-label, 12px); }
  .profile-missing { display: grid; justify-items: center; gap: 8px; padding-bottom: 24px; }
  @media (max-width: 1000px) { .profile-stats { grid-template-columns: repeat(2, minmax(0, 1fr)); } .profile-stats > div:nth-child(2) { border-right: 0; } .profile-stats > div:nth-child(-n+2) { border-bottom: 1px solid var(--border); } }
  @media (max-width: 600px) {
    .profile-header { padding: 20px 18px; }
    .profile-actions { width: 100%; display: grid; grid-template-columns: 1fr 1fr; }
    .profile-actions > :global(button) { width: 100%; }
    .profile-stats { grid-template-columns: 1fr 1fr; }
    .profile-stats > div { padding: 14px 18px; }
    .profile-tabs, .profile-section { padding-left: 18px; padding-right: 18px; }
    .profile-section-heading > :global(button), .profile-section-heading > .profile-link { width: 100%; justify-content: center; }
    .profile-role-filter :global(.segmented) { width: 100%; }
    .profile-attendance-summary { grid-template-columns: 1fr 1fr 1fr; }
    .profile-attendance-summary > div { padding: 12px 10px; }
    .profile-trip { padding: 14px; }
  }
</style>
