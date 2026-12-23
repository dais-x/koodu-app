<script>
  import { resolve } from '$app/paths';
  import { flushSync, onMount, tick } from 'svelte';
  import '$lib/styles/employee-report.css';
  import Input from '$lib/components/ui/Input.svelte';
  import Select from '$lib/components/ui/Select.svelte';
  import Button from '$lib/components/ui/Button.svelte';
  import Icon from '$lib/components/ui/Icon.svelte';
  import EmptyState from '$lib/components/ui/EmptyState.svelte';
  import ResponsiveTable from '$lib/components/ui/ResponsiveTable.svelte';
  import Brand from '$lib/components/layout/Brand.svelte';
  import { getFarmDemo } from '$lib/stores/context.js';
  import { localDateKey, shiftDate } from '$lib/utils/attendance.js';
  import { personLabel } from '$lib/utils/people.js';
  import { employeeReportPeriods, employeeReportRange, employeeAttendanceRows, employeeWorkSummary } from '$lib/utils/attendance-report.js';
  import { formatDate } from '$lib/utils/format.js';
  import { printEmployeeReport } from '$lib/native/print.js';
  let { ondetails = () => {}, onedit = () => {}, onnotify = () => {}, initialEmployeeId = '' } = $props();
  const demo = getFarmDemo();
  const columns = [{ key: 'date', label: 'Attendance date' }, { key: 'task', label: 'Primary task' }, { key: 'notes', label: 'Work accomplished' }];
  let employeeId = $state(''); let period = $state('week'); let today = $state('');
  let from = $state(''); let to = $state(''); let printDate = $state('');
  let employees = $derived(demo.employees.filter(employee => String(employee.tags ?? 'E').toUpperCase().includes('E')).map(employee => ({ value: employee.id, label: `${personLabel(employee)} · ${employee.code}${employee.active ? '' : ' (inactive)'}` })).sort((a, b) => a.label.localeCompare(b.label)));
  let employee = $derived(demo.employees.find(record => record.id === employeeId));
  let range = $derived(employeeReportRange(period, today, from, to));
  let rows = $derived(range.error ? [] : employeeAttendanceRows({ records: demo.attendance, employees: demo.employees, tasks: demo.masters.tasks, employeeId, from: range.from, to: range.to }));
  let summary = $derived(employeeWorkSummary(rows));
  let periodLabel = $derived(employeeReportPeriods.find(option => option.value === period)?.label ?? '');
  onMount(() => { today = localDateKey(); printDate = today; employeeId = employees.some(option => option.value === initialEmployeeId) ? initialEmployeeId : employees[0]?.value ?? ''; from = shiftDate(today, -6); to = today; });
  function updateGeneratedDate() { flushSync(() => { printDate = localDateKey(); }); }
  async function printReport() {
    if (!employee || range.error) return;
    updateGeneratedDate(); await tick();
    try { await printEmployeeReport(employee.code); }
    catch { onnotify('Unable to open print options. Please try again.', 'error'); }
  }
</script>

<svelte:window onbeforeprint={updateGeneratedDate} />

<section class="panel employee-work-report" aria-labelledby="employee-report-heading">
  <div class="panel-heading employee-report-panel-heading"><div><h2 id="employee-report-heading">Employee report</h2><p>Review one employee’s attendance, primary tasks and work notes.</p></div><div class="employee-report-heading-actions">{#if employee}<a class="profile-link" href={resolve(`/admin?section=employees&person=${encodeURIComponent(employee.id)}`)}>Open profile</a>{/if}<Button variant="outline" onclick={printReport} disabled={!employee || Boolean(range.error)}><Icon name="Printer" size={16} />Print report</Button></div></div>
  <div class="employee-report-controls"><Select label="Employee" bind:value={employeeId} options={employees} placeholder="Choose an employee" /><Select label="Reporting period" bind:value={period} options={employeeReportPeriods} />
    {#if period === 'range'}<Input label="From date" type="date" lang="en-GB" bind:value={from} required /><Input label="To date" type="date" lang="en-GB" bind:value={to} required />{/if}
    <p class="filter-hint">{period === 'week' ? 'Past week includes today and the previous six days.' : period === 'month' ? 'Current month includes the first through the last day of this month.' : 'Both dates are included in the report.'}</p>
  </div>
  {#if range.error}<p class="attendance-range-error" role="alert">{range.error}</p>{/if}
  {#if employee && !range.error}
    <div class="employee-report-header">
      <div class="employee-print-brand"><Brand small /><div class="employee-print-title"><p>ATTENDANCE & WORK LOG</p><h2>Employee report</h2><span>Farm management, simplified.</span></div></div>
      <div class="employee-report-overview"><div class="employee-identity"><span class="employee-print-label">EMPLOYEE</span><h3>{personLabel(employee)}</h3><p>{employee.code}{#if employee.details} · {employee.details}{/if}{#if !employee.active} · Inactive employee{/if}</p></div><div class="employee-period-block"><span class="employee-print-label">REPORTING PERIOD</span><p class="report-period">{periodLabel} · {formatDate(range.from)} – {formatDate(range.to)}</p><p class="employee-print-generated">Generated on {formatDate(printDate)}</p></div></div>
    </div>
    <div class="employee-work-summary" aria-label="Summary for the selected employee and period"><div><span>Days present</span><strong>{summary.daysPresent}</strong></div><div><span>Days with work notes</span><strong>{summary.daysWithNotes}</strong></div><div><span>Task types worked</span><strong>{summary.taskTypes}</strong></div></div>
    <div class="employee-print-log-heading"><h3>Attendance & work log</h3><span>{rows.length} recorded {rows.length === 1 ? 'check-in' : 'check-ins'} · Latest first</span></div>
    <div class="employee-work-records"><ResponsiveTable {rows} {columns} cardsOnTablet caption={`Attendance and work for ${personLabel(employee)}, ${formatDate(range.from)} to ${formatDate(range.to)}`} emptyTitle="No attendance in this period" emptyDescription="Choose another reporting period or date range to review this employee’s recorded work.">
      {#snippet cellContent(record, column)}
        {#if column.key === 'date'}<span class="work-date">{formatDate(record.date)}</span><div class="employee-report-actions"><Button variant="ghost" onclick={() => ondetails(record.id)} aria-label={`View ${personLabel(employee)} on ${formatDate(record.date)}`}>View</Button><Button variant="ghost" onclick={() => onedit(record.id)} aria-label={`Edit ${personLabel(employee)} on ${formatDate(record.date)}`}>Edit</Button></div>
        {:else if column.key === 'task'}{record.taskName}
        {:else}<p class="full-work-notes">{record.notes || 'No work notes recorded.'}</p>{/if}
      {/snippet}
    </ResponsiveTable></div>
    <div class="employee-print-system-note"><div><strong>Computer-generated report</strong><p>Generated electronically by Admin. No handwritten signature required.</p></div><div class="employee-print-date"><span>Generated on</span><strong>{formatDate(printDate)}</strong></div></div>
    <div class="employee-report-footer"><span role="status">{rows.length} recorded {rows.length === 1 ? 'check-in' : 'check-ins'} · {employee.code}</span><span>Koodu · Dates DD/MM/YYYY</span></div>
  {:else if !employee}<EmptyState title={demo.employees.length ? 'Choose an employee' : 'Add your first employee'} description="Select an employee to see their attendance and work history." />{#if !demo.employees.length}<a class="add-employee-link" href={resolve('/admin?section=employees')}>Add an employee in Admin</a>{/if}{/if}
</section>

<style>
  .employee-report-panel-heading { flex-wrap: wrap; }
  .employee-report-heading-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 12px; }
  .profile-link { display: inline-flex; align-items: center; min-height: 44px; color: var(--forest); font-size: var(--phone-label, 12px); text-decoration: underline; }
  .employee-report-controls { display: grid; grid-template-columns: minmax(0, 1.5fr) minmax(0, 1fr); gap: 16px; padding: 20px 24px; border-bottom: 1px solid var(--border); }
  .filter-hint { grid-column: 1 / -1; font-size: var(--phone-caption, 11px); color: var(--muted); }
  .employee-report-header { padding: 22px 24px 18px; }
  .employee-print-brand, .employee-print-label, .employee-print-generated, .employee-print-log-heading, .employee-print-system-note { display: none; }
  .employee-identity h3 { font-size: 17px; overflow-wrap: anywhere; }
  .employee-identity p, .report-period { color: var(--muted); font-size: var(--phone-label, 12px); margin-top: 5px; }
  .report-period { margin-top: 12px; }
  .employee-work-summary { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); margin: 0 24px 24px; border-block: 1px solid var(--border); }
  .employee-work-summary > div { min-width: 0; padding: 14px 0; }
  .employee-work-summary span { display: block; font-size: var(--phone-caption, 11px); color: var(--muted); }
  .employee-work-summary strong { display: block; font-size: 20px; font-weight: 600; font-variant-numeric: tabular-nums; margin-top: 4px; }
  .work-date { font-variant-numeric: tabular-nums; white-space: nowrap; }
  .employee-report-actions { display: flex; flex-wrap: wrap; margin-top: 4px; }
  .employee-report-actions :global(button) { padding: 6px 9px; font-size: var(--phone-caption, 11px); }
  .full-work-notes { white-space: pre-wrap; overflow-wrap: anywhere; line-height: 1.8; }
  .employee-report-footer { display: none; flex-wrap: wrap; justify-content: space-between; gap: 10px; border-top: 1px solid var(--border); padding: 16px 24px; font-size: var(--phone-caption, 10px); color: var(--muted); }
  .add-employee-link { display: inline-flex; align-items: center; min-height: 44px; color: var(--forest); text-decoration: underline; margin: 0 24px 20px; font-size: var(--phone-label, 12px); }
  @media (max-width: 600px) { .employee-report-controls { grid-template-columns: 1fr; padding: 18px; } .employee-report-heading-actions { width: 100%; } .employee-report-heading-actions > :global(button) { width: 100%; } .employee-report-header { padding: 20px 18px 16px; } .employee-work-summary { margin: 0 18px 18px; gap: 10px; } .employee-work-summary span { font-size: var(--phone-caption, 10px); } .employee-report-footer { padding: 16px 18px; } }
</style>
