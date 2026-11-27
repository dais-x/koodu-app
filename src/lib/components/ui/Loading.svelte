<script>
  let { label = 'Loading…', rows = 3 } = $props();
</script>

<div role="status" aria-live="polite" class="loading"><span class="sr-only">{label}</span>{#each Array.from({ length: rows }, (_, i) => i) as row (row)}<div class="skeleton" aria-hidden="true"><span></span><div><i></i><i></i></div></div>{/each}</div>

<style>
  .loading { display: grid; gap: 20px; padding: 24px 0; width: 100%; }
  .skeleton { display: flex; align-items: center; gap: 14px; }
  .skeleton span { width: 34px; height: 34px; border-radius: 8px; background: var(--skeleton); }
  .skeleton div { flex: 1; display: grid; gap: 8px; }
  i { display: block; height: 9px; background: var(--skeleton); border-radius: 4px; animation: pulse 1.5s ease-in-out infinite alternate; }
  i:first-child { width: 65%; }
  i:last-child { width: 40%; }
  @keyframes pulse { to { opacity: .4; } }
</style>
