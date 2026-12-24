<script>
  import { tick } from 'svelte';
  import Button from '$lib/components/ui/Button.svelte';
  import Badge from '$lib/components/ui/Badge.svelte';
  import Modal from '$lib/components/ui/Modal.svelte';
  import StatusBadge from '$lib/components/ui/StatusBadge.svelte';
  import { getFarmDemo } from '$lib/stores/context.js';
  import { formatDate, formatPaise } from '$lib/utils/format.js';
  import { dayPaymentStatus, normalizeWorkItems } from '$lib/utils/attendance.js';
  import { personLabel } from '$lib/utils/people.js';
  let { onedit = () => {}, onnotify = () => {} } = $props();
  const demo = getFarmDemo();
  let open = $state(false);
  let confirmOpen = $state(false);
  let recordId = $state('');
  let removeError = $state('');
  let record = $derived(demo.attendance.find(item => item.id === recordId));
  let employee = $derived(demo.employees.find(item => item.id === record?.employeeId));
  let task = $derived(demo.masters.tasks.find(item => item.id === record?.taskId));
  let workItems = $derived(record ? normalizeWorkItems(record.workItems, record.notes) : []);
  let wageDue = $derived(record ? Math.max(0, (record.wagePaise ?? 0) - (record.wagePaidPaise ?? 0)) : 0);
  let wageStatus = $derived(record ? dayPaymentStatus(record.wagePaise ?? 0, record.wagePaidPaise ?? 0) : 'none');
  let petrolDue = $derived(record?.schoolDuty ? Math.max(0, (record.petrolExpensePaise ?? 0) - (record.petrolPaidPaise ?? 0)) : 0);
  let petrolStatus = $derived(record?.schoolDuty ? dayPaymentStatus(record.petrolExpensePaise ?? 0, record.petrolPaidPaise ?? 0) : 'none');

  export function show(id) { recordId = id; open = true; }
  export function checkout(id) { recordId = id; removeError = ''; open = false; confirmOpen = true; }

  async function edit() {
    if (!record) return;
    const id = record.id;
    open = false;
    await tick();
    onedit(id);
  }

  async function askRemove() { removeError = ''; open = false; await tick(); confirmOpen = true; }

  async function remove() {
    const name = employee ? personLabel(employee) : 'Employee';
    const removed = await demo.removeAttendance(recordId);
    if (removed?.ok === false) { removeError = removed.error; return; }
    confirmOpen = false;
    onnotify(removed ? `${name}’s check-in removed.` : 'This check-in is no longer available.', removed ? 'success' : 'error');
  }
</script>

<Modal busy={Boolean(demo.saving)} bind:open title="Attendance details" description="Employee, primary task, work items, wages and school duty petrol.">
  {#if record}
    <dl>
      <div><dt>Employee</dt><dd>{employee ? personLabel(employee) : 'Unknown employee'}<span>{employee?.code}</span></dd></div>
      <div><dt>Date</dt><dd>{formatDate(record.date)}</dd></div>
      <div><dt>Primary task</dt><dd>{task?.name ?? 'Unknown task'}{#if task && !task.active}<span>Inactive task type</span>{/if}</dd></div>
      <div><dt>Status</dt><dd><StatusBadge active activeLabel={record.schoolDuty ? 'Checked in · School duty' : 'Checked in'} /></dd></div>
      {#if (record.wagePaise ?? 0) > 0}
        <div>
          <dt>Day’s wage</dt>
          <dd>
            {formatPaise(record.wagePaise)}
            <span>Paid {formatPaise(record.wagePaidPaise ?? 0)}{#if wageDue > 0} · Due {formatPaise(wageDue)}{/if}</span>
            <span class="status-wrap"><Badge tone={wageStatus === 'paid' ? 'success' : 'warning'}>{wageStatus === 'paid' ? 'Paid' : wageStatus === 'partial' ? 'Partial' : 'Unpaid'}</Badge></span>
          </dd>
        </div>
      {/if}
      {#if record.schoolDuty}
        <div>
          <dt>Petrol expense</dt>
          <dd>
            {formatPaise(record.petrolExpensePaise ?? 0)}
            <span>Paid {formatPaise(record.petrolPaidPaise ?? 0)}{#if petrolDue > 0} · Due {formatPaise(petrolDue)}{/if}</span>
            {#if (record.petrolExpensePaise ?? 0) > 0}
              <span class="status-wrap"><Badge tone={petrolStatus === 'paid' ? 'success' : 'warning'}>{petrolStatus === 'paid' ? 'Paid' : petrolStatus === 'partial' ? 'Partial' : 'Unpaid'}</Badge></span>
            {/if}
          </dd>
        </div>
      {/if}
    </dl>
    <section class="notes">
      <h3>Work accomplished</h3>
      {#if workItems.length > 1}
        <ul class="work-list">
          {#each workItems as item, idx (idx)}
            <li>{item}</li>
          {/each}
        </ul>
      {:else}
        <p>{workItems[0] || record.notes || 'No accomplishment notes added yet.'}</p>
      {/if}
    </section>
  {:else}<p class="missing">This check-in is no longer available.</p>{/if}
  {#snippet footer()}{#if record}<Button variant="danger" disabled={demo.canWrite === false} onclick={askRemove}>Undo check-in</Button>{/if}<Button disabled={Boolean(demo.saving)} variant="outline" onclick={() => open = false}>Close</Button>{#if record}<Button onclick={edit}>Edit record</Button>{/if}{/snippet}
</Modal>

<Modal busy={Boolean(demo.saving)} bind:open={confirmOpen} title="Undo this check-in?" description={employee ? `${employee.name} · ${record ? formatDate(record.date) : ''}` : 'Confirm removal'}>
  <p class="missing">This removes the attendance record and work notes for this date. The employee returns to “Not checked in” and can be checked in again.</p>
  {#if record && ((record.wagePaidPaise ?? 0) > 0 || (record.schoolDuty && (record.petrolPaidPaise ?? 0) > 0))}
    <p class="payment-warning" role="alert">Note: {formatPaise((record.wagePaidPaise ?? 0) + (record.schoolDuty ? (record.petrolPaidPaise ?? 0) : 0))} was already marked paid. Removing this check-in does not delete the entry from Daily book — adjust Daily book if cash was returned.</p>
  {/if}
  {#if removeError}<p class="request-error" role="alert">{removeError}</p>{/if}
  {#snippet footer()}<Button disabled={Boolean(demo.saving)} variant="outline" onclick={() => confirmOpen = false}>Keep check-in</Button><Button loading={Boolean(demo.saving)} disabled={demo.canWrite === false} variant="danger" onclick={remove}>Undo check-in</Button>{/snippet}
</Modal>

<style>
  dl { margin: 0; display: grid; gap: 16px; font-size: var(--phone-body, 13px); }
  dl > div { display: flex; align-items: flex-start; justify-content: space-between; gap: 20px; }
  dt { color: var(--muted); }
  dd { margin: 0; text-align: right; max-width: 65%; overflow-wrap: anywhere; }
  dd > span { display: block; font-size: var(--phone-caption, 11px); color: var(--muted); margin-top: 3px; }
  .status-wrap { margin-top: 5px; }
  .notes { margin-top: 22px; padding-top: 18px; border-top: 1px solid var(--border); }
  .notes h3 { font-size: var(--phone-label, 12px); }
  .notes p { margin-top: 8px; white-space: pre-wrap; overflow-wrap: anywhere; font-size: var(--phone-body, 13px); line-height: 1.8; color: var(--muted); }
  .work-list { margin: 8px 0 0; padding-left: 18px; display: grid; gap: 6px; font-size: var(--phone-body, 13px); color: var(--muted); }
  .missing { font-size: var(--phone-body, 13px); color: var(--muted); line-height: 1.8; }
  .payment-warning { margin-top: 12px; font-size: var(--phone-label, 12px); color: var(--warning); line-height: 1.6; }
</style>
