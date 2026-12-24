<script>
  import { resolve } from '$app/paths';
  import { tick } from 'svelte';
  import Icon from '$lib/components/ui/Icon.svelte';
  import Button from '$lib/components/ui/Button.svelte';
  import Input from '$lib/components/ui/Input.svelte';
  import Select from '$lib/components/ui/Select.svelte';
  import Checkbox from '$lib/components/ui/Checkbox.svelte';
  import Modal from '$lib/components/ui/Modal.svelte';
  import { getFarmDemo } from '$lib/stores/context.js';
  import { formatDate, formatPaise } from '$lib/utils/format.js';
  import { isDateKey, normalizeWorkItems } from '$lib/utils/attendance.js';
  import { toHundredths } from '$lib/utils/sales.js';
  import { employeeWageType, isAttendanceEmployee, personLabel } from '$lib/utils/people.js';
  let { onnotify = () => {} } = $props();
  const demo = getFarmDemo();
  const uid = $props.id();
  let open = $state(false);
  let editingId = $state('');
  let date = $state('');
  let employeeId = $state('');
  let taskId = $state('');
  let workItems = $state(['']);
  let wage = $state('');
  let wagePaid = $state('');
  let schoolDuty = $state(false);
  let petrolExpense = $state('');
  let petrolPaid = $state('');
  let paymentModeId = $state('');
  let errors = $state({});
  let existing = $derived(demo.attendance.find(record => record.id === editingId));
  let selectedEmployee = $derived(demo.employees.find(employee => employee.id === employeeId));
  let wageType = $derived(selectedEmployee ? employeeWageType(selectedEmployee) : 'daily');
  let employeeOptions = $derived(demo.employees.filter(employee => isAttendanceEmployee(employee) && !demo.attendance.some(record => record.date === date && record.employeeId === employee.id && record.id !== editingId)).map(employee => ({ value: employee.id, label: `${personLabel(employee)} · ${employee.code}` })));
  let taskOptions = $derived(demo.masters.tasks.filter(task => task.active || task.id === existing?.taskId).map(task => ({ value: task.id, label: `${task.name}${task.active ? '' : ' (inactive)'}` })));
  let modeOptions = $derived((demo.masters.payments ?? []).filter(mode => mode.active).map(mode => ({ value: mode.id, label: mode.name })));
  let wageDuePaise = $derived(Math.max(0, (toHundredths(wage || 0) ?? 0) - (toHundredths(wagePaid || 0) ?? 0)));
  let petrolDuePaise = $derived(schoolDuty ? Math.max(0, (toHundredths(petrolExpense || 0) ?? 0) - (toHundredths(petrolPaid || 0) ?? 0)) : 0);
  let wagePaidDeltaPaise = $derived((toHundredths(wagePaid || 0) ?? 0) - (existing?.wagePaidPaise ?? 0));
  let petrolPaidDeltaPaise = $derived((schoolDuty ? (toHundredths(petrolPaid || 0) ?? 0) : 0) - (existing?.schoolDuty ? (existing?.petrolPaidPaise ?? 0) : 0));
  let cashPaidDeltaPaise = $derived(Math.max(0, wagePaidDeltaPaise) + Math.max(0, petrolPaidDeltaPaise));

  function defaultPaymentModeId() {
    const activeModes = (demo.masters.payments ?? []).filter(mode => mode.active);
    return activeModes.find(mode => /cash/i.test(mode.name))?.id ?? activeModes[0]?.id ?? '';
  }

  export function show({ date: selectedDate = '', employeeId: selectedEmployeeId = '', recordId = '' } = {}) {
    const record = demo.attendance.find(item => item.id === recordId);
    if (recordId && !record) { onnotify('This check-in is no longer available.', 'error'); return; }
    editingId = record?.id ?? '';
    date = record?.date ?? selectedDate;
    employeeId = record?.employeeId ?? selectedEmployeeId;
    taskId = record?.taskId ?? '';
    const items = record ? normalizeWorkItems(record.workItems, record.notes) : [];
    workItems = items.length ? items : [''];
    if (record) {
      wage = record.wagePaise ? String(record.wagePaise / 100) : '';
      wagePaid = record.wagePaidPaise ? String(record.wagePaidPaise / 100) : '';
      schoolDuty = Boolean(record.schoolDuty);
      petrolExpense = record.petrolExpensePaise ? String(record.petrolExpensePaise / 100) : '';
      petrolPaid = record.petrolPaidPaise ? String(record.petrolPaidPaise / 100) : '';
    } else {
      const emp = demo.employees.find(item => item.id === employeeId);
      const isMonthly = emp ? employeeWageType(emp) === 'monthly' : false;
      wage = !isMonthly && emp?.defaultWagePaise ? String(emp.defaultWagePaise / 100) : '';
      wagePaid = '';
      schoolDuty = false;
      petrolExpense = '';
      petrolPaid = '';
    }
    paymentModeId = defaultPaymentModeId();
    errors = {};
    open = true;
  }

  function handleEmployeeChange(event) {
    employeeId = event.currentTarget.value;
    if (editingId) return;
    const emp = demo.employees.find(item => item.id === employeeId);
    if (!emp) return;
    if (employeeWageType(emp) === 'monthly') {
      wage = '';
      wagePaid = '';
    } else if (emp.defaultWagePaise) {
      wage = String(emp.defaultWagePaise / 100);
    } else {
      wage = '';
    }
  }

  function handleTaskChange(event) {
    taskId = event.currentTarget.value;
    const task = demo.masters.tasks.find(item => item.id === taskId);
    if (task && /school\s*duty/i.test(task.name)) {
      schoolDuty = true;
    }
  }

  function addWorkItem() {
    workItems = [...workItems, ''];
  }

  function removeWorkItem(index) {
    if (workItems.length <= 1) {
      workItems = [''];
      return;
    }
    workItems = workItems.filter((_, idx) => idx !== index);
  }

  async function save(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const cleanedItems = workItems.map(item => item.trim()).filter(Boolean);
    const notes = cleanedItems.join('\n');
    const prevWagePaid = existing?.wagePaidPaise ?? 0;
    const prevPetrolPaid = existing?.schoolDuty ? (existing?.petrolPaidPaise ?? 0) : 0;
    const nextWagePaid = wagePaid === '' ? 0 : (toHundredths(wagePaid) ?? 0);
    const nextPetrolPaid = schoolDuty ? (petrolPaid === '' ? 0 : (toHundredths(petrolPaid) ?? 0)) : 0;
    const wageDelta = nextWagePaid - prevWagePaid;
    const petrolDelta = nextPetrolPaid - prevPetrolPaid;
    const cashDelta = Math.max(0, wageDelta) + Math.max(0, petrolDelta);
    const chosenModeId = paymentModeId || defaultPaymentModeId();
    if (cashDelta > 0 && !chosenModeId) {
      errors = { paymentModeId: 'Choose an active payment mode in Setup to log this payment in Daily book.' };
      await tick();
      form.querySelector('[aria-invalid="true"]')?.focus();
      return;
    }
    const result = await demo.saveAttendance({
      id: editingId || undefined,
      date,
      employeeId,
      taskId,
      notes,
      workItems: cleanedItems,
      wage: wage === '' ? 0 : wage,
      wagePaid: wagePaid === '' ? 0 : wagePaid,
      schoolDuty,
      petrolExpense: schoolDuty ? (petrolExpense === '' ? 0 : petrolExpense) : 0,
      petrolPaid: schoolDuty ? (petrolPaid === '' ? 0 : petrolPaid) : 0
    });
    if (!result.ok) {
      errors = result.errors;
      await tick();
      form.querySelector('[aria-invalid="true"]')?.focus();
      return;
    }
    const employee = demo.employees.find(item => item.id === employeeId);
    const name = employee ? personLabel(employee) : 'Employee';
    if (cashDelta > 0) {
      const parts = [];
      if (wageDelta > 0) parts.push('Daily wage');
      if (petrolDelta > 0) parts.push('school duty petrol');
      const ledgerNote = `${parts.join(' & ').replace(/^./, ch => ch.toUpperCase())} (${formatDate(date)})`;
      const ledgerResult = await demo.saveManualTransaction({
        date,
        direction: 'out',
        partyId: employeeId,
        contactId: '',
        categoryId: '',
        paymentModeId: chosenModeId,
        amount: cashDelta / 100,
        notes: ledgerNote
      });
      open = false;
      if (!ledgerResult?.ok) {
        onnotify(`${name}’s attendance saved, but the Daily book entry could not be added. Please log ${formatPaise(cashDelta)} in Daily book.`, 'error');
        return;
      }
      onnotify(editingId ? `${name}’s attendance updated. ${formatPaise(cashDelta)} logged in Daily book.` : `${name} checked in. ${formatPaise(cashDelta)} logged in Daily book.`);
      return;
    }
    open = false;
    if (wageDelta < 0 || petrolDelta < 0) {
      onnotify(`${name}’s attendance updated. Adjust or remove the earlier entry in Daily book if cash was returned.`, 'warning');
      return;
    }
    onnotify(editingId ? `${name}’s attendance updated.` : `${name} checked in.`);
  }
</script>

<Modal busy={Boolean(demo.saving)} bind:open title={editingId ? 'Edit attendance' : 'Check in employee'} description={`Attendance date: ${isDateKey(date) ? formatDate(date) : 'Choose a date'}`}>
  <form id={`${uid}-form`} onsubmit={save} class="attendance-form" novalidate>
    <Select label="Employee" bind:value={employeeId} options={employeeOptions} placeholder="Choose an employee" required disabled={Boolean(editingId)} error={errors.employeeId} onchange={handleEmployeeChange} />
    <Select label="Primary task type" bind:value={taskId} options={taskOptions} placeholder="Choose the main task for this day" required error={errors.taskId} onchange={handleTaskChange} />
    {#if !taskOptions.length}<p class="form-message" role="alert">No active task types are available. <a href={resolve('/admin')}>Add or activate a task type in Farm setup.</a></p>{/if}

    <fieldset class="work-items-group">
      <div class="work-items-head">
        <legend>Works completed (optional)</legend>
        <Button type="button" variant="outline" onclick={addWorkItem} aria-label="Add another work item">
          <Icon name="Plus" size={14} />Add work
        </Button>
      </div>
      <div class="work-items-list">
        {#each workItems as _, index (index)}
          <div class="work-item-row">
            <Input
              label={`Work ${index + 1}`}
              hideLabel
              bind:value={workItems[index]}
              maxlength={200}
              placeholder={`Work item ${index + 1} (e.g. Cleaned pens, prepared feed…)`}
            />
            <button
              type="button"
              class="icon-button remove-item"
              onclick={() => removeWorkItem(index)}
              aria-label={`Remove work item ${index + 1}`}
              title="Remove work item"
            >
              <Icon name="X" size={15} />
            </button>
          </div>
        {/each}
      </div>
      {#if errors.notes}<p class="form-message" role="alert">{errors.notes}</p>{/if}
      <p class="form-hint">Add as many short work lines as needed using the Add work button.</p>
    </fieldset>

    <div class="section-box">
      <div class="section-box-head">
        <h3>Day’s wage {#if wageType === 'monthly'}<span class="type-pill">EH · Monthly wage</span>{:else}<span class="type-pill">E · Daily wage</span>{/if}</h3>
        {#if Number(wage) > 0}
          <div class="quick-pay-actions">
            <button type="button" class="mini-link" onclick={() => wagePaid = wage}>Mark paid</button>
            <button type="button" class="mini-link" onclick={() => wagePaid = ''}>Mark unpaid</button>
          </div>
        {/if}
      </div>
      {#if wageType === 'monthly'}
        <p class="form-hint">This employee is on a monthly salary ({formatPaise(selectedEmployee?.defaultWagePaise ?? 0)}/month). Leave daily wage blank unless paying an extra day’s amount.</p>
      {/if}
      <div class="pair-fields">
        <Input label="Day’s wage (₹)" type="number" inputmode="decimal" min="0" step="0.01" bind:value={wage} placeholder="0.00" error={errors.wage} />
        <Input label="Wage paid (₹)" type="number" inputmode="decimal" min="0" step="0.01" bind:value={wagePaid} placeholder="0.00 if unpaid" error={errors.wagePaid} />
      </div>
      {#if (toHundredths(wage || 0) ?? 0) > 0}
        <p class={['due-line', { unpaid: wageDuePaise > 0 }]}>
          {wageDuePaise > 0 ? `Wage due (cascades to next day): ${formatPaise(wageDuePaise)}` : 'Wage status: Paid in full'}
        </p>
      {/if}
    </div>

    <div class="section-box school-box">
      <Checkbox label="School duty (track petrol expense)" bind:checked={schoolDuty} />
      {#if schoolDuty}
        <div class="section-box-head">
          <h3>Petrol expense</h3>
          {#if Number(petrolExpense) > 0}
            <div class="quick-pay-actions">
              <button type="button" class="mini-link" onclick={() => petrolPaid = petrolExpense}>Mark paid</button>
              <button type="button" class="mini-link" onclick={() => petrolPaid = ''}>Mark unpaid</button>
            </div>
          {/if}
        </div>
        <div class="pair-fields">
          <Input label="Petrol expense (₹)" type="number" inputmode="decimal" min="0" step="0.01" bind:value={petrolExpense} placeholder="0.00" error={errors.petrolExpense} />
          <Input label="Petrol paid (₹)" type="number" inputmode="decimal" min="0" step="0.01" bind:value={petrolPaid} placeholder="0.00 if unpaid" error={errors.petrolPaid} />
        </div>
        {#if (toHundredths(petrolExpense || 0) ?? 0) > 0}
          <p class={['due-line', { unpaid: petrolDuePaise > 0 }]}>
            {petrolDuePaise > 0 ? `Petrol due (cascades to next day): ${formatPaise(petrolDuePaise)}` : 'Petrol status: Paid in full'}
          </p>
        {/if}
      {/if}
    </div>

    {#if cashPaidDeltaPaise > 0}
      <div class="section-box ledger-box">
        <div class="section-box-head">
          <h3>Daily book entry</h3>
          <span class="type-pill">+{formatPaise(cashPaidDeltaPaise)}</span>
        </div>
        <Select label="Payment mode" bind:value={paymentModeId} options={modeOptions} placeholder="Choose Cash or GPay" required error={errors.paymentModeId} />
        <p class="form-hint">{formatPaise(cashPaidDeltaPaise)} will be automatically logged as money out in Daily book on {isDateKey(date) ? formatDate(date) : 'this date'}.</p>
      </div>
    {:else if wagePaidDeltaPaise < 0 || petrolPaidDeltaPaise < 0}
      <p class="form-hint">Paid amount was lowered. If cash was returned, remember to adjust or remove the earlier entry in Daily book.</p>
    {/if}

    {#if errors.date || errors.record}<p class="form-message" role="alert">{errors.date || errors.record}</p>{/if}
    <p class="form-hint">One check-in per employee per date. A primary task is required.</p>
  </form>
  {#snippet footer()}<Button disabled={Boolean(demo.saving)} variant="outline" onclick={() => open = false}>Cancel</Button><Button loading={Boolean(demo.saving)} type="submit" form={`${uid}-form`} disabled={demo.canWrite === false || !isDateKey(date) || !taskOptions.length || (!editingId && !employeeOptions.length)}><Icon name="Check" size={15} />{editingId ? 'Save changes' : 'Check in'}</Button>{/snippet}
</Modal>

<style>
  .attendance-form { display: grid; gap: 18px; }
  .work-items-group { border: 0; margin: 0; padding: 0; display: grid; gap: 10px; }
  .work-items-head { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
  .work-items-head legend { font-size: var(--phone-label, 12px); font-weight: 600; color: var(--text); }
  .work-items-head :global(button) { min-height: 36px; padding: 6px 12px; font-size: 12px; }
  .work-items-list { display: grid; gap: 8px; }
  .work-item-row { display: grid; grid-template-columns: minmax(0, 1fr) 44px; gap: 8px; align-items: start; }
  .remove-item { color: var(--muted); }
  .remove-item:hover { color: var(--danger); }
  .section-box { display: grid; gap: 12px; padding: 14px; border: 1px solid var(--border); border-radius: 8px; background: var(--muted-surface); }
  .section-box-head { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px; }
  .section-box-head h3 { display: flex; align-items: center; gap: 8px; font-size: var(--phone-label, 12px); }
  .type-pill { font-size: 10px; font-weight: 600; padding: 2px 7px; border-radius: 999px; background: var(--sage); color: var(--forest-dark); }
  .quick-pay-actions { display: flex; gap: 12px; }
  .mini-link { min-height: 32px; padding: 0; border: 0; background: transparent; color: var(--forest); font-size: 11px; text-decoration: underline; }
  .pair-fields { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
  .due-line { font-size: 12px; font-weight: 500; color: var(--success); }
  .due-line.unpaid { color: var(--warning); }
  .form-hint { color: var(--muted); font-size: var(--phone-caption, 11px); line-height: 1.5; }
  .form-message { color: var(--danger); font-size: var(--phone-label, 12px); }
  .form-message a { text-decoration: underline; }
  .ledger-box { border-color: var(--forest); background: var(--sage); }
  @media (max-width: 600px) { .pair-fields { grid-template-columns: 1fr; } }
</style>
