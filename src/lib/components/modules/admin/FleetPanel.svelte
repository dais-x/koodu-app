<script>
  import { resolve } from '$app/paths';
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
  let { onnotify = () => {} } = $props();
  const demo = getFarmDemo();
  const uid = $props.id();
  const columns = [{ key: 'registration', label: 'Vehicle' }, { key: 'trips', label: 'Trips logged', align: 'right' }, { key: 'status', label: 'Status' }, { key: 'actions', label: 'Actions' }];
  const statuses = [{ value: 'all', label: 'All statuses' }, { value: 'active', label: 'Active' }, { value: 'inactive', label: 'Inactive' }];
  let query = $state('');
  let status = $state('all');
  let formOpen = $state(false);
  let reportOpen = $state(false);
  let editingId = $state('');
  let registration = $state('');
  let name = $state('');
  let errors = $state({});
  let confirmOpen = $state(false);
  let deleteOpen = $state(false);
  let deleteTarget = $state(null);
  let deleteError = $state('');
  let pending = $state(null);
  let vehicles = $derived(demo.masters.vehicles);
  let filtered = $derived(vehicles.filter(vehicle => `${vehicle.registration} ${vehicle.name}`.toLowerCase().includes(query.toLowerCase().trim()) && (status === 'all' || vehicle.active === (status === 'active'))));
  let activeCount = $derived(vehicles.filter(vehicle => vehicle.active).length);
  let reportRows = $derived(reportOpen ? filtered.map(v => ({
    id: v.id,
    registration: v.registration,
    name: v.name || '—',
    trips: String(demo.trips.filter(t => t.vehicleId === v.id).length),
    status: v.active ? 'Active' : 'Inactive'
  })) : []);

  function startEdit(vehicle = null) {
    editingId = vehicle?.id ?? '';
    registration = vehicle?.registration ?? '';
    name = vehicle?.name ?? '';
    errors = {};
    formOpen = true;
  }

  async function save(event) {
    event.preventDefault();
    const cleaned = registration.toUpperCase().trim().replace(/\s+/g, ' ');
    const canonical = value => value.replace(/[^A-Z0-9]/g, '');
    errors = {
      registration: !cleaned ? 'Enter the vehicle registration.' : !/^[A-Z0-9 -]{5,20}$/.test(cleaned) ? 'Use 5–20 letters, numbers, spaces or hyphens.' : vehicles.some(vehicle => vehicle.id !== editingId && canonical(vehicle.registration) === canonical(cleaned)) ? 'This vehicle is already registered. Edit its existing record.' : ''
    };
    if (errors.registration) { event.currentTarget.querySelector('input')?.focus(); return; }
    const result = await demo.saveMaster('vehicles', { id: editingId || undefined, registration: cleaned, name: name.trim(), driverId: '' });
    if (result?.ok === false) { errors = { registration: result.error || result.errors?.record }; return; }
    formOpen = false;
    query = '';
    status = 'all';
    onnotify(`${cleaned} ${editingId ? 'updated' : 'added'}.`);
  }

  async function requestToggle(vehicle) {
    errors = {};
    if (!vehicle.active) { const result = await demo.toggleMaster('vehicles', vehicle.id); if (result?.ok === false) { onnotify(result.error, 'error'); return; } onnotify(`${vehicle.registration} activated.`); return; }
    pending = vehicle;
    confirmOpen = true;
  }

  async function deactivate() {
    if (!pending) return;
    const result = await demo.toggleMaster('vehicles', pending.id);
    if (result?.ok === false) { errors = { record: result.error }; return; }
    onnotify(`${pending.registration} deactivated.`);
    confirmOpen = false;
    pending = null;
  }
  function requestDelete(vehicle) {
    deleteError = '';
    deleteTarget = vehicle;
    deleteOpen = true;
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    const result = await demo.removeMaster('vehicles', deleteTarget.id);
    if (result?.ok === false) {
      deleteError = result.error || result.errors?.record || 'Unable to delete this vehicle.';
      return;
    }
    onnotify(`${deleteTarget.registration} deleted.`);
    deleteOpen = false;
    deleteTarget = null;
  }
</script>

<section class="panel" aria-labelledby={`${uid}-heading`}>
  <div class="panel-heading">
    <div><h2 id={`${uid}-heading`}>Vehicle register</h2><p>Add your farm vehicles. Driver, Loader 1 and Loader 2 are chosen per trip, not fixed to a vehicle.</p></div>
    <div class="head-right"><Badge tone="success">{activeCount} active</Badge><Button variant="outline" onclick={() => reportOpen = true}><Icon name="Printer" size={16} />Print report</Button></div>
  </div>
  <div class="admin-toolbar"><div class="admin-search"><Input label="Search vehicles" type="search" bind:value={query} placeholder="Registration or vehicle label…" /></div><div class="admin-filter"><Select label="Status" bind:value={status} options={statuses} /></div><div class="toolbar-action"><Button disabled={demo.canManage === false || Boolean(demo.saving)} mobileAction="Add vehicle" onclick={() => startEdit()}><Icon name="Plus" size={16} />Add vehicle</Button></div></div>
  <ResponsiveTable rows={filtered} {columns} caption="Vehicle register" emptyTitle="No vehicles found" emptyDescription="Try a different search, reset filters, or add a vehicle.">
    {#snippet cellContent(vehicle, column)}
      {#if column.key === 'registration'}<a class="vehicle-open" href={resolve(`/fleet?vehicle=${encodeURIComponent(vehicle.id)}`)}><span class="admin-record-name">{vehicle.registration}</span><span class="admin-record-description">{vehicle.name || 'No vehicle label added'}</span></a>
      {:else if column.key === 'trips'}<a class="vehicle-open" href={resolve(`/fleet?vehicle=${encodeURIComponent(vehicle.id)}`)}>{demo.trips.filter(t => t.vehicleId === vehicle.id).length} trips</a>
      {:else if column.key === 'status'}<StatusBadge active={vehicle.active} />
      {:else}<div class="admin-row-actions"><button disabled={demo.canManage === false || Boolean(demo.saving)} onclick={() => startEdit(vehicle)} aria-label={`Edit ${vehicle.registration}`}><Icon name="Pencil" size={13} />Edit</button><button disabled={demo.canManage === false || Boolean(demo.saving)} onclick={() => requestToggle(vehicle)} aria-label={`${vehicle.active ? 'Deactivate' : 'Activate'} ${vehicle.registration}`}><Icon name="Power" size={13} />{vehicle.active ? 'Deactivate' : 'Activate'}</button><button class="delete-action" disabled={demo.canManage === false || Boolean(demo.saving)} onclick={() => requestDelete(vehicle)} aria-label={`Delete ${vehicle.registration}`}><Icon name="Trash2" size={13} />Delete</button></div>{/if}
    {/snippet}
  </ResponsiveTable>
  <div class="admin-table-footer"><span role="status">Showing {filtered.length} of {vehicles.length} vehicles</span>{#if query || status !== 'all'}<button onclick={() => { query = ''; status = 'all'; }}>Reset filters</button>{:else}<span>Any active driver can be assigned when logging a trip.</span>{/if}</div>
</section>

<Modal busy={Boolean(demo.saving)} bind:open={formOpen} title={editingId ? 'Edit vehicle' : 'Add vehicle'} description="Register a vehicle. Crew members are selected individually on each trip.">
  <form id={`${uid}-form`} class="admin-form" onsubmit={save} novalidate><Input label="Registration number" bind:value={registration} placeholder="e.g. KL 07 CN 4821" required maxlength={20} error={errors.registration} hint="Use the registration shown on the vehicle." /><Input label="Vehicle label (optional)" bind:value={name} placeholder="e.g. Farm pickup" maxlength={60} /><p class="admin-form-note">Vehicles are not bound to a single driver. Pick Driver, Loader 1 and Loader 2 for each trip.</p></form>
  {#snippet footer()}<Button disabled={Boolean(demo.saving)} variant="outline" onclick={() => formOpen = false}>Cancel</Button><Button loading={Boolean(demo.saving)} disabled={demo.canManage === false} type="submit" form={`${uid}-form`}><Icon name="Check" size={15} />{editingId ? 'Save changes' : 'Add vehicle'}</Button>{/snippet}
</Modal>

<Modal busy={Boolean(demo.saving)} bind:open={confirmOpen} title={`Deactivate ${pending?.registration ?? 'vehicle'}?`} description="The vehicle stays in your register.">
  <p class="admin-confirm-copy">This changes the vehicle’s status to inactive. Its trip history is kept, and you can activate it again.</p>
  {#if errors.record}<p class="request-error" role="alert">{errors.record}</p>{/if}
  {#snippet footer()}<Button disabled={Boolean(demo.saving)} variant="outline" onclick={() => confirmOpen = false}>Keep active</Button><Button loading={Boolean(demo.saving)} disabled={demo.canManage === false} variant="danger" onclick={deactivate}>Deactivate vehicle</Button>{/snippet}
</Modal>

<Modal busy={Boolean(demo.saving)} bind:open={deleteOpen} title={`Delete ${deleteTarget?.registration ?? 'vehicle'}?`} description="Only unused vehicles can be permanently deleted.">
  <p class="admin-confirm-copy">This permanently removes <strong>{deleteTarget?.registration}</strong>. If it has any logged trips, deletion is blocked and you can deactivate it instead.</p>
  {#if deleteError}<p class="request-error" role="alert">{deleteError}</p>{/if}
  {#snippet footer()}<Button disabled={Boolean(demo.saving)} variant="outline" onclick={() => deleteOpen = false}>Cancel</Button><Button loading={Boolean(demo.saving)} disabled={demo.canManage === false} variant="danger" onclick={confirmDelete}>Delete</Button>{/snippet}
</Modal>

<TableReportModal
  bind:open={reportOpen}
  title="Vehicle register report"
  subtitle="Vehicles in Farm setup"
  filters={`Status: ${status}${query ? ` · Search: "${query}"` : ''}`}
  summary={[
    { label: 'Vehicles shown', value: String(filtered.length) },
    { label: 'Active', value: String(filtered.filter(v => v.active).length) }
  ]}
  columns={[
    { key: 'registration', label: 'Registration' },
    { key: 'name', label: 'Label' },
    { key: 'trips', label: 'Trips', align: 'right' },
    { key: 'status', label: 'Status' }
  ]}
  rows={reportRows}
/>

<style>
  .head-right { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; }
  .delete-action { color: var(--danger); }
  .vehicle-open { display: block; color: inherit; text-decoration: none; }
  .vehicle-open:hover .admin-record-name, a.vehicle-open:hover { color: var(--forest); text-decoration: underline; }
</style>
