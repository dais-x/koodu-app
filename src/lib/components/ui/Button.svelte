<script>
  import { controlMotion } from '$lib/utils/motion.js';
  let { children, variant = 'default', type = 'button', loading = false, disabled = false, ...rest } = $props();
</script>

<button {@attach controlMotion} {type} class={['button', variant]} disabled={disabled || loading} aria-busy={loading} {...rest}>
  {#if loading}<span class="spinner" aria-hidden="true"></span>{/if}
  {@render children?.()}
</button>

<style>
  .button { display: inline-flex; align-items: center; justify-content: center; gap: 8px; padding: 10px 16px; border: 1px solid transparent; border-radius: 6px; font-size: 13px; font-weight: 500; line-height: 22px; white-space: nowrap; transition: background 160ms, border-color 160ms, box-shadow 160ms; box-shadow: var(--shadow-xs); }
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
</style>
