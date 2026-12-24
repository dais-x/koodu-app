<script>
  import { resolve } from '$app/paths';
  import Input from '$lib/components/ui/Input.svelte';
  import Select from '$lib/components/ui/Select.svelte';
  import Button from '$lib/components/ui/Button.svelte';
  import Icon from '$lib/components/ui/Icon.svelte';
  import Badge from '$lib/components/ui/Badge.svelte';
  import StatusBadge from '$lib/components/ui/StatusBadge.svelte';
  import ResponsiveTable from '$lib/components/ui/ResponsiveTable.svelte';
  import TableReportModal from '$lib/components/ui/TableReportModal.svelte';
  import { getFarmDemo } from '$lib/stores/context.js';
  import { formatDate, formatPaise } from '$lib/utils/format.js';
  import { dayPaymentStatus, normalizeWorkItems } from '$lib/utils/attendance.js';
  import { driverPaySummary } from '$lib/utils/fleet.js';
  import { employeeWageType, isAttendanceEmployee, personLabel } from '$lib/utils/people.js';
  let { date, oncheckin = () => {}, ondetails = () => {}, onedit = () => {}, oncheckout = () => {}, onpay = () => {}, onopenperson = () => {} } = $props();
  const demo = getFarmDemo();
  const columns = [
    { key: 'employee', label: 'Worker' },
    { key: 'type', label: 'Type' },
    { key: 'task', label: 'Work' },
    { key: 'wage', label: 'Wage', align: 'right' },
    { key: 'petrol', label: 'Petrol', align: 'right' },
    { key: 'status', label: 'Status' },
    { key: 'actions', label: 'Actions' }
  ];
  const statuses = [{ value: 'all', label: 'All employees' }, { value: 'present', label: 'Checked in' }, { value: 'pending', label: 'Not checked in' }];
  let query = $state('');
  let status = $state('all');
  let reportOpen = $state(false);
  let employees = $derived(demo.employees.filter(isAttendanceEmployee));
  let taskById = $derived(new Map(demo.masters.tasks.map(task => [task.id, task.name])));
  let attendanceByEmployee = $derived(new Map(demo.attendance.filter(record => record.date === date).map(record => [record.employeeId, record])));
  let dueByEmployee = $derived.by(() => {
    const map = new Map();
    const trips = (demo.trips ?? []).filter(t => t.date <= date);
    const payments = (demo.driverSalaryPayments ?? []).filter(p => p.date <= date);
    for (const r of demo.attendance) {
      if (r.date > date) continue;
      const wageDue = Math.max(0, (r.wagePaise ?? 0) - (r.wagePaidPaise ?? 0));
      const petrolDue = r.schoolDuty ? Math.max(0, (r.petrolExpensePaise ?? 0) - (r.petrolPaidPaise ?? 0)) : 0;
      if (wageDue + petrolDue > 0) map.set(r.employeeId, (map.get(r.employeeId) ?? 0) + wageDue + petrolDue);
    }
    for (const emp of employees) {
      const tripDue = Math.max(0, driverPaySummary(emp.id, trips, payments).duePaise);
      if (tripDue > 0) map.set(emp.id, (map.get(emp.id) ?? 0) + tripDue);
    }
    return map;
  });
  let rows = $derived.by(() => {
    const search = query.toLowerCase().trim();
    return employees
      .map(employee => ({ ...employee, record: attendanceByEmployee.get(employee.id), duePaise: dueByEmployee.get(employee.id) ?? 0 }))
      .filter(employee =>
        (!search || `${personLabel(employee)} ${employee.name} ${employee.code} ${employee.tags ?? ''}`.toLowerCase().includes(search))
        && (status === 'all' || Boolean(employee.record) === (status === 'present'))
      );
  });
  const taskName = id => taskById.get(id) ?? 'Unknown task';
  const itemsOf = record => normalizeWorkItems(record?.workItems, record?.notes);
  let reportRows = $derived(reportOpen ? rows.map(emp => ({
    id: emp.id,
    employee: `${personLabel(emp)} (${emp.code})`,
    type: employeeWageType(emp) === 'monthly' ? 'EH · Monthly' : 'E · Daily',
    status: emp.record ? (emp.record.schoolDuty ? 'Present · School duty' : 'Present') : 'Leave',
    task: emp.record ? `${taskName(emp.record.taskId)}${itemsOf(emp.record).length ? '\n' + itemsOf(emp.record).map(i => `• ${i}`).join('\n') : ''}` : '—',
    wage: emp.record?.wagePaise ? `${formatPaise(emp.record.wagePaise)} (Paid ${formatPaise(emp.record.wagePaidPaise ?? 0)})` : (employeeWageType(emp) === 'monthly' ? 'Monthly' : '—'),
    petrol: emp.record?.schoolDuty && emp.record.petrolExpensePaise ? `${formatPaise(emp.record.petrolExpensePaise)} (Paid ${formatPaise(emp.record.petrolPaidPaise ?? 0)})` : '—'
  })) : []);
  let reportSummary = $derived(reportOpen ? [
    { label: 'Employees shown', value: String(rows.length) },
    { label: 'Checked in', value: String(rows.filter(r => r.record).length) },
    { label: 'Leave / pending', value: String(rows.filter(r => !r.record).length) },
    { label: 'School duty', value: String(rows.filter(r => r.record?.schoolDuty).length) }
  ] : []);
</script>

<section class="panel" aria-labelledby="daily-roster-heading">
  <div class="panel-heading">
    <div><h2 id="daily-roster-heading">Daily attendance</h2><p>{formatDate(date)} · Choose an employee to check in or open their profile.</p></div>
    <Button variant="outline" onclick={() => reportOpen = true}><Icon name="Printer" size={16} />Print report</Button>
  </div>
  <div class="attendance-toolbar"><Input label="Search employees" type="search" bind:value={query} placeholder="Name or employee code…" /><Select label="Attendance status" bind:value={status} options={statuses} />{#if query || status !== 'all'}<Button variant="ghost" onclick={() => { query = ''; status = 'all'; }}>Reset filters</Button>{/if}{#if !employees.length && demo.canManage !== false}<a href={resolve('/admin?section=employees')}>Add employees</a>{/if}</div>
  <ResponsiveTable alwaysTable {rows} {columns} caption={`Employee attendance for ${formatDate(date)}`} emptyTitle={employees.length ? 'No employees found' : demo.employees.length ? 'No active employees' : 'No employees yet'} emptyDescription={employees.length ? 'Try another name or reset your filters.' : demo.canManage === false ? 'Ask your administrator to add employees before recording attendance.' : 'Add employees in Setup to start recording attendance.'}>
    {#snippet cellContent(employee, column)}
      {#if column.key === 'employee'}
        <button type="button" class="name-link" onclick={() => onopenperson(employee.id)} aria-label={`Open profile for ${personLabel(employee)}`}>
          <span class="attendance-record-name">{personLabel(employee)}</span>
        </button>
      {:else if column.key === 'type'}
        <span class="attendance-code">{employeeWageType(employee) === 'monthly' ? 'EH' : 'E'}</span>
      {:else if column.key === 'task'}
        {#if employee.record}
          <span class="attendance-task">{taskName(employee.record.taskId)}{#if employee.record.schoolDuty} · <Badge tone="pink">School</Badge>{/if}</span>
          {#if itemsOf(employee.record).length > 1}
            <ul class="mini-work-list">{#each itemsOf(employee.record) as item, idx (idx)}<li>{item}</li>{/each}</ul>
          {:else if itemsOf(employee.record)[0] || employee.record.notes}
            <span class="attendance-notes">{itemsOf(employee.record)[0] || employee.record.notes}</span>
          {/if}
        {:else}<span class="muted">—</span>{/if}
      {:else if column.key === 'wage'}
        {#if employee.record && (employee.record.wagePaise ?? 0) > 0}
          {@const ws = dayPaymentStatus(employee.record.wagePaise, employee.record.wagePaidPaise ?? 0)}
          <span class="wage-amount">{formatPaise(employee.record.wagePaise)}</span>
          <span class="attendance-code">{ws === 'paid' ? '✓ Paid' : ws === 'partial' ? `Paid ${formatPaise(employee.record.wagePaidPaise ?? 0)}` : 'Due'}</span>
        {:else if employee.record && employeeWageType(employee) === 'monthly'}
          <span class="attendance-code">Monthly</span>
        {:else}<span class="muted">—</span>{/if}
      {:else if column.key === 'petrol'}
        {#if employee.record?.schoolDuty && (employee.record.petrolExpensePaise ?? 0) > 0}
          {@const ps = dayPaymentStatus(employee.record.petrolExpensePaise, employee.record.petrolPaidPaise ?? 0)}
          <span class="wage-amount">{formatPaise(employee.record.petrolExpensePaise)}</span>
          <span class="petrol-note">{ps === 'paid' ? '✓ Paid' : ps === 'partial' ? 'Partial' : 'Due'}</span>
        {:else}<span class="muted">—</span>{/if}
      {:else if column.key === 'status'}<StatusBadge active={Boolean(employee.record)} activeLabel="Present" inactiveLabel="Leave" />
      {:else}<div class="attendance-row-actions">{#if employee.record}{#if employee.duePaise > 0}<Button variant="default" disabled={demo.canWrite === false} onclick={() => onpay(employee.id)} aria-label={`Pay dues for ${employee.name}`}>Pay</Button>{/if}<Button variant="outline" onclick={() => ondetails(employee.record.id)} aria-label={`View attendance for ${employee.name}`}>View</Button><Button variant="ghost" onclick={() => onedit(employee.record.id)} aria-label={`Edit attendance for ${employee.name}`}>Edit</Button><Button variant="danger" disabled={demo.canWrite === false} onclick={() => oncheckout(employee.record.id)} aria-label={`Undo check-in for ${employee.name}`}>Undo check-in</Button>{:else}<Button variant="default" onclick={() => oncheckin(employee.id)} aria-label={`Check in ${employee.name}`}>Check in</Button>{#if employee.duePaise > 0}<Button variant="outline" disabled={demo.canWrite === false} onclick={() => onpay(employee.id)} aria-label={`Pay dues for ${employee.name}`}>Pay</Button>{/if}{/if}</div>{/if}
    {/snippet}
  </ResponsiveTable>
</section>

<TableReportModal
  bind:open={reportOpen}
  title="Daily attendance report"
  subtitle={`Date: ${formatDate(date)}`}
  filters={`Status: ${status}${query ? ` · Search: "${query}"` : ''}`}
  summary={reportSummary}
  columns={[
    { key: 'employee', label: 'Employee' },
    { key: 'type', label: 'Type' },
    { key: 'status', label: 'Status' },
    { key: 'task', label: 'Task & works' },
    { key: 'wage', label: 'Wage', align: 'right' },
    { key: 'petrol', label: 'Petrol', align: 'right' }
  ]}
  rows={reportRows}
/>

<style>
  .name-link { display: inline-flex; padding: 0; border: 0; background: transparent; text-align: left; color: inherit; min-height: 28px; }
  .name-link:hover .attendance-record-name { color: var(--forest); text-decoration: underline; }
  .mini-work-list { margin: 4px 0 0; padding-left: 16px; color: var(--muted); font-size: var(--phone-caption, 11px); }
  .wage-amount { display: block; font-variant-numeric: tabular-nums; font-weight: 500; }
  .petrol-note { display: block; margin-top: 3px; font-size: 11px; color: var(--warning); }
</style>
