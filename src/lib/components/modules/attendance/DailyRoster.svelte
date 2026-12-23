<script>
  import { resolve } from '$app/paths';
  import Input from '$lib/components/ui/Input.svelte';
  import Select from '$lib/components/ui/Select.svelte';
  import Button from '$lib/components/ui/Button.svelte';
  import StatusBadge from '$lib/components/ui/StatusBadge.svelte';
  import ResponsiveTable from '$lib/components/ui/ResponsiveTable.svelte';
  import { getFarmDemo } from '$lib/stores/context.js';
  import { formatDate } from '$lib/utils/format.js';
  import { isAttendanceEmployee, personLabel } from '$lib/utils/people.js';
  let { date, oncheckin = () => {}, ondetails = () => {}, onedit = () => {}, oncheckout = () => {} } = $props();
  const demo = getFarmDemo();
  const columns = [{ key: 'employee', label: 'Employee' }, { key: 'task', label: 'Primary task & activity' }, { key: 'status', label: 'Attendance' }, { key: 'actions', label: 'Actions' }];
  const statuses = [{ value: 'all', label: 'All employees' }, { value: 'present', label: 'Checked in' }, { value: 'pending', label: 'Not checked in' }];
  let query = $state('');
  let status = $state('all');
  let employees = $derived(demo.employees.filter(isAttendanceEmployee));
  let rows = $derived(employees.map(employee => ({ ...employee, record: demo.attendance.find(record => record.date === date && record.employeeId === employee.id) }))
    .filter(employee => `${personLabel(employee)} ${employee.name} ${employee.code} ${employee.tags ?? ''}`.toLowerCase().includes(query.toLowerCase().trim()) && (status === 'all' || Boolean(employee.record) === (status === 'present'))));
  const taskName = id => demo.masters.tasks.find(task => task.id === id)?.name ?? 'Unknown task';
</script>

<section class="panel" aria-labelledby="daily-roster-heading">
  <div class="panel-heading"><div><h2 id="daily-roster-heading">Daily attendance</h2><p>{formatDate(date)} · Choose an employee to check in.</p></div></div>
  <div class="attendance-toolbar"><Input label="Search employees" type="search" bind:value={query} placeholder="Name or employee code…" /><Select label="Attendance status" bind:value={status} options={statuses} />{#if query || status !== 'all'}<Button variant="ghost" onclick={() => { query = ''; status = 'all'; }}>Reset filters</Button>{/if}{#if !employees.length && demo.canManage !== false}<a href={resolve('/admin?section=employees')}>Add employees</a>{/if}</div>
  <ResponsiveTable {rows} {columns} caption={`Employee attendance for ${formatDate(date)}`} emptyTitle={employees.length ? 'No employees found' : demo.employees.length ? 'No active employees' : 'No employees yet'} emptyDescription={employees.length ? 'Try another name or reset your filters.' : demo.canManage === false ? 'Ask your administrator to add employees before recording attendance.' : 'Add employees in Admin & settings to start recording attendance.'}>
    {#snippet cellContent(employee, column)}
      {#if column.key === 'employee'}<span class="attendance-record-name">{personLabel(employee)}</span><span class="attendance-code">{employee.code}</span>
      {:else if column.key === 'task'}{#if employee.record}<span class="attendance-task">{taskName(employee.record.taskId)}</span><span class="attendance-notes">{employee.record.notes || 'No accomplishment notes yet'}</span>{:else}<span class="muted">Not assigned yet</span>{/if}
      {:else if column.key === 'status'}<StatusBadge active={Boolean(employee.record)} activeLabel="Checked in" inactiveLabel="Not checked in" />
      {:else}<div class="attendance-row-actions">{#if employee.record}<Button variant="outline" onclick={() => ondetails(employee.record.id)} aria-label={`View attendance for ${employee.name}`}>View</Button><Button variant="ghost" onclick={() => onedit(employee.record.id)} aria-label={`Edit attendance for ${employee.name}`}>Edit</Button><Button variant="danger" disabled={demo.canWrite === false} onclick={() => oncheckout(employee.record.id)} aria-label={`Check out ${employee.name} and undo this check-in`}>Check out</Button>{:else}<Button variant="default" onclick={() => oncheckin(employee.id)} aria-label={`Check in ${employee.name}`}>Check in</Button>{/if}</div>{/if}
    {/snippet}
  </ResponsiveTable>
</section>
