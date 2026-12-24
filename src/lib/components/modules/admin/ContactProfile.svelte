<script>
  import { resolve } from '$app/paths';
  import { onMount, tick } from 'svelte';
  import '$lib/styles/report.css';
  import Icon from '$lib/components/ui/Icon.svelte';
  import Button from '$lib/components/ui/Button.svelte';
  import Input from '$lib/components/ui/Input.svelte';
  import Textarea from '$lib/components/ui/Textarea.svelte';
  import Checkbox from '$lib/components/ui/Checkbox.svelte';
  import StatusBadge from '$lib/components/ui/StatusBadge.svelte';
  import EmptyState from '$lib/components/ui/EmptyState.svelte';
  import ResponsiveTable from '$lib/components/ui/ResponsiveTable.svelte';
  import TableReportModal from '$lib/components/ui/TableReportModal.svelte';
  import Modal from '$lib/components/ui/Modal.svelte';
  import ManualTransactionEditor from '$lib/components/modules/report/ManualTransactionEditor.svelte';
  import AdvanceEditor from '$lib/components/modules/report/AdvanceEditor.svelte';
  import { getFarmDemo } from '$lib/stores/context.js';
  import { localDateKey } from '$lib/utils/attendance.js';
  import { formatDate, formatPaise } from '$lib/utils/format.js';
  import { contactLabel, contactTransactions, transactionSummary } from '$lib/utils/people.js';
  import { purchaseBalance } from '$lib/utils/purchases.js';
  import { saleBalance } from '$lib/utils/sales.js';

  let { contactId, onback = () => {}, onnotify = () => {} } = $props();
  const demo = getFarmDemo();
  const uid = $props.id();
  const txColumns = [
    { key: 'date', label: 'Date' },
    { key: 'details', label: 'Transaction' },
    { key: 'mode', label: 'Mode / type' },
    { key: 'amount', label: 'Amount', align: 'right' }
  ];

  let reportOpen = $state(false);
  let editOpen = $state(false);
  let editName = $state('');
  let editDetails = $state('');
  let editGpayLast4 = $state('');
  let editActive = $state(true);
  let editErrors = $state({});
  let transactionEditor = $state();
  let advanceEditor = $state();

  let contact = $derived(demo.contacts.find(item => item.id === contactId));
  let transactions = $derived(contact ? contactTransactions(contactId, demo) : []);
  let txSummary = $derived(transactionSummary(transactions));
  let purchaseDuePaise = $derived(
    demo.purchases
      .filter(p => p.contactId === contactId)
      .reduce((sum, p) => sum + purchaseBalance(p, demo.vendorPayments).duePaise, 0)
  );
  let saleDuePaise = $derived(
    demo.sales
      .filter(s => s.contactId === contactId)
      .reduce((sum, s) => sum + saleBalance(s, demo.salePayments).duePaise, 0)
  );
  let netLabel = $derived(txSummary.netPaise > 0 ? 'Receivable' : txSummary.netPaise < 0 ? 'Payable (owed)' : 'Settled');

  onMount(() => {
    const now = localDateKey();
    demo.initializeReport(now);
  });

  function startEdit() {
    if (!contact) return;
    editName = contact.name;
    editDetails = contact.details ?? '';
    editGpayLast4 = contact.gpayLast4 ?? '';
    editActive = contact.active !== false;
    editErrors = {};
    editOpen = true;
  }

  async function saveEdit(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const result = await demo.saveContact({
      id: contactId,
      name: editName,
      details: editDetails,
      gpayLast4: editGpayLast4,
      active: editActive
    });
    if (!result.ok) {
      editErrors = result.errors;
      await tick();
      form.querySelector('[aria-invalid="true"], [role="alert"]')?.focus();
      return;
    }
    editOpen = false;
    onnotify(`${contactLabel(result.record)} updated.`);
  }

  function recordTx() { transactionEditor.show('', { contactId }); }
  function recordAdv() { advanceEditor.show('', localDateKey(), { contactId }); }
</script>

{#if !contact}
  <div class="profile-missing panel">
    <EmptyState title="This F. contact is no longer available" description="Return to F. Contacts and choose another contact." />
    <Button variant="outline" onclick={onback}><Icon name="ChevronLeft" size={16} />Back to F. Contacts</Button>
  </div>
{:else}
  <nav class="profile-breadcrumb" aria-label="Breadcrumb">
    <button class="profile-back" onclick={onback}><Icon name="ChevronLeft" size={16} />Back to F. Contacts</button>
    <span aria-hidden="true">/</span><span>F. Contacts</span><span aria-hidden="true">/</span><span aria-current="page">{contactLabel(contact)}</span>
  </nav>

  <section class="panel profile-panel" aria-labelledby={`${uid}-heading`}>
    <header class="profile-header">
      <div class="profile-identity">
        <div class="profile-title-line"><h2 id={`${uid}-heading`}>{contactLabel(contact)}</h2><StatusBadge active={contact.active !== false} /></div>
        <p class="profile-code">
          {contact.code} · F. contact (Vendor / Customer / Finance)
          {#if contact.gpayLast4} · GPay ••••{contact.gpayLast4}{/if}
          {#if contact.details} · {contact.details}{/if}
        </p>
      </div>
      <div class="profile-actions">
        <Button variant="outline" onclick={() => reportOpen = true}><Icon name="Printer" size={15} />Print report</Button>
        <Button variant="outline" disabled={demo.canManage === false} onclick={startEdit}><Icon name="Pencil" size={15} />Edit contact</Button>
        <Button variant="outline" onclick={recordAdv} disabled={demo.canWrite === false || contact.active === false}><Icon name="Plus" size={15} />Record advance</Button>
        <Button mobileAction="Record entry" onclick={recordTx} disabled={demo.canWrite === false || contact.active === false}><Icon name="Plus" size={15} />Record entry</Button>
      </div>
    </header>

    {#if contact.active === false}
      <p class="profile-note">This F. contact is inactive. Past bills, sales and transactions stay visible.</p>
    {/if}

    <div class="profile-stats" aria-label={`Summary for ${contactLabel(contact)}`}>
      <div><span>Paid out</span><strong>{formatPaise(txSummary.paidPaise)}</strong><small>Bills, advances &amp; entries</small></div>
      <div><span>Received</span><strong>{formatPaise(txSummary.receivedPaise)}</strong><small>Sales, advances &amp; entries</small></div>
      <div><span>Purchase bill due</span><strong class={purchaseDuePaise > 0 ? 'tx-out-warn' : ''}>{formatPaise(purchaseDuePaise)}</strong><small><a href={resolve(`/purchases?contact=${encodeURIComponent(contact.id)}`)}>View bills</a></small></div>
      <div><span>Sale bill due</span><strong class={saleDuePaise > 0 ? 'tx-in' : ''}>{formatPaise(saleDuePaise)}</strong><small><a href={resolve('/sales')}>View sales</a></small></div>
    </div>

    <section class="profile-section" aria-labelledby={`${uid}-tx-heading`}>
      <div class="profile-section-heading">
        <div><h2 id={`${uid}-tx-heading`}>Transaction history</h2><p>Every sale receipt, bill payment, advance and manual entry with {contactLabel(contact)}.</p></div>
        <a class="profile-link" href={resolve('/')}>Open Daily book</a>
      </div>
      <ResponsiveTable
        alwaysTable
        rows={transactions}
        columns={txColumns}
        caption={`Transaction history for ${contactLabel(contact)}`}
        emptyTitle="No transactions yet"
        emptyDescription="Use Record entry or Record advance above, or record a sale/purchase for this contact."
      >
        {#snippet cellContent(tx, column)}
          {#if column.key === 'date'}<span class="trip-date">{formatDate(tx.date)}</span>
          {:else if column.key === 'details'}<strong class="tx-title">{tx.title}</strong><span class="tx-sub">{tx.subtitle}</span>
          {:else if column.key === 'mode'}<span class="tx-type">{tx.typeLabel}</span><span class="tx-sub">{tx.modeName}</span>
          {:else}<strong class={['profile-money', { 'tx-in': tx.direction === 'in', 'tx-out': tx.direction === 'out' }]}>{tx.direction === 'in' ? '+' : '−'}{formatPaise(tx.amountPaise)}</strong><span class="tx-sub">{tx.status}</span>{/if}
        {/snippet}
      </ResponsiveTable>
    </section>
  </section>

  <Modal busy={Boolean(demo.saving)} bind:open={editOpen} title="Edit F. contact" description={contact.code}>
    <form id={`${uid}-edit-form`} class="admin-form" onsubmit={saveEdit} novalidate>
      <Input label="Name" bind:value={editName} required maxlength={80} placeholder="e.g. CP Feed or Biju" error={editErrors.name} autocomplete="off" hint="Shown as F.{editName.trim() || 'Name'}." />
      <Input label="GPay account last 4 digits (optional)" bind:value={editGpayLast4} maxlength={4} inputmode="numeric" placeholder="e.g. 4821" error={editErrors.gpayLast4} hint="Last 4 digits shown in GPay for quick verification." />
      <Textarea label="Phone / details (optional)" bind:value={editDetails} maxlength={500} placeholder="Phone or note" error={editErrors.details} />
      <Checkbox label="Active" bind:checked={editActive} />
      {#if editErrors.record}<p class="request-error" role="alert">{editErrors.record}</p>{/if}
    </form>
    {#snippet footer()}<Button disabled={Boolean(demo.saving)} variant="outline" onclick={() => editOpen = false}>Cancel</Button><Button loading={Boolean(demo.saving)} disabled={demo.canManage === false} type="submit" form={`${uid}-edit-form`}><Icon name="Check" size={15} />Save changes</Button>{/snippet}
  </Modal>

  <ManualTransactionEditor bind:this={transactionEditor} {onnotify} />
  <AdvanceEditor bind:this={advanceEditor} {onnotify} />

  <TableReportModal
    bind:open={reportOpen}
    title={`${contactLabel(contact)} · Ledger`}
    subtitle={`${contact.code} · F. contact`}
    filters="All transactions"
    summary={[
      { label: 'Paid out', value: formatPaise(txSummary.paidPaise) },
      { label: 'Received', value: formatPaise(txSummary.receivedPaise) },
      { label: 'Purchase bill due', value: formatPaise(purchaseDuePaise) },
      { label: 'Sale bill due', value: formatPaise(saleDuePaise), detail: netLabel }
    ]}
    columns={[
      { key: 'date', label: 'Date' },
      { key: 'type', label: 'Type' },
      { key: 'title', label: 'Description' },
      { key: 'mode', label: 'Mode' },
      { key: 'amount', label: 'Amount', align: 'right' }
    ]}
    rows={reportOpen ? transactions.map(t => ({
      id: t.id,
      date: formatDate(t.date),
      type: t.typeLabel,
      title: t.title,
      mode: t.modeName,
      amount: `${t.direction === 'in' ? '+' : '−'}${formatPaise(t.amountPaise)}`
    })) : []}
  />
{/if}

<style>
  .profile-missing { padding: 24px; display: flex; flex-direction: column; align-items: flex-start; gap: 16px; }
  .profile-breadcrumb { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin-bottom: 14px; font-size: var(--phone-label, 12px); color: var(--muted); }
  .profile-back { display: inline-flex; align-items: center; gap: 4px; min-height: 36px; padding: 0 6px 0 0; border: 0; background: transparent; color: var(--forest); font-weight: 500; cursor: pointer; }
  .profile-header { display: flex; flex-wrap: wrap; align-items: flex-start; justify-content: space-between; gap: 16px; padding: 20px 24px; border-bottom: 1px solid var(--border); }
  .profile-title-line { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; }
  .profile-code { color: var(--muted); font-size: var(--phone-label, 12px); margin-top: 6px; }
  .profile-actions { display: flex; flex-wrap: wrap; gap: 8px; }
  .profile-note { margin: 14px 24px 0; color: var(--muted); font-size: var(--phone-label, 12px); }
  .profile-stats { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); border-bottom: 1px solid var(--border); }
  .profile-stats > div { min-width: 0; padding: 18px 20px; border-right: 1px solid var(--border); }
  .profile-stats > div:last-child { border-right: 0; }
  .profile-stats span { display: block; font-size: var(--phone-caption, 11px); color: var(--muted); margin-bottom: 6px; }
  .profile-stats strong { display: block; font-size: clamp(16px, 1.5vw, 20px); font-variant-numeric: tabular-nums; }
  .profile-stats small { display: block; margin-top: 4px; font-size: var(--phone-caption, 11px); color: var(--muted); }
  .profile-stats small a { color: var(--forest); text-decoration: underline; }
  .profile-section { padding: 20px 24px 24px; }
  .profile-section-heading { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 14px; }
  .profile-section-heading p { color: var(--muted); font-size: var(--phone-label, 12px); margin-top: 4px; }
  .profile-link { color: var(--forest); font-size: var(--phone-label, 12px); text-decoration: underline; }
  .trip-date { font-variant-numeric: tabular-nums; }
  .tx-title { display: block; font-weight: 500; }
  .tx-type { display: block; font-size: var(--phone-label, 12px); }
  .tx-sub { display: block; font-size: var(--phone-caption, 11px); color: var(--muted); margin-top: 2px; }
  .profile-money { font-variant-numeric: tabular-nums; }
  .tx-in { color: var(--forest); }
  .tx-out { color: var(--ink); }
  .tx-out-warn { color: var(--warning, #9a6700); }
  @media (max-width: 760px) {
    .profile-stats { grid-template-columns: 1fr 1fr; }
    .profile-stats > div:nth-child(2) { border-right: 0; }
    .profile-stats > div:nth-child(-n+2) { border-bottom: 1px solid var(--border); }
  }
</style>
