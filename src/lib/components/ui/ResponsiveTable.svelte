<script>
  import EmptyState from './EmptyState.svelte';
  let { rows = [], columns = [], caption = 'Records', cellContent, emptyTitle = 'No matching records', emptyDescription = 'Try a different search or reset your filters.', cardsOnTablet = false } = $props();
</script>

{#snippet cell(row, column)}
  {#if cellContent}{@render cellContent(row, column)}
  {:else}{row[column.key]}{/if}
{/snippet}

{#if rows.length}
  <div class={['desktop-table', { 'tablet-cards': cardsOnTablet }]}><table><caption class="sr-only">{caption}</caption><thead><tr>{#each columns as column (column.key)}<th scope="col" class:amount={column.align === 'right'}>{column.label}</th>{/each}</tr></thead><tbody>{#each rows as row (row.id)}<tr>{#each columns as column (column.key)}<td class:amount={column.align === 'right'}>{@render cell(row, column)}</td>{/each}</tr>{/each}</tbody></table></div>
  <ul class={['mobile-records', { 'tablet-cards': cardsOnTablet }]} aria-label={caption}>{#each rows as row (row.id)}<li>{#each columns as column (column.key)}<div class={['mobile-cell', { primary: column.key === columns[0].key, amount: column.align === 'right', 'full-width': column.mobileFullWidth || column.key === 'actions' }]}><span class="mobile-label">{column.label}</span><div class="cell-value">{@render cell(row, column)}</div></div>{/each}</li>{/each}</ul>
{:else}<EmptyState title={emptyTitle} description={emptyDescription} />{/if}

<style>
  table { border-collapse: collapse; width: 100%; font-size: 14px; line-height: 1.55; text-align: left; }
  th { font-weight: 500; color: var(--muted-foreground); background: var(--table-header); padding: 12px 24px; border-bottom: 1px solid var(--border); font-size: 13px; }
  td { padding: 12px 24px; border-bottom: 1px solid var(--border); overflow-wrap: anywhere; }
  tr:last-child td { border: 0; }
  tbody tr { transition: background 160ms; }
  tbody tr:hover { background: var(--table-hover); }
  .mobile-records { display: none; list-style: none; padding: 0 24px; margin: 0; }
  li { padding: 16px 0; border-bottom: 1px solid var(--border); display: grid; gap: 10px; }
  li:last-child { border-bottom: 0; }
  .mobile-cell { display: grid; grid-template-columns: minmax(0, 0.44fr) minmax(0, 0.56fr); align-items: first baseline; gap: 16px; font-size: 15px; }
  .mobile-cell.full-width { display: block; }
  .full-width > .mobile-label { display: block; margin-bottom: 10px; }
  th.amount, td.amount { text-align: right; }
  td { vertical-align: top; }
  .amount > .cell-value { align-items: flex-end; text-align: right; }
  .primary > .cell-value, .full-width > .cell-value { align-items: flex-start; text-align: left; }
  .full-width > .cell-value { width: 100%; }
  .mobile-label { color: var(--muted); font-size: 14px; font-weight: 400; min-width: 0; overflow-wrap: anywhere; line-height: 1.65; }
  .primary .cell-value :global(strong) { font-size: 16px !important; font-weight: 600; line-height: 1.4; }
  .primary .cell-value > :global(button) { align-content: start; max-width: 100%; min-width: 0; }
  .primary .cell-value :global(button > strong) { order: -1; }
  .cell-value :global([class$='-secondary']), .primary .cell-value :global(button > span) { font-size: 14px !important; line-height: 1.55; }
  .amount .cell-value :global(strong) { font-size: 16px !important; font-weight: 600; line-height: 1.45; font-variant-numeric: tabular-nums; }
  .cell-value { display: flex; flex-direction: column; align-items: flex-start; min-width: 0; overflow-wrap: anywhere; line-height: 1.55; }
  @media (max-width: 1000px) {
    .desktop-table.tablet-cards { display: none; }
    .mobile-records.tablet-cards { display: grid; }
  }
  @media (max-width: 600px) {
    .desktop-table { display: none; }
    .mobile-records { display: grid; padding: 0 18px; }
    .mobile-cell { font-size: 15px; gap: 12px; }
    li { gap: 14px; padding: 20px 0; }
  }
</style>
