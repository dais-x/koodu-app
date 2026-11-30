<script>
  import { tick } from 'svelte';
  import Icon from '$lib/components/ui/Icon.svelte';
  import Button from '$lib/components/ui/Button.svelte';
  import Input from '$lib/components/ui/Input.svelte';
  import Badge from '$lib/components/ui/Badge.svelte';
  import StatusBadge from '$lib/components/ui/StatusBadge.svelte';
  import Modal from '$lib/components/ui/Modal.svelte';
  import ResponsiveTable from '$lib/components/ui/ResponsiveTable.svelte';
  import { getFarmDemo } from '$lib/stores/context.js';
  let { onnotify = () => {} } = $props();
  const demo = getFarmDemo(); const uid = $props.id();
  const columns = [{ key: 'employee', label: 'Employee' }, { key: 'status', label: 'Status' }, { key: 'actions', label: 'Actions' }];
  let query = $state(''); let open = $state(false); let id = $state(''); let name = $state(''); let errors = $state({});
  let record = $derived(demo.employees.find(employee => employee.id === id));
  let rows = $derived(demo.employees.filter(employee => `${employee.name} ${employee.code}`.toLowerCase().includes(query.trim().toLowerCase())));
  let activeCount = $derived(demo.employees.filter(employee => employee.active).length);
  function edit(employee = null) { id = employee?.id ?? ''; name = employee?.name ?? ''; errors = {}; open = true; }
  async function save(event) {
    event.preventDefault(); const form = event.currentTarget;
    const result = await demo.saveEmployee({ id, name });
    if (!result.ok) { errors = result.errors; await tick(); form.querySelector('[aria-invalid="true"], [role="alert"]')?.focus(); return; }
    open = false; query = ''; onnotify(`${result.record.name} ${id ? 'updated' : 'added to the attendance roster'}.`);
  }
</script>

<section class="panel" aria-labelledby={`${uid}-heading`}>
  <div class="panel-heading"><div><h2 id={`${uid}-heading`}>Employees</h2><p>Add staff to the attendance roster and keep their names up to date.</p></div><Badge tone="success">{activeCount} active</Badge></div>
  <div class="admin-toolbar"><div class="admin-search"><Input label="Search employees" type="search" bind:value={query} placeholder="Name or employee code…" /></div><div class="toolbar-action"><Button disabled={demo.canManage === false || Boolean(demo.saving)} mobileAction="Add employee" onclick={() => edit()}><Icon name="Plus" size={16} />Add employee</Button></div></div>
  <ResponsiveTable {rows} {columns} caption="Employee register" emptyTitle="No employees found" emptyDescription="Try another name or employee code, or add an employee using the button above.">
    {#snippet cellContent(employee, column)}
      {#if column.key === 'employee'}<span class="admin-record-name">{employee.name}</span><span class="admin-record-description">{employee.code}</span>
      {:else if column.key === 'status'}<StatusBadge active={employee.active} />
      {:else}<div class="admin-row-actions"><button disabled={demo.canManage === false || Boolean(demo.saving)} onclick={() => edit(employee)} aria-label={`Edit ${employee.name}, ${employee.code}`}><Icon name="Pencil" size={13} />Edit</button></div>{/if}
    {/snippet}
  </ResponsiveTable>
  <div class="admin-table-footer"><span role="status">Showing {rows.length} of {demo.employees.length} employees</span>{#if query}<button onclick={() => query = ''}>Reset search</button>{:else}<a href="/attendance">Open attendance</a>{/if}</div>
</section>

<Modal busy={Boolean(demo.saving)} bind:open title={id ? 'Edit employee' : 'Add employee'} description={record?.code ?? 'New staff appear in attendance immediately.'}>
  <form id={`${uid}-form`} class="admin-form" onsubmit={save} novalidate><Input label="Employee name" bind:value={name} required maxlength={80} placeholder="Enter the employee’s name" error={errors.name} autocomplete="off" /><p class="admin-form-note">{id ? 'Attendance records stay linked to this employee.' : 'A unique employee code is assigned automatically when you save.'}</p>{#if errors.record}<p class="employee-error" role="alert" tabindex="-1">{errors.record}</p>{/if}</form>
  {#snippet footer()}<Button disabled={Boolean(demo.saving)} variant="outline" onclick={() => open = false}>Cancel</Button><Button loading={Boolean(demo.saving)} disabled={demo.canManage === false} type="submit" form={`${uid}-form`}><Icon name="Check" size={15} />{id ? 'Save changes' : 'Add employee'}</Button>{/snippet}
</Modal>

<style>
  .admin-table-footer a { display: inline-flex; align-items: center; min-height: 44px; color: var(--forest); text-decoration: underline; }
  .employee-error { color: var(--danger); font-size: var(--phone-label, 12px); }
</style>
