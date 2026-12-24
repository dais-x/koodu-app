<script>
  import { resolve } from '$app/paths';
  import { goto } from '$app/navigation';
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
  import { employeeTransactions, hasFinanceTag, normalizePartyKey, personLabel, transactionSummary } from '$lib/utils/people.js';
  import { vendorPayables } from '$lib/utils/purchases.js';
  import { saleBalance } from '$lib/utils/sales.js';
  import { formatPaise } from '$lib/utils/format.js';
  let { onnotify = () => {}, onopenperson = () => {} } = $props();
  const demo = getFarmDemo();
  const uid = $props.id();
  const columns = [
    { key: 'name', label: 'Name' },
    { key: 'paid', label: 'Paid out', align: 'right' },
    { key: 'received', label: 'Received', align: 'right' },
    { key: 'due', label: 'Bill due', align: 'right' },
    { key: 'status', label: 'Status' },
    { key: 'actions', label: 'Actions' }
  ];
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

  let unifiedRows = $derived.by(() => {
    const financePeople = demo.employees.filter(hasFinanceTag);
    const vendorSummaries = vendorPayables({ purchases: demo.purchases, payments: demo.vendorPayments, vendors: demo.vendors });
    const vendorByKey = new Map(vendorSummaries.map(v => [normalizePartyKey(v.name), v]));
    const customerTotalsByKey = new Map();
    for (const c of demo.customers) {
      const key = normalizePartyKey(c.name);
      const sales = demo.sales.filter(s => s.customerId === c.id);
      let receivedPaise = 0;
      for (const s of sales) receivedPaise += saleBalance(s, demo.salePayments).receivedPaise;
      const existing = customerTotalsByKey.get(key);
      customerTotalsByKey.set(key, {
        id: c.id,
        name: c.name,
        contact: c.contact || existing?.contact || '',
        receivedPaise: (existing?.receivedPaise ?? 0) + receivedPaise
      });
    }
    const handledKeys = new Set();
    const list = financePeople.map(person => {
      const key = normalizePartyKey(person.name);
      handledKeys.add(key);
      const tx = transactionSummary(employeeTransactions(person.id, demo));
      const vMatch = vendorByKey.get(key) ?? null;
      const cMatch = customerTotalsByKey.get(key) ?? null;
      return {
        id: `person:${person.id}`,
        personId: person.id,
        vendorId: vMatch?.id ?? '',
        isPerson: true,
        person,
        name: personLabel(person),
        details: person.details || vMatch?.contact || cMatch?.contact || '',
        paidPaise: tx.paidPaise,
        receivedPaise: tx.receivedPaise,
        duePaise: vMatch?.duePaise ?? 0,
        active: person.active
      };
    });
    for (const v of vendorSummaries) {
      const key = normalizePartyKey(v.name);
      if (handledKeys.has(key)) continue;
      handledKeys.add(key);
      const cMatch = customerTotalsByKey.get(key) ?? null;
      list.push({
        id: `vendor:${v.id}`,
        personId: '',
        vendorId: v.id,
        isPerson: false,
        person: null,
        name: v.name,
        details: v.contact || cMatch?.contact || '',
        paidPaise: v.paidPaise,
        receivedPaise: cMatch?.receivedPaise ?? 0,
        duePaise: v.duePaise,
        active: true
      });
    }
    for (const [key, c] of customerTotalsByKey) {
      if (handledKeys.has(key)) continue;
      handledKeys.add(key);
      list.push({
        id: `customer:${c.id}`,
        personId: '',
        vendorId: '',
        isPerson: false,
        person: null,
        name: c.name,
        details: c.contact || '',
        paidPaise: 0,
        receivedPaise: c.receivedPaise,
        duePaise: 0,
        active: true
      });
    }
    return list.sort((a, b) => a.name.localeCompare(b.name));
  });

  let rows = $derived(unifiedRows.filter(row => `${row.name} ${row.details}`.toLowerCase().includes(query.trim().toLowerCase())));
  let reportRows = $derived(reportOpen ? rows.map(row => ({
    id: row.id,
    name: row.name,
    paid: formatPaise(row.paidPaise),
    received: formatPaise(row.receivedPaise),
    due: formatPaise(row.duePaise),
    status: row.active ? 'Active' : 'Inactive'
  })) : []);

  function edit(person = null) {
    id = person?.id ?? '';
    name = person?.name ?? '';
    details = person?.details ?? '';
    active = person?.active !== false;
    errors = {};
    open = true;
  }

  function openRow(row) {
    if (row.isPerson) onopenperson(row.personId);
    else if (row.vendorId) void goto(resolve(`/purchases?vendor=${encodeURIComponent(row.vendorId)}`));
    else void goto(resolve('/sales'));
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
    onnotify(`${personLabel(result.record)} ${id ? 'updated' : 'added'}.`);
  }

  async function toggle(person) {
    const result = await demo.saveEmployee({ ...person, active: !person.active });
    if (!result.ok) { onnotify(result.errors?.record || 'Unable to update this contact.', 'error'); return; }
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
      deleteError = result.error || result.errors?.record || 'Unable to delete this contact.';
      return;
    }
    onnotify(`${personLabel(deleteTarget)} deleted.`);
    deleteOpen = false;
    deleteTarget = null;
  }
</script>

<section class="panel" aria-labelledby={`${uid}-heading`}>
  <div class="panel-heading">
    <div><h2 id={`${uid}-heading`}>F. Contacts</h2><p>Everyone you buy from, sell to, or deal with (vendors, customers &amp; finance).</p></div>
    <div class="head-right"><Badge tone="success">{rows.length} listed</Badge><Button variant="outline" onclick={() => reportOpen = true}><Icon name="Printer" size={16} />Print</Button></div>
  </div>
  <div class="admin-toolbar">
    <div class="admin-search"><Input label="Search F. contacts" type="search" bind:value={query} placeholder="Name or phone…" /></div>
    <div class="toolbar-action"><Button disabled={demo.canManage === false || Boolean(demo.saving)} mobileAction="Add F. contact" onclick={() => edit()}><Icon name="Plus" size={16} />Add F. contact</Button></div>
  </div>
  <ResponsiveTable alwaysTable {rows} {columns} caption="F. contacts (vendors, customers and finance)" emptyTitle="No F. contacts" emptyDescription="Add anyone you buy from, sell to, or deal with.">
    {#snippet cellContent(row, column)}
      {#if column.key === 'name'}
        <button type="button" class="person-open" onclick={() => openRow(row)}>
          <span class="admin-record-name">{row.name}</span>
          {#if row.details}<span class="admin-record-description">{row.details}</span>{/if}
        </button>
      {:else if column.key === 'paid'}<span class="purchase-money">{formatPaise(row.paidPaise)}</span>
      {:else if column.key === 'received'}<span class="purchase-money">{formatPaise(row.receivedPaise)}</span>
      {:else if column.key === 'due'}<strong class={['purchase-money', { 'purchase-warning': row.duePaise > 0 }]}>{formatPaise(row.duePaise)}</strong>
      {:else if column.key === 'status'}<StatusBadge active={row.active} />
      {:else if row.isPerson}
        <div class="admin-row-actions">
          <button disabled={demo.canManage === false || Boolean(demo.saving)} onclick={() => edit(row.person)} aria-label={`Edit ${row.name}`}><Icon name="Pencil" size={13} />Edit</button>
          <button disabled={demo.canManage === false || Boolean(demo.saving)} onclick={() => toggle(row.person)} aria-label={`${row.active ? 'Deactivate' : 'Activate'} ${row.name}`}><Icon name="Power" size={13} />{row.active ? 'Deactivate' : 'Activate'}</button>
          <button class="delete-action" disabled={demo.canManage === false || Boolean(demo.saving)} onclick={() => requestDelete(row.person)} aria-label={`Delete ${row.name}`}><Icon name="Trash2" size={13} />Delete</button>
        </div>
      {:else}
        <div class="admin-row-actions">
          <button onclick={() => openRow(row)} aria-label={`View records for ${row.name}`}><Icon name="ArrowUpRight" size={13} />Open</button>
        </div>
      {/if}
    {/snippet}
  </ResponsiveTable>
  <div class="admin-table-footer"><span role="status">Showing {rows.length} of {unifiedRows.length}</span>{#if query}<button onclick={() => query = ''}>Reset search</button>{/if}</div>
</section>

<Modal busy={Boolean(demo.saving)} bind:open title={id ? 'Edit F. contact' : 'Add F. contact'} description="Available in Sales, Purchases, and Daily book.">
  <form id={`${uid}-form`} class="admin-form" onsubmit={save} novalidate>
    <Input label="Name" bind:value={name} required maxlength={80} placeholder="e.g. CP Feed or Biju" error={errors.name} autocomplete="off" hint="Shown as F.{name.trim() || 'Name'}." />
    <Textarea label="Phone / details (optional)" bind:value={details} maxlength={500} placeholder="Phone or note" error={errors.details} />
    <Checkbox label="Active" bind:checked={active} />
    {#if errors.record}<p class="request-error" role="alert">{errors.record}</p>{/if}
  </form>
  {#snippet footer()}<Button disabled={Boolean(demo.saving)} variant="outline" onclick={() => open = false}>Cancel</Button><Button loading={Boolean(demo.saving)} disabled={demo.canManage === false} type="submit" form={`${uid}-form`}><Icon name="Check" size={15} />{id ? 'Save changes' : 'Add'}</Button>{/snippet}
</Modal>

<Modal busy={Boolean(demo.saving)} bind:open={deleteOpen} title={`Delete ${deleteTarget ? personLabel(deleteTarget) : 'contact'}?`} description="Only unused contacts can be permanently deleted.">
  <p class="admin-confirm-copy">This permanently removes <strong>{deleteTarget ? personLabel(deleteTarget) : 'this contact'}</strong>. If linked to any past entry, deactivate instead.</p>
  {#if deleteError}<p class="request-error" role="alert">{deleteError}</p>{/if}
  {#snippet footer()}<Button disabled={Boolean(demo.saving)} variant="outline" onclick={() => deleteOpen = false}>Cancel</Button><Button loading={Boolean(demo.saving)} disabled={demo.canManage === false} variant="danger" onclick={confirmDelete}>Delete</Button>{/snippet}
</Modal>

<TableReportModal
  bind:open={reportOpen}
  title="F. Contacts report"
  subtitle="Vendors, customers and finance contacts"
  filters={query ? `Search: "${query}"` : 'All contacts'}
  summary={[
    { label: 'Total listed', value: String(rows.length) },
    { label: 'Total bill due', value: formatPaise(rows.reduce((s, r) => s + r.duePaise, 0)) }
  ]}
  columns={[
    { key: 'name', label: 'Name' },
    { key: 'paid', label: 'Paid out', align: 'right' },
    { key: 'received', label: 'Received', align: 'right' },
    { key: 'due', label: 'Bill due', align: 'right' },
    { key: 'status', label: 'Status' }
  ]}
  rows={reportRows}
/>

<style>
  .head-right { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; }
  .person-open { display: block; width: 100%; min-height: 36px; padding: 0; border: 0; background: transparent; text-align: left; color: inherit; }
  .person-open:hover .admin-record-name { color: var(--forest); text-decoration: underline; }
  .delete-action { color: var(--danger); }
</style>
