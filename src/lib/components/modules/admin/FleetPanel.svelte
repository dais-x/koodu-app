<script>
  import Icon from '$lib/components/ui/Icon.svelte';
  import Button from '$lib/components/ui/Button.svelte';
  import Input from '$lib/components/ui/Input.svelte';
  import Select from '$lib/components/ui/Select.svelte';
  import Badge from '$lib/components/ui/Badge.svelte';
  import StatusBadge from '$lib/components/ui/StatusBadge.svelte';
  import Modal from '$lib/components/ui/Modal.svelte';
  import ResponsiveTable from '$lib/components/ui/ResponsiveTable.svelte';
  import MasterDataPanel from './MasterDataPanel.svelte';
  import SegmentedControl from '$lib/components/ui/SegmentedControl.svelte';
  import { driverSection } from '$lib/mock/admin.js';
  import { getFarmDemo } from '$lib/stores/context.js';
  let { onnotify = () => {} } = $props();
  const demo = getFarmDemo();
  const uid = $props.id();
  const columns = [{ key: 'registration', label: 'Vehicle' }, { key: 'driver', label: 'Assigned driver' }, { key: 'status', label: 'Status' }, { key: 'actions', label: 'Actions' }];
  const statuses = [{ value: 'all', label: 'All statuses' }, { value: 'active', label: 'Active' }, { value: 'inactive', label: 'Inactive' }];
  let view = $state('vehicles');
  let query = $state('');
  let status = $state('all');
  let formOpen = $state(false);
  let editingId = $state('');
  let registration = $state('');
  let name = $state('');
  let driverId = $state('unassigned');
  let errors = $state({});
  let confirmOpen = $state(false);
  let pending = $state(null);
  const driverName = id => demo.masters.drivers.find(driver => driver.id === id)?.name ?? 'Unassigned';
  let vehicles = $derived(demo.masters.vehicles);
  let filtered = $derived(vehicles.filter(vehicle => `${vehicle.registration} ${vehicle.name} ${driverName(vehicle.driverId)}`.toLowerCase().includes(query.toLowerCase().trim()) && (status === 'all' || vehicle.active === (status === 'active'))));
  let drivers = $derived([{ value: 'unassigned', label: 'Assign later' }, ...demo.masters.drivers.filter(driver => driver.active || driver.id === driverId).map(driver => ({ value: driver.id, label: `${driver.name}${driver.active ? '' : ' (inactive)'}` }))]);
  let activeCount = $derived(vehicles.filter(vehicle => vehicle.active).length);
  let viewOptions = $derived([{ value: 'vehicles', label: 'Vehicles', icon: 'Truck', meta: vehicles.length }, { value: 'drivers', label: 'Drivers', icon: 'UsersRound', meta: demo.masters.drivers.length }]);

  function startEdit(vehicle = null) {
    editingId = vehicle?.id ?? '';
    registration = vehicle?.registration ?? '';
    name = vehicle?.name ?? '';
    driverId = vehicle?.driverId || 'unassigned';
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
    const result = await demo.saveMaster('vehicles', { id: editingId || undefined, registration: cleaned, name: name.trim(), driverId: driverId === 'unassigned' ? '' : driverId });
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
</script>

<div class="fleet-view"><SegmentedControl bind:value={view} options={viewOptions} label="Fleet reference data" /></div>

{#if view === 'drivers'}<MasterDataPanel section={driverSection} {onnotify} />
{:else}
  <section class="panel" aria-labelledby={`${uid}-heading`}>
    <div class="panel-heading"><div><h2 id={`${uid}-heading`}>Vehicle register</h2><p>Add your vehicles and choose their drivers in one place.</p></div><Badge tone="success">{activeCount} active</Badge></div>
    <div class="admin-toolbar"><div class="admin-search"><Input label="Search vehicles or drivers" type="search" bind:value={query} placeholder="Registration, vehicle or driver…" /></div><div class="admin-filter"><Select label="Status" bind:value={status} options={statuses} /></div><div class="toolbar-action"><Button disabled={demo.canManage === false || Boolean(demo.saving)} mobileAction="Add vehicle" onclick={() => startEdit()}><Icon name="Plus" size={16} />Add vehicle</Button></div></div>
    <ResponsiveTable rows={filtered} {columns} caption="Vehicle register" emptyTitle="No vehicles found" emptyDescription="Try a different search, reset filters, or add a vehicle.">
      {#snippet cellContent(vehicle, column)}
        {#if column.key === 'registration'}<span class="admin-record-name">{vehicle.registration}</span><span class="admin-record-description">{vehicle.name || 'No vehicle label added'}</span>
        {:else if column.key === 'driver'}<span class:unassigned={!vehicle.driverId}>{driverName(vehicle.driverId)}</span>{#if vehicle.driverId && !demo.masters.drivers.find(driver => driver.id === vehicle.driverId)?.active}<span class="admin-record-description">Inactive driver · update assignment</span>{/if}
        {:else if column.key === 'status'}<StatusBadge active={vehicle.active} />
        {:else}<div class="admin-row-actions"><button disabled={demo.canManage === false || Boolean(demo.saving)} onclick={() => startEdit(vehicle)} aria-label={`Edit ${vehicle.registration}`}><Icon name="Pencil" size={13} />Edit / assign</button><button disabled={demo.canManage === false || Boolean(demo.saving)} onclick={() => requestToggle(vehicle)} aria-label={`${vehicle.active ? 'Deactivate' : 'Activate'} ${vehicle.registration}`}><Icon name="Power" size={13} />{vehicle.active ? 'Deactivate' : 'Activate'}</button></div>{/if}
      {/snippet}
    </ResponsiveTable>
    <div class="admin-table-footer"><span role="status">Showing {filtered.length} of {vehicles.length} vehicles</span>{#if query || status !== 'all'}<button onclick={() => { query = ''; status = 'all'; }}>Reset filters</button>{:else}<span>Driver names are managed in the Drivers tab.</span>{/if}</div>
  </section>
{/if}

<Modal busy={Boolean(demo.saving)} bind:open={formOpen} title={editingId ? 'Edit vehicle & assignment' : 'Add vehicle'} description="Register a vehicle and choose its assigned driver.">
  <form id={`${uid}-form`} class="admin-form" onsubmit={save} novalidate><Input label="Registration number" bind:value={registration} placeholder="e.g. KL 07 CN 4821" required maxlength={20} error={errors.registration} hint="Use the registration shown on the vehicle." /><Input label="Vehicle label (optional)" bind:value={name} placeholder="e.g. Farm pickup" maxlength={60} /><Select label="Assigned driver" bind:value={driverId} options={drivers} /><p class="admin-form-note">Choose a driver or select “Assign later”. You can change this anytime.</p></form>
  {#snippet footer()}<Button disabled={Boolean(demo.saving)} variant="outline" onclick={() => formOpen = false}>Cancel</Button><Button loading={Boolean(demo.saving)} disabled={demo.canManage === false} type="submit" form={`${uid}-form`}><Icon name="Check" size={15} />{editingId ? 'Save changes' : 'Add vehicle'}</Button>{/snippet}
</Modal>

<Modal busy={Boolean(demo.saving)} bind:open={confirmOpen} title={`Deactivate ${pending?.registration ?? 'vehicle'}?`} description="The vehicle stays in your register.">
  <p class="admin-confirm-copy">This changes the vehicle’s status to inactive. Its details and driver assignment are kept, and you can activate it again.</p>
  {#if errors.record}<p class="request-error" role="alert">{errors.record}</p>{/if}
  {#snippet footer()}<Button disabled={Boolean(demo.saving)} variant="outline" onclick={() => confirmOpen = false}>Keep active</Button><Button loading={Boolean(demo.saving)} disabled={demo.canManage === false} variant="danger" onclick={deactivate}>Deactivate vehicle</Button>{/snippet}
</Modal>

<style>
  .fleet-view { margin-bottom: 16px; }
  .unassigned { color: var(--warning); }
</style>
