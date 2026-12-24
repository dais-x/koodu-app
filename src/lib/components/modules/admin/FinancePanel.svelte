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
  import ContactProfile from './ContactProfile.svelte';
  import { getFarmDemo } from '$lib/stores/context.js';
  import { contactLabel, contactTransactions, transactionSummary } from '$lib/utils/people.js';
  import { purchaseBalance } from '$lib/utils/purchases.js';
  import { formatPaise } from '$lib/utils/format.js';

  let { onnotify = () => {}, contactId = '', onopencontact = () => {}, onclosecontact = () => {} } = $props();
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
  let gpayLast4 = $state('');
  let active = $state(true);
  let errors = $state({});

  let contactRows = $derived.by(() => {
    return demo.contacts
      .map(contact => {
        const tx = transactionSummary(contactTransactions(contact.id, demo));
        const duePaise = demo.purchases
          .filter(p => p.contactId === contact.id)
          .reduce((sum, p) => sum + purchaseBalance(p, demo.vendorPayments).duePaise, 0);
        return {
          id: contact.id,
          contact,
          label: contactLabel(contact),
          code: contact.code,
          details: contact.details ?? '',
          gpayLast4: contact.gpayLast4 ?? '',
          paidPaise: tx.paidPaise,
          receivedPaise: tx.receivedPaise,
          duePaise,
          active: contact.active !== false
        };
      })
      .sort((a, b) => a.label.localeCompare(b.label));
  });

  let rows = $derived(contactRows.filter(row => `${row.label} ${row.code} ${row.gpayLast4} ${row.details}`.toLowerCase().includes(query.trim().toLowerCase())));
  let reportRows = $derived(reportOpen ? rows.map(row => ({
    id: row.id,
    name: row.label,
    paid: formatPaise(row.paidPaise),
    received: formatPaise(row.receivedPaise),
    due: formatPaise(row.duePaise),
    status: row.active ? 'Active' : 'Inactive'
  })) : []);

  function edit(contact = null) {
    id = contact?.id ?? '';
    name = contact?.name ?? '';
    details = contact?.details ?? '';
    gpayLast4 = contact?.gpayLast4 ?? '';
    active = contact?.active !== false;
    errors = {};
    open = true;
  }

  async function save(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const result = await demo.saveContact({ id: id || undefined, name, details, gpayLast4, active });
    if (!result.ok) { errors = result.errors; await tick(); form.querySelector('[aria-invalid="true"], [role="alert"]')?.focus(); return; }
    open = false;
    query = '';
    onnotify(`${contactLabel(result.record)} ${id ? 'updated' : 'added'}.`);
  }

  async function toggle(contact) {
    const result = await demo.saveContact({ ...contact, active: contact.active === false });
    if (!result.ok) { onnotify(result.errors?.record || 'Unable to update this contact.', 'error'); return; }
    onnotify(`${contactLabel(result.record)} ${result.record.active !== false ? 'activated' : 'deactivated'}.`);
  }

  function requestDelete(contact) {
    deleteError = '';
    deleteTarget = contact;
    deleteOpen = true;
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    const result = await demo.removeContact(deleteTarget.id);
    if (result?.ok === false) {
      deleteError = result.error || result.errors?.record || 'Unable to delete this contact.';
      return;
    }
    onnotify(`${contactLabel(deleteTarget)} deleted.`);
    deleteOpen = false;
    deleteTarget = null;
  }
</script>

{#if contactId}
  {#key contactId}<ContactProfile {contactId} onback={onclosecontact} {onnotify} />{/key}
{:else}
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
          <button type="button" class="person-open" onclick={() => onopencontact(row.id)}>
            <span class="admin-record-name">{row.label}</span>
            <span class="admin-record-description">{row.code}{#if row.gpayLast4} · GPay ••••{row.gpayLast4}{/if}{#if row.details} · {row.details}{/if}</span>
          </button>
        {:else if column.key === 'paid'}<span class="purchase-money">{formatPaise(row.paidPaise)}</span>
        {:else if column.key === 'received'}<span class="purchase-money">{formatPaise(row.receivedPaise)}</span>
        {:else if column.key === 'due'}<strong class={['purchase-money', { 'purchase-warning': row.duePaise > 0 }]}>{formatPaise(row.duePaise)}</strong>
        {:else if column.key === 'status'}<StatusBadge active={row.active} />
        {:else}
          <div class="admin-row-actions">
            <button disabled={demo.canManage === false || Boolean(demo.saving)} onclick={() => edit(row.contact)} aria-label={`Edit ${row.label}`}><Icon name="Pencil" size={13} />Edit</button>
            <button disabled={demo.canManage === false || Boolean(demo.saving)} onclick={() => toggle(row.contact)} aria-label={`${row.active ? 'Deactivate' : 'Activate'} ${row.label}`}><Icon name="Power" size={13} />{row.active ? 'Deactivate' : 'Activate'}</button>
            <button class="delete-action" disabled={demo.canManage === false || Boolean(demo.saving)} onclick={() => requestDelete(row.contact)} aria-label={`Delete ${row.label}`}><Icon name="Trash2" size={13} />Delete</button>
          </div>
        {/if}
      {/snippet}
    </ResponsiveTable>
    <div class="admin-table-footer"><span role="status">Showing {rows.length} of {contactRows.length}</span>{#if query}<button onclick={() => query = ''}>Reset search</button>{/if}</div>
  </section>

  <Modal busy={Boolean(demo.saving)} bind:open title={id ? 'Edit F. contact' : 'Add F. contact'} description="Available in Sales, Purchases, and Daily book.">
    <form id={`${uid}-form`} class="admin-form" onsubmit={save} novalidate>
      <Input label="Name" bind:value={name} required maxlength={80} placeholder="e.g. CP Feed or Biju" error={errors.name} autocomplete="off" hint="Shown as F.{name.trim() || 'Name'}." />
      <Input label="GPay account last 4 digits (optional)" bind:value={gpayLast4} maxlength={4} inputmode="numeric" placeholder="e.g. 4821" error={errors.gpayLast4} hint="Last 4 digits shown in GPay for quick verification." />
      <Textarea label="Phone / details (optional)" bind:value={details} maxlength={500} placeholder="Phone or note" error={errors.details} />
      <Checkbox label="Active" bind:checked={active} />
      {#if errors.record}<p class="request-error" role="alert">{errors.record}</p>{/if}
    </form>
    {#snippet footer()}<Button disabled={Boolean(demo.saving)} variant="outline" onclick={() => open = false}>Cancel</Button><Button loading={Boolean(demo.saving)} disabled={demo.canManage === false} type="submit" form={`${uid}-form`}><Icon name="Check" size={15} />{id ? 'Save changes' : 'Add'}</Button>{/snippet}
  </Modal>

  <Modal busy={Boolean(demo.saving)} bind:open={deleteOpen} title={`Delete ${deleteTarget ? contactLabel(deleteTarget) : 'contact'}?`} description="Only unused contacts can be permanently deleted.">
    <p class="admin-confirm-copy">This permanently removes <strong>{deleteTarget ? contactLabel(deleteTarget) : 'this contact'}</strong>. If linked to any past sale, bill or entry, deactivate instead.</p>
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
{/if}

<style>
  .head-right { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; }
  .person-open { display: block; width: 100%; min-height: 36px; padding: 0; border: 0; background: transparent; text-align: left; color: inherit; }
  .person-open:hover .admin-record-name { color: var(--forest); text-decoration: underline; }
  .delete-action { color: var(--danger); }
</style>
