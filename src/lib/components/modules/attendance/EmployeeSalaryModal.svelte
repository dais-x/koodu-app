<script>
  import { resolve } from '$app/paths';
  import { tick } from 'svelte';
  import Modal from '$lib/components/ui/Modal.svelte';
  import Input from '$lib/components/ui/Input.svelte';
  import Select from '$lib/components/ui/Select.svelte';
  import Textarea from '$lib/components/ui/Textarea.svelte';
  import Button from '$lib/components/ui/Button.svelte';
  import Icon from '$lib/components/ui/Icon.svelte';
  import { getFarmDemo } from '$lib/stores/context.js';
  import { localDateKey } from '$lib/utils/attendance.js';
  import { driverPaySummary } from '$lib/utils/fleet.js';
  import { employeeWageType, personLabel } from '$lib/utils/people.js';
  import { toHundredths } from '$lib/utils/sales.js';
  import { formatDate, formatPaise } from '$lib/utils/format.js';

  let { onnotify = () => {}, onsaved = () => {} } = $props();
  const demo = getFarmDemo();
  const uid = $props.id();

  let open = $state(false);
  let employeeId = $state('');
  let date = $state('');
  let amount = $state(undefined);
  let paymentModeId = $state('');
  let notes = $state('');
  let errors = $state({});
  let settling = $state(false);

  let employee = $derived(demo.employees.find(e => e.id === employeeId));
  let isMonthly = $derived(employeeWageType(employee) === 'monthly');
  let modes = $derived(demo.masters.payments.filter(m => m.active).map(m => ({ value: m.id, label: m.name })));

  let dues = $derived.by(() => {
    if (!employeeId || !date) {
      return { attendanceRows: [], wageDuePaise: 0, petrolDuePaise: 0, tripDuePaise: 0, totalDuePaise: 0 };
    }
    const attendanceRows = demo.attendance
      .filter(r => r.employeeId === employeeId && r.date <= date)
      .slice()
      .sort((a, b) => a.date.localeCompare(b.date));
    let wageDuePaise = 0;
    let petrolDuePaise = 0;
    for (const r of attendanceRows) {
      wageDuePaise += Math.max(0, (r.wagePaise ?? 0) - (r.wagePaidPaise ?? 0));
      if (r.schoolDuty) petrolDuePaise += Math.max(0, (r.petrolExpensePaise ?? 0) - (r.petrolPaidPaise ?? 0));
    }
    const tripsUpToDate = demo.trips.filter(t => t.date <= date);
    const paymentsUpToDate = demo.driverSalaryPayments.filter(p => p.date <= date);
    const tripDuePaise = Math.max(0, driverPaySummary(employeeId, tripsUpToDate, paymentsUpToDate).duePaise);
    return {
      attendanceRows,
      wageDuePaise,
      petrolDuePaise,
      tripDuePaise,
      totalDuePaise: wageDuePaise + petrolDuePaise + tripDuePaise
    };
  });

  let defaultNote = $derived(`All dues till ${date ? formatDate(date) : 'today'} closed`);

  export function show(id, defaultDate = localDateKey()) {
    const person = demo.employees.find(e => e.id === id);
    if (!person) { onnotify('This employee is no longer available.', 'error'); return; }
    employeeId = id;
    date = defaultDate;
    paymentModeId = modes.length === 1 ? modes[0].value : '';
    notes = '';
    errors = {};
    settling = false;
    // Pre-fill full accumulated due after reactive derivation on next tick
    open = true;
    void tick().then(() => {
      const prefill = dues.totalDuePaise > 0
        ? dues.totalDuePaise / 100
        : (employeeWageType(person) === 'monthly' && person.defaultWagePaise > 0 ? person.defaultWagePaise / 100 : undefined);
      amount = prefill;
    });
  }

  function useFullDue() {
    if (dues.totalDuePaise > 0) amount = dues.totalDuePaise / 100;
  }

  async function save(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const nextErrors = {};
    const paise = toHundredths(amount);
    if (!date) nextErrors.date = 'Choose a payment date.';
    if (!paise) nextErrors.amount = 'Enter an amount above zero.';
    if (!paymentModeId) nextErrors.paymentModeId = 'Choose Cash or GPay.';
    if ((notes ?? '').length > 250) nextErrors.notes = 'Keep the note within 250 characters.';
    if (Object.keys(nextErrors).length) {
      errors = nextErrors;
      await tick();
      form.querySelector('[aria-invalid="true"], [role="alert"]')?.focus();
      return;
    }

    settling = true;
    errors = {};
    const summaryNote = notes.trim() || defaultNote;
    let remaining = paise;
    let wageSettled = 0;
    let petrolSettled = 0;
    let tripSettled = 0;

    try {
      // 1. Settle oldest-first unpaid daily wages & school duty petrol on attendance records
      for (const r of dues.attendanceRows) {
        if (remaining <= 0) break;
        const wageDue = Math.max(0, (r.wagePaise ?? 0) - (r.wagePaidPaise ?? 0));
        const petrolDue = r.schoolDuty ? Math.max(0, (r.petrolExpensePaise ?? 0) - (r.petrolPaidPaise ?? 0)) : 0;
        if (wageDue === 0 && petrolDue === 0) continue;

        const payWage = Math.min(remaining, wageDue);
        remaining -= payWage;
        const payPetrol = Math.min(remaining, petrolDue);
        remaining -= payPetrol;

        if (payWage > 0 || payPetrol > 0) {
          const res = await demo.saveAttendance({
            id: r.id,
            taskId: r.taskId,
            workItems: r.workItems,
            notes: r.notes,
            wage: (r.wagePaise ?? 0) / 100,
            wagePaid: ((r.wagePaidPaise ?? 0) + payWage) / 100,
            schoolDuty: Boolean(r.schoolDuty),
            petrolExpense: (r.petrolExpensePaise ?? 0) / 100,
            petrolPaid: ((r.petrolPaidPaise ?? 0) + payPetrol) / 100
          });
          if (!res.ok) {
            errors = { record: res.errors?.record || res.error || 'Could not settle attendance dues.' };
            return;
          }
          wageSettled += payWage;
          petrolSettled += payPetrol;
        }
      }

      // 2. Settle unpaid trip crew pay (Driver / Loader 1 / Loader 2)
      if (remaining > 0 && dues.tripDuePaise > 0) {
        const payTrip = Math.min(remaining, dues.tripDuePaise);
        const res = await demo.recordDriverSalary({
          driverId: employeeId,
          date,
          amount: payTrip / 100,
          paymentModeId,
          notes: summaryNote
        });
        if (!res.ok) {
          errors = { record: res.errors?.record || res.errors?.amount || res.error || 'Could not record trip salary payment.' };
          return;
        }
        tripSettled = payTrip;
        remaining -= payTrip;
      }

      // 3. Record cash-out expense line for daily wage/petrol/monthly EH salary so Daily book & Employee Report match 100%
      const cashLedgerPaise = wageSettled + petrolSettled + remaining;
      if (cashLedgerPaise > 0) {
        const parts = [];
        if (wageSettled > 0) parts.push(`wages ${formatPaise(wageSettled)}`);
        if (petrolSettled > 0) parts.push(`petrol ${formatPaise(petrolSettled)}`);
        if (remaining > 0) parts.push(isMonthly ? `monthly salary ${formatPaise(remaining)}` : `salary ${formatPaise(remaining)}`);
        const detailNote = `${summaryNote} (${parts.join(', ')})`.slice(0, 250);
        const res = await demo.saveManualTransaction({
          date,
          direction: 'out',
          partyId: employeeId,
          contactId: '',
          categoryId: '',
          paymentModeId,
          amount: cashLedgerPaise / 100,
          notes: detailNote
        });
        if (!res.ok) {
          errors = { record: res.errors?.record || res.errors?.notes || res.error || 'Could not record salary expense.' };
          return;
        }
      }

      open = false;
      onnotify(`${personLabel(employee)}: ${formatPaise(paise)} salary paid${tripSettled > 0 || wageSettled > 0 || petrolSettled > 0 ? ' and dues updated.' : '.'}`);
      await tick();
      onsaved();
    } finally {
      settling = false;
    }
  }
</script>

<Modal busy={settling || Boolean(demo.saving)} bind:open title="Pay salary & close dues" description={employee ? `${personLabel(employee)} · ${employee.code}` : 'Log salary payment'}>
  <form id={`${uid}-form`} class="salary-form" onsubmit={save} novalidate>
    <Input label="Settle dues & payment date" type="date" lang="en-GB" bind:value={date} required error={errors.date} />

    <div class="due-box" aria-live="polite">
      <div><span>Unpaid daily wages</span><strong>{formatPaise(dues.wageDuePaise)}</strong></div>
      <div><span>Unpaid petrol (school duty)</span><strong>{formatPaise(dues.petrolDuePaise)}</strong></div>
      <div><span>Unpaid trip pay (Driver / Loader)</span><strong>{formatPaise(dues.tripDuePaise)}</strong></div>
      <div class="due-total"><span>Total accumulated due</span><strong>{formatPaise(dues.totalDuePaise)}</strong></div>
    </div>

    <div>
      <Input label="Amount paid (₹)" type="number" inputmode="decimal" min="0.01" step="0.01" bind:value={amount} required placeholder="Enter salary paid" error={errors.amount} />
      {#if dues.totalDuePaise > 0}
        <button type="button" class="link-btn" onclick={useFullDue}>Use full due ({formatPaise(dues.totalDuePaise)})</button>
      {/if}
    </div>

    <Select label="Payment mode" bind:value={paymentModeId} options={modes} placeholder="Choose Cash or GPay" required error={errors.paymentModeId} />
    {#if !modes.length}<p class="err" role="alert">No active payment mode. <a href={resolve('/admin?section=payments')}>Configure one in Setup.</a></p>{/if}

    <Textarea label="Report line / note (optional)" bind:value={notes} maxlength={200} placeholder={defaultNote} error={errors.notes} />
    <p class="hint">Closes unpaid wages, petrol, and trip pay oldest-first and logs the salary expense in Daily book and the Employee report.</p>
    {#if errors.record}<p class="err" role="alert" tabindex="-1">{errors.record}</p>{/if}
  </form>
  {#snippet footer()}
    <Button disabled={settling || Boolean(demo.saving)} variant="outline" onclick={() => open = false}>Cancel</Button>
    <Button loading={settling || Boolean(demo.saving)} disabled={demo.canWrite === false || !modes.length} type="submit" form={`${uid}-form`}>
      <Icon name="Check" size={15} />Record salary payment
    </Button>
  {/snippet}
</Modal>

<style>
  .salary-form { display: grid; gap: 14px; }
  .due-box { display: grid; gap: 6px; padding: 14px; border: 1px solid var(--border); border-radius: 8px; background: var(--muted-surface); font-size: var(--phone-label, 12px); }
  .due-box > div { display: flex; justify-content: space-between; align-items: center; gap: 12px; }
  .due-box span { color: var(--muted); }
  .due-box strong { font-variant-numeric: tabular-nums; }
  .due-total { padding-top: 8px; margin-top: 2px; border-top: 1px solid var(--border); }
  .due-total span { color: var(--text); font-weight: 600; }
  .due-total strong { color: var(--forest); font-size: 16px; }
  .link-btn { border: 0; background: transparent; padding: 6px 0; color: var(--forest); font-size: var(--phone-label, 12px); text-decoration: underline; cursor: pointer; }
  .hint { font-size: var(--phone-caption, 11px); color: var(--muted); line-height: 1.5; }
  .err { font-size: var(--phone-label, 12px); color: var(--danger); }
</style>
