<script>
  import { resolve } from '$app/paths';
  import { tick } from 'svelte';
  import Icon from '$lib/components/ui/Icon.svelte';
  import Button from '$lib/components/ui/Button.svelte';
  import Select from '$lib/components/ui/Select.svelte';
  import Textarea from '$lib/components/ui/Textarea.svelte';
  import Modal from '$lib/components/ui/Modal.svelte';
  import { getFarmDemo } from '$lib/stores/context.js';
  import { formatDate } from '$lib/utils/format.js';
  import { isDateKey } from '$lib/utils/attendance.js';
  import { isAttendanceEmployee, personLabel } from '$lib/utils/people.js';
  let { onnotify = () => {} } = $props();
  const demo = getFarmDemo();
  const uid = $props.id();
  let open = $state(false);
  let editingId = $state('');
  let date = $state('');
  let employeeId = $state('');
  let taskId = $state('');
  let notes = $state('');
  let errors = $state({});
  let existing = $derived(demo.attendance.find(record => record.id === editingId));
  let employeeOptions = $derived(demo.employees.filter(employee => isAttendanceEmployee(employee) && !demo.attendance.some(record => record.date === date && record.employeeId === employee.id && record.id !== editingId)).map(employee => ({ value: employee.id, label: `${personLabel(employee)} · ${employee.code}` })));
  let taskOptions = $derived(demo.masters.tasks.filter(task => task.active || task.id === existing?.taskId).map(task => ({ value: task.id, label: `${task.name}${task.active ? '' : ' (inactive)'}` })));

  export function show({ date: selectedDate = '', employeeId: selectedEmployee = '', recordId = '' } = {}) {
    const record = demo.attendance.find(item => item.id === recordId);
    if (recordId && !record) { onnotify('This check-in is no longer available.', 'error'); return; }
    editingId = record?.id ?? '';
    date = record?.date ?? selectedDate;
    employeeId = record?.employeeId ?? selectedEmployee;
    taskId = record?.taskId ?? '';
    notes = record?.notes ?? '';
    errors = {};
    open = true;
  }

  async function save(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const result = await demo.saveAttendance({ id: editingId || undefined, date, employeeId, taskId, notes });
    if (!result.ok) {
      errors = result.errors;
      await tick();
      form.querySelector('[aria-invalid="true"]')?.focus();
      return;
    }
    const employee = demo.employees.find(item => item.id === employeeId);
    const name = employee ? personLabel(employee) : 'Employee';
    open = false;
    onnotify(editingId ? `${name}’s attendance updated.` : `${name} checked in.`);
  }
</script>

<Modal busy={Boolean(demo.saving)} bind:open title={editingId ? 'Edit attendance' : 'Check in employee'} description={`Attendance date: ${isDateKey(date) ? formatDate(date) : 'Choose a date'}`}>
  <form id={`${uid}-form`} onsubmit={save} class="attendance-form" novalidate>
    <Select label="Employee" bind:value={employeeId} options={employeeOptions} placeholder="Choose an employee" required disabled={Boolean(editingId)} error={errors.employeeId} />
    <Select label="Primary task type" bind:value={taskId} options={taskOptions} placeholder="Choose the main task for this day" required error={errors.taskId} />
    {#if !taskOptions.length}<p class="form-message" role="alert">No active task types are available. <a href={resolve('/admin')}>Add or activate a task type in Admin & settings.</a></p>{/if}
    <Textarea label="Work accomplished (optional)" bind:value={notes} maxlength={500} placeholder="Briefly describe the work completed…" hint="You can add or update these notes later. Up to 500 characters." error={errors.notes} />
    {#if errors.date || errors.record}<p class="form-message" role="alert">{errors.date || errors.record}</p>{/if}
    <p class="form-hint">One check-in per employee per date. A primary task is required.</p>
  </form>
  {#snippet footer()}<Button disabled={Boolean(demo.saving)} variant="outline" onclick={() => open = false}>Cancel</Button><Button loading={Boolean(demo.saving)} type="submit" form={`${uid}-form`} disabled={demo.canWrite === false || !isDateKey(date) || !taskOptions.length || !employeeOptions.length}><Icon name="Check" size={15} />{editingId ? 'Save changes' : 'Check in'}</Button>{/snippet}
</Modal>

<style>
  .attendance-form { display: grid; gap: 18px; }
  .form-hint { color: var(--muted); font-size: var(--phone-caption, 11px); }
  .form-message { color: var(--danger); font-size: var(--phone-label, 12px); }
  .form-message a { text-decoration: underline; }
</style>
