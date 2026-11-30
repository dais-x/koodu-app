<script>
  import { enterMotion } from '$lib/utils/motion.js';
  import { toastLayer } from '$lib/utils/toast-layer.js';
  import Icon from '$lib/components/ui/Icon.svelte';
  import { gsap } from 'gsap';
  let { message = '', tone = 'success', sequence = 0, ondismiss = () => {} } = $props();
  let toast = $state();
  $effect(() => {
    void sequence;
    if (!message || tone === 'error' || !toast) return;
    const node = toast;
    let fade;
    const timer = setTimeout(() => {
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) ondismiss();
      else fade = gsap.to(node, { opacity: 0, duration: 0.25, ease: 'power1.out', onComplete: ondismiss });
    }, 3000);
    return () => { clearTimeout(timer); fade?.revert(); };
  });
</script>

{#key sequence}
  {#if message}<div {@attach toastLayer} class="toast-anchor"><div class="toast-region" role="status" aria-live="polite" aria-atomic="true"><div bind:this={toast} {@attach enterMotion} class={['toast', tone]}>{#if tone === 'error'}<Icon name="CircleAlert" size={20} />{:else}<Icon name="CircleCheck" size={20} />{/if}<p>{message}</p><button class="icon-button" aria-label="Dismiss notification" onclick={ondismiss}><Icon name="X" size={16} /></button></div></div></div>{/if}
{/key}

<style>
  @media screen and (max-width: 900px) { .toast-region { bottom: calc(100px + env(safe-area-inset-bottom)) !important; } }
  .toast-anchor { display: contents; }
  .toast-region { position: fixed; inset: auto max(24px, env(safe-area-inset-right)) max(24px, env(safe-area-inset-bottom)) auto; z-index: 20; width: fit-content; height: auto; margin: 0; padding: 0; border: 0; background: transparent; color: var(--foreground); overflow: visible; max-width: calc(100vw - 32px); }
  .toast-region::backdrop { background: transparent; pointer-events: none; }
  @media print { .toast-region { display: none !important; } }
  .toast { display: flex; align-items: center; gap: 12px; background: var(--surface); border: 1px solid var(--border); border-radius: 8px; padding: 8px 8px 8px 16px; box-shadow: var(--toast-shadow); }
  .toast > :global(svg) { color: var(--success); }
  .toast.error { border-left-color: var(--danger); }
  .toast.error > :global(svg) { color: var(--danger); }
  p { font-size: var(--phone-body, 13px); }
  button { border: 0; }
</style>
