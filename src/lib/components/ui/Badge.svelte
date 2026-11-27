<script>
  let { children, tone = 'neutral', dot = true } = $props();
</script>

<span class={['badge', tone]}>{#if dot}<span class="dot" aria-hidden="true"></span>{/if}{@render children?.()}</span>

<style>
  .badge { display: inline-flex; align-items: center; gap: 6px; width: fit-content; white-space: nowrap; border: 1px solid transparent; border-radius: 5px; padding: 2px 7px; font-size: var(--phone-caption, 11px); font-weight: 500; line-height: 18px; }
  .neutral { color: var(--muted-foreground); background: var(--muted-surface); border-color: var(--border); }
  .success { color: var(--success); background: var(--success-surface); border-color: var(--success-border); }
  .warning { color: var(--warning); background: var(--warning-surface); border-color: var(--warning-border); }
  .danger { color: var(--danger); background: var(--danger-surface); border-color: var(--danger-border); }
  .pink { color: var(--pink-foreground); background: var(--blush); border-color: var(--pink-border); }
  .dot { width: 5px; height: 5px; border-radius: 50%; background: currentColor; }
</style>
