<script>
  import { MediaQuery } from 'svelte/reactivity';
  import EmptyState from './EmptyState.svelte';
  let { rows = [], columns = [], caption = 'Records', cellContent, emptyTitle = 'No matching records', emptyDescription = 'Try a different search or reset your filters.', cardsOnTablet = false, alwaysTable = false } = $props();
  const phoneQuery = new MediaQuery('screen and (max-width: 600px)', false);
  const tabletQuery = new MediaQuery('screen and (max-width: 1000px)', false);
  let showCards = $derived(!alwaysTable && (cardsOnTablet ? tabletQuery.current : phoneQuery.current));
</script>

{#snippet cell(row, column)}
  {#if cellContent}{@render cellContent(row, column)}
  {:else}{row[column.key]}{/if}
{/snippet}

{#if rows.length}
  {#if !showCards}
    <div class={['desktop-table', { 'grid-table': alwaysTable }]}>
      <table>
        <caption class="sr-only">{caption}</caption>
        <thead>
          <tr>
            {#each columns as column (column.key)}
              <th scope="col" class:amount={column.align === 'right'} class:date-col={column.key === 'date'} class:actions-col={column.key === 'actions'}>{column.label}</th>
            {/each}
          </tr>
        </thead>
        <tbody>
          {#each rows as row (row.id)}
            <tr>
              {#each columns as column (column.key)}
                <td class:amount={column.align === 'right'} class:date-col={column.key === 'date'} class:actions-col={column.key === 'actions'}>{@render cell(row, column)}</td>
              {/each}
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
  {:else}
    <ul class="mobile-records" aria-label={caption}>
      {#each rows as row (row.id)}
        <li>
          {#each columns as column (column.key)}
            <div class={['mobile-cell', { primary: column.key === columns[0].key, amount: column.align === 'right', 'full-width': column.mobileFullWidth || column.key === 'actions' }]}>
              <span class="mobile-label">{column.label}</span>
              <div class="cell-value">{@render cell(row, column)}</div>
            </div>
          {/each}
        </li>
      {/each}
    </ul>
  {/if}
{:else}
  <EmptyState title={emptyTitle} description={emptyDescription} />
{/if}

<style>
  .desktop-table {
    width: 100%;
    overflow-x: auto;
    -webkit-overflow-scrolling: touch;
  }
  table {
    border-collapse: collapse;
    width: 100%;
    min-width: 100%;
    font-size: 13.5px;
    line-height: 1.5;
    text-align: left;
    background: var(--surface);
  }
  th {
    font-weight: 600;
    color: var(--muted-foreground);
    background: var(--table-header);
    padding: 12px 16px;
    border-bottom: 1px solid var(--border);
    font-size: 12px;
    letter-spacing: 0.01em;
    white-space: nowrap;
  }
  td {
    padding: 13px 16px;
    border-bottom: 1px solid var(--border);
    vertical-align: top;
    overflow-wrap: anywhere;
    color: var(--text);
  }
  th.date-col, td.date-col {
    white-space: nowrap;
    font-variant-numeric: tabular-nums;
    width: 1%;
  }
  th.amount, td.amount {
    text-align: right;
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }
  th.actions-col, td.actions-col {
    white-space: nowrap;
    width: 1%;
    overflow-wrap: normal;
    word-break: normal;
  }
  .desktop-table td.actions-col :global(:is(button, a, .button)) {
    white-space: nowrap;
    overflow-wrap: normal;
    word-break: normal;
    flex-shrink: 0;
  }
  @media (max-width: 600px) {
    .desktop-table td.actions-col :global(.button) {
      min-height: 36px;
      padding: 6px 12px;
      font-size: 12.5px;
    }
  }
  tr:last-child td { border-bottom: 0; }
  tbody tr { transition: background 140ms ease; }
  tbody tr:hover { background: var(--table-hover); }
  .grid-table th, .grid-table td { border-right: 1px solid var(--border); padding: 10px 12px; }
  .grid-table th:last-child, .grid-table td:last-child { border-right: 0; }
  .grid-table th { border-top: 1px solid var(--border); }
  .grid-table tbody tr:nth-child(even) { background: var(--table-header); }
  .grid-table tbody tr:hover { background: var(--accent); }

  /* Uniform styling for common cell elements rendered by any module inside ResponsiveTable. */
  .desktop-table :global(:is(.sales-money, .purchase-money, .fleet-money, .report-money, .wage-amount, .profile-money)) {
    font-weight: 600;
    font-variant-numeric: tabular-nums;
    color: var(--text);
  }
  .desktop-table :global(:is(.sales-secondary, .purchase-secondary, .fleet-secondary, .report-secondary, .attendance-code, .tx-sub, .admin-record-description)) {
    display: block;
    margin-top: 3px;
    font-size: 11.5px;
    color: var(--muted);
    line-height: 1.45;
  }
  .desktop-table :global(:is(.sales-due, .purchase-warning, .fleet-warning, .petrol-note)) {
    color: var(--warning);
  }
  .desktop-table :global(:is(.sale-link, .purchase-link, .fleet-link, .report-link, .name-link, .person-open)) {
    display: grid;
    align-content: start;
    gap: 2px;
    padding: 0;
    min-height: 0;
    border: 0;
    background: transparent;
    text-align: left;
    color: inherit;
  }
  .desktop-table :global(:is(.sale-link, .purchase-link, .fleet-link, .report-link) > strong) {
    font-size: 13.5px;
    font-weight: 600;
    color: var(--text);
  }
  .desktop-table :global(:is(.sale-link, .purchase-link, .fleet-link, .report-link) > span) {
    font-size: 11.5px;
    color: var(--forest);
    font-weight: 500;
  }
  .desktop-table :global(:is(.sale-link, .purchase-link, .fleet-link, .report-link):hover > strong),
  .desktop-table :global(:is(.name-link, .person-open):hover) {
    color: var(--forest);
    text-decoration: underline;
  }
  .desktop-table :global(:is(.attendance-row-actions, .sales-row-actions, .purchase-actions, .fleet-row-actions, .admin-row-actions, .pay-actions)) {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px;
  }
  .desktop-table :global(:is(.attendance-row-actions, .sales-row-actions, .purchase-actions, .pay-actions) .button) {
    min-height: 36px;
    padding: 6px 11px;
    font-size: 12px;
  }

  .mobile-records { display: grid; list-style: none; padding: 0 20px; margin: 0; }
  li { padding: 16px 0; border-bottom: 1px solid var(--border); display: grid; gap: 10px; }
  li:last-child { border-bottom: 0; }
  .mobile-cell { display: grid; grid-template-columns: minmax(0, 0.42fr) minmax(0, 0.58fr); align-items: first baseline; gap: 14px; font-size: 14.5px; }
  .mobile-cell.full-width { display: block; }
  .full-width > .mobile-label { display: block; margin-bottom: 8px; }
  .amount > .cell-value { align-items: flex-end; text-align: right; }
  .primary > .cell-value, .full-width > .cell-value { align-items: flex-start; text-align: left; }
  .full-width > .cell-value { width: 100%; }
  .mobile-label { color: var(--muted); font-size: 13px; font-weight: 500; min-width: 0; overflow-wrap: anywhere; line-height: 1.5; }
  .primary .cell-value :global(strong) { font-size: 15.5px !important; font-weight: 600; line-height: 1.4; }
  .primary .cell-value > :global(button) { align-content: start; max-width: 100%; min-width: 0; }
  .cell-value :global([class$='-secondary']), .primary .cell-value :global(button > span) { font-size: 13px !important; line-height: 1.5; }
  .amount .cell-value :global(strong) { font-size: 15.5px !important; font-weight: 600; line-height: 1.4; font-variant-numeric: tabular-nums; }
  .cell-value { display: flex; flex-direction: column; align-items: flex-start; min-width: 0; overflow-wrap: anywhere; line-height: 1.5; }

  @media (min-width: 601px) and (max-width: 1024px) {
    th { padding: 10px 12px; font-size: 11.5px; }
    td { padding: 11px 12px; font-size: 13px; }
  }
  @media (max-width: 600px) {
    .mobile-records { padding: 0 18px; }
    .mobile-cell { font-size: 15px; gap: 12px; }
    li { gap: 12px; padding: 18px 0; }
  }
</style>
