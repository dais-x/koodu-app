<script>
  import { resolve } from '$app/paths';
  import { flushSync, onMount, tick } from 'svelte';
  import '$lib/styles/employee-report.css';
  import Input from '$lib/components/ui/Input.svelte';
  import Select from '$lib/components/ui/Select.svelte';
  import Checkbox from '$lib/components/ui/Checkbox.svelte';
  import Button from '$lib/components/ui/Button.svelte';
  import Badge from '$lib/components/ui/Badge.svelte';
  import Icon from '$lib/components/ui/Icon.svelte';
  import EmptyState from '$lib/components/ui/EmptyState.svelte';
  import ResponsiveTable from '$lib/components/ui/ResponsiveTable.svelte';
  import Brand from '$lib/components/layout/Brand.svelte';
  import EmployeeSalaryModal from './EmployeeSalaryModal.svelte';
  import { getFarmDemo } from '$lib/stores/context.js';
  import { localDateKey, shiftDate } from '$lib/utils/attendance.js';
  import { employeeCategoryLabel, personLabel } from '$lib/utils/people.js';
  import { employeeReportPeriods, employeeReportRange, employeeReportLedger } from '$lib/utils/attendance-report.js';
  import { formatDate, formatPaise } from '$lib/utils/format.js';
  import { printEmployeeReport } from '$lib/native/print.js';
  let { ondetails = () => {}, onedit = () => {}, onnotify = () => {}, onopenperson = null, initialEmployeeId = '' } = $props();
  const demo = getFarmDemo();
  const columns = [
    { key: 'date', label: 'Date' },
    { key: 'status', label: 'Task' },
    { key: 'notes', label: 'Work' },
    { key: 'petrol', label: 'Petrol', align: 'right' },
    { key: 'wage', label: 'Wage', align: 'right' },
    { key: 'runningDue', label: 'Total', align: 'right' },
    { key: 'bal', label: 'Bal', align: 'right' },
    { key: 'actions', label: 'Actions' }
  ];
  const tripPayColumns = [
    { key: 'date', label: 'Date' },
    { key: 'ref', label: 'Ref' },
    { key: 'label', label: 'Details' },
    { key: 'amount', label: 'Amount', align: 'right' }
  ];
  let employeeId = $state('');
  let reportEl = $state();
  let salaryModal = $state();
  let period = $state('month');
  let today = $state('');
  let from = $state('');
  let to = $state('');
  let printDate = $state('');
  let includePetrolInWage = $state(true);

  let employees = $derived(
    demo.employees
      .filter(employee => String(employee.tags ?? 'E').toUpperCase().includes('E'))
      .map(employee => ({ value: employee.id, label: `${personLabel(employee)} · ${employee.code}${employee.active ? '' : ' (inactive)'}` }))
      .sort((a, b) => a.label.localeCompare(b.label))
  );
  let employee = $derived(demo.employees.find(record => record.id === employeeId));
  let range = $derived(employeeReportRange(period, today, from, to));
  let ledger = $derived(
    range.error
      ? { rows: [], summary: null }
      : employeeReportLedger({
          records: demo.attendance,
          employees: demo.employees,
          tasks: demo.masters.tasks,
          trips: demo.trips,
          salaryPayments: demo.driverSalaryPayments,
          manualTransactions: demo.manualTransactions,
          employeeId,
          from: range.from,
          to: range.to,
          includePetrolInWage
        })
  );
  let rows = $derived(ledger.rows);
  let tripPayEvents = $derived(ledger.tripPayEvents ?? []);
  let summary = $derived(ledger.summary);
  const modeName = id => demo.masters.payments.find(mode => mode.id === id)?.name ?? '—';
  let periodLabel = $derived(employeeReportPeriods.find(option => option.value === period)?.label ?? '');

  onMount(() => {
    today = localDateKey();
    printDate = today;
    employeeId = employees.some(option => option.value === initialEmployeeId) ? initialEmployeeId : employees[0]?.value ?? '';
    from = shiftDate(today, -6);
    to = today;
  });

  function updateGeneratedDate() { flushSync(() => { printDate = localDateKey(); }); }
  async function printReport() {
    if (!employee || range.error) return;
    updateGeneratedDate();
    await tick();
    try { await printEmployeeReport(employee.code, reportEl); }
    catch { onnotify('Unable to open print options. Please try again.', 'error'); }
  }
  const statusLabel = status => status === 'paid' ? 'Paid' : status === 'partial' ? 'Partial' : status === 'unpaid' ? 'Unpaid' : '—';
</script>

<svelte:window onbeforeprint={updateGeneratedDate} />

<section bind:this={reportEl} class="panel employee-work-report" aria-labelledby="employee-report-heading">
  <div class="panel-heading employee-report-panel-heading">
    <div>
      <h2 id="employee-report-heading">Employee report</h2>
      <p>Monthly sheet with work, petrol, wage, total, and balance tick.</p>
    </div>
    <div class="employee-report-heading-actions">
      {#if employee}
        <Button variant="default" onclick={() => salaryModal.show(employee.id)} disabled={demo.canWrite === false}><Icon name="Wallet" size={16} />Pay salary</Button>
        {#if onopenperson}
          <Button variant="ghost" onclick={() => onopenperson(employee.id)}>Open profile</Button>
        {:else}
          <a class="profile-link" href={resolve(`/admin?section=employees&person=${encodeURIComponent(employee.id)}`)}>Open profile</a>
        {/if}
      {/if}
      <Button variant="outline" onclick={printReport} disabled={!employee || Boolean(range.error)}><Icon name="Printer" size={16} />Print report</Button>
    </div>
  </div>

  <div class="employee-report-controls">
    <Select label="Employee" bind:value={employeeId} options={employees} placeholder="Choose an employee" />
    <Select label="Reporting period" bind:value={period} options={employeeReportPeriods} />
    {#if period === 'range'}
      <Input label="From date" type="date" lang="en-GB" bind:value={from} required />
      <Input label="To date" type="date" lang="en-GB" bind:value={to} required />
    {/if}
    <div class="include-petrol-row">
      <Checkbox label="Add petrol to total payable" bind:checked={includePetrolInWage} />
    </div>
  </div>

  {#if range.error}<p class="attendance-range-error" role="alert">{range.error}</p>{/if}

  {#if employee && !range.error && summary}
    <div class="employee-report-header">
      <div class="employee-print-brand">
        <Brand small />
        <div class="employee-print-title">
          <p>ATTENDANCE, WAGE &amp; DUTY LOG</p>
          <h2>Employee report</h2>
          <span>Farm management, simplified.</span>
        </div>
      </div>
      <div class="employee-report-overview">
        <div class="employee-identity">
          <span class="employee-print-label">EMPLOYEE</span>
          <h3>{personLabel(employee)}</h3>
          <p>{employee.code} · {employeeCategoryLabel(employee)}{#if employee.details} · {employee.details}{/if}{#if !employee.active} · Inactive employee{/if}</p>
        </div>
        <div class="employee-period-block">
          <span class="employee-print-label">REPORTING PERIOD</span>
          <p class="report-period">{periodLabel} · {formatDate(range.from)} – {formatDate(range.to)}</p>
          <p class="employee-print-generated">Generated on {formatDate(printDate)}</p>
        </div>
      </div>
    </div>

    <div class="employee-work-summary" aria-label="Summary for the selected employee and period">
      <div><span>Present / Leave</span><strong>{summary.daysPresent} / {summary.daysLeave}</strong><small>{summary.totalDays} days in period</small></div>
      {#if summary.wageType === 'monthly'}
        <div><span>Monthly salary (EH)</span><strong>{formatPaise(summary.monthlyWagePaise)}</strong><small>{summary.totalWageDuePaise > 0 ? `+ ${formatPaise(summary.totalWageDuePaise)} extra daily due` : 'Fixed monthly wage'}</small></div>
      {:else}
        <div><span>Daily wages</span><strong>{formatPaise(summary.totalWagePaise)}</strong><small>Paid {formatPaise(summary.totalWagePaidPaise)} · Due {formatPaise(summary.totalWageDuePaise)}</small></div>
      {/if}
      <div><span>Petrol (school duty)</span><strong>{formatPaise(summary.totalPetrolPaise)}</strong><small>{summary.schoolDutyDays} duty days · Due {formatPaise(summary.totalPetrolDuePaise)}</small></div>
      {#if tripPayEvents.length}
        <div><span>Trip pay / Salary paid</span><strong>{formatPaise(summary.salaryPaidPaise + summary.manualSalaryPaidPaise)}</strong><small>Trip earned {formatPaise(summary.tripPayEarnedPaise)} · Trip owed {formatPaise(summary.tripPayDuePaise)}</small></div>
      {/if}
      <div class="payable-card"><span>Total payable</span><strong>{formatPaise(summary.totalPayablePaise)}</strong><small>{includePetrolInWage ? 'Includes petrol & trip due' : 'Excludes petrol due'}</small></div>
    </div>

    <div class="employee-print-log-heading">
      <h3>Daily log &amp; cascading dues</h3>
      <span>{summary.daysPresent} present · {summary.daysLeave} leave · Oldest to newest</span>
    </div>

    <div class="employee-work-records">
      <ResponsiveTable
        alwaysTable
        {rows}
        {columns}
        caption={`Attendance, wage and leave report for ${personLabel(employee)}, ${formatDate(range.from)} to ${formatDate(range.to)}`}
        emptyTitle="No dates in this period"
        emptyDescription="Choose another reporting period or date range."
      >
        {#snippet cellContent(record, column)}
          {#if column.key === 'date'}
            <span class="work-date">{formatDate(record.date)}</span>
          {:else if column.key === 'status'}
            {#if !record.present}
              <span class="leave-label">Leave</span>
            {:else}
              <span class="task-text">{record.taskName}</span>
              {#if record.schoolDuty}<div class="duty-badge"><Badge tone="pink">School</Badge></div>{/if}
            {/if}
          {:else if column.key === 'notes'}
            {#if !record.present}
              <span class="muted">—</span>
            {:else if record.workItems.length > 1}
              <ul class="report-work-list">{#each record.workItems as item, idx (idx)}<li>{item}</li>{/each}</ul>
            {:else}
              <p class="full-work-notes">{record.workItems[0] || record.notes || '—'}</p>
            {/if}
          {:else if column.key === 'petrol'}
            {#if record.schoolDuty && record.petrolExpensePaise > 0}
              <strong class="money-cell">{formatPaise(record.petrolExpensePaise)}</strong>
            {:else}
              <span class="muted">—</span>
            {/if}
          {:else if column.key === 'wage'}
            {#if !record.present}
              <span class="muted">—</span>
            {:else if record.wagePaise > 0}
              <strong class="money-cell">{formatPaise(record.wagePaise)}</strong>
            {:else if summary.wageType === 'monthly'}
              <span class="muted">Monthly</span>
            {:else}
              <span class="muted">—</span>
            {/if}
          {:else if column.key === 'runningDue'}
            {#if record.runningTotalDuePaise > 0 || record.present}
              <strong class="money-cell" class:due-text={record.runningTotalDuePaise > 0}>{formatPaise(record.runningTotalDuePaise)}</strong>
            {:else}
              <span class="muted">—</span>
            {/if}
          {:else if column.key === 'bal'}
            {#if !record.present}
              <span class="muted">—</span>
            {:else if record.wagePaise === 0 && record.petrolExpensePaise === 0}
              <span class="muted">—</span>
            {:else if record.wageDuePaise === 0 && record.petrolDuePaise === 0}
              <span class="bal-tick" aria-label="Paid">✓</span>
            {:else}
              <span class="status-text unpaid">{statusLabel(record.wageStatus)}</span>
            {/if}
          {:else}
            {#if record.present}
              <div class="attendance-row-actions">
                <Button variant="outline" onclick={() => ondetails(record.recordId)} aria-label={`View ${personLabel(employee)} on ${formatDate(record.date)}`}>View</Button>
                <Button variant="ghost" onclick={() => onedit(record.recordId)} aria-label={`Edit ${personLabel(employee)} on ${formatDate(record.date)}`}>Edit</Button>
              </div>
            {:else}
              <span class="muted">—</span>
            {/if}
          {/if}
        {/snippet}
      </ResponsiveTable>
    </div>

    {#if tripPayEvents.length}
      <div class="trip-pay-section">
        <div class="trip-pay-heading">
          <h3>Salary &amp; trip pay payments</h3>
          <span>Trip earned {formatPaise(summary.tripPayEarnedPaise)} · Paid {formatPaise(summary.salaryPaidPaise + summary.manualSalaryPaidPaise)} · Trip owed {formatPaise(summary.tripPayDuePaise)}</span>
        </div>
        <ResponsiveTable
          alwaysTable
          rows={tripPayEvents}
          columns={tripPayColumns}
          caption={`Trip earnings and salary payments for ${personLabel(employee)}`}
          emptyTitle="No trip pay entries"
          emptyDescription="Trip pay and salary payments in this period appear here."
        >
          {#snippet cellContent(entry, column)}
            {#if column.key === 'date'}
              <span class="work-date">{formatDate(entry.date)}</span>
            {:else if column.key === 'ref'}
              <span class="task-text">{entry.ref}</span>
            {:else if column.key === 'label'}
              <span class="task-text">{entry.label}</span>
              {#if entry.kind === 'paid'}<span class="status-text">{modeName(entry.paymentModeId)}{#if entry.notes} · {entry.notes}{/if}</span>{:else if entry.notes}<span class="status-text">{entry.notes}</span>{/if}
            {:else if entry.amountPaise === null}
              <span class="muted">Not set</span>
            {:else}
              <strong class={['money-cell', { 'paid-text': entry.kind === 'paid', 'due-text': entry.kind === 'earned' }]}>
                {entry.kind === 'paid' ? '−' : '+'}{formatPaise(entry.amountPaise)}
              </strong>
            {/if}
          {/snippet}
        </ResponsiveTable>
      </div>
    {/if}

    <div class="employee-print-system-note">
      <div>
        <strong>Computer-generated report</strong>
        <p>Generated electronically by Admin. No handwritten signature required.</p>
      </div>
      <div class="employee-print-date">
        <span>Generated on</span>
        <strong>{formatDate(printDate)}</strong>
      </div>
    </div>

    <div class="employee-report-footer">
      <span role="status">{summary.daysPresent} present · {summary.daysLeave} leave · {employee.code}</span>
      <span>Koodu · Dates DD/MM/YYYY</span>
    </div>
  {:else if !employee}
    <EmptyState title={demo.employees.length ? 'Choose an employee' : 'Add your first employee'} description="Select an employee to see their attendance, leave and wage report." />
    {#if !demo.employees.length}<a class="add-employee-link" href={resolve('/admin?section=employees')}>Add an employee in Farm setup</a>{/if}
  {/if}
</section>

<EmployeeSalaryModal bind:this={salaryModal} {onnotify} />

<style>
  .employee-report-panel-heading { flex-wrap: wrap; }
  .employee-report-heading-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 12px; }
  .profile-link { display: inline-flex; align-items: center; min-height: 44px; color: var(--forest); font-size: var(--phone-label, 12px); text-decoration: underline; }
  .employee-report-controls { display: grid; grid-template-columns: minmax(0, 1.5fr) minmax(0, 1fr); gap: 16px; padding: 20px 24px; border-bottom: 1px solid var(--border); }
  .include-petrol-row { grid-column: 1 / -1; }
  .employee-report-header { padding: 22px 24px 18px; }
  .employee-print-brand, .employee-print-label, .employee-print-generated, .employee-print-log-heading, .employee-print-system-note { display: none; }
  .employee-identity h3 { font-size: 17px; overflow-wrap: anywhere; }
  .employee-identity p, .report-period { color: var(--muted); font-size: var(--phone-label, 12px); margin-top: 5px; }
  .report-period { margin-top: 12px; }
  .employee-work-summary { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 14px; margin: 0 24px 24px; padding: 14px 0; border-block: 1px solid var(--border); }
  .trip-pay-section { margin-top: 20px; border-top: 1px solid var(--border); }
  .trip-pay-heading { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: 8px; padding: 16px 24px 12px; }
  .trip-pay-heading h3 { font-size: 14px; }
  .trip-pay-heading span { font-size: var(--phone-caption, 11px); color: var(--muted); font-variant-numeric: tabular-nums; }
  .paid-text { color: var(--success); }
  .employee-work-summary > div { min-width: 0; }
  .employee-work-summary span { display: block; font-size: var(--phone-caption, 11px); color: var(--muted); }
  .employee-work-summary strong { display: block; font-size: 19px; font-weight: 600; font-variant-numeric: tabular-nums; margin-top: 4px; overflow-wrap: anywhere; }
  .employee-work-summary small { display: block; margin-top: 3px; font-size: 10px; color: var(--muted); }
  .payable-card strong { color: var(--forest); }
  .work-date { font-variant-numeric: tabular-nums; white-space: nowrap; font-weight: 500; }
  .task-text { display: block; font-weight: 500; }
  .duty-badge { margin-top: 4px; }
  .leave-label { color: var(--danger); font-weight: 500; }
  .bal-tick { display: inline-block; color: var(--success); font-weight: 700; font-size: 16px; line-height: 1; }
  .report-work-list { margin: 0; padding-left: 16px; display: grid; gap: 3px; font-size: var(--phone-caption, 12px); }
  .money-cell { display: block; font-variant-numeric: tabular-nums; font-weight: 500; }
  .due-text { color: var(--warning); }
  .status-text { display: block; font-size: 10px; margin-top: 3px; color: var(--muted); }
  .status-text.unpaid { color: var(--warning); }
  .full-work-notes { white-space: pre-wrap; overflow-wrap: anywhere; line-height: 1.65; }
  .employee-report-footer { display: none; flex-wrap: wrap; justify-content: space-between; gap: 10px; border-top: 1px solid var(--border); padding: 16px 24px; font-size: var(--phone-caption, 10px); color: var(--muted); }
  .add-employee-link { display: inline-flex; align-items: center; min-height: 44px; color: var(--forest); text-decoration: underline; margin: 0 24px 20px; font-size: var(--phone-label, 12px); }
  @media (max-width: 900px) { .employee-work-summary { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
  @media (max-width: 600px) {
    .employee-report-controls { grid-template-columns: 1fr; padding: 18px; }
    .employee-report-heading-actions { width: 100%; }
    .employee-report-heading-actions > :global(button) { width: 100%; }
    .employee-report-header { padding: 20px 18px 16px; }
    .employee-work-summary { margin: 0 18px 18px; gap: 10px; }
    .employee-report-footer { padding: 16px 18px; }
  }
</style>
