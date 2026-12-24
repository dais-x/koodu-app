<script>
  import Icon from '$lib/components/ui/Icon.svelte';
  import Button from '$lib/components/ui/Button.svelte';
  import Input from '$lib/components/ui/Input.svelte';
  import Select from '$lib/components/ui/Select.svelte';
  import Badge from '$lib/components/ui/Badge.svelte';
  import StatusBadge from '$lib/components/ui/StatusBadge.svelte';
  import Modal from '$lib/components/ui/Modal.svelte';
  import ResponsiveTable from '$lib/components/ui/ResponsiveTable.svelte';
  import TableReportModal from '$lib/components/ui/TableReportModal.svelte';
  import { getFarmDemo } from '$lib/stores/context.js';
  let { section, onnotify = () => {} } = $props();
  const demo = getFarmDemo();
  const uid = $props.id();
  const statusOptions = [{ value: 'all', label: 'All statuses' }, { value: 'active', label: 'Active' }, { value: 'inactive', label: 'Inactive' }];
  let query = $state('');
  let status = $state('all');
  let formOpen = $state(false);
  let editingId = $state('');
  let name = $state('');
  let description = $state('');
  let error = $state('');
  let pending = $state(null);
  let confirmOpen = $state(false);
  let deleteOpen = $state(false);
  let deleteTarget = $state(null);
  let deleteError = $state('');
  let reportOpen = $state(false);
  let records = $derived(demo.masters[section.id]);
  let filtered = $derived(records.filter(record => `${record.name} ${record.description}`.toLowerCase().includes(query.toLowerCase().trim()) && (status === 'all' || record.active === (status === 'active'))));
  let activeCount = $derived(records.filter(record => record.active).length);
  let columns = $derived([{ key: 'name', label: 'Name' }, { key: 'status', label: 'Status' }, { key: 'actions', label: 'Actions' }]);

  function startEdit(record = null) {
    editingId = record?.id ?? '';
    name = record?.name ?? '';
    description = record?.description ?? '';
    error = '';
    formOpen = true;
  }

  async function save(event) {
    event.preventDefault();
    const cleaned = name.trim().replace(/\s+/g, ' ');
    error = !cleaned ? `Enter a ${section.singular} name.` : records.some(record => record.id !== editingId && record.name.toLowerCase() === cleaned.toLowerCase()) ? 'This name already exists. Edit the existing record instead.' : '';
    if (error) { event.currentTarget.querySelector('input')?.focus(); return; }
    const result = await demo.saveMaster(section.id, { id: editingId || undefined, name: cleaned, description: description.trim() });
    if (result?.ok === false) { error = result.error || result.errors?.record; return; }
    formOpen = false;
    query = '';
    status = 'all';
    onnotify(`${cleaned} ${editingId ? 'updated' : 'added'}.`);
  }

  async function requestToggle(record) {
    error = '';
    if (!record.active) {
      const result = await demo.toggleMaster(section.id, record.id);
      if (result?.ok === false) { onnotify(result.error, 'error'); return; }
      onnotify(`${record.name} activated.`);
      return;
    }
    pending = record;
    confirmOpen = true;
  }

  async function deactivate() {
    if (!pending) return;
    const result = await demo.toggleMaster(section.id, pending.id);
    if (result?.ok === false) { error = result.error; return; }
    onnotify(`${pending.name} deactivated.`);
    confirmOpen = false;
    pending = null;
  }

  function requestDelete(record) {
    deleteError = '';
    deleteTarget = record;
    deleteOpen = true;
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    const result = await demo.removeMaster(section.id, deleteTarget.id);
    if (result?.ok === false) {
      deleteError = result.error || result.errors?.record || 'Unable to delete this record.';
      return;
    }
    onnotify(`${deleteTarget.name} deleted.`);
    deleteOpen = false;
    deleteTarget = null;
  }

  function resetFilters() { query = ''; status = 'all'; }
</script>

<section class="panel" aria-labelledby={`${uid}-heading`}>
  <div class="panel-heading"><div><h2 id={`${uid}-heading`}>{section.label}</h2><p>{section.description}</p></div><div class="head-right"><Badge tone="success">{activeCount} active</Badge><Button variant="outline" onclick={() => reportOpen = true}><Icon name="Printer" size={16} />Print report</Button></div></div>
  <div class="admin-toolbar"><div class="admin-search"><Input label={`Search ${section.label.toLowerCase()}`} type="search" bind:value={query} placeholder={`Search ${section.label.toLowerCase()}…`} /></div><div class="admin-filter"><Select label="Status" bind:value={status} options={statusOptions} /></div><div class="toolbar-action"><Button disabled={demo.canManage === false || Boolean(demo.saving)} mobileAction={`Add ${section.singular}`} onclick={() => startEdit()}><Icon name="Plus" size={16} />Add {section.singular}</Button></div></div>
  <ResponsiveTable rows={filtered} {columns} caption={section.label} emptyTitle={`No ${section.label.toLowerCase()} found`} emptyDescription={records.length ? 'Try another search or reset your filters.' : `Add your first ${section.singular} using the button above.`}>
    {#snippet cellContent(record, column)}
      {#if column.key === 'name'}<span class="admin-record-name">{record.name}</span><span class="admin-record-description">{record.description || 'No description added'}</span>
      {:else if column.key === 'status'}<StatusBadge active={record.active} />
      {:else}<div class="admin-row-actions"><button disabled={demo.canManage === false || Boolean(demo.saving)} onclick={() => startEdit(record)} aria-label={`Edit ${record.name}`}><Icon name="Pencil" size={13} />Edit</button><button disabled={demo.canManage === false || Boolean(demo.saving)} onclick={() => requestToggle(record)} aria-label={`${record.active ? 'Deactivate' : 'Activate'} ${record.name}`}><Icon name="Power" size={13} />{record.active ? 'Deactivate' : 'Activate'}</button><button class="delete-action" disabled={demo.canManage === false || Boolean(demo.saving)} onclick={() => requestDelete(record)} aria-label={`Delete ${record.name}`}><Icon name="Trash2" size={13} />Delete</button></div>{/if}
    {/snippet}
  </ResponsiveTable>
  <div class="admin-table-footer"><span role="status">Showing {filtered.length} of {records.length} {section.label.toLowerCase()}</span>{#if query || status !== 'all'}<button onclick={resetFilters}>Reset filters</button>{/if}</div>
</section>

<Modal busy={Boolean(demo.saving)} bind:open={formOpen} title={`${editingId ? 'Edit' : 'Add'} ${section.singular}`} description={section.help}>
  <form id={`${uid}-form`} class="admin-form" onsubmit={save} novalidate><Input label="Name" bind:value={name} placeholder={section.placeholder} required maxlength={60} {error} /><Input label="Description (optional)" bind:value={description} placeholder="A short, helpful description" maxlength={120} /><p class="admin-form-note">{editingId ? 'Update this record without creating a duplicate.' : 'New records are active by default.'}</p></form>
  {#snippet footer()}<Button disabled={Boolean(demo.saving)} variant="outline" onclick={() => formOpen = false}>Cancel</Button><Button loading={Boolean(demo.saving)} disabled={demo.canManage === false} type="submit" form={`${uid}-form`}><Icon name="Check" size={15} />{editingId ? 'Save changes' : `Add ${section.singular}`}</Button>{/snippet}
</Modal>

<Modal busy={Boolean(demo.saving)} bind:open={confirmOpen} title={`Deactivate ${pending?.name ?? 'record'}?`} description="Keep the record, change its status.">
  <p class="admin-confirm-copy"><strong>{pending?.name}</strong> will remain in this list as inactive. You can activate it again whenever needed.</p>
  {#if error}<p class="request-error" role="alert">{error}</p>{/if}
  {#snippet footer()}<Button disabled={Boolean(demo.saving)} variant="outline" onclick={() => confirmOpen = false}>Keep active</Button><Button loading={Boolean(demo.saving)} disabled={demo.canManage === false} variant="danger" onclick={deactivate}>Deactivate</Button>{/snippet}
</Modal>

<Modal busy={Boolean(demo.saving)} bind:open={deleteOpen} title={`Delete ${deleteTarget?.name ?? 'record'}?`} description="Only unused records can be permanently deleted.">
  <p class="admin-confirm-copy">This permanently removes <strong>{deleteTarget?.name}</strong> from {section.label.toLowerCase()}. If it is used in any past entry, deletion is blocked and you can deactivate it instead.</p>
  {#if deleteError}<p class="request-error" role="alert">{deleteError}</p>{/if}
  {#snippet footer()}<Button disabled={Boolean(demo.saving)} variant="outline" onclick={() => deleteOpen = false}>Cancel</Button><Button loading={Boolean(demo.saving)} disabled={demo.canManage === false} variant="danger" onclick={confirmDelete}>Delete</Button>{/snippet}
</Modal>

<TableReportModal
  bind:open={reportOpen}
  title={`${section.label} report`}
  subtitle={section.description}
  filters={`Status: ${status}${query ? ` · Search: "${query}"` : ''}`}
  summary={[
    { label: 'Shown', value: String(filtered.length) },
    { label: 'Active', value: String(filtered.filter(r => r.active).length) }
  ]}
  columns={[
    { key: 'name', label: 'Name' },
    { key: 'description', label: 'Description' },
    { key: 'status', label: 'Status' }
  ]}
  rows={reportOpen ? filtered.map(r => ({ id: r.id, name: r.name, description: r.description || '—', status: r.active ? 'Active' : 'Inactive' })) : []}
/>

<style>
  .head-right { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; }
  .delete-action { color: var(--danger); }
</style>
