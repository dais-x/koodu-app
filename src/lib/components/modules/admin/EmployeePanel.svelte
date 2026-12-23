<script>
  import { resolve } from '$app/paths';
  import { tick } from 'svelte';
  import Icon from '$lib/components/ui/Icon.svelte';
  import Button from '$lib/components/ui/Button.svelte';
  import Input from '$lib/components/ui/Input.svelte';
  import Textarea from '$lib/components/ui/Textarea.svelte';
  import Checkbox from '$lib/components/ui/Checkbox.svelte';
  import Badge from '$lib/components/ui/Badge.svelte';
  import StatusBadge from '$lib/components/ui/StatusBadge.svelte';
  import Modal from '$lib/components/ui/Modal.svelte';
  import ResponsiveTable from '$lib/components/ui/ResponsiveTable.svelte';
  import EmployeeProfile from './EmployeeProfile.svelte';
  import { getFarmDemo } from '$lib/stores/context.js';
  import { personLabel } from '$lib/utils/people.js';
  let { onnotify = () => {}, personId = '', onopenperson = () => {}, oncloseperson = () => {} } = $props();
  const demo = getFarmDemo(); const uid = $props.id();
  const columns = [{ key: 'employee', label: 'Person' }, { key: 'status', label: 'Status' }, { key: 'actions', label: 'Actions' }];
  let query = $state(''); let open = $state(false); let id = $state(''); let name = $state(''); let tags = $state('E'); let details = $state(''); let active = $state(true); let errors = $state({});
  let record = $derived(demo.employees.find(employee => employee.id === id));
  let rows = $derived(demo.employees.filter(employee => `${personLabel(employee)} ${employee.name} ${employee.code} ${employee.tags ?? ''} ${employee.details ?? ''}`.toLowerCase().includes(query.trim().toLowerCase())));
  let activeCount = $derived(demo.employees.filter(employee => employee.active).length);
  function edit(employee = null) { id = employee?.id ?? ''; name = employee?.name ?? ''; tags = employee?.tags ?? 'E'; details = employee?.details ?? ''; active = employee?.active !== false; errors = {}; open = true; }
  async function save(event) {
    event.preventDefault(); const form = event.currentTarget;
    const result = await demo.saveEmployee({ id: id || undefined, name, tags, details, active });
    if (!result.ok) { errors = result.errors; await tick(); form.querySelector('[aria-invalid="true"], [role="alert"]')?.focus(); return; }
    open = false; query = ''; onnotify(`${personLabel(result.record)} ${id ? 'updated' : 'added to the people directory'}.`);
  }
  async function toggle(employee) {
    const result = await demo.saveEmployee({ ...employee, active: !employee.active });
    if (!result.ok) { onnotify(result.errors?.record || 'Unable to update this person.', 'error'); return; }
    onnotify(`${personLabel(result.record)} ${result.record.active ? 'activated' : 'deactivated'}.`);
  }
</script>

{#if personId}
  {#key personId}<EmployeeProfile employeeId={personId} onback={oncloseperson} onopenperson={onopenperson} {onnotify} />{/key}
{:else}
  <section class="panel" aria-labelledby={`${uid}-heading`}>
    <div class="panel-heading"><div><h2 id={`${uid}-heading`}>People &amp; employees</h2><p>Manage people, their tag prefix and details. Tap a person to see trips, attendance and pay.</p></div><Badge tone="success">{activeCount} active</Badge></div>
    <div class="admin-toolbar"><div class="admin-search"><Input label="Search people" type="search" bind:value={query} placeholder="Name, tag, details or code…" /></div><div class="toolbar-action"><Button disabled={demo.canManage === false || Boolean(demo.saving)} mobileAction="Add person" onclick={() => edit()}><Icon name="Plus" size={16} />Add person</Button></div></div>
    <ResponsiveTable {rows} {columns} caption="People directory" emptyTitle="No people found" emptyDescription="Try another name or tag, or add a person using the button above.">
      {#snippet cellContent(employee, column)}
        {#if column.key === 'employee'}<button type="button" class="person-open" onclick={() => onopenperson(employee.id)} aria-label={`Open profile for ${personLabel(employee)}`}><span class="admin-record-name">{personLabel(employee)}</span><span class="admin-record-description">{employee.code}{#if employee.details} · {employee.details}{/if}</span></button>
        {:else if column.key === 'status'}<StatusBadge active={employee.active} />
        {:else}<div class="admin-row-actions"><button disabled={demo.canManage === false || Boolean(demo.saving)} onclick={() => edit(employee)} aria-label={`Edit ${personLabel(employee)}, ${employee.code}`}><Icon name="Pencil" size={13} />Edit</button><button disabled={demo.canManage === false || Boolean(demo.saving)} onclick={() => toggle(employee)} aria-label={`${employee.active ? 'Deactivate' : 'Activate'} ${personLabel(employee)}`}><Icon name="Power" size={13} />{employee.active ? 'Deactivate' : 'Activate'}</button></div>{/if}
      {/snippet}
    </ResponsiveTable>
    <div class="admin-table-footer"><span role="status">Showing {rows.length} of {demo.employees.length} people</span>{#if query}<button onclick={() => query = ''}>Reset search</button>{:else}<a href={resolve('/attendance')}>Open attendance</a>{/if}</div>
  </section>

  <Modal busy={Boolean(demo.saving)} bind:open={open} title={id ? 'Edit person' : 'Add person'} description={record?.code ?? 'New people are assigned a unique code when you save.'}>
    <form id={`${uid}-form`} class="admin-form" onsubmit={save} novalidate><Input label="Name" bind:value={name} required maxlength={80} placeholder="Enter the person’s name" error={errors.name} autocomplete="off" /><Input label="Tag prefix" bind:value={tags} required maxlength={6} placeholder="E, EH or F" hint="1–6 capital letters shown as prefix (e.g. E = employee, H = Hindi). Include E to show in attendance." error={errors.tags} /><Textarea label="Details (optional)" bind:value={details} maxlength={500} placeholder="Tag meanings or additional notes" error={errors.details} /><Checkbox label="Active" bind:checked={active} /><p class="admin-form-note">{id ? 'Attendances, trips and salary payments stay linked to this person.' : 'The code and created date are assigned automatically.'}</p>{#if errors.record}<p class="employee-error" role="alert" tabindex="-1">{errors.record}</p>{/if}</form>
    {#snippet footer()}<Button disabled={Boolean(demo.saving)} variant="outline" onclick={() => open = false}>Cancel</Button><Button loading={Boolean(demo.saving)} disabled={demo.canManage === false} type="submit" form={`${uid}-form`}><Icon name="Check" size={15} />{id ? 'Save changes' : 'Add person'}</Button>{/snippet}
  </Modal>
{/if}

<style>
  .admin-table-footer a { display: inline-flex; align-items: center; min-height: 44px; color: var(--forest); text-decoration: underline; }
  .employee-error { color: var(--danger); font-size: var(--phone-label, 12px); }
  .person-open { display: block; width: 100%; min-height: 44px; padding: 0; border: 0; background: transparent; text-align: left; color: inherit; }
  .person-open:hover .admin-record-name { color: var(--forest); text-decoration: underline; }
</style>
