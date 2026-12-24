<script>
  import { resolve } from '$app/paths';
  import { onMount, tick } from 'svelte';
  import '$lib/styles/report.css';
  import Icon from '$lib/components/ui/Icon.svelte';
  import Button from '$lib/components/ui/Button.svelte';
  import Input from '$lib/components/ui/Input.svelte';
  import Select from '$lib/components/ui/Select.svelte';
  import Textarea from '$lib/components/ui/Textarea.svelte';
  import Checkbox from '$lib/components/ui/Checkbox.svelte';
  import Badge from '$lib/components/ui/Badge.svelte';
  import StatusBadge from '$lib/components/ui/StatusBadge.svelte';
  import EmptyState from '$lib/components/ui/EmptyState.svelte';
  import SegmentedControl from '$lib/components/ui/SegmentedControl.svelte';
  import ResponsiveTable from '$lib/components/ui/ResponsiveTable.svelte';
  import TableReportModal from '$lib/components/ui/TableReportModal.svelte';
  import Modal from '$lib/components/ui/Modal.svelte';
  import TripDetails from '$lib/components/modules/fleet/TripDetails.svelte';
  import TripEditor from '$lib/components/modules/fleet/TripEditor.svelte';
  import ManualTransactionEditor from '$lib/components/modules/report/ManualTransactionEditor.svelte';
  import AdvanceEditor from '$lib/components/modules/report/AdvanceEditor.svelte';
  import EmployeeSalaryModal from '$lib/components/modules/attendance/EmployeeSalaryModal.svelte';
  import { getFarmDemo } from '$lib/stores/context.js';
  import { localDateKey } from '$lib/utils/attendance.js';
  import { employeeAttendanceRows, employeeWorkSummary } from '$lib/utils/attendance-report.js';
  import { driverPaySummary, employeeTrips } from '$lib/utils/fleet.js';
  import { formatDate, formatPaise } from '$lib/utils/format.js';
  import { employeeCategoryLabel, employeeTransactions, employeeWageType, isEHEmployee, maskAadhar, personLabel, personTagOptions, transactionSummary } from '$lib/utils/people.js';
  let { employeeId, onback = () => {}, onopenperson = () => {}, onnotify = () => {} } = $props();
  const demo = getFarmDemo();
  const uid = $props.id();
  const txColumns = [
    { key: 'date', label: 'Date' },
    { key: 'details', label: 'Transaction' },
    { key: 'mode', label: 'Mode / type' },
    { key: 'amount', label: 'Amount', align: 'right' }
  ];
  let tab = $state('trips');
  let roleFilter = $state('all');
  let today = $state('');
  let reportOpen = $state(false);
  let editOpen = $state(false);
  let editName = $state('');
  let editTags = $state('E');
  let editDetails = $state('');
  let editDefaultWage = $state('');
  let editAadhar = $state('');
  let editActive = $state(true);
  let editErrors = $state({});
  let tripEditor = $state(); let tripDetails = $state();
  let transactionEditor = $state(); let advanceEditor = $state(); let salaryModal = $state();
  let employee = $derived(demo.employees.find(item => item.id === employeeId));
  let isFinance = $derived(false);
  let netLabel = $derived(txSummary.netPaise > 0 ? 'Receivable' : txSummary.netPaise < 0 ? 'Payable (owed)' : 'Settled');
  let trips = $derived(employee ? employeeTrips(employeeId, { trips: demo.trips, expenses: demo.tripExpenses, vehicles: demo.masters.vehicles, employees: demo.employees }) : []);
  let tripsByRole = $derived({
    driver: trips.filter(trip => trip.role === 'driver').length,
    'co-driver': trips.filter(trip => trip.role === 'co-driver').length,
    loader: trips.filter(trip => trip.role === 'loader').length
  });
  let roleOptions = $derived([
    { value: 'all', label: 'All trips', meta: trips.length },
    { value: 'driver', label: 'Driver', meta: tripsByRole.driver },
    { value: 'co-driver', label: 'Loader 1', meta: tripsByRole['co-driver'] },
    { value: 'loader', label: 'Loader 2', meta: tripsByRole.loader }
  ]);
  let filteredTrips = $derived(roleFilter === 'all' ? trips : trips.filter(trip => trip.role === roleFilter));
  let lastTrip = $derived(trips[0] ?? null);
  let attendanceRows = $derived(today && employee ? employeeAttendanceRows({ records: demo.attendance, employees: demo.employees, tasks: demo.masters.tasks, employeeId, from: `${today.slice(0, 7)}-01`, to: today }) : []);
  let attendanceSummary = $derived(employeeWorkSummary(attendanceRows));
  let transactions = $derived(employee ? employeeTransactions(employeeId, demo) : []);
  let txSummary = $derived(transactionSummary(transactions));
  let payments = $derived(demo.driverSalaryPayments.filter(payment => payment.driverId === employeeId).sort((a, b) => b.date.localeCompare(a.date)));
  let paySummary = $derived(driverPaySummary(employeeId, demo.trips, demo.driverSalaryPayments));
  let hasPay = $derived(trips.length > 0 || payments.length > 0);
  let tabOptions = $derived([
    { value: 'trips', label: 'Trips', meta: trips.length },
    { value: 'transactions', label: 'Transactions', meta: transactions.length },
    { value: 'attendance', label: 'Attendance', meta: attendanceRows.length },
    ...(hasPay ? [{ value: 'pay', label: 'Trip pay' }] : [])
  ]);
  let modeName = id => demo.masters.payments.find(mode => mode.id === id)?.name ?? 'Unknown mode';
  let isEditEH = $derived(String(editTags ?? '').toUpperCase().includes('EH'));
  let isEditFinance = $derived(false);
  let editTagOptions = $derived(personTagOptions(employee?.tags ?? editTags));

  let reportConfig = $derived.by(() => {
    if (!reportOpen) return { title: 'Report', subtitle: '', filters: '', summary: [], columns: [], rows: [] };
    const label = employee ? personLabel(employee) : 'Employee';
    if (isFinance || tab === 'transactions') {
      return {
        title: `${label} · Transaction history`,
        subtitle: `${employee?.code ?? ''} · ${isFinance ? 'Finance contact ledger' : 'All recorded payments, advances and wages'}`,
        filters: 'All transactions',
        summary: [
          { label: 'Paid out', value: formatPaise(txSummary.paidPaise) },
          { label: 'Received', value: formatPaise(txSummary.receivedPaise) },
          { label: 'Net balance', value: formatPaise(Math.abs(txSummary.netPaise)), detail: netLabel },
          { label: 'Entries', value: String(txSummary.count) }
        ],
        columns: [
          { key: 'date', label: 'Date' },
          { key: 'type', label: 'Type' },
          { key: 'title', label: 'Description' },
          { key: 'mode', label: 'Mode' },
          { key: 'amount', label: 'Amount', align: 'right' }
        ],
        rows: transactions.map(t => ({
          id: t.id,
          date: formatDate(t.date),
          type: t.typeLabel,
          title: t.title,
          mode: t.modeName,
          amount: `${t.direction === 'in' ? '+' : '−'}${formatPaise(t.amountPaise)}`
        }))
      };
    }
    if (tab === 'attendance') {
      return {
        title: `${label} · Attendance this month`,
        subtitle: `${employee?.code ?? ''} · Check-ins and work notes`,
        filters: `Month: ${today.slice(0, 7)}`,
        summary: [
          { label: 'Days present', value: String(attendanceSummary.daysPresent) },
          { label: 'Days with notes', value: String(attendanceSummary.daysWithNotes) },
          { label: 'Task types', value: String(attendanceSummary.taskTypes) }
        ],
        columns: [
          { key: 'date', label: 'Date' },
          { key: 'task', label: 'Task' },
          { key: 'notes', label: 'Work notes' }
        ],
        rows: attendanceRows.map(r => ({
          id: r.id,
          date: formatDate(r.date),
          task: r.taskName,
          notes: r.notes || '—'
        }))
      };
    }
    if (tab === 'pay') {
      return {
        title: `${label} · Driver pay`,
        subtitle: `${employee?.code ?? ''} · Agreed trip pay and salary payments`,
        filters: 'All recorded salary payments',
        summary: [
          { label: 'Agreed pay', value: formatPaise(paySummary.agreedPaise) },
          { label: 'Salary paid', value: formatPaise(paySummary.paidPaise) },
          { label: 'Known payable', value: formatPaise(paySummary.duePaise) }
        ],
        columns: [
          { key: 'date', label: 'Date' },
          { key: 'mode', label: 'Mode' },
          { key: 'notes', label: 'Notes' },
          { key: 'amount', label: 'Amount', align: 'right' }
        ],
        rows: payments.map(p => ({
          id: p.id,
          date: formatDate(p.date),
          mode: modeName(p.paymentModeId),
          notes: p.notes || '—',
          amount: formatPaise(p.amountPaise)
        }))
      };
    }
    return {
      title: `${label} · Trip duty history`,
      subtitle: `${employee?.code ?? ''} · All trips as driver, co-driver or loader`,
      filters: `Role: ${roleFilter}`,
      summary: [
        { label: 'Trips', value: String(filteredTrips.length) },
        { label: 'Trip expenses', value: formatPaise(filteredTrips.reduce((s, t) => s + t.expensePaise, 0)) }
      ],
      columns: [
        { key: 'date', label: 'Date' },
        { key: 'code', label: 'Trip' },
        { key: 'role', label: 'Role' },
        { key: 'destination', label: 'Location' },
        { key: 'vehicle', label: 'Vehicle' },
        { key: 'expenses', label: 'Expenses', align: 'right' }
      ],
      rows: filteredTrips.map(t => ({
        id: t.id,
        date: formatDate(t.date),
        code: t.code,
        role: t.roleLabel,
        destination: t.destination,
        vehicle: t.vehicle?.registration ?? '—',
        expenses: formatPaise(t.expensePaise)
      }))
    };
  });

  onMount(() => {
    const now = localDateKey();
    today = now;
    demo.initializeReport(now);
  });

  function startEdit() {
    if (!employee) return;
    editName = employee.name;
    editTags = employee.tags ?? 'E';
    editDetails = employee.details ?? '';
    editDefaultWage = employee.defaultWagePaise ? String(employee.defaultWagePaise / 100) : '';
    editAadhar = employee.aadharNumber ?? '';
    editActive = employee.active !== false;
    editErrors = {};
    editOpen = true;
  }
  async function saveEdit(event) {
    event.preventDefault(); const form = event.currentTarget;
    const result = await demo.saveEmployee({
      id: employeeId,
      name: editName,
      tags: editTags,
      details: editDetails,
      defaultWage: isEditFinance ? 0 : (editDefaultWage === '' ? 0 : editDefaultWage),
      aadharNumber: isEditEH ? editAadhar : (employee?.aadharNumber ?? ''),
      active: editActive
    });
    if (!result.ok) { editErrors = result.errors; await tick(); form.querySelector('[aria-invalid="true"], [role="alert"]')?.focus(); return; }
    editOpen = false;
    onnotify(`${personLabel(result.record)} updated.`);
  }
  function logTrip() { if (employee?.active) tripEditor.show('', { driverId: employeeId }); }
  function recordTx() { transactionEditor.show('', { partyId: employeeId }); }
  function recordAdv() { advanceEditor.show('', localDateKey(), { partyId: employeeId }); }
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
    <span aria-hidden="true">/</span><span>{isFinance ? 'Finance people' : 'People'}</span><span aria-hidden="true">/</span><span aria-current="page">{personLabel(employee)}</span>
  </nav>

  <section class="panel profile-panel" aria-labelledby={`${uid}-heading`}>
    <header class="profile-header">
      <div class="profile-identity">
        <div class="profile-title-line"><h2 id={`${uid}-heading`}>{personLabel(employee)}</h2><StatusBadge active={employee.active} /></div>
        <p class="profile-code">
          {employee.code} · {employeeCategoryLabel(employee)}
          {#if !isFinance && employee.defaultWagePaise} · {formatPaise(employee.defaultWagePaise)}{employeeWageType(employee) === 'monthly' ? '/mo' : '/day'}{/if}
          {#if isEHEmployee(employee) && employee.aadharNumber} · Aadhar {maskAadhar(employee.aadharNumber)}{/if}
          {#if employee.details} · {employee.details}{/if}
        </p>
      </div>
      <div class="profile-actions">
        <Button variant="outline" onclick={() => reportOpen = true}><Icon name="Printer" size={15} />Print report</Button>
        <Button variant="outline" disabled={demo.canManage === false} onclick={startEdit}><Icon name="Pencil" size={15} />{isFinance ? 'Edit contact' : 'Edit person'}</Button>
        {#if isFinance}
          <Button variant="outline" onclick={recordAdv} disabled={demo.canWrite === false || !employee.active}><Icon name="Plus" size={15} />Record advance</Button>
          <Button mobileAction="Record transaction" onclick={recordTx} disabled={demo.canWrite === false || !employee.active}><Icon name="Plus" size={15} />Record transaction</Button>
        {:else}
          <Button variant="default" onclick={() => salaryModal.show(employee.id)} disabled={demo.canWrite === false}><Icon name="Wallet" size={15} />Pay salary</Button>
          <Button mobileAction="Log trip" onclick={logTrip} disabled={demo.canWrite === false || !employee.active}><Icon name="Plus" size={15} />Log trip</Button>
        {/if}
      </div>
    </header>
    {#if !employee.active}<p class="profile-note">{isFinance ? 'This finance contact is inactive. Historical transactions stay visible.' : 'This person is inactive. Historical trips, transactions and attendance stay visible; reactivate them to assign new trip work.'}</p>{/if}

    {#if isFinance}
      <div class="profile-stats" aria-label={`Finance summary for ${personLabel(employee)}`}>
        <div><span>Total paid out</span><strong>{formatPaise(txSummary.paidPaise)}</strong><small>Payments, advances given &amp; vendor bills</small></div>
        <div><span>Total received</span><strong>{formatPaise(txSummary.receivedPaise)}</strong><small>Advances received &amp; sale receipts</small></div>
        <div><span>Net balance</span><strong class={txSummary.netPaise > 0 ? 'tx-in' : txSummary.netPaise < 0 ? 'tx-out-warn' : ''}>{formatPaise(Math.abs(txSummary.netPaise))}</strong><small>{netLabel}</small></div>
        <div><span>Entries</span><strong>{txSummary.count}</strong><small>All recorded logs</small></div>
      </div>

      <section class="profile-section" aria-labelledby={`${uid}-tx-heading`}>
        <div class="profile-section-heading">
          <div><h2 id={`${uid}-tx-heading`}>Transaction history</h2><p>Every payment, advance, receipt and manual log with {personLabel(employee)}.</p></div>
          <a class="profile-link" href={resolve('/expenses')}>Open Money &amp; advances</a>
        </div>
        <ResponsiveTable
          rows={transactions}
          columns={txColumns}
          caption={`Transaction history for ${personLabel(employee)}`}
          emptyTitle="No transactions yet"
          emptyDescription="Use Record transaction or Record advance above to log money paid to or received from this contact."
        >
          {#snippet cellContent(tx, column)}
            {#if column.key === 'date'}<span class="trip-date">{formatDate(tx.date)}</span>
            {:else if column.key === 'details'}<strong class="tx-title">{tx.title}</strong><span class="tx-sub">{tx.subtitle}</span>
            {:else if column.key === 'mode'}<span class="tx-type">{tx.typeLabel}</span><span class="tx-sub">{tx.modeName}</span>
            {:else}<strong class={['profile-money', { 'tx-in': tx.direction === 'in', 'tx-out': tx.direction === 'out' }]}>{tx.direction === 'in' ? '+' : '−'}{formatPaise(tx.amountPaise)}</strong><span class="tx-sub">{tx.status}</span>{/if}
          {/snippet}
        </ResponsiveTable>
      </section>
    {:else}
    <div class="profile-stats" aria-label={`Summary for ${personLabel(employee)}`}>
      <div><span>Trips</span><strong>{trips.length}</strong><small>{tripsByRole.driver} driver · {tripsByRole['co-driver']} loader 1 · {tripsByRole.loader} loader 2</small></div>
      <div><span>Transactions</span><strong>{transactions.length}</strong><small>Paid {formatPaise(txSummary.paidPaise)} · Recd {formatPaise(txSummary.receivedPaise)}</small></div>
      <div><span>Last trip</span><strong>{lastTrip ? formatDate(lastTrip.date) : '—'}</strong><small>{lastTrip?.destination ?? 'No trips yet'}</small></div>
      <div><span>Attendance this month</span><strong>{attendanceSummary.daysPresent}</strong><small>{attendanceSummary.daysPresent === 1 ? 'day' : 'days'} present · {attendanceSummary.daysWithNotes} with work notes</small></div>
    </div>

    <div class="profile-tabs"><SegmentedControl bind:value={tab} options={tabOptions} label={`${personLabel(employee)} sections`} mobileColumns={2} /></div>

    {#if tab === 'trips'}
      <section class="profile-section" aria-labelledby={`${uid}-trips-heading`}>
        <div class="profile-section-heading">
          <div><h2 id={`${uid}-trips-heading`}>Trip history</h2><p>Every logged trip where {employee.name.split(' ')[0]} is driver, loader 1 or loader 2 across any vehicle.</p></div>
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
    {:else if tab === 'transactions'}
      <section class="profile-section" aria-labelledby={`${uid}-tx-heading`}>
        <div class="profile-section-heading">
          <div><h2 id={`${uid}-tx-heading`}>Transaction history</h2><p>Simple ledger of every payment, advance, wage and petrol reimbursement for {personLabel(employee)}.</p></div>
          <a class="profile-link" href={resolve('/expenses')}>Open Money &amp; advances</a>
        </div>
        <div class="profile-attendance-summary" aria-label="Transaction totals">
          <div><span>Total paid out</span><strong>{formatPaise(txSummary.paidPaise)}</strong></div>
          <div><span>Total received</span><strong>{formatPaise(txSummary.receivedPaise)}</strong></div>
          <div><span>Entries</span><strong>{txSummary.count}</strong></div>
        </div>
        <ResponsiveTable
          rows={transactions}
          columns={txColumns}
          caption={`Transaction history for ${personLabel(employee)}`}
          emptyTitle="No transactions yet"
          emptyDescription="Payments, advances, driver salaries, daily wages and petrol reimbursements linked to this person will appear here."
        >
          {#snippet cellContent(tx, column)}
            {#if column.key === 'date'}<span class="trip-date">{formatDate(tx.date)}</span>
            {:else if column.key === 'details'}<strong class="tx-title">{tx.title}</strong><span class="tx-sub">{tx.subtitle}</span>
            {:else if column.key === 'mode'}<span class="tx-type">{tx.typeLabel}</span><span class="tx-sub">{tx.modeName}</span>
            {:else}<strong class={['profile-money', { 'tx-in': tx.direction === 'in', 'tx-out': tx.direction === 'out' }]}>{tx.direction === 'in' ? '+' : '−'}{formatPaise(tx.amountPaise)}</strong><span class="tx-sub">{tx.status}</span>{/if}
          {/snippet}
        </ResponsiveTable>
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
          <div><h2 id={`${uid}-pay-heading`}>Trip pay</h2><p>Earnings across Driver, Loader 1 and Loader 2 trips, and recorded salary payments.</p></div>
          <a class="profile-link" href={resolve('/fleet')}>Manage crew pay in Trips</a>
        </div>
        <div class="profile-attendance-summary" aria-label="Trip pay summary">
          <div><span>Total earned</span><strong>{formatPaise(paySummary.agreedPaise)}</strong></div>
          <div><span>Salary paid</span><strong>{formatPaise(paySummary.paidPaise)}</strong></div>
          <div><span>Balance owed</span><strong>{formatPaise(paySummary.duePaise)}</strong></div>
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
    {/if}
  </section>

  <Modal busy={Boolean(demo.saving)} bind:open={editOpen} title="Edit person" description={employee.code}>
    <form id={`${uid}-edit-form`} class="admin-form" onsubmit={saveEdit} novalidate>
      <Input label="Name" bind:value={editName} required maxlength={80} placeholder="Enter the person’s name" error={editErrors.name} autocomplete="off" />
      <Select label="Tag prefix" bind:value={editTags} options={editTagOptions} required error={editErrors.tags} />
      {#if !isEditFinance}
        <Input label={isEditEH ? 'Monthly wage (₹, optional)' : 'Default daily wage (₹, optional)'} type="number" inputmode="decimal" min="0" step="0.01" bind:value={editDefaultWage} error={editErrors.defaultWage} />
      {/if}
      {#if isEditEH}
        <Input label="Aadhar number (optional, 12 digits)" bind:value={editAadhar} maxlength={14} inputmode="numeric" placeholder="XXXX XXXX XXXX" error={editErrors.aadharNumber} />
      {/if}
      <Textarea label="Details (optional)" bind:value={editDetails} maxlength={500} placeholder="Tag meanings or additional notes" error={editErrors.details} />
      <Checkbox label="Active" bind:checked={editActive} />
      <p class="admin-form-note">Attendances, trips, transactions and salary payments stay linked to this person.</p>
      {#if editErrors.record}<p class="profile-error" role="alert" tabindex="-1">{editErrors.record}</p>{/if}
    </form>
    {#snippet footer()}<Button disabled={Boolean(demo.saving)} variant="outline" onclick={() => editOpen = false}>Cancel</Button><Button loading={Boolean(demo.saving)} disabled={demo.canManage === false} type="submit" form={`${uid}-edit-form`}><Icon name="Check" size={15} />Save changes</Button>{/snippet}
  </Modal>
  <TableReportModal bind:open={reportOpen} {...reportConfig} />
  <ManualTransactionEditor bind:this={transactionEditor} {onnotify} />
  <AdvanceEditor bind:this={advanceEditor} {onnotify} />
  <EmployeeSalaryModal bind:this={salaryModal} {onnotify} />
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
  .tx-title, .tx-type { display: block; font-weight: 500; font-size: var(--phone-label, 12px); }
  .tx-sub { display: block; margin-top: 2px; color: var(--muted); font-size: var(--phone-caption, 11px); }
  .tx-in { color: var(--success); }
  .tx-out { color: var(--text); }
  .tx-out-warn { color: var(--warning); }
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
