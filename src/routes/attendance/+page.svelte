<script>
  import { onMount } from 'svelte';
  import { page } from '$app/state';
  import { goto } from '$app/navigation';
  import { resolve } from '$app/paths';
  import '$lib/styles/attendance.css';
  import '$lib/styles/admin.css';
  import '$lib/styles/fleet.css';
  import Icon from '$lib/components/ui/Icon.svelte';
  import Input from '$lib/components/ui/Input.svelte';
  import Button from '$lib/components/ui/Button.svelte';
  import Loading from '$lib/components/ui/Loading.svelte';
  import SegmentedControl from '$lib/components/ui/SegmentedControl.svelte';
  import Toast from '$lib/components/ui/Toast.svelte';
  import DailyRoster from '$lib/components/modules/attendance/DailyRoster.svelte';
  import AttendanceHistory from '$lib/components/modules/attendance/AttendanceHistory.svelte';
  import EmployeeWorkReport from '$lib/components/modules/attendance/EmployeeWorkReport.svelte';
  import AttendanceEditor from '$lib/components/modules/attendance/AttendanceEditor.svelte';
  import AttendanceDetails from '$lib/components/modules/attendance/AttendanceDetails.svelte';
  import EmployeePanel from '$lib/components/modules/admin/EmployeePanel.svelte';
  import { getFarmDemo } from '$lib/stores/context.js';
  import { localDateKey, isDateKey } from '$lib/utils/attendance.js';
  import { isAttendanceEmployee } from '$lib/utils/people.js';
  import { tabMotion } from '$lib/utils/motion.js';
  const demo = getFarmDemo();
  const views = [
    { value: 'daily', label: 'Daily attendance' },
    { value: 'directory', label: 'Directory & profiles' },
    { value: 'history', label: 'History' },
    { value: 'employee', label: 'Employee report' }
  ];
  let view = $state('daily');
  let selectedDate = $state('');
  let ready = $state(false);
  let initialEmployeeId = $state('');
  let profilePersonId = $state('');
  let message = $state('');
  let tone = $state('success');
  let editor;
  let details;
  let employees = $derived(demo.employees.filter(isAttendanceEmployee));
  let present = $derived(demo.attendance.filter(record => record.date === selectedDate && employees.some(employee => employee.id === record.employeeId)).length);
  let remaining = $derived(employees.length - present);

  onMount(() => {
    const today = localDateKey();
    const requestedEmployee = page.url.searchParams.get('employee') ?? '';
    const requestedPerson = page.url.searchParams.get('person') ?? '';
    const requestedView = page.url.searchParams.get('view') ?? '';
    selectedDate = today;
    demo.initializeAttendance(today);
    demo.initializeFleet(today);
    demo.initializeReport(today);
    if (requestedPerson) { profilePersonId = requestedPerson; view = 'directory'; }
    else if (requestedEmployee) { initialEmployeeId = requestedEmployee; view = 'employee'; }
    else if (views.some(item => item.value === requestedView)) { view = requestedView; }
    ready = true;
  });

  $effect(() => {
    const requestedPerson = page.url.searchParams.get('person') ?? '';
    if (requestedPerson && requestedPerson !== profilePersonId) {
      profilePersonId = requestedPerson;
      view = 'directory';
    } else if (!requestedPerson && profilePersonId && page.url.searchParams.get('view') === 'directory') {
      profilePersonId = '';
    }
  });

  let notificationSequence = $state(0);
  function notify(text, status = 'success') { notificationSequence += 1; message = text; tone = status; }
  function checkIn(employeeId = '') { editor.show({ date: selectedDate, employeeId }); }
  function editRecord(recordId) { editor.show({ recordId }); }
  function viewRecord(recordId) { details.show(recordId); }
  function selectToday() { selectedDate = localDateKey(); }
  function openPerson(id) {
    profilePersonId = id;
    view = 'directory';
    void goto(resolve(`/attendance?view=directory&person=${encodeURIComponent(id)}`), { noScroll: true, keepFocus: true });
  }
  function closePerson() {
    profilePersonId = '';
    void goto(resolve('/attendance?view=directory'), { replaceState: true, noScroll: true, keepFocus: true });
  }
</script>

<svelte:head><title>Employees · Koodu</title><meta name="description" content="Manage employees, daily attendance, work notes, wages, trips, school duty petrol and transaction history in Koodu." /></svelte:head>

<div class="attendance-heading">
  <div><h1>Employees</h1><p>Attendance, daily work, wages, trip history and transactions for your team.</p></div>
  {#if view === 'daily'}
    <Button mobileAction="Check in employee" onclick={() => checkIn()} disabled={!ready || demo.canWrite === false || !isDateKey(selectedDate) || remaining === 0}><Icon name="Plus" size={16} />Check in employee</Button>
  {:else}
    <Button mobileAction="Back to daily attendance" variant="outline" onclick={() => { profilePersonId = ''; view = 'daily'; }}>Back to daily attendance</Button>
  {/if}
</div>
<div class="view-selector"><SegmentedControl bind:value={view} options={views} label="Employees view" mobileColumns={2} /></div>

{#if !ready}<div class="panel loading-panel"><Loading label="Loading employees…" /></div>
{:else}
  <div {@attach tabMotion(view)}>
    {#if view === 'daily'}
      <div class="date-toolbar"><div class="date-field"><Input label="Attendance date" type="date" bind:value={selectedDate} lang="en-GB" error={!isDateKey(selectedDate) ? 'Choose a valid date to view attendance.' : ''} /></div><Button variant="outline" onclick={selectToday}>Today</Button>{#if isDateKey(selectedDate)}<p class="daily-summary" role="status"><strong>{present}</strong> checked in<span>·</span><strong>{remaining}</strong> to check in<span>·</span>{employees.length} employees</p>{/if}</div>
      {#if isDateKey(selectedDate)}<DailyRoster date={selectedDate} oncheckin={checkIn} ondetails={viewRecord} onedit={editRecord} oncheckout={id => details.checkout(id)} onopenperson={openPerson} />{/if}
    {:else if view === 'directory'}
      <EmployeePanel personId={profilePersonId} onopenperson={openPerson} oncloseperson={closePerson} onnotify={notify} />
    {:else if view === 'history'}
      <AttendanceHistory ondetails={viewRecord} onedit={editRecord} onopenperson={openPerson} />
    {:else}
      <EmployeeWorkReport {initialEmployeeId} ondetails={viewRecord} onedit={editRecord} onnotify={notify} onopenperson={openPerson} />
    {/if}
  </div>
{/if}

<AttendanceEditor bind:this={editor} onnotify={notify} />
<AttendanceDetails bind:this={details} onedit={editRecord} onnotify={notify} />
<Toast sequence={notificationSequence} {message} {tone} ondismiss={() => message = ''} />

<style>
  .attendance-heading { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 18px; margin-bottom: 24px; }
  .attendance-heading p { color: var(--muted); font-size: var(--phone-body, 13px); margin-top: 8px; }
  .view-selector { margin-bottom: 22px; }
  .date-toolbar { display: flex; align-items: flex-end; flex-wrap: wrap; gap: 12px; margin-bottom: 22px; }
  .date-field { width: 190px; }
  .daily-summary { margin: 0 0 12px auto; font-size: var(--phone-label, 12px); color: var(--muted); }
  .daily-summary strong { color: var(--text); font-weight: 600; font-variant-numeric: tabular-nums; }
  .daily-summary span { margin: 0 8px; }
  .loading-panel { padding: 0 24px; }
  @media (max-width: 600px) {
    .attendance-heading { align-items: stretch; }
    .attendance-heading > :global(button) { width: 100%; }
    .date-field { flex: 1; min-width: 0; width: auto; }
    .daily-summary { flex-basis: 100%; margin: 2px 0 0; font-size: var(--phone-caption, 11px); }
  }
</style>
