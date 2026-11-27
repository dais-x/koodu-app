<script>
  import { onMount } from 'svelte';
  import Input from '$lib/components/ui/Input.svelte';
  import Select from '$lib/components/ui/Select.svelte';
  import Button from '$lib/components/ui/Button.svelte';
  import ResponsiveTable from '$lib/components/ui/ResponsiveTable.svelte';
  import SegmentedControl from '$lib/components/ui/SegmentedControl.svelte';
  import AttendanceCalendar from './AttendanceCalendar.svelte';
  import { getFarmDemo } from '$lib/stores/context.js';
  import { formatDate } from '$lib/utils/format.js';
  import { localDateKey, shiftDate, isDateKey, filterAttendanceHistory, historyRangeError } from '$lib/utils/attendance.js';
  let { ondetails = () => {}, onedit = () => {} } = $props();
  const demo = getFarmDemo();
  const columns = [{ key: 'employee', label: 'Employee' }, { key: 'date', label: 'Date' }, { key: 'task', label: 'Primary task' }, { key: 'notes', label: 'Work accomplished' }, { key: 'actions', label: 'Actions' }];
  const views = [{ value: 'list', label: 'List view' }, { value: 'calendar', label: 'Calendar view' }];
  let view = $state('list');
  let selectedDate = $state('');
  let from = $state('');
  let to = $state('');
  let query = $state('');
  let taskId = $state('all');
  let rangeError = $derived(view === 'list' ? historyRangeError(from, to) : '');
  let present = $derived(new Set(demo.attendance.filter(record => record.date === selectedDate).map(record => record.employeeId)).size);
  let taskOptions = $derived([{ value: 'all', label: 'All task types' }, ...demo.masters.tasks.map(task => ({ value: task.id, label: `${task.name}${task.active ? '' : ' (inactive)'}` }))]);
  let rows = $derived(view === 'calendar' && !isDateKey(selectedDate) ? [] : filterAttendanceHistory({ records: demo.attendance, employees: demo.employees, tasks: demo.masters.tasks, from: view === 'calendar' ? selectedDate : from, to: view === 'calendar' ? selectedDate : to, query, taskId }));
  function reset() { if (view === 'list') { const today = localDateKey(); from = shiftDate(today, -6); to = today; } query = ''; taskId = 'all'; }
  onMount(() => { reset(); selectedDate = localDateKey(); });
</script>

<section class="panel" aria-labelledby="attendance-history-heading">
  <div class="panel-heading history-heading"><div><h2 id="attendance-history-heading">Attendance history</h2><p>Review check-ins, primary tasks and accomplishment notes.</p></div><SegmentedControl bind:value={view} options={views} label="History display" /></div>
  {#if view === 'calendar'}<AttendanceCalendar bind:selectedDate records={demo.attendance} /><div class="selected-day" aria-live="polite"><h3>{isDateKey(selectedDate) ? `Present on ${formatDate(selectedDate)}` : 'Select a calendar date'}</h3><p>{present} {present === 1 ? 'employee' : 'employees'} present{#if query || taskId !== 'all'} · Filters apply to the records below{/if}</p></div>{/if}
  <div class={['attendance-toolbar', 'history-toolbar', { 'calendar-filters': view === 'calendar' }]}>{#if view === 'list'}<Input label="From date" type="date" bind:value={from} lang="en-GB" /><Input label="To date" type="date" bind:value={to} lang="en-GB" />{/if}<Input label="Search records" type="search" bind:value={query} placeholder="Employee, task or notes…" /><Select label="Primary task" bind:value={taskId} options={taskOptions} /></div>
  {#if rangeError}<p class="attendance-range-error" role="alert">{rangeError}</p>{/if}
  <ResponsiveTable {rows} columns={view === 'calendar' ? columns.filter(column => column.key !== 'date') : columns} caption={view === 'calendar' ? `Employees present on ${formatDate(selectedDate)}` : 'Employee attendance history'} emptyTitle={rangeError ? 'Adjust the date range' : 'No attendance records found'} emptyDescription={rangeError ? 'Use a start date on or before the end date.' : view === 'calendar' ? (query || taskId !== 'all' ? 'No records match these filters for the selected date. Try another search or reset the filters.' : 'No check-ins are recorded for this date. Select another day on the calendar.') : 'Try a wider date range, another search, or reset the filters.'}>
    {#snippet cellContent(record, column)}
      {#if column.key === 'employee'}<span class="attendance-record-name">{record.employeeName}</span><span class="attendance-code">{record.employeeCode}</span>
      {:else if column.key === 'date'}{formatDate(record.date)}
      {:else if column.key === 'task'}<span class="attendance-task">{record.taskName}</span>
      {:else if column.key === 'notes'}<span class="attendance-notes">{record.notes || 'No notes added yet'}</span>
      {:else}<div class="attendance-row-actions"><Button variant="outline" onclick={() => ondetails(record.id)} aria-label={`View ${record.employeeName} on ${formatDate(record.date)}`}>View</Button><Button variant="ghost" onclick={() => onedit(record.id)} aria-label={`Edit ${record.employeeName} on ${formatDate(record.date)}`}>Edit</Button></div>{/if}
    {/snippet}
  </ResponsiveTable>
  <div class="attendance-footer"><span role="status">{#if view === 'calendar'}Showing {rows.length} of {present} present on this date{:else}{rows.length} matching {rows.length === 1 ? 'record' : 'records'} · {demo.attendance.length} total{/if}</span><button onclick={reset}>Reset filters</button></div>
</section>

<style>
  .history-toolbar { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) minmax(0, 1.4fr) minmax(0, 1fr); }
  .history-heading { flex-wrap: wrap; gap: 16px; }
  .history-toolbar.calendar-filters { grid-template-columns: minmax(0, 1fr) 180px; }
  .selected-day { padding: 22px 24px 0; }
  .selected-day h3 { font-size: 13px; }
  .selected-day p { color: var(--muted); font-size: 11px; margin-top: 6px; }
  @media (max-width: 1100px) { .history-toolbar { grid-template-columns: 1fr 1fr; } }
  @media (max-width: 600px) { .history-toolbar, .history-toolbar.calendar-filters { grid-template-columns: 1fr; } .selected-day { padding: 20px 18px 0; } }
</style>
