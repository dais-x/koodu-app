<script>
  import { tick } from 'svelte';
  import Icon from '$lib/components/ui/Icon.svelte';
  import Button from '$lib/components/ui/Button.svelte';
  import Input from '$lib/components/ui/Input.svelte';
  import Badge from '$lib/components/ui/Badge.svelte';
  import Modal from '$lib/components/ui/Modal.svelte';
  import ResponsiveTable from '$lib/components/ui/ResponsiveTable.svelte';
  import TableReportModal from '$lib/components/ui/TableReportModal.svelte';
  import { getFarmDemo } from '$lib/stores/context.js';
  import { formatAadhar, isEHEmployee, maskAadhar, personLabel } from '$lib/utils/people.js';
  import { formatPaise } from '$lib/utils/format.js';
  let { onnotify = () => {} } = $props();
  const demo = getFarmDemo();
  const uid = $props.id();
  const columns = [
    { key: 'employee', label: 'EH employee' },
    { key: 'aadhar', label: 'Aadhar ID' },
    { key: 'status', label: 'Record status' },
    { key: 'actions', label: 'Actions' }
  ];
  let revealed = $state({});
  let open = $state(false);
  let reportOpen = $state(false);
  let editingId = $state('');
  let aadharInput = $state('');
  let error = $state('');
  let ehEmployees = $derived(demo.employees.filter(isEHEmployee));
  let editingEmployee = $derived(ehEmployees.find(emp => emp.id === editingId));
  let savedCount = $derived(ehEmployees.filter(emp => Boolean(emp.aadharNumber)).length);
  let reportRows = $derived(reportOpen ? ehEmployees.map(emp => ({
    id: emp.id,
    employee: `${personLabel(emp)} (${emp.code})`,
    aadhar: emp.aadharNumber ? maskAadhar(emp.aadharNumber) : 'Not saved',
    status: emp.aadharNumber ? 'Saved' : 'Missing'
  })) : []);

  function toggleReveal(id) {
    revealed = { ...revealed, [id]: !revealed[id] };
  }

  function startEdit(employee) {
    editingId = employee.id;
    aadharInput = formatAadhar(employee.aadharNumber ?? '');
    error = '';
    open = true;
  }

  async function save(event) {
    event.preventDefault();
    if (!editingEmployee) return;
    const form = event.currentTarget;
    const result = await demo.saveEmployee({
      ...editingEmployee,
      aadharNumber: aadharInput
    });
    if (!result.ok) {
      error = result.errors?.aadharNumber || result.errors?.record || 'Unable to save Aadhar number.';
      await tick();
      form.querySelector('input')?.focus();
      return;
    }
    open = false;
    onnotify(`Aadhar details updated for ${personLabel(editingEmployee)}.`);
  }
</script>

<section class="panel" aria-labelledby={`${uid}-heading`}>
  <div class="panel-heading">
    <div>
      <h2 id={`${uid}-heading`}>EH Aadhar details</h2>
      <p>Safely store the 12-digit Aadhar number for each monthly-wage (EH) employee. Masked by default for privacy.</p>
    </div>
    <div class="head-right">
      <Badge tone={savedCount === ehEmployees.length && ehEmployees.length > 0 ? 'success' : 'warning'}>{savedCount} / {ehEmployees.length} saved</Badge>
      <Button variant="outline" onclick={() => reportOpen = true}><Icon name="Printer" size={16} />Print report</Button>
    </div>
  </div>
  <ResponsiveTable
    rows={ehEmployees}
    {columns}
    caption="Aadhar records for EH employees"
    emptyTitle="No EH employees found"
    emptyDescription="Tag monthly-wage employees with EH in People & employees to store their Aadhar details here."
  >
    {#snippet cellContent(emp, column)}
      {#if column.key === 'employee'}
        <span class="admin-record-name">{personLabel(emp)}</span>
        <span class="admin-record-description">{emp.code}{#if emp.defaultWagePaise} · {formatPaise(emp.defaultWagePaise)}/mo{/if}{#if !emp.active} · Inactive{/if}</span>
      {:else if column.key === 'aadhar'}
        {#if emp.aadharNumber}
          <span class="aadhar-value">{revealed[emp.id] ? formatAadhar(emp.aadharNumber) : maskAadhar(emp.aadharNumber)}</span>
        {:else}
          <span class="muted">Not saved yet</span>
        {/if}
      {:else if column.key === 'status'}
        <Badge tone={emp.aadharNumber ? 'success' : 'warning'}>{emp.aadharNumber ? 'Saved' : 'Pending'}</Badge>
      {:else}
        <div class="admin-row-actions">
          {#if emp.aadharNumber}
            <button type="button" onclick={() => toggleReveal(emp.id)} aria-label={`${revealed[emp.id] ? 'Hide' : 'Show'} Aadhar for ${personLabel(emp)}`}>
              <Icon name={revealed[emp.id] ? 'EyeOff' : 'Eye'} size={13} />{revealed[emp.id] ? 'Hide' : 'Show'}
            </button>
          {/if}
          <button type="button" disabled={demo.canManage === false || Boolean(demo.saving)} onclick={() => startEdit(emp)} aria-label={`Edit Aadhar for ${personLabel(emp)}`}>
            <Icon name="Pencil" size={13} />{emp.aadharNumber ? 'Update' : 'Add ID'}
          </button>
        </div>
      {/if}
    {/snippet}
  </ResponsiveTable>
  <div class="admin-table-footer">
    <span role="status">Showing {ehEmployees.length} EH {ehEmployees.length === 1 ? 'employee' : 'employees'}</span>
    <span>Masked in list and printed reports for privacy.</span>
  </div>
</section>

<Modal busy={Boolean(demo.saving)} bind:open title={editingEmployee ? `Aadhar details · ${personLabel(editingEmployee)}` : 'Aadhar details'} description="Enter the 12-digit Aadhar number safely. Leave blank to clear.">
  <form id={`${uid}-form`} class="admin-form" onsubmit={save} novalidate>
    <Input
      label="12-digit Aadhar number"
      bind:value={aadharInput}
      maxlength={14}
      inputmode="numeric"
      placeholder="XXXX XXXX XXXX"
      {error}
      hint="Spaces or hyphens are accepted and formatted automatically."
    />
  </form>
  {#snippet footer()}
    <Button disabled={Boolean(demo.saving)} variant="outline" onclick={() => open = false}>Cancel</Button>
    <Button loading={Boolean(demo.saving)} disabled={demo.canManage === false} type="submit" form={`${uid}-form`}><Icon name="Check" size={15} />Save Aadhar</Button>
  {/snippet}
</Modal>

<TableReportModal
  bind:open={reportOpen}
  title="EH Aadhar status report"
  subtitle="Privacy-masked ID status for monthly-wage employees"
  filters="All EH employees"
  summary={[
    { label: 'EH employees', value: String(ehEmployees.length) },
    { label: 'IDs saved', value: String(savedCount) },
    { label: 'Pending', value: String(ehEmployees.length - savedCount) }
  ]}
  columns={[
    { key: 'employee', label: 'Employee' },
    { key: 'aadhar', label: 'Aadhar (masked)' },
    { key: 'status', label: 'Status' }
  ]}
  rows={reportRows}
/>

<style>
  .head-right { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; }
  .aadhar-value { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; letter-spacing: 0.5px; font-weight: 500; }
</style>
