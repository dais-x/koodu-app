<script>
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
  import TableReportModal from '$lib/components/ui/TableReportModal.svelte';
  import { getFarmDemo } from '$lib/stores/context.js';
  import { hasFinanceTag, personLabel } from '$lib/utils/people.js';
  let { onnotify = () => {}, onopenperson = () => {} } = $props();
  const demo = getFarmDemo();
  const uid = $props.id();
  const columns = [{ key: 'person', label: 'Finance contact' }, { key: 'status', label: 'Status' }, { key: 'actions', label: 'Actions' }];
  let query = $state('');
  let open = $state(false);
  let deleteOpen = $state(false);
  let deleteTarget = $state(null);
  let deleteError = $state('');
  let reportOpen = $state(false);
  let id = $state('');
  let name = $state('');
  let details = $state('');
  let active = $state(true);
  let errors = $state({});
  let financePeople = $derived(demo.employees.filter(hasFinanceTag));
  let rows = $derived(financePeople.filter(person => `${personLabel(person)} ${person.name} ${person.code} ${person.details ?? ''}`.toLowerCase().includes(query.trim().toLowerCase())));
  let activeCount = $derived(financePeople.filter(person => person.active).length);
  let reportRows = $derived(reportOpen ? rows.map(person => ({
    id: person.id,
    name: personLabel(person),
    code: person.code,
    details: person.details || '—',
    status: person.active ? 'Active' : 'Inactive'
  })) : []);

  function edit(person = null) {
    id = person?.id ?? '';
    name = person?.name ?? '';
    details = person?.details ?? '';
    active = person?.active !== false;
    errors = {};
    open = true;
  }

  async function save(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const existing = demo.employees.find(person => person.id === id);
    const result = await demo.saveEmployee({
      id: id || undefined,
      name,
      tags: existing?.tags ?? 'F',
      details,
      active
    });
    if (!result.ok) { errors = result.errors; await tick(); form.querySelector('[aria-invalid="true"], [role="alert"]')?.focus(); return; }
    open = false;
    query = '';
    onnotify(`${personLabel(result.record)} ${id ? 'updated' : 'added to finance people'}.`);
  }

  async function toggle(person) {
    const result = await demo.saveEmployee({ ...person, active: !person.active });
    if (!result.ok) { onnotify(result.errors?.record || 'Unable to update this finance contact.', 'error'); return; }
    onnotify(`${personLabel(result.record)} ${result.record.active ? 'activated' : 'deactivated'}.`);
  }
  function requestDelete(person) {
    deleteError = '';
    deleteTarget = person;
    deleteOpen = true;
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    const result = await demo.removeEmployee(deleteTarget.id);
    if (result?.ok === false) {
      deleteError = result.error || result.errors?.record || 'Unable to delete this finance contact.';
      return;
    }
    onnotify(`${personLabel(deleteTarget)} deleted.`);
    deleteOpen = false;
    deleteTarget = null;
  }
</script>

<section class="panel" aria-labelledby={`${uid}-heading`}>
  <div class="panel-heading">
    <div><h2 id={`${uid}-heading`}>Finance people (F.)</h2><p>Manage finance contacts prefixed with F. shown in advances and payment dropdowns.</p></div>
    <div class="head-right"><Badge tone="success">{activeCount} active</Badge><Button variant="outline" onclick={() => reportOpen = true}><Icon name="Printer" size={16} />Print report</Button></div>
  </div>
  <div class="admin-toolbar">
    <div class="admin-search"><Input label="Search finance people" type="search" bind:value={query} placeholder="Name, code or details…" /></div>
    <div class="toolbar-action"><Button disabled={demo.canManage === false || Boolean(demo.saving)} mobileAction="Add finance person" onclick={() => edit()}><Icon name="Plus" size={16} />Add finance person</Button></div>
  </div>
  <ResponsiveTable {rows} {columns} caption="Finance contacts" emptyTitle="No finance people yet" emptyDescription="Add finance contacts prefixed with F. to select them easily in advances and payments.">
    {#snippet cellContent(person, column)}
      {#if column.key === 'person'}
        <button type="button" class="person-open" onclick={() => onopenperson(person.id)} aria-label={`Open profile for ${personLabel(person)}`}>
          <span class="admin-record-name">{personLabel(person)}</span>
          <span class="admin-record-description">{person.code}{#if person.details} · {person.details}{/if}</span>
        </button>
      {:else if column.key === 'status'}<StatusBadge active={person.active} />
      {:else}<div class="admin-row-actions"><button disabled={demo.canManage === false || Boolean(demo.saving)} onclick={() => edit(person)} aria-label={`Edit ${personLabel(person)}`}><Icon name="Pencil" size={13} />Edit</button><button disabled={demo.canManage === false || Boolean(demo.saving)} onclick={() => toggle(person)} aria-label={`${person.active ? 'Deactivate' : 'Activate'} ${personLabel(person)}`}><Icon name="Power" size={13} />{person.active ? 'Deactivate' : 'Activate'}</button><button class="delete-action" disabled={demo.canManage === false || Boolean(demo.saving)} onclick={() => requestDelete(person)} aria-label={`Delete ${personLabel(person)}`}><Icon name="Trash2" size={13} />Delete</button></div>{/if}
    {/snippet}
  </ResponsiveTable>
  <div class="admin-table-footer"><span role="status">Showing {rows.length} of {financePeople.length} finance contacts</span>{#if query}<button onclick={() => query = ''}>Reset search</button>{/if}</div>
</section>

<Modal busy={Boolean(demo.saving)} bind:open title={id ? 'Edit finance person' : 'Add finance person'} description="Finance contacts are automatically tagged with F. and appear first in advance & payment dropdowns.">
  <form id={`${uid}-form`} class="admin-form" onsubmit={save} novalidate>
    <Input label="Name" bind:value={name} required maxlength={80} placeholder="e.g. Ramesh Nair" error={errors.name} autocomplete="off" hint="Displayed as F.{name.trim() || 'Name'} across the workspace." />
    <Textarea label="Details (optional)" bind:value={details} maxlength={500} placeholder="Role, contact note or branch" error={errors.details} />
    <Checkbox label="Active" bind:checked={active} />
    {#if errors.record}<p class="request-error" role="alert">{errors.record}</p>{/if}
  </form>
  {#snippet footer()}<Button disabled={Boolean(demo.saving)} variant="outline" onclick={() => open = false}>Cancel</Button><Button loading={Boolean(demo.saving)} disabled={demo.canManage === false} type="submit" form={`${uid}-form`}><Icon name="Check" size={15} />{id ? 'Save changes' : 'Add finance person'}</Button>{/snippet}
</Modal>

<Modal busy={Boolean(demo.saving)} bind:open={deleteOpen} title={`Delete ${deleteTarget ? personLabel(deleteTarget) : 'finance contact'}?`} description="Only unused finance contacts can be permanently deleted.">
  <p class="admin-confirm-copy">This permanently removes <strong>{deleteTarget ? personLabel(deleteTarget) : 'this contact'}</strong>. If they have any linked advances or transactions, deletion is blocked and you can deactivate them instead.</p>
  {#if deleteError}<p class="request-error" role="alert">{deleteError}</p>{/if}
  {#snippet footer()}<Button disabled={Boolean(demo.saving)} variant="outline" onclick={() => deleteOpen = false}>Cancel</Button><Button loading={Boolean(demo.saving)} disabled={demo.canManage === false} variant="danger" onclick={confirmDelete}>Delete</Button>{/snippet}
</Modal>

<TableReportModal
  bind:open={reportOpen}
  title="Finance people report"
  subtitle="Contacts prefixed with F."
  filters={query ? `Search: "${query}"` : 'All finance contacts'}
  summary={[
    { label: 'Total', value: String(rows.length) },
    { label: 'Active', value: String(rows.filter(r => r.active).length) }
  ]}
  columns={[
    { key: 'name', label: 'Name' },
    { key: 'code', label: 'Code' },
    { key: 'details', label: 'Details' },
    { key: 'status', label: 'Status' }
  ]}
  rows={reportRows}
/>

<style>
  .head-right { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; }
  .person-open { display: block; width: 100%; min-height: 44px; padding: 0; border: 0; background: transparent; text-align: left; color: inherit; }
  .person-open:hover .admin-record-name { color: var(--forest); text-decoration: underline; }
  .delete-action { color: var(--danger); }
</style>
