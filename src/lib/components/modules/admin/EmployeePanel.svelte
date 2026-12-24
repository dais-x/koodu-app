<script>
  import { resolve } from '$app/paths';
  import { tick } from 'svelte';
  import Icon from '$lib/components/ui/Icon.svelte';
  import Button from '$lib/components/ui/Button.svelte';
  import Input from '$lib/components/ui/Input.svelte';
  import Select from '$lib/components/ui/Select.svelte';
  import Textarea from '$lib/components/ui/Textarea.svelte';
  import Checkbox from '$lib/components/ui/Checkbox.svelte';
  import Badge from '$lib/components/ui/Badge.svelte';
  import StatusBadge from '$lib/components/ui/StatusBadge.svelte';
  import Modal from '$lib/components/ui/Modal.svelte';
  import ResponsiveTable from '$lib/components/ui/ResponsiveTable.svelte';
  import TableReportModal from '$lib/components/ui/TableReportModal.svelte';
  import EmployeeProfile from './EmployeeProfile.svelte';
  import { getFarmDemo } from '$lib/stores/context.js';
  import { employeeCategoryLabel, employeeWageType, isEHEmployee, maskAadhar, personLabel, personTagOptions } from '$lib/utils/people.js';
  import { formatPaise } from '$lib/utils/format.js';
  let { onnotify = () => {}, personId = '', onopenperson = () => {}, oncloseperson = () => {} } = $props();
  const demo = getFarmDemo();
  const uid = $props.id();
  const columns = [{ key: 'employee', label: 'Person' }, { key: 'wage', label: 'Type & wage', align: 'right' }, { key: 'status', label: 'Status' }, { key: 'actions', label: 'Actions' }];
  let query = $state('');
  let open = $state(false);
  let deleteOpen = $state(false);
  let deleteTarget = $state(null);
  let deleteError = $state('');
  let reportOpen = $state(false);
  let id = $state('');
  let name = $state('');
  let tags = $state('E');
  let details = $state('');
  let defaultWage = $state('');
  let aadharNumber = $state('');
  let active = $state(true);
  let errors = $state({});
  let record = $derived(demo.employees.find(employee => employee.id === id));
  let rows = $derived(demo.employees.filter(employee => `${personLabel(employee)} ${employee.name} ${employee.code} ${employee.tags ?? ''} ${employee.details ?? ''}`.toLowerCase().includes(query.trim().toLowerCase())));
  let activeCount = $derived(demo.employees.filter(employee => employee.active).length);
  let isDraftEH = $derived(String(tags ?? '').toUpperCase().includes('EH'));
  let isDraftFinance = $derived(String(tags ?? '').toUpperCase().startsWith('F'));
  let tagOptions = $derived(personTagOptions(record?.tags ?? tags));
  let reportRows = $derived(reportOpen ? rows.map(emp => ({
    id: emp.id,
    person: `${personLabel(emp)} (${emp.code})`,
    category: employeeCategoryLabel(emp),
    wage: emp.defaultWagePaise ? `${formatPaise(emp.defaultWagePaise)}${employeeWageType(emp) === 'monthly' ? '/mo' : '/day'}` : '—',
    details: emp.details || '—',
    aadhar: isEHEmployee(emp) ? (maskAadhar(emp.aadharNumber) || 'Not saved') : '—',
    status: emp.active ? 'Active' : 'Inactive'
  })) : []);
  function edit(employee = null) {
    id = employee?.id ?? '';
    name = employee?.name ?? '';
    tags = employee?.tags ?? 'E';
    details = employee?.details ?? '';
    defaultWage = employee?.defaultWagePaise ? String(employee.defaultWagePaise / 100) : '';
    aadharNumber = employee?.aadharNumber ?? '';
    active = employee?.active !== false;
    errors = {};
    open = true;
  }
  async function save(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const result = await demo.saveEmployee({
      id: id || undefined,
      name,
      tags,
      details,
      defaultWage: isDraftFinance ? 0 : (defaultWage === '' ? 0 : defaultWage),
      aadharNumber: isDraftEH ? aadharNumber : (record?.aadharNumber ?? ''),
      active
    });
    if (!result.ok) { errors = result.errors; await tick(); form.querySelector('[aria-invalid="true"], [role="alert"]')?.focus(); return; }
    open = false;
    query = '';
    onnotify(`${personLabel(result.record)} ${id ? 'updated' : 'added to the people directory'}.`);
  }
  async function toggle(employee) {
    const result = await demo.saveEmployee({ ...employee, active: !employee.active });
    if (!result.ok) { onnotify(result.errors?.record || 'Unable to update this person.', 'error'); return; }
    onnotify(`${personLabel(result.record)} ${result.record.active ? 'activated' : 'deactivated'}.`);
  }
  function requestDelete(employee) {
    deleteError = '';
    deleteTarget = employee;
    deleteOpen = true;
  }
  async function confirmDelete() {
    if (!deleteTarget) return;
    const result = await demo.removeEmployee(deleteTarget.id);
    if (result?.ok === false) {
      deleteError = result.error || result.errors?.record || 'Unable to delete this person.';
      return;
    }
    onnotify(`${personLabel(deleteTarget)} deleted.`);
    deleteOpen = false;
    deleteTarget = null;
  }
</script>

{#if personId}
  {#key personId}<EmployeeProfile employeeId={personId} onback={oncloseperson} onopenperson={onopenperson} {onnotify} />{/key}
{:else}
  <section class="panel" aria-labelledby={`${uid}-heading`}>
    <div class="panel-heading">
      <div><h2 id={`${uid}-heading`}>People &amp; employees</h2><p>Tap a person to open their profile with trips, attendance, driver pay and transaction history.</p></div>
      <div class="head-right"><Badge tone="success">{activeCount} active</Badge><Button variant="outline" onclick={() => reportOpen = true}><Icon name="Printer" size={16} />Print report</Button></div>
    </div>
    <div class="admin-toolbar"><div class="admin-search"><Input label="Search people" type="search" bind:value={query} placeholder="Name, tag, details or code…" /></div><div class="toolbar-action"><Button disabled={demo.canManage === false || Boolean(demo.saving)} mobileAction="Add person" onclick={() => edit()}><Icon name="Plus" size={16} />Add person</Button></div></div>
    <ResponsiveTable {rows} {columns} caption="People directory" emptyTitle="No people found" emptyDescription="Try another name or tag, or add a person using the button above.">
      {#snippet cellContent(employee, column)}
        {#if column.key === 'employee'}<button type="button" class="person-open" onclick={() => onopenperson(employee.id)} aria-label={`Open profile for ${personLabel(employee)}`}><span class="admin-record-name">{personLabel(employee)}</span><span class="admin-record-description">{employee.code}{#if employee.details} · {employee.details}{/if}</span></button>
        {:else if column.key === 'wage'}<span class="admin-record-name">{employeeCategoryLabel(employee)}</span>{#if employee.defaultWagePaise}<span class="admin-record-description">{formatPaise(employee.defaultWagePaise)}{employeeWageType(employee) === 'monthly' ? ' / month' : ' / day'}</span>{/if}
        {:else if column.key === 'status'}<StatusBadge active={employee.active} />
        {:else}<div class="admin-row-actions"><button disabled={demo.canManage === false || Boolean(demo.saving)} onclick={() => edit(employee)} aria-label={`Edit ${personLabel(employee)}, ${employee.code}`}><Icon name="Pencil" size={13} />Edit</button><button disabled={demo.canManage === false || Boolean(demo.saving)} onclick={() => toggle(employee)} aria-label={`${employee.active ? 'Deactivate' : 'Activate'} ${personLabel(employee)}`}><Icon name="Power" size={13} />{employee.active ? 'Deactivate' : 'Activate'}</button><button class="delete-action" disabled={demo.canManage === false || Boolean(demo.saving)} onclick={() => requestDelete(employee)} aria-label={`Delete ${personLabel(employee)}`}><Icon name="Trash2" size={13} />Delete</button></div>{/if}
      {/snippet}
    </ResponsiveTable>
    <div class="admin-table-footer"><span role="status">Showing {rows.length} of {demo.employees.length} people</span>{#if query}<button onclick={() => query = ''}>Reset search</button>{:else}<a href={resolve('/attendance')}>Open employees</a>{/if}</div>
  </section>

  <Modal busy={Boolean(demo.saving)} bind:open={open} title={id ? 'Edit person' : 'Add person'} description={record?.code ?? 'New people are assigned a unique code when you save.'}>
    <form id={`${uid}-form`} class="admin-form" onsubmit={save} novalidate>
      <Input label="Name" bind:value={name} required maxlength={80} placeholder="Enter the person’s name" error={errors.name} autocomplete="off" />
      <Select label="Tag prefix" bind:value={tags} options={tagOptions} required error={errors.tags} />
      {#if !isDraftFinance}
        <Input label={isDraftEH ? 'Monthly wage (₹, optional)' : 'Default daily wage (₹, optional)'} type="number" inputmode="decimal" min="0" step="0.01" bind:value={defaultWage} placeholder={isDraftEH ? 'e.g. 18000' : 'e.g. 700'} error={errors.defaultWage} hint={isDraftEH ? 'Shown as the EH employee’s monthly salary on reports.' : 'Pre-fills the daily wage when checking this employee in.'} />
      {/if}
      {#if isDraftEH}
        <Input label="Aadhar number (optional, 12 digits)" bind:value={aadharNumber} maxlength={14} inputmode="numeric" placeholder="XXXX XXXX XXXX" error={errors.aadharNumber} hint="Stored safely in the EH Aadhar vault; masked in lists and reports." />
      {/if}
      <Textarea label="Details (optional)" bind:value={details} maxlength={500} placeholder="Tag meanings or additional notes" error={errors.details} />
      <Checkbox label="Active" bind:checked={active} />
      <p class="admin-form-note">{id ? 'Attendances, trips, transactions and salary payments stay linked to this person.' : 'The code and created date are assigned automatically.'}</p>
      {#if errors.record}<p class="employee-error" role="alert" tabindex="-1">{errors.record}</p>{/if}
    </form>
    {#snippet footer()}<Button disabled={Boolean(demo.saving)} variant="outline" onclick={() => open = false}>Cancel</Button><Button loading={Boolean(demo.saving)} disabled={demo.canManage === false} type="submit" form={`${uid}-form`}><Icon name="Check" size={15} />{id ? 'Save changes' : 'Add person'}</Button>{/snippet}
  </Modal>

  <Modal busy={Boolean(demo.saving)} bind:open={deleteOpen} title={`Delete ${deleteTarget ? personLabel(deleteTarget) : 'person'}?`} description="Only unused records can be permanently deleted.">
    <p class="admin-confirm-copy">This permanently removes <strong>{deleteTarget ? personLabel(deleteTarget) : 'this person'}</strong>. If they have any attendance, trips, advances or transactions, deletion is blocked and you can deactivate them instead.</p>
    {#if deleteError}<p class="request-error" role="alert">{deleteError}</p>{/if}
    {#snippet footer()}<Button disabled={Boolean(demo.saving)} variant="outline" onclick={() => deleteOpen = false}>Cancel</Button><Button loading={Boolean(demo.saving)} disabled={demo.canManage === false} variant="danger" onclick={confirmDelete}>Delete</Button>{/snippet}
  </Modal>

  <TableReportModal
    bind:open={reportOpen}
    title="People & employees directory"
    subtitle="Directory of employees, monthly staff and finance contacts"
    filters={query ? `Search: "${query}"` : 'All people'}
    summary={[
      { label: 'Total people', value: String(rows.length) },
      { label: 'Active', value: String(rows.filter(r => r.active).length) },
      { label: 'EH (Monthly)', value: String(rows.filter(r => String(r.tags ?? '').toUpperCase().includes('EH')).length) },
      { label: 'F (Finance)', value: String(rows.filter(r => String(r.tags ?? '').toUpperCase().startsWith('F')).length) }
    ]}
    columns={[
      { key: 'person', label: 'Person' },
      { key: 'category', label: 'Type' },
      { key: 'wage', label: 'Default wage', align: 'right' },
      { key: 'details', label: 'Details' },
      { key: 'aadhar', label: 'Aadhar (masked)' },
      { key: 'status', label: 'Status' }
    ]}
    rows={reportRows}
  />
{/if}

<style>
  .head-right { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; }
  .admin-table-footer a { display: inline-flex; align-items: center; min-height: 44px; color: var(--forest); text-decoration: underline; }
  .employee-error { color: var(--danger); font-size: var(--phone-label, 12px); }
  .person-open { display: block; width: 100%; min-height: 44px; padding: 0; border: 0; background: transparent; text-align: left; color: inherit; }
  .person-open:hover .admin-record-name { color: var(--forest); text-decoration: underline; }
  .delete-action { color: var(--danger); }
</style>
