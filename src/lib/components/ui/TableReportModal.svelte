<script>
  import { flushSync, tick } from 'svelte';
  import '$lib/styles/table-report.css';
  import Brand from '$lib/components/layout/Brand.svelte';
  import Button from './Button.svelte';
  import Icon from './Icon.svelte';
  import { formatDate } from '$lib/utils/format.js';
  import { localDateKey } from '$lib/utils/attendance.js';
  import { printReport } from '$lib/native/print.js';
  import { dialogMotion } from '$lib/utils/motion.js';

  let {
    open = $bindable(false),
    title = 'Report',
    subtitle = 'Koodu workspace report',
    filters = '',
    summary = [],
    columns = [],
    rows = [],
    note = 'Computer-generated report. Dates shown as DD/MM/YYYY.'
  } = $props();

  const uid = $props.id();
  let dialog;
  let printableEl = $state();
  let generatedDate = $state('');

  $effect(() => {
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
      return dialogMotion(dialog);
    } else if (!open && dialog.open) {
      dialog.close();
    }
  });

  function updateDate() {
    flushSync(() => {
      generatedDate = localDateKey();
    });
  }

  async function doPrint() {
    updateDate();
    await tick();
    try {
      await printReport(`Koodu - ${title}`, printableEl);
    } catch {
      window.print();
    }
  }
</script>

<svelte:window onbeforeprint={updateDate} />

<dialog
  bind:this={dialog}
  class="table-report-dialog"
  aria-labelledby={`${uid}-title`}
  oncancel={(e) => { e.preventDefault(); open = false; }}
  onclick={(e) => { if (e.target === dialog) open = false; }}
>
  <header class="dialog-header">
    <div>
      <h2 id={`${uid}-title`}>{title}</h2>
      <p>{subtitle}</p>
    </div>
    <button type="button" class="icon-button" aria-label="Close report preview" onclick={() => open = false}>
      <Icon name="X" size={18} />
    </button>
  </header>

  <div class="dialog-body">
    {#if open}
      <div class="table-report-printable" bind:this={printableEl}>
      <div class="trp-brand">
        <Brand small />
        <div class="trp-title">
          <p class="trp-eyebrow">KOODU REPORT</p>
          <h3>{title}</h3>
          <span>{subtitle}</span>
        </div>
      </div>

      <div class="trp-meta">
        <div>
          <span class="trp-label">FILTERS / SCOPE</span>
          <p>{filters || 'All displayed records'}</p>
        </div>
        <div class="trp-right">
          <span class="trp-label">GENERATED ON</span>
          <p>{formatDate(generatedDate || localDateKey())}</p>
        </div>
      </div>

      {#if summary.length}
        <div class="trp-summary" style:--summary-cols={Math.min(summary.length, 4)}>
          {#each summary as item (item.label)}
            <div>
              <span>{item.label}</span>
              <strong>{item.value}</strong>
              {#if item.detail}<small>{item.detail}</small>{/if}
            </div>
          {/each}
        </div>
      {/if}

      <div class="trp-table-wrap">
        {#if rows.length}
          <table>
            <thead>
              <tr>
                {#each columns as col (col.key)}
                  <th scope="col" class:num={col.align === 'right'}>{col.label}</th>
                {/each}
              </tr>
            </thead>
            <tbody>
              {#each rows as row, index (row.id ?? index)}
                <tr>
                  {#each columns as col (col.key)}
                    <td class:num={col.align === 'right'}>{row[col.key] ?? '—'}</td>
                  {/each}
                </tr>
              {/each}
            </tbody>
          </table>
        {:else}
          <p class="trp-empty">No records match the current filters.</p>
        {/if}
      </div>

      <div class="trp-footer">
        <span>{rows.length} {rows.length === 1 ? 'row' : 'rows'} · {note}</span>
        <span>Koodu Farm Management</span>
      </div>
      </div>
    {/if}
  </div>

  <footer class="dialog-footer">
    <Button variant="outline" onclick={() => open = false}>Close</Button>
    <Button onclick={doPrint}><Icon name="Printer" size={16} />Print report</Button>
  </footer>
</dialog>

<style>
  dialog.table-report-dialog {
    width: min(980px, calc(100% - 32px));
    max-height: calc(100dvh - 32px);
    padding: 0;
    border-radius: 10px;
    border: 1px solid var(--border);
    box-shadow: var(--modal-shadow);
    background: var(--surface);
    color: var(--text);
  }
  dialog.table-report-dialog[open] {
    display: flex;
    flex-direction: column;
  }
  .dialog-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
    padding: 20px 24px;
    border-bottom: 1px solid var(--border);
  }
  .dialog-header p {
    margin-top: 4px;
    color: var(--muted);
    font-size: var(--phone-caption, 12px);
  }
  .dialog-body {
    overflow: auto;
    padding: 20px 24px;
    background: var(--canvas);
  }
  .table-report-printable {
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: 8px;
    padding: 22px;
  }
  .trp-brand {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 18px;
    padding-bottom: 16px;
    border-bottom: 2px solid var(--forest);
    margin-bottom: 16px;
  }
  .trp-title { text-align: right; }
  .trp-eyebrow { font-size: 9px; font-weight: 600; letter-spacing: 1.4px; color: var(--forest); }
  .trp-title h3 { font-size: 18px; margin-top: 2px; }
  .trp-title span { font-size: var(--phone-caption, 11px); color: var(--muted); }
  .trp-meta {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    gap: 12px;
    padding: 12px 14px;
    border: 1px solid var(--border);
    border-left: 3px solid var(--pink);
    border-radius: 6px;
    margin-bottom: 16px;
    font-size: var(--phone-caption, 12px);
  }
  .trp-label {
    display: block;
    font-size: 9px;
    font-weight: 600;
    letter-spacing: 1px;
    color: var(--muted);
    margin-bottom: 3px;
  }
  .trp-right { text-align: right; }
  .trp-summary {
    display: grid;
    grid-template-columns: repeat(var(--summary-cols, 3), minmax(0, 1fr));
    gap: 10px;
    margin-bottom: 16px;
  }
  .trp-summary > div {
    padding: 12px;
    border: 1px solid var(--border);
    border-top: 2px solid var(--forest);
    border-radius: 6px;
    background: var(--muted-surface);
  }
  .trp-summary span { display: block; font-size: 11px; color: var(--muted); }
  .trp-summary strong { display: block; margin-top: 4px; font-size: 16px; font-weight: 600; font-variant-numeric: tabular-nums; overflow-wrap: anywhere; }
  .trp-summary small { display: block; margin-top: 2px; font-size: 10px; color: var(--muted); }
  .trp-table-wrap { overflow-x: auto; }
  table {
    width: 100%;
    border-collapse: collapse;
    font-size: 12px;
    text-align: left;
  }
  th {
    background: var(--table-header);
    color: var(--muted-foreground);
    font-weight: 600;
    padding: 10px 12px;
    border-bottom: 1px solid var(--border);
  }
  td {
    padding: 10px 12px;
    border-bottom: 1px solid var(--border);
    vertical-align: top;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }
  tr:last-child td { border-bottom: 0; }
  .num { text-align: right; font-variant-numeric: tabular-nums; }
  .trp-empty { padding: 24px; text-align: center; color: var(--muted); }
  .trp-footer {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    gap: 8px;
    margin-top: 16px;
    padding-top: 12px;
    border-top: 1px solid var(--border);
    font-size: 10px;
    color: var(--muted);
  }
  .dialog-footer {
    display: flex;
    justify-content: flex-end;
    gap: 10px;
    padding: 16px 24px;
    border-top: 1px solid var(--border);
    background: var(--surface);
  }
  @media (max-width: 600px) {
    dialog.table-report-dialog { width: 100%; max-width: 100%; height: 100dvh; max-height: 100dvh; border-radius: 0; border: 0; }
    .dialog-body { padding: 14px; }
    .table-report-printable { padding: 14px; }
    .trp-summary { grid-template-columns: 1fr 1fr; }
    .trp-right { text-align: left; }
    .dialog-footer { flex-direction: column-reverse; }
    .dialog-footer > :global(button) { width: 100%; }
  }
</style>
