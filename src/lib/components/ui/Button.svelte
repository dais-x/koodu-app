<script>
  import { controlMotion } from '$lib/utils/motion.js';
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

<button bind:this={element} {@attach controlMotion} {type} class={['button', variant, { 'mobile-page-action': mobileAction }]} disabled={disabled || loading} aria-busy={loading} {...rest}>
  {#if loading}<span class="spinner" aria-hidden="true"></span>{/if}
  {@render children?.()}
</button>

<style>
  .button { display: inline-flex; align-items: center; justify-content: center; gap: 8px; padding: 10px 16px; border: 1px solid transparent; border-radius: 6px; font-size: var(--phone-body, 13px); font-weight: 500; line-height: 22px; white-space: nowrap; transition: background 160ms, border-color 160ms, box-shadow 160ms; box-shadow: var(--shadow-xs); }
  .default { background: var(--primary); color: var(--primary-foreground); }
  .default:hover { background: var(--primary-hover); }
  .outline { background: var(--surface); border-color: var(--input); color: var(--foreground); }
  .secondary { background: var(--secondary); color: var(--secondary-foreground); }
  .outline:hover, .secondary:hover, .ghost:hover { background: var(--accent); color: var(--accent-foreground); }
  .ghost { background: transparent; color: var(--forest); box-shadow: none; }
  .danger { background: var(--destructive); color: var(--destructive-foreground); }
  .danger:hover { background: var(--destructive-hover); }
  .button:disabled { opacity: .55; box-shadow: none; }
  .spinner { width: 15px; height: 15px; border: 2px solid currentColor; border-right-color: transparent; border-radius: 50%; animation: spin .8s linear infinite; }
  @keyframes spin { to { transform: rotate(360deg); } }
  @media (max-width: 600px) { .button { min-height: 54px; padding: 14px 18px; font-size: 16px; line-height: 1.4; white-space: normal; text-align: center; } }
</style>
