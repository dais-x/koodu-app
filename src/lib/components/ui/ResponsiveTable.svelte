<script>
  import EmptyState from './EmptyState.svelte';
  let { rows = [], columns = [], caption = 'Records', cellContent, emptyTitle = 'No matching records', emptyDescription = 'Try a different search or reset your filters.', cardsOnTablet = false } = $props();
</script>

{#snippet cell(row, column)}
  {#if cellContent}{@render cellContent(row, column)}
  {:else}{row[column.key]}{/if}
{/snippet}

{#if rows.length}
  <div class={['desktop-table', { 'tablet-cards': cardsOnTablet }]}><table><caption class="sr-only">{caption}</caption><thead><tr>{#each columns as column (column.key)}<th scope="col">{column.label}</th>{/each}</tr></thead><tbody>{#each rows as row (row.id)}<tr>{#each columns as column (column.key)}<td>{@render cell(row, column)}</td>{/each}</tr>{/each}</tbody></table></div>
  <ul class={['mobile-records', { 'tablet-cards': cardsOnTablet }]} aria-label={caption}>{#each rows as row (row.id)}<li>{#each columns as column (column.key)}<div class={['mobile-cell', { primary: column.key === columns[0].key }]}><span class="mobile-label">{column.label}</span><div class="cell-value">{@render cell(row, column)}</div></div>{/each}</li>{/each}</ul>
{:else}<EmptyState title={emptyTitle} description={emptyDescription} />{/if}

<style>
  table { border-collapse: collapse; width: 100%; font-size: 12px; text-align: left; }
  th { font-weight: 500; color: var(--muted-foreground); background: var(--table-header); padding: 12px 24px; border-bottom: 1px solid var(--border); font-size: 11px; }
  td { padding: 12px 24px; border-bottom: 1px solid var(--border); overflow-wrap: anywhere; }
  tr:last-child td { border: 0; }
  tbody tr { transition: background 160ms; }
  tbody tr:hover { background: var(--table-hover); }
  .mobile-records { display: none; list-style: none; padding: 0 24px; margin: 0; }
  li { padding: 16px 0; border-bottom: 1px solid var(--border); display: grid; gap: 10px; }
  li:last-child { border-bottom: 0; }
  .mobile-cell { display: flex; justify-content: space-between; gap: 16px; font-size: 12px; }
  .mobile-label { color: var(--muted); }
  .primary .mobile-label { display: none; }
  .cell-value { min-width: 0; overflow-wrap: anywhere; }
  @media (max-width: 1000px) {
    .desktop-table.tablet-cards { display: none; }
    .mobile-records.tablet-cards { display: grid; }
  }
  @media (max-width: 600px) {
    .desktop-table { display: none; }
    .mobile-records { display: grid; padding: 0 18px; }
  }
</style>
