<script>
  import { getContext } from 'svelte';
  import { mobileLayoutKey } from '$lib/navigation/layout.js';
  const layout = getContext(mobileLayoutKey);
  let element;
  let { children, variant = 'default', type = 'button', loading = false, disabled = false, mobileAction = '', ...rest } = $props();
  $effect(() => {
    if (!mobileAction || !layout) return;
    return layout.register({ label: mobileAction, disabled: disabled || loading, run: () => element?.click() });
  });
</script>

<button bind:this={element} {type} class={['button', variant, { 'mobile-page-action': mobileAction }]} disabled={disabled || loading} aria-busy={loading} {...rest}>
  {#if loading}<span class="spinner" aria-hidden="true"></span>{/if}
  {@render children?.()}
</button>

<style>
  .button { display: inline-flex; align-items: center; justify-content: center; gap: 8px; flex-shrink: 0; padding: 10px 16px; border: 1px solid transparent; border-radius: 6px; font-size: var(--phone-body, 13px); font-weight: 500; line-height: 22px; white-space: nowrap; overflow-wrap: normal; word-break: normal; transition: background 140ms ease, border-color 140ms ease, box-shadow 140ms ease, transform 110ms ease; box-shadow: var(--shadow-xs); }
  .default { background: var(--primary); color: var(--primary-foreground); }
  .default:hover:not(:disabled) { background: var(--primary-hover); }
  .outline { background: var(--surface); border-color: var(--input); color: var(--foreground); }
  .secondary { background: var(--secondary); color: var(--secondary-foreground); }
  .outline:hover:not(:disabled), .secondary:hover:not(:disabled), .ghost:hover:not(:disabled) { background: var(--accent); color: var(--accent-foreground); }
  .ghost { background: transparent; color: var(--forest); box-shadow: none; }
  .danger { background: var(--destructive); color: var(--destructive-foreground); }
  .danger:hover:not(:disabled) { background: var(--destructive-hover); }
  .button:disabled { opacity: .55; box-shadow: none; }
  .spinner { width: 15px; height: 15px; border: 2px solid currentColor; border-right-color: transparent; border-radius: 50%; animation: spin .8s linear infinite; }
  @keyframes spin { to { transform: rotate(360deg); } }
  @media (hover: hover) and (pointer: fine) {
    .button:hover:not(:disabled) { transform: translateY(-1px); }
    .button:active:not(:disabled) { transform: scale(0.98); }
  }
  @media (max-width: 600px) { .button { min-height: 46px; padding: 10px 16px; font-size: 14px; line-height: 1.3; white-space: nowrap; overflow-wrap: normal; word-break: normal; text-align: center; } }
</style>
