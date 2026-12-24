<script>
  import { toastLayer } from '$lib/utils/toast-layer.js';
  import Icon from '$lib/components/ui/Icon.svelte';
  let { message = '', tone = 'success', sequence = 0, ondismiss = () => {} } = $props();
  let fading = $state(false);
  $effect(() => {
    void sequence;
    fading = false;
    if (!message || tone === 'error') return;
    let dismissTimer;
    const timer = setTimeout(() => {
      fading = true;
      dismissTimer = setTimeout(ondismiss, 220);
    }, 3000);
    return () => {
      clearTimeout(timer);
      clearTimeout(dismissTimer);
    };
  });
</script>

{#key sequence}
  {#if message}
    <div {@attach toastLayer} class="toast-anchor">
      <div class="toast-region" role="status" aria-live="polite" aria-atomic="true">
        <div class={['toast', tone, { fading }]}>
          {#if tone === 'error'}<Icon name="CircleAlert" size={20} />{:else}<Icon name="CircleCheck" size={20} />{/if}
          <p>{message}</p>
          <button class="icon-button" aria-label="Dismiss notification" onclick={ondismiss}><Icon name="X" size={16} /></button>
        </div>
      </div>
    </div>
  {/if}
{/key}

<style>
  @media screen and (max-width: 900px) { .toast-region { bottom: calc(100px + env(safe-area-inset-bottom)) !important; } }
  .toast-anchor { display: contents; }
  .toast-region { position: fixed; inset: auto max(24px, env(safe-area-inset-right)) max(24px, env(safe-area-inset-bottom)) auto; z-index: 20; width: fit-content; height: auto; margin: 0; padding: 0; border: 0; background: transparent; color: var(--foreground); overflow: visible; max-width: calc(100vw - 32px); }
  .toast-region::backdrop { background: transparent; pointer-events: none; }
  @media print { .toast-region { display: none !important; } }
  .toast { display: flex; align-items: center; gap: 12px; background: var(--surface); border: 1px solid var(--border); border-radius: 8px; padding: 8px 8px 8px 16px; box-shadow: var(--toast-shadow); transition: opacity 220ms ease, transform 220ms ease; }
  .toast.fading { opacity: 0; transform: translateY(6px); }
  .toast > :global(svg) { color: var(--success); }
  .toast.error { border-left-color: var(--danger); }
  .toast.error > :global(svg) { color: var(--danger); }
  p { font-size: var(--phone-body, 13px); }
  button { border: 0; }
</style>
