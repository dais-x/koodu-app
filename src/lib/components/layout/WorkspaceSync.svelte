<script>
  import { getAccount } from '$lib/stores/account.svelte.js';
  import { getFarmDemo } from '$lib/stores/context.js';
  import Icon from '$lib/components/ui/Icon.svelte';
  const account = getAccount(); const farm = getFarmDemo();
</script>

{#if !account.demoMode && farm.ready}
  <div class="sync-controls">
    <span role="status">{farm.saving ? 'Saving…' : farm.refreshing ? 'Refreshing…' : farm.pending ? 'Save unconfirmed' : farm.stale ? 'Refresh needed' : ''}</span>
    <button class="icon-button" disabled={farm.saving || farm.refreshing} aria-label={farm.pending ? 'Confirm pending save' : 'Refresh records'} title={farm.pending ? 'Confirm pending save' : 'Refresh records'} onclick={() => farm.pending ? farm.confirmPending() : farm.refresh()}><Icon name="RotateCcw" size={18} /></button>
  </div>
{/if}

<style>
  .sync-controls { display: flex; align-items: center; gap: 10px; }
  .sync-controls span { font-size: var(--phone-caption, 11px); color: var(--muted); }
  @media (max-width: 600px) { .sync-controls { gap: 5px; } .sync-controls span { max-width: 90px; font-size: var(--phone-caption, 10px); text-align: right; } }
</style>
