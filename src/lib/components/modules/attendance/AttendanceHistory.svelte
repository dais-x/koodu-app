<script>
  import { onMount } from 'svelte';
  import Input from '$lib/components/ui/Input.svelte';
  import Select from '$lib/components/ui/Select.svelte';
  import Button from '$lib/components/ui/Button.svelte';
  import Icon from '$lib/components/ui/Icon.svelte';
  import Badge from '$lib/components/ui/Badge.svelte';
  import ResponsiveTable from '$lib/components/ui/ResponsiveTable.svelte';
  import TableReportModal from '$lib/components/ui/TableReportModal.svelte';
  import SegmentedControl from '$lib/components/ui/SegmentedControl.svelte';
  import AttendanceCalendar from './AttendanceCalendar.svelte';
  import { getFarmDemo } from '$lib/stores/context.js';
  import { formatDate, formatPaise } from '$lib/utils/format.js';
  import { localDateKey, shiftDate, isDateKey, filterAttendanceHistory, historyRangeError, dayPaymentStatus } from '$lib/utils/attendance.js';
  let { ondetails = () => {}, onedit = () => {}, onopenperson = () => {} } = $props();
  const demo = getFarmDemo();
  const columns = [
    { key: 'date', label: 'Date' },
    { key: 'employee', label: 'Worker' },
    { key: 'task', label: 'Task' },
    { key: 'notes', label: 'Work' },
    { key: 'wage', label: 'Wage', align: 'right' },
    { key: 'petrol', label: 'Petrol', align: 'right' },
    { key: 'actions', label: 'Actions' }
  ];
  const views = [{ value: 'list', label: 'List view' }, { value: 'calendar', label: 'Calendar view' }];
  let view = $state('list');
  let selectedDate = $state('');
  let from = $state('');
  let to = $state('');
  let query = $state('');
  let taskId = $state('all');
  let reportOpen = $state(false);
  let rangeError = $derived(view === 'list' ? historyRangeError(from, to) : '');
  let present = $derived(new Set(demo.attendance.filter(record => record.date === selectedDate).map(record => record.employeeId)).size);
  let taskOptions = $derived([{ value: 'all', label: 'All task types' }, ...demo.masters.tasks.map(task => ({ value: task.id, label: `${task.name}${task.active ? '' : ' (inactive)'}` }))]);
  let rows = $derived(view === 'calendar' && !isDateKey(selectedDate) ? [] : filterAttendanceHistory({ records: demo.attendance, employees: demo.employees, tasks: demo.masters.tasks, from: view === 'calendar' ? selectedDate : from, to: view === 'calendar' ? selectedDate : to, query, taskId }));
  let reportSummary = $derived(reportOpen ? [
    { label: 'Records', value: String(rows.length) },
    { label: 'Total wages', value: formatPaise(rows.reduce((s, r) => s + (r.wagePaise ?? 0), 0)) },
    { label: 'Total petrol', value: formatPaise(rows.reduce((s, r) => s + (r.schoolDuty ? (r.petrolExpensePaise ?? 0) : 0), 0)) },
    { label: 'School duty days', value: String(rows.filter(r => r.schoolDuty).length) }
  ] : []);
  let reportRows = $derived(reportOpen ? rows.map(r => ({
    id: r.id,
    employee: `${r.employeeName} (${r.employeeCode})`,
    date: formatDate(r.date),
    task: `${r.taskName}${r.schoolDuty ? ' · School duty' : ''}`,
    notes: r.workItems?.length ? r.workItems.map(i => `• ${i}`).join('\n') : (r.notes || '—'),
    wage: r.wagePaise ? `${formatPaise(r.wagePaise)} (Paid ${formatPaise(r.wagePaidPaise ?? 0)})` : '—',
    petrol: r.schoolDuty && r.petrolExpensePaise ? `${formatPaise(r.petrolExpensePaise)} (Paid ${formatPaise(r.petrolPaidPaise ?? 0)})` : '—'
  })) : []);
  function reset() { if (view === 'list') { const today = localDateKey(); from = shiftDate(today, -6); to = today; } query = ''; taskId = 'all'; }
  onMount(() => { reset(); selectedDate = localDateKey(); });
</script>

<section class="panel" aria-labelledby="attendance-history-heading">
  <div class="panel-heading history-heading">
    <div><h2 id="attendance-history-heading">Attendance history</h2><p>Review check-ins, primary tasks, work items, wages and petrol expenses.</p></div>
    <div class="heading-actions"><Button variant="outline" onclick={() => reportOpen = true}><Icon name="Printer" size={16} />Print report</Button><SegmentedControl bind:value={view} options={views} label="History display" /></div>
  </div>
  {#if view === 'calendar'}<AttendanceCalendar bind:selectedDate records={demo.attendance} /><div class="selected-day" aria-live="polite"><h3>{isDateKey(selectedDate) ? `Present on ${formatDate(selectedDate)}` : 'Select a calendar date'}</h3><p>{present} {present === 1 ? 'employee' : 'employees'} present{#if query || taskId !== 'all'} · Filters apply to the records below{/if}</p></div>{/if}
  <div class={['attendance-toolbar', 'history-toolbar', { 'calendar-filters': view === 'calendar' }]}>{#if view === 'list'}<Input label="From date" type="date" bind:value={from} lang="en-GB" /><Input label="To date" type="date" bind:value={to} lang="en-GB" />{/if}<Input label="Search records" type="search" bind:value={query} placeholder="Employee, task or notes…" /><Select label="Primary task" bind:value={taskId} options={taskOptions} /><Button variant="ghost" onclick={reset}>Reset filters</Button></div>
  {#if rangeError}<p class="attendance-range-error" role="alert">{rangeError}</p>{/if}
  <ResponsiveTable alwaysTable {rows} columns={view === 'calendar' ? columns.filter(column => column.key !== 'date') : columns} caption={view === 'calendar' ? `Employees present on ${formatDate(selectedDate)}` : 'Employee attendance history'} emptyTitle={rangeError ? 'Adjust the date range' : 'No attendance records found'} emptyDescription={rangeError ? 'Use a start date on or before the end date.' : view === 'calendar' ? (query || taskId !== 'all' ? 'No records match these filters for the selected date. Try another search or reset the filters.' : 'No check-ins are recorded for this date. Select another day on the calendar.') : 'Try a wider date range, another search, or reset the filters.'}>
    {#snippet cellContent(record, column)}
      {#if column.key === 'employee'}<button type="button" class="name-link" onclick={() => onopenperson(record.employeeId)}><span class="attendance-record-name">{record.employeeName}</span></button>
      {:else if column.key === 'date'}{formatDate(record.date)}
      {:else if column.key === 'task'}<span class="attendance-task">{record.taskName}</span>{#if record.schoolDuty}<div class="duty-badge"><Badge tone="pink">School</Badge></div>{/if}
      {:else if column.key === 'notes'}
        {#if record.workItems?.length > 1}
          <ul class="mini-work-list">{#each record.workItems as item, idx (idx)}<li>{item}</li>{/each}</ul>
        {:else}
          <span class="attendance-notes">{record.workItems?.[0] || record.notes || '—'}</span>
        {/if}
      {:else if column.key === 'wage'}
        {#if (record.wagePaise ?? 0) > 0}
          {@const ws = dayPaymentStatus(record.wagePaise, record.wagePaidPaise ?? 0)}
          <span class="wage-amount">{formatPaise(record.wagePaise)}</span>
          <span class="attendance-code">{ws === 'paid' ? '✓ Paid' : ws === 'partial' ? 'Partial' : 'Due'}</span>
        {:else}<span class="muted">—</span>{/if}
      {:else if column.key === 'petrol'}
        {#if record.schoolDuty && (record.petrolExpensePaise ?? 0) > 0}
          {@const ps = dayPaymentStatus(record.petrolExpensePaise, record.petrolPaidPaise ?? 0)}
          <span class="wage-amount">{formatPaise(record.petrolExpensePaise)}</span>
          <span class="petrol-note">{ps === 'paid' ? '✓ Paid' : ps === 'partial' ? 'Partial' : 'Due'}</span>
        {:else}<span class="muted">—</span>{/if}
      {:else}<div class="attendance-row-actions"><Button variant="outline" onclick={() => ondetails(record.id)} aria-label={`View ${record.employeeName} on ${formatDate(record.date)}`}>View</Button><Button variant="ghost" onclick={() => onedit(record.id)} aria-label={`Edit ${record.employeeName} on ${formatDate(record.date)}`}>Edit</Button></div>{/if}
    {/snippet}
  </ResponsiveTable>
</section>

<TableReportModal
  bind:open={reportOpen}
  title="Attendance history report"
  subtitle={view === 'calendar' ? `Date: ${formatDate(selectedDate)}` : `${from ? formatDate(from) : 'Start'} – ${to ? formatDate(to) : 'End'}`}
  filters={`Task: ${taskOptions.find(t => t.value === taskId)?.label ?? 'All'}${query ? ` · Search: "${query}"` : ''}`}
  summary={reportSummary}
  columns={[
    { key: 'date', label: 'Date' },
    { key: 'employee', label: 'Employee' },
    { key: 'task', label: 'Task' },
    { key: 'notes', label: 'Works completed' },
    { key: 'wage', label: 'Wage', align: 'right' },
    { key: 'petrol', label: 'Petrol', align: 'right' }
  ]}
  rows={reportRows}
/>

<style>
  .heading-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; }
  .history-toolbar { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) minmax(0, 1.4fr) minmax(0, 1fr); }
  .history-heading { flex-wrap: wrap; gap: 16px; }
  .history-toolbar.calendar-filters { grid-template-columns: minmax(0, 1fr) 180px; }
  .selected-day { padding: 22px 24px 0; }
  .selected-day h3 { font-size: var(--phone-body, 13px); }
  .selected-day p { color: var(--muted); font-size: var(--phone-caption, 11px); margin-top: 6px; }
  .name-link { display: inline-flex; padding: 0; border: 0; background: transparent; text-align: left; color: inherit; min-height: 28px; }
  .name-link:hover .attendance-record-name { color: var(--forest); text-decoration: underline; }
  .mini-work-list { margin: 0; padding-left: 16px; color: var(--muted); font-size: var(--phone-caption, 11px); }
  .duty-badge { margin-top: 4px; }
  .wage-amount { display: block; font-variant-numeric: tabular-nums; font-weight: 500; }
  .petrol-note { display: block; margin-top: 3px; font-size: 11px; color: var(--warning); }
  @media (max-width: 1100px) { .history-toolbar { grid-template-columns: 1fr 1fr; } }
  @media (max-width: 600px) { .history-toolbar, .history-toolbar.calendar-filters { grid-template-columns: 1fr; } .selected-day { padding: 20px 18px 0; } }
</style>
